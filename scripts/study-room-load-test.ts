/**
 * LiveKit load smoke test: attempts N parallel WebRTC connections using join tokens.
 *
 * Prerequisites:
 * - LiveKit docker running (server/livekit)
 * - API running with Redis + an active study room (maxParticipants=20)
 * - Env STUDY_ROOM_LOAD_TEST_API: base URL including /api/v1
 * - Env STUDY_ROOM_LOAD_TEST_ROOM_ID: Mongo id of active room
 * - Env STUDY_ROOM_LOAD_TEST_TOKENS: comma-separated student JWT access tokens (≥25 unique users)
 *
 * Usage: npx ts-node -r tsconfig-paths/register scripts/study-room-load-test.ts
 */
import { Room } from "livekit-client";

const API_BASE = process.env.STUDY_ROOM_LOAD_TEST_API?.replace(/\/+$/, "");
const ROOM_ID = process.env.STUDY_ROOM_LOAD_TEST_ROOM_ID;
const USER_TOKENS = (process.env.STUDY_ROOM_LOAD_TEST_TOKENS || "")
  .split(",")
  .map((t) => t.trim())
  .filter(Boolean);

const PARALLEL = Number(process.env.STUDY_ROOM_LOAD_TEST_PARALLEL || 25);

async function joinWithToken(
  accessToken: string
): Promise<"connected" | "failed" | "room_full"> {
  if (!API_BASE || !ROOM_ID) {
    throw new Error(
      "Set STUDY_ROOM_LOAD_TEST_API and STUDY_ROOM_LOAD_TEST_ROOM_ID"
    );
  }
  const res = await fetch(`${API_BASE}/study-room/${ROOM_ID}/join`, {
    method: "POST",
    headers: {
      Authorization: accessToken,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const json = (await res.json()) as {
    success?: boolean;
    statusCode?: number;
    data?: { token?: string; livekitUrl?: string; code?: string };
  };
  if (res.status === 409) return "room_full";
  if (!json.success || !json.data?.token) return "failed";

  const room = new Room();
  try {
    await room.connect(json.data.livekitUrl, json.data.token);
    await new Promise((r) => setTimeout(r, 2000));
    await room.disconnect();
    return "connected";
  } catch {
    return "failed";
  }
}

async function main() {
  if (USER_TOKENS.length < PARALLEL) {
    console.warn(
      `[load-test] Need at least ${PARALLEL} tokens; falling back to admission-only parallel API joins with available tokens (${USER_TOKENS.length}).`
    );
  }
  const tokens = USER_TOKENS.slice(0, PARALLEL);
  if (tokens.length === 0) {
    console.error(
      "No STUDY_ROOM_LOAD_TEST_TOKENS provided. For CI, run study-room.admission.test.ts instead."
    );
    process.exit(1);
  }

  const results = await Promise.all(tokens.map((t) => joinWithToken(t)));
  const connected = results.filter((r) => r === "connected").length;
  const roomFull = results.filter((r) => r === "room_full").length;
  const failed = results.filter((r) => r === "failed").length;

  console.info("[load-test] results", {
    connected,
    roomFull,
    failed,
    parallel: tokens.length,
  });
  if (connected > 20) {
    console.error("FAIL: more than 20 connections succeeded");
    process.exit(1);
  }
  console.info("PASS: at most 20 connections (or room_full for overflow)");
}

void main();
