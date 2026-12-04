import { model, Schema } from "mongoose";
import { IExam, NegativeMark } from "./exam.interface";
import { DEFAULT_EXAM_SUBJECT, EXAM_SUBJECTS } from "./exam.constants";

const examSchema = new Schema<IExam>({
  exam_number: { type: Number, required: false },
  exam_name: { type: String, required: true },
  exam_type_id: {
    type: Schema.Types.ObjectId,
    ref: "ExamType",
    default: null,
    index: true,
  },
  exam_for: {
    type: String,
    trim: true,
    maxlength: 120,
    default: "",
    index: true,
  },
  subject: {
    type: String,
    enum: [...EXAM_SUBJECTS],
    required: true,
    default: DEFAULT_EXAM_SUBJECT,
  },
  exam_date_time: { type: Date, required: true },
  duration_minutes: { type: Number, required: true },
  total_marks: { type: Number, required: true },
  is_started: { type: Boolean, required: true, default: false },
  is_completed: { type: Boolean, required: true, default: false },
  questions: [{ type: Schema.Types.ObjectId, ref: "Question", required: true }],
  is_published: { type: Boolean, required: true, default: false },
  manual_status_override: { type: Boolean, required: true, default: false },
  results_published: { type: Boolean, required: true, default: false },
  is_practice_mode: { type: Boolean, required: true, default: false },
  completed_at: { type: Date, required: false, default: null },
  rank_notifications_sent: { type: Boolean, required: true, default: false },
  negative_mark: {
    type: Number,
    enum: Object.values(NegativeMark),
    required: true,
    default: NegativeMark[0],
  },
});

examSchema.index({ is_published: 1, exam_name: 1 });
examSchema.index({ is_published: 1, is_started: 1, exam_date_time: 1 });
examSchema.index({ is_started: 1, is_completed: 1 });
examSchema.index({ subject: 1, is_published: 1 });
examSchema.index({ exam_number: 1 }, { unique: true, sparse: true });

export const ExamModel = model<IExam>("Exam", examSchema);
