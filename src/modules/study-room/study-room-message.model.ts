import { Schema, model } from "mongoose";
import { IStudyRoomMessage } from "./study-room.interface";

const studyRoomMessageSchema = new Schema<IStudyRoomMessage>(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "StudyRoom", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    senderName: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

studyRoomMessageSchema.index({ roomId: 1, createdAt: -1 });

export const StudyRoomMessageModel = model<IStudyRoomMessage>(
  "StudyRoomMessage",
  studyRoomMessageSchema
);
