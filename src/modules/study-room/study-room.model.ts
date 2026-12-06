import { Schema, model } from "mongoose";
import { envConfig } from "@/config/index";
import { IStudyRoom, StudyRoomStatus } from "./study-room.interface";

const maxCap = envConfig.studyRoom.max_capacity;

const studyRoomSchema = new Schema<IStudyRoom>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    topic: { type: String, default: "" },
    guidelines: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    status: {
      type: String,
      enum: Object.values(StudyRoomStatus),
      default: StudyRoomStatus.SCHEDULED,
      index: true,
    },
    maxParticipants: {
      type: Number,
      required: true,
      min: 1,
      max: maxCap,
      default: envConfig.studyRoom.default_capacity,
    },
    scheduledStartAt: { type: Date, index: true },
    scheduledEndAt: { type: Date, index: true },
    scheduleType: { type: String, enum: ["date_range_24h", "daily_time"] },
    scheduleStartDate: { type: String },
    scheduleEndDate: { type: String },
    dailyStartTime: { type: String },
    dailyEndTime: { type: String },
    actualStartedAt: { type: Date },
    actualEndedAt: { type: Date },
    livekitRoomName: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    manualStatusOverride: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

studyRoomSchema.index({ status: 1, scheduledStartAt: 1 });
studyRoomSchema.index({ createdAt: -1 });

export const StudyRoomModel = model<IStudyRoom>("StudyRoom", studyRoomSchema);
