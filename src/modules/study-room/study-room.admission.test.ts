import Redis from "ioredis-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { studyRoomAdmissionService } from "./study-room.admission.service";

vi.mock("@/config/redis", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let client: any;
  return {
    getRedisClient: () => {
      if (!client) client = new Redis();
      return client;
    },
  };
});

describe("StudyRoomAdmissionService", () => {
  const roomId = "room-admission-test";

  beforeEach(async () => {
    await studyRoomAdmissionService.clearRoom(roomId);
  });

  it("allows up to maxParticipants reservations", async () => {
    const max = 20;
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        studyRoomAdmissionService.reserveSeat(roomId, `user-${i}`, max)
      )
    );
    expect(results.every((r) => r === "reserved")).toBe(true);
    expect(await studyRoomAdmissionService.getOccupancy(roomId)).toBe(20);
  });

  it("rejects the 21st reservation when max is 20", async () => {
    const max = 20;
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        studyRoomAdmissionService.reserveSeat(roomId, `user-${i}`, max)
      )
    );
    const extra = await studyRoomAdmissionService.reserveSeat(
      roomId,
      "user-21",
      max
    );
    expect(extra).toBe("full");
  });

  it("handles 25 concurrent join attempts with at most 20 seats", async () => {
    const max = 20;
    const outcomes = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        studyRoomAdmissionService.reserveSeat(roomId, `parallel-${i}`, max)
      )
    );
    const admitted = outcomes.filter((o) => o !== "full").length;
    expect(admitted).toBe(20);
    expect(outcomes.filter((o) => o === "full").length).toBe(5);
  });

  it("refreshes an existing reservation for the same user", async () => {
    const first = await studyRoomAdmissionService.reserveSeat(
      roomId,
      "user-a",
      5
    );
    const second = await studyRoomAdmissionService.reserveSeat(
      roomId,
      "user-a",
      5
    );
    expect(first).toBe("reserved");
    expect(second).toBe("reserved_refresh");
    expect(await studyRoomAdmissionService.getOccupancy(roomId)).toBe(1);
  });

  it("releases reservation on markConnected", async () => {
    await studyRoomAdmissionService.reserveSeat(roomId, "user-b", 5);
    await studyRoomAdmissionService.markConnected(roomId, "user-b");
    expect(await studyRoomAdmissionService.getOccupancy(roomId)).toBe(1);
    const again = await studyRoomAdmissionService.reserveSeat(
      roomId,
      "user-b",
      5
    );
    expect(again).toBe("connected");
  });
});
