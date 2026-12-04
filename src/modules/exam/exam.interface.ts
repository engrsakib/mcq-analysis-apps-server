import { Types } from "mongoose";
import { ExamSubject } from "./exam.constants";

export const NegativeMark = [0, 0.25, 0.5, 1] as const;
export type NegativeMark = (typeof NegativeMark)[number];
export interface IExam {
  exam_number?: number;
  exam_name: string;
  exam_type_id?: Types.ObjectId | null;
  exam_for?: string;
  subject?: ExamSubject;
  exam_date_time: Date;
  duration_minutes: number;
  total_marks: number;
  is_started: boolean;
  is_completed: boolean;
  is_published: boolean;
  results_published?: boolean;
  manual_status_override?: boolean;
  is_practice_mode?: boolean;
  completed_at?: Date | null;
  rank_notifications_sent?: boolean;
  negative_mark: NegativeMark;
  questions: Types.ObjectId[];
}
