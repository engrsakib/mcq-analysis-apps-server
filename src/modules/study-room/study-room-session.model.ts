import { Schema, model } from "mongoose";
import {
  IStudyRoomSession,
  StudyRoomSessionState,
} from "./study-room.interface";

const studyRoomSessionSchema = new Schema<IStudyRoomSession>(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "StudyRoom", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true },
    livekitIdentity: { type: String, required: true },
    state: {
      type: String,
      enum: Object.values(StudyRoomSessionState),
      required: true,
    },
    reservedAt: { type: Date },
    connectedAt: { type: Date },
    leftAt: { type: Date },
    reservationExpiresAt: { type: Date },
  },
  { timestamps: true }
);

studyRoomSessionSchema.index({ roomId: 1, userId: 1 }, { unique: true });
studyRoomSessionSchema.index({ roomId: 1, state: 1 });

export const StudyRoomSessionModel = model<IStudyRoomSession>(
  "StudyRoomSession",
  studyRoomSessionSchema
);
