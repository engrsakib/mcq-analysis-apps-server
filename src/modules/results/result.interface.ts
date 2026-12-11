export interface IwrittenExam {
  question: string;
  answer: string;
  _id?: string;
}

export interface IResult extends Document {
  student_name: string;
  student_phone: string;
  exam_number?: number;
  total_score: number;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  unanswered: number;
  is_cheated: boolean;
  is_written_mark_updated?: boolean;
  is_on_time: boolean;
  dateTaken: Date;
  writtenExam: IwrittenExam[];
  submissionSource?: "web" | "app";
}

export interface IProctoringEventInput {
  type: string;
  at: string;
  endedAt?: string;
}

export type SubmissionSource = "web" | "app";

export interface IAttemptAnswer {
  questionId: number;
  questionSnapshotId?: string;
  subject: string;
  topicId?: string;
  topicName?: string;
  submittedAnswer: number | string | null;
  status: "correct" | "wrong" | "unanswered";
  marks: number;
  earnedMarks: number;
}

export interface ICreateResultInput {
  exam_number: number;
  total_score: number;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  unanswered: number;
  is_cheated?: boolean;
  is_on_time?: boolean;
  writtenExam?: IwrittenExam[];
  clientSubmittedAt?: string;
  sessionStartedAt?: string;
  proctoringEvents?: IProctoringEventInput[];
  submittedOffline?: boolean;
  answers?: Array<{
    questionId: number;
    selectedOption?: number | string | null;
    submittedAnswer?: number | string | null;
  }>;
  source?: SubmissionSource;
  appVersion?: string;
}

export interface IRecordProctoringEventInput {
  exam_number: number;
  eventType: string;
  occurredAt: string;
  endedAt?: string;
}

export type UpdateMarkAction = "increase_marks" | "decrease_marks";

export interface IUpdateMarkPayload {
  exam_number: number;
  student_phone?: string;
  amount: number;
  action: UpdateMarkAction;
}

export interface IRankedLeaderboardRow {
  rank: string | number | null;
  student_name: string;
  student_phone: string;
  exam_number: number;
  score: number;
  is_cheated?: boolean;
  is_on_time?: boolean;
}

export type MeritExportPhoneMode = "half" | "full";

export interface IMeritExportRow {
  rank: number;
  student_name: string;
  student_phone?: string;
  score: number;
}

export interface IMeritExportResult {
  exam_name: string;
  exam_date_time: string;
  exam_number: number;
  totalRanked: number;
  rows: IMeritExportRow[];
}
