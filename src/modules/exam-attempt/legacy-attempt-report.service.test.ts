import { describe, expect, it, vi } from "vitest";
import { ExamAttemptModel } from "./exam-attempt.model";
import { reportLegacyAttempts } from "./legacy-attempt-report.service";

describe("reportLegacyAttempts", () => {
  it("reports legacy attempts without changing documents", async () => {
    const aggregate = vi
      .spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValue([
        {
          summary: [
            {
              count: 2,
              earliestDate: new Date("2024-01-01"),
              latestDate: new Date("2024-02-01"),
            },
          ],
          bySource: [
            { _id: "web", count: 1 },
            { _id: "app", count: 1 },
          ],
          samples: [
            {
              _id: "attempt-1",
              studentPhone: "01700000000",
              examNumber: 12,
              dateTaken: new Date("2024-02-01"),
              submissionSource: "app",
            },
          ],
        },
      ] as never);

    const report = await reportLegacyAttempts({ sampleSize: 1 });

    expect(report.totalLegacyAttempts).toBe(2);
    expect(report.bySubmissionSource).toEqual([
      { source: "web", count: 1 },
      { source: "app", count: 1 },
    ]);
    expect(report.samples[0].id).toBe("attempt-1");
    expect(aggregate).toHaveBeenCalledTimes(1);
    const pipeline = aggregate.mock.calls[0][0] as any[];
    expect(pipeline[0]).toEqual({
      $match: {
        $or: [
          { attemptAnswers: { $exists: false } },
          { attemptAnswers: { $size: 0 } },
        ],
      },
    });
  });

  it("caps requested samples to protect the report query", async () => {
    const aggregate = vi
      .spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValue([{ summary: [], bySource: [], samples: [] }] as never);

    await reportLegacyAttempts({ sampleSize: 500 });

    const pipeline = aggregate.mock.calls[0][0] as any[];
    expect(pipeline[1].$facet.samples).toContainEqual({ $limit: 100 });
  });
});
