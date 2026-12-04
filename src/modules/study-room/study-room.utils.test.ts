import { describe, expect, it } from "vitest";
import { clampMaxParticipants, sanitizeMessage } from "./study-room.utils";

describe("clampMaxParticipants", () => {
  it("clamps to 1..20", () => {
    expect(clampMaxParticipants(0)).toBe(1);
    expect(clampMaxParticipants(1)).toBe(1);
    expect(clampMaxParticipants(20)).toBe(20);
    expect(clampMaxParticipants(21)).toBe(20);
    expect(clampMaxParticipants(99)).toBe(20);
  });
});

describe("sanitizeMessage", () => {
  it("strips HTML and control characters", () => {
    expect(sanitizeMessage("  hello <b>world</b>  ")).toBe("hello world");
    expect(sanitizeMessage("a\u0000b")).toBe("ab");
  });

  it("returns empty when only tags", () => {
    expect(sanitizeMessage("<script></script>")).toBe("");
  });
});
