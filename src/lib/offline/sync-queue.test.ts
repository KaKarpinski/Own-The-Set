import "fake-indexeddb/auto";
import Dexie, { type Table } from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SyncQueue, type QueueEntry, type RejectedEntry } from "./sync-queue";

type Op = { id: string };

class TestDb extends Dexie {
  outbox!: Table<QueueEntry<Op>, number>;
  rejected!: Table<RejectedEntry<Op>, number>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({ outbox: "++seq", rejected: "++seq" });
  }
  get queueTables() {
    return { outbox: this.outbox, rejected: this.rejected };
  }
}

/** A scheduler the test fires by hand, recording the requested delays. */
function manualScheduler() {
  const pending: { fn: () => void; ms: number }[] = [];
  return {
    delays: () => pending.map((p) => p.ms),
    schedule: (fn: () => void, ms: number) => {
      const entry = { fn, ms };
      pending.push(entry);
      return () => pending.splice(pending.indexOf(entry), 1);
    },
    fireNext: () => pending.shift()?.fn(),
  };
}

let db: TestDb;
let dbCount = 0;

beforeEach(() => {
  db = new TestDb(`queue-test-${dbCount++}`);
});

afterEach(async () => {
  await db.delete();
});

describe("SyncQueue", () => {
  it("sends queued operations in order and empties the outbox", async () => {
    const sent: string[] = [];
    const queue = new SyncQueue<Op>(db.queueTables, async (op) => {
      sent.push(op.id);
    });

    await queue.enqueue([{ id: "a" }, { id: "b" }]);
    await queue.enqueue([{ id: "c" }]);
    expect(await queue.kick()).toBe(true);

    expect(sent).toEqual(["a", "b", "c"]);
    expect(await db.outbox.count()).toBe(0);
    expect(queue.getStatus()).toEqual({ state: "synced", pending: 0, rejected: 0 });
  });

  it("keeps a failed operation at the head and retries it with backoff", async () => {
    const scheduler = manualScheduler();
    let online = false;
    const sent: string[] = [];
    const queue = new SyncQueue<Op>(
      db.queueTables,
      async (op) => {
        if (!online) throw new Error("Failed to fetch");
        sent.push(op.id);
      },
      { schedule: scheduler.schedule, isOnline: () => online, baseDelayMs: 1000 },
    );

    await queue.enqueue([{ id: "a" }, { id: "b" }]);
    expect(await queue.kick()).toBe(false);
    expect(queue.getStatus()).toEqual({ state: "waiting", pending: 2, rejected: 0 });
    expect(scheduler.delays()).toEqual([1000]);

    scheduler.fireNext();
    expect(await queue.kick()).toBe(false);
    expect(scheduler.delays()).toEqual([2000]);

    online = true;
    expect(await queue.kick()).toBe(true);
    expect(sent).toEqual(["a", "b"]);
    expect(scheduler.delays()).toEqual([]);
    expect(queue.getStatus()).toEqual({ state: "synced", pending: 0, rejected: 0 });
  });

  it("caps the backoff delay", async () => {
    const scheduler = manualScheduler();
    const queue = new SyncQueue<Op>(
      db.queueTables,
      async () => {
        throw new Error("nope");
      },
      { schedule: scheduler.schedule, baseDelayMs: 1000, maxDelayMs: 3000 },
    );

    await queue.enqueue([{ id: "a" }]);
    for (let i = 0; i < 4; i++) await queue.kick();
    expect(scheduler.delays()).toEqual([3000]);
  });

  it("reports an error, not waiting, when a send fails while online", async () => {
    const queue = new SyncQueue<Op>(
      db.queueTables,
      async () => {
        throw new Error("permission denied");
      },
      { schedule: manualScheduler().schedule, isOnline: () => true },
    );

    await queue.enqueue([{ id: "a" }]);
    await queue.kick();
    expect(queue.getStatus()).toEqual({ state: "error", pending: 1, rejected: 0 });
  });

  it("moves an operation the server refuses aside and sends the rest", async () => {
    const sent: string[] = [];
    const queue = new SyncQueue<Op>(
      db.queueTables,
      async (op) => {
        if (op.id === "bad") throw new Error("violates check constraint");
        sent.push(op.id);
      },
      { isRejected: (error) => error instanceof Error && error.message.includes("constraint") },
    );

    await queue.enqueue([{ id: "a" }, { id: "bad" }, { id: "c" }]);
    expect(await queue.kick()).toBe(true);

    expect(sent).toEqual(["a", "c"]);
    expect(await db.outbox.count()).toBe(0);
    const rejected = await db.rejected.toArray();
    expect(rejected).toMatchObject([{ op: { id: "bad" }, reason: "violates check constraint" }]);
    expect(queue.getStatus()).toEqual({ state: "synced", pending: 0, rejected: 1 });
  });

  it("sends operations left from an earlier visit", async () => {
    await db.outbox.bulkAdd([{ op: { id: "old" }, queuedAt: "2026-12-19T10:00:00.000Z" }]);
    const sent: string[] = [];
    const queue = new SyncQueue<Op>(db.queueTables, async (op) => {
      sent.push(op.id);
    });

    expect(await queue.kick()).toBe(true);
    expect(sent).toEqual(["old"]);
  });

  it("reports the change as pending before it is stored", async () => {
    const queue = new SyncQueue<Op>(db.queueTables, async () => {});

    const stored = queue.enqueue([{ id: "a" }]);
    expect(queue.getStatus()).toEqual({ state: "syncing", pending: 1, rejected: 0 });
    await stored;
    await queue.kick();
    expect(queue.getStatus()).toEqual({ state: "synced", pending: 0, rejected: 0 });
  });

  it("stores the operations and the state they come from together or not at all", async () => {
    const queue = new SyncQueue<Op>(db.queueTables, async () => {}, {
      schedule: manualScheduler().schedule,
    });
    const log = db.rejected; // any other table of the same database

    await queue.enqueue([{ id: "a" }], {
      tables: [log],
      write: () => log.add({ op: { id: "state" }, queuedAt: "", rejectedAt: "", reason: "" }),
    });
    expect(await log.count()).toBe(1);

    await expect(
      queue.enqueue([{ id: "b" }], {
        tables: [log],
        write: () => Promise.reject(new Error("quota exceeded")),
      }),
    ).rejects.toThrow("quota exceeded");
    await queue.kick();
    expect(await db.outbox.count()).toBe(0);
    expect(await log.count()).toBe(1);
  });

  it("notifies subscribers when the status changes", async () => {
    const queue = new SyncQueue<Op>(db.queueTables, async () => {});
    const states: string[] = [];
    queue.subscribe(() => states.push(queue.getStatus().state));

    await queue.enqueue([{ id: "a" }]);
    await queue.kick();
    expect(states).toEqual(["syncing", "synced"]);
  });
});
