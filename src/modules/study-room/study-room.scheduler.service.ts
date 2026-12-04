import cron from "node-cron";
import mongoose from "mongoose";
import { getRedisClient } from "@/config/redis";
import { StudyRoomModel } from "./study-room.model";
import { StudyRoomStatus } from "./study-room.interface";
import { studyRoomService } from "./study-room.service";

const LOCK_KEY = "sr:scheduler:lock";
const LOCK_TTL_SEC = 55;

async function withSchedulerLock(fn: () => Promise<void>) {
  try {
    const redis = getRedisClient();
    const acquired = await redis.set(LOCK_KEY, "1", "EX", LOCK_TTL_SEC, "NX");
    if (acquired !== "OK") return;
    await fn();
  } catch (error) {
    console.error("[StudyRoomScheduler]", error);
  }
}

async function reconcileRooms() {
  if (mongoose.connection.readyState !== 1) return;
  const now = new Date();

  const toOpen = await StudyRoomModel.find({
    isDeleted: false,
    status: StudyRoomStatus.SCHEDULED,
    manualStatusOverride: { $ne: true },
    scheduledStartAt: { $lte: now },
  }).select("_id");

  for (const room of toOpen) {
    await studyRoomService.openRoom(String(room._id), false);
  }

  const toClose = await StudyRoomModel.find({
    isDeleted: false,
    status: StudyRoomStatus.ACTIVE,
    scheduledEndAt: { $lte: now },
  }).select("_id");

  for (const room of toClose) {
    await studyRoomService.closeRoom(String(room._id), false);
  }
}

export async function initStudyRoomScheduler() {
  await withSchedulerLock(reconcileRooms);
  cron.schedule("* * * * *", () => {
    void withSchedulerLock(reconcileRooms);
  });
  console.info("[StudyRoomScheduler] Initialized");
}
