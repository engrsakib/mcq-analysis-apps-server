import { ExamAttemptModel } from "./exam-attempt.model";

export type LegacyAttemptReport = {
  totalLegacyAttempts: number;
  earliestDate: Date | null;
  latestDate: Date | null;
  bySubmissionSource: Array<{ source: string; count: number }>;
  samples: Array<{
    id: string;
    studentPhone: string;
    examNumber: number;
    dateTaken: Date;
    submissionSource: string;
  }>;
};

/**
 * Reports attempts created before the answer ledger was introduced.
 * This is intentionally read-only: it never backfills, deletes, or rewrites
 * historical scores or answers.
 */
export async function reportLegacyAttempts(options?: {
  sampleSize?: number;
}): Promise<LegacyAttemptReport> {
  const sampleSize = Math.min(Math.max(options?.sampleSize ?? 20, 0), 100);
  const result = await ExamAttemptModel.aggregate([
    {
      $match: {
        $or: [
          { attemptAnswers: { $exists: false } },
          { attemptAnswers: { $size: 0 } },
        ],
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              earliestDate: { $min: "$dateTaken" },
              latestDate: { $max: "$dateTaken" },
            },
          },
        ],
        bySource: [
          {
            $group: {
              _id: { $ifNull: ["$submissionSource", "unknown"] },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
        ],
        samples: [
          { $sort: { dateTaken: -1 } },
          { $limit: sampleSize },
          {
            $project: {
              _id: 1,
              studentPhone: "$student_phone",
              examNumber: "$exam_number",
              dateTaken: 1,
              submissionSource: { $ifNull: ["$submissionSource", "unknown"] },
            },
          },
        ],
      },
    },
  ]);

  const facet = result[0] ?? {};
  const summary = facet.summary?.[0];
  return {
    totalLegacyAttempts: summary?.count ?? 0,
    earliestDate: summary?.earliestDate ?? null,
    latestDate: summary?.latestDate ?? null,
    bySubmissionSource: (facet.bySource ?? []).map((row: any) => ({
      source: String(row._id),
      count: row.count,
    })),
    samples: (facet.samples ?? []).map((row: any) => ({
      id: String(row._id),
      studentPhone: row.studentPhone,
      examNumber: row.examNumber,
      dateTaken: row.dateTaken,
      submissionSource: row.submissionSource,
    })),
  };
}
