import ApiError from "@/middlewares/error";
import { HttpStatusCode } from "@/lib/httpStatus";
import { getRedisClient } from "@/config/redis";

const JOIN_MAX_PER_MINUTE = 10;
const CHAT_MAX_PER_MINUTE = 30;
const WINDOW_SEC = 60;

function joinKey(roomId: string, userId: string) {
  return `sr:rl:join:${roomId}:${userId}`;
}

function chatKey(roomId: string, userId: string) {
  return `sr:rl:chat:${roomId}:${userId}`;
}

async function assertLimit(
  key: string,
  max: number,
  message: string
): Promise<void> {
  try {
    const redis = getRedisClient();
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, WINDOW_SEC);
    }
    if (count > max) {
      throw new ApiError(HttpStatusCode.TOO_MANY_REQUESTS, message);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    /* Redis optional for rate limit — allow when unavailable */
  }
}

export const studyRoomRateLimitService = {
  async assertJoinAllowed(roomId: string, userId: string) {
    await assertLimit(
      joinKey(roomId, userId),
      JOIN_MAX_PER_MINUTE,
      "Too many join attempts. Please wait a moment."
    );
  },
  async assertChatAllowed(roomId: string, userId: string) {
    await assertLimit(
      chatKey(roomId, userId),
      CHAT_MAX_PER_MINUTE,
      "You are sending messages too quickly."
    );
  },
};
