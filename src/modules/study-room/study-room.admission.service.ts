import { getRedisClient } from "@/config/redis";
import { envConfig } from "@/config/index";

const RESERVE_LUA = `
local connectedKey = KEYS[1]
local reservedKey = KEYS[2]
local userId = ARGV[1]
local maxP = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local expireAt = tonumber(ARGV[4])

if redis.call('SISMEMBER', connectedKey, userId) == 1 then
  return {1, 'connected'}
end

redis.call('ZREMRANGEBYSCORE', reservedKey, '-inf', now)
local existing = redis.call('ZSCORE', reservedKey, userId)
if existing and tonumber(existing) > now then
  redis.call('ZADD', reservedKey, expireAt, userId)
  return {1, 'reserved_refresh'}
end

local connected = redis.call('SCARD', connectedKey)
local reserved = redis.call('ZCARD', reservedKey)
if connected + reserved >= maxP then
  return {0, 'full'}
end

redis.call('ZADD', reservedKey, expireAt, userId)
return {1, 'reserved'}
`;

function connectedKey(roomId: string) {
  return `sr:${roomId}:connected`;
}

function reservedKey(roomId: string) {
  return `sr:${roomId}:reserved`;
}

export class StudyRoomAdmissionService {
  private ensureRedis() {
    try {
      return getRedisClient();
    } catch {
      return null;
    }
  }

  async reserveSeat(
    roomId: string,
    userId: string,
    maxParticipants: number
  ): Promise<
    "reserved" | "reserved_refresh" | "connected" | "full" | "redis_unavailable"
  > {
    const redis = this.ensureRedis();
    if (!redis) return "redis_unavailable";

    const now = Math.floor(Date.now() / 1000);
    const expireAt = now + envConfig.studyRoom.admission_ttl_sec;

    const result = (await redis.eval(
      RESERVE_LUA,
      2,
      connectedKey(roomId),
      reservedKey(roomId),
      userId,
      String(maxParticipants),
      String(now),
      String(expireAt)
    )) as [number, string];

    if (result[0] === 0) return "full";
    return result[1] as "reserved" | "reserved_refresh" | "connected";
  }

  async releaseReservation(roomId: string, userId: string) {
    const redis = this.ensureRedis();
    if (!redis) return;
    await redis.zrem(reservedKey(roomId), userId);
  }

  async markConnected(roomId: string, userId: string) {
    const redis = this.ensureRedis();
    if (!redis) return;
    await redis
      .multi()
      .sadd(connectedKey(roomId), userId)
      .zrem(reservedKey(roomId), userId)
      .exec();
  }

  async markDisconnected(roomId: string, userId: string) {
    const redis = this.ensureRedis();
    if (!redis) return;
    await redis
      .multi()
      .srem(connectedKey(roomId), userId)
      .zrem(reservedKey(roomId), userId)
      .exec();
  }

  async getOccupancy(roomId: string): Promise<number> {
    const redis = this.ensureRedis();
    if (!redis) {
      return 0;
    }
    const now = Math.floor(Date.now() / 1000);
    await redis.zremrangebyscore(reservedKey(roomId), "-inf", now);
    const [connected, reserved] = await Promise.all([
      redis.scard(connectedKey(roomId)),
      redis.zcard(reservedKey(roomId)),
    ]);
    return connected + reserved;
  }

  async clearRoom(roomId: string) {
    const redis = this.ensureRedis();
    if (!redis) return;
    await redis.del(connectedKey(roomId), reservedKey(roomId));
  }
}

export const studyRoomAdmissionService = new StudyRoomAdmissionService();
