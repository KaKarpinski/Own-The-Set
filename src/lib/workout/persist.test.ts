import { describe, expect, it } from "vitest";
import { isRejectedWrite, WriteError } from "./persist";

describe("isRejectedWrite", () => {
  it("gives up on bad data, broken constraints, missing permission and a missing plan day", () => {
    expect(isRejectedWrite(new WriteError("violates check constraint", "23514"))).toBe(true);
    expect(isRejectedWrite(new WriteError("invalid input syntax", "22P02"))).toBe(true);
    expect(isRejectedWrite(new WriteError("row-level security", "42501"))).toBe(true);
    expect(isRejectedWrite(new WriteError("plan day not found", "P0002"))).toBe(true);
  });

  it("retries network failures, server errors and expired sessions", () => {
    expect(isRejectedWrite(new WriteError("TypeError: Failed to fetch", ""))).toBe(false);
    expect(isRejectedWrite(new WriteError("JWT expired", "PGRST303"))).toBe(false);
    expect(isRejectedWrite(new WriteError("timeout", "57014"))).toBe(false);
    expect(isRejectedWrite(new Error("anything"))).toBe(false);
  });
});
