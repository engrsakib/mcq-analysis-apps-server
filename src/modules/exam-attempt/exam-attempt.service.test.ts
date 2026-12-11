import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExamAttemptModel } from "./exam-attempt.model";
import { examAttemptService } from "./exam-attempt.service";

describe("exam attempt analytics", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("aggregates topic performance and counts unanswered as effective wrong", async () => {
    vi.spyOn(ExamAttemptModel, "aggregate").mockResolvedValue([
      {
        _id: { subject: "বাংলা", topicId: "t1", topicName: "ব্যাকরণ" },
        total: 4,
        correct: 2,
        wrong: 1,
        unanswered: 1,
        marks: 1.75,
      },
    ] as never);
    vi.spyOn(ExamAttemptModel, "find").mockReturnValue({
      select: () => ({
        sort: () => ({ limit: () => ({ lean: async () => [] }) }),
      }),
    } as never);

    await expect(
      examAttemptService.getPerformance("017", new Date(0), new Date())
    ).resolves.toEqual({
      summary: {
        total: 4,
        correct: 2,
        wrong: 1,
        unanswered: 1,
        marks: 1.75,
        effectiveWrong: 2,
        accuracy: 50,
      },
      subjects: [
        {
          subject: "বাংলা",
          total: 4,
          correct: 2,
          wrong: 1,
          unanswered: 1,
          marks: 1.75,
          effectiveWrong: 2,
          accuracy: 50,
          topics: [
            {
              topicId: "t1",
              topicName: "ব্যাকরণ",
              total: 4,
              correct: 2,
              wrong: 1,
              unanswered: 1,
              effectiveWrong: 2,
              accuracy: 50,
              marks: 1.75,
            },
          ],
        },
      ],
      attempts: [],
    });
  });

  it("returns source summary grouped by web and app without touching leaderboard results", async () => {
    const aggregate = vi
      .spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValue([
        { source: "web", submissions: 2, students: 2 },
        { source: "app", submissions: 1, students: 1 },
      ] as never);

    await expect(examAttemptService.getSourceSummary(42)).resolves.toEqual([
      { source: "web", submissions: 2, students: 2 },
      { source: "app", submissions: 1, students: 1 },
    ]);
    expect(aggregate).toHaveBeenCalledWith(
      expect.arrayContaining([{ $match: { exam_number: 42 } }])
    );
  });
});
