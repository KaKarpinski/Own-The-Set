import { describe, expect, it } from "vitest";
import { homePathFor, loginPathWithNext, safeNextPath } from "./paths";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths with query and hash", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
    expect(safeNextPath("/app?tab=1#x")).toBe("/app?tab=1#x");
  });

  it.each([
    ["absolute URL", "https://evil.example/x"],
    ["protocol-relative URL", "//evil.example/x"],
    ["backslash trick", "/\\evil.example"],
    ["no leading slash", "app"],
    ["javascript scheme", "javascript:alert(1)"],
    ["empty", ""],
    ["non-string", 42],
  ])("rejects %s", (_label, value) => {
    expect(safeNextPath(value)).toBeNull();
  });
});

describe("homePathFor", () => {
  it("maps roles to their home and a missing role to onboarding", () => {
    expect(homePathFor("trainer")).toBe("/trainer");
    expect(homePathFor("athlete")).toBe("/app");
    expect(homePathFor("admin")).toBe("/admin");
    expect(homePathFor(null)).toBe("/onboarding");
  });
});

describe("loginPathWithNext", () => {
  it("adds an encoded next parameter", () => {
    expect(loginPathWithNext("/invite/abc")).toBe("/login?next=%2Finvite%2Fabc");
  });

  it("omits next for the root or unsafe paths", () => {
    expect(loginPathWithNext("/")).toBe("/login");
    expect(loginPathWithNext("//evil.example")).toBe("/login");
  });
});
