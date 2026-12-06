import { Types } from "mongoose";

export enum StudyRoomStatus {
  SCHEDULED = "scheduled",
  ACTIVE = "active",
  CLOSED = "closed",
  CANCELLED = "cancelled",
}

export enum StudyRoomSessionState {
  RESERVED = "reserved",
  CONNECTED = "connected",
  LEFT = "left",
  REMOVED = "removed",
}

export type IStudyRoom = {
  title: string;
  description?: string;
  topic?: string;
  guidelines?: string;
  createdBy: Types.ObjectId;
  status: StudyRoomStatus;
  maxParticipants: number;
  scheduledStartAt?: Date;
  scheduledEndAt?: Date;
  scheduleType?: "date_range_24h" | "daily_time";
  scheduleStartDate?: string;
  scheduleEndDate?: string;
  dailyStartTime?: string;
  dailyEndTime?: string;
  actualStartedAt?: Date;
  actualEndedAt?: Date;
  livekitRoomName: string;
  manualStatusOverride?: boolean;
  isDeleted?: boolean;
};

export type IStudyRoomSession = {
  roomId: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  livekitIdentity: string;
  state: StudyRoomSessionState;
  reservedAt?: Date;
  connectedAt?: Date;
  leftAt?: Date;
  reservationExpiresAt?: Date;
};

export type IStudyRoomMessage = {
  roomId: Types.ObjectId;
  userId: Types.ObjectId;
  senderName: string;
  body: string;
};
