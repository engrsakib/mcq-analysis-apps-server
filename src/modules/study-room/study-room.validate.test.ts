import { describe, expect, it } from "vitest";
import { studyRoomValidations } from "./study-room.validate";

describe("studyRoomValidations.create", () => {
  it("accepts maxParticipants 1 and 20", () => {
    for (const maxParticipants of [1, 20]) {
      const parsed = studyRoomValidations.create.safeParse({
        body: { title: "Room", maxParticipants },
      });
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects maxParticipants 21", () => {
    const parsed = studyRoomValidations.create.safeParse({
      body: { title: "Room", maxParticipants: 21 },
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects maxParticipants 0", () => {
    const parsed = studyRoomValidations.create.safeParse({
      body: { title: "Room", maxParticipants: 0 },
    });
    expect(parsed.success).toBe(false);
  });
});

describe("studyRoomValidations.message", () => {
  it("rejects empty body", () => {
    const parsed = studyRoomValidations.message.safeParse({
      body: { body: "" },
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects body over 2000 chars", () => {
    const parsed = studyRoomValidations.message.safeParse({
      body: { body: "x".repeat(2001) },
    });
    expect(parsed.success).toBe(false);
  });
});
