/**
 * A persistent first-in, first-out queue of writes. Operations are stored in IndexedDB (a Dexie
 * table) before anything is sent, so they survive a reload or a closed tab, and are sent one by
 * one in the order they were queued.
 *
 * - A send that fails for a passing reason (no network, server down) keeps the operation at the
 *   head of the queue and retries it later with exponential backoff; `kick()` (on the `online`
 *   event or a tap on "Ponów") retries at once.
 * - A send the server refuses for good (`isRejected` says so, e.g. a check constraint) moves the
 *   operation to the `rejected` table, so one bad write cannot block everything after it.
 *
 * The sender must be idempotent: an operation can be sent twice when the response is lost.
 */
import type { Table } from "dexie";

export type QueueEntry<T> = { seq?: number; op: T; queuedAt: string };
export type RejectedEntry<T> = QueueEntry<T> & { rejectedAt: string; reason: string };

export type SyncState = "synced" | "syncing" | "waiting" | "error";
/**
 * `waiting`: the last send failed while the device was offline; `error`: it failed online.
 * `rejected`: operations the server refused since the page loaded (all of them stay in the
 * `rejected` table on the device), never sent again.
 */
export type SyncStatus = { state: SyncState; pending: number; rejected: number };

type Cancel = () => void;

export type SyncQueueOptions = {
  isOnline?: () => boolean;
  isRejected?: (error: unknown) => boolean;
  /** Runs `fn` after `ms`; tests pass a manual scheduler. */
  schedule?: (fn: () => void, ms: number) => Cancel;
  baseDelayMs?: number;
  maxDelayMs?: number;
  now?: () => Date;
};

const defaultSchedule = (fn: () => void, ms: number): Cancel => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
};

export class SyncQueue<T> {
  private status: SyncStatus = { state: "synced", pending: 0, rejected: 0 };
  private listeners = new Set<() => void>();
  private running: Promise<boolean> | null = null;
  private cancelRetry: Cancel | null = null;
  private failures = 0;
  private rejectedCount = 0;
  private readonly isOnline: () => boolean;
  private readonly isRejected: (error: unknown) => boolean;
  private readonly schedule: (fn: () => void, ms: number) => Cancel;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly now: () => Date;

  constructor(
    private readonly tables: {
      outbox: Table<QueueEntry<T>, number>;
      rejected: Table<RejectedEntry<T>, number>;
    },
    private readonly send: (op: T) => Promise<void>,
    options: SyncQueueOptions = {},
  ) {
    this.isOnline = options.isOnline ?? (() => true);
    this.isRejected = options.isRejected ?? (() => false);
    this.schedule = options.schedule ?? defaultSchedule;
    this.baseDelayMs = options.baseDelayMs ?? 1000;
    this.maxDelayMs = options.maxDelayMs ?? 30_000;
    this.now = options.now ?? (() => new Date());
  }

  getStatus = (): SyncStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Stores the operations, then starts sending. Resolves once they are stored. `alongside` writes
   * other tables in the same transaction (the state the operations come from), so the outbox and
   * that state are stored together or not at all.
   */
  async enqueue(
    ops: T[],
    alongside?: { tables: Table[]; write: () => Promise<unknown> },
  ): Promise<void> {
    if (ops.length === 0) return;
    const queuedAt = this.now().toISOString();
    const { outbox } = this.tables;
    const rows = ops.map((op) => ({ op, queuedAt }));
    // Report the change as pending at once: "Zapisano" must not show while it is being stored.
    this.setStatus({ ...this.status, state: "syncing", pending: this.status.pending + ops.length });
    try {
      if (alongside) {
        await outbox.db.transaction("rw", [outbox, ...alongside.tables], async () => {
          await outbox.bulkAdd(rows);
          await alongside.write();
        });
      } else {
        await outbox.bulkAdd(rows);
      }
    } finally {
      void this.kick();
    }
  }

  /** Sends everything queued now. Resolves true when the queue is empty, false when a send failed. */
  kick(): Promise<boolean> {
    this.cancelRetry?.();
    this.cancelRetry = null;
    return this.drain();
  }

  private drain(): Promise<boolean> {
    if (this.running) return this.running;
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<boolean> {
    const { outbox } = this.tables;
    for (;;) {
      const head = await outbox.toCollection().first();
      if (!head) {
        this.failures = 0;
        this.setStatus({ state: "synced", pending: 0, rejected: this.rejectedCount });
        return true;
      }
      this.setStatus({ ...this.status, state: "syncing", pending: await outbox.count() });
      try {
        await this.send(head.op);
      } catch (error) {
        if (this.isRejected(error)) {
          await this.reject(head, error);
          continue;
        }
        this.failures += 1;
        this.setStatus({
          state: this.isOnline() ? "error" : "waiting",
          pending: await outbox.count(),
          rejected: this.rejectedCount,
        });
        this.scheduleRetry();
        return false;
      }
      this.failures = 0;
      await outbox.delete(head.seq!);
    }
  }

  private async reject(head: QueueEntry<T>, error: unknown) {
    const { outbox, rejected } = this.tables;
    const { seq, ...entry } = head;
    await outbox.db.transaction("rw", outbox, rejected, async () => {
      await rejected.add({
        ...entry,
        rejectedAt: this.now().toISOString(),
        reason: error instanceof Error ? error.message : String(error),
      });
      await outbox.delete(seq!);
    });
    this.rejectedCount += 1;
    this.setStatus({ ...this.status, rejected: this.rejectedCount });
  }

  private scheduleRetry() {
    const delay = Math.min(this.baseDelayMs * 2 ** (this.failures - 1), this.maxDelayMs);
    this.cancelRetry = this.schedule(() => {
      this.cancelRetry = null;
      void this.drain();
    }, delay);
  }

  private setStatus(next: SyncStatus) {
    const current = this.status;
    if (
      next.state === current.state &&
      next.pending === current.pending &&
      next.rejected === current.rejected
    ) {
      return;
    }
    this.status = next;
    for (const listener of this.listeners) listener();
  }
}
