import { model, Schema } from "mongoose";
import { IExamType } from "./exam-type.interface";

const examTypeSchema = new Schema<IExamType>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    slug: { type: String, required: true, trim: true, unique: true },
    is_active: { type: Boolean, default: true, index: true },
    sort_order: { type: Number, default: 0, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

export const ExamTypeModel = model<IExamType>("ExamType", examTypeSchema);
