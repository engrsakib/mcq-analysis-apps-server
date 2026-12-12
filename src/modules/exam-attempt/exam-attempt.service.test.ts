import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExamAttemptModel } from "./exam-attempt.model";
import { ExamModel } from "../exam/exam.model";
import { ResultModel } from "../results/result.model";
import { examAttemptService } from "./exam-attempt.service";

describe("exam attempt analytics", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("aggregates topic performance and counts unanswered as effective wrong", async () => {
    vi.spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValueOnce([
        {
          _id: { subject: "বাংলা", topicId: "t1", topicName: "ব্যাকরণ" },
          total: 4,
          correct: 2,
          wrong: 1,
          unanswered: 1,
          marks: 1.75,
        },
      ] as never)
      .mockResolvedValueOnce([] as never);
    vi.spyOn(ExamAttemptModel, "find").mockReturnValue({
      select: () => ({
        sort: () => ({ limit: () => ({ lean: async () => [] }) }),
      }),
    } as never);
    vi.spyOn(ExamModel, "find").mockReturnValue({
      select: () => ({ lean: async () => [] }),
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

  it("enriches attempts with exam metadata and subject marks", async () => {
    vi.spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([
        {
          _id: { attemptId: "attempt-1", subject: "বাংলা" },
          total: 2,
          correct: 1,
          wrong: 0,
          unanswered: 1,
          totalMarks: 2,
          earnedMarks: 1,
        },
      ] as never);
    vi.spyOn(ExamAttemptModel, "find").mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: "attempt-1",
                exam_number: 7,
                score: 1,
              },
            ],
          }),
        }),
      }),
    } as never);
    vi.spyOn(ExamModel, "find").mockReturnValue({
      select: () => ({
        lean: async () => [
          {
            exam_number: 7,
            exam_name: "বাংলা মডেল টেস্ট",
            exam_date_time: new Date("2026-01-02"),
            subject: "বাংলা",
          },
        ],
      }),
    } as never);

    const result = await examAttemptService.getPerformance(
      "017",
      new Date(0),
      new Date()
    );

    expect(result.attempts).toEqual([
      expect.objectContaining({
        _id: "attempt-1",
        exam_name: "বাংলা মডেল টেস্ট",
        exam_subject: "বাংলা",
        subjectMarks: [
          expect.objectContaining({
            subject: "বাংলা",
            total: 2,
            earnedMarks: 1,
            effectiveWrong: 1,
          }),
        ],
      }),
    ]);
  });

  it("builds weekly activity and defensible period comparison", async () => {
    (vi.spyOn(ExamAttemptModel, "aggregate") as any).mockImplementation(
      async (pipeline: any[]) => {
        if (JSON.stringify(pipeline).includes('"week"')) {
          return [
            {
              _id: 0,
              attempts: 2,
              averageScore: 7,
              averageAccuracy: 0.7,
              marks: 14,
            },
          ] as never;
        }
        if (JSON.stringify(pipeline).includes('"day"')) {
          return [
            {
              _id: "2026-01-01",
              avgScore: 7,
              attempts: 2,
              avgCorrectRate: 0.7,
              avgTotalScore: 10,
            },
          ] as never;
        }
        return [
          { avgScore: 7, avgTotalScore: 10, attempts: 2, avgCorrectRate: 0.7 },
        ] as never;
      }
    );
    vi.spyOn(examAttemptService, "getPerformance").mockResolvedValue({
      summary: {},
      subjects: [{ subject: "বাংলা" }],
      attempts: [{ exam_number: 7, subjectMarks: [] }],
    } as never);
    vi.spyOn(ResultModel, "find").mockReturnValue({
      select: () => ({ lean: async () => [] }),
    } as never);
    vi.spyOn(ExamAttemptModel, "find").mockReturnValue({
      select: () => ({ lean: async () => [] }),
    } as never);

    const result = await examAttemptService.getPersonalGrowth(
      "017",
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-30T23:59:59.999Z")
    );

    expect(result.weeklyActivity).toEqual([
      expect.objectContaining({
        week: 1,
        attempts: 2,
        accuracy: 70,
        marks: 14,
      }),
    ]);
    expect(result.comparison).toEqual(
      expect.objectContaining({ attemptsChange: 0, accuracyChange: 0 })
    );
    expect(result.subjectEvaluation).toEqual([{ subject: "বাংলা" }]);
    expect(result.examPerformance).toEqual([
      { exam_number: 7, subjectMarks: [] },
    ]);
    expect(result.rank).toBeNull();
    expect(result.rankTrend).toEqual({
      currentRank: null,
      previousRank: null,
      delta: null,
      direction: "unknown",
      history: [],
    });
    expect(result.trend).toEqual(
      expect.objectContaining({ direction: "flat", isDefensible: true })
    );
  });

  it("returns the performance overview contract with filters and chart points", async () => {
    vi.spyOn(examAttemptService, "getPerformance").mockResolvedValue({
      summary: { total: 2, correct: 1, wrong: 0, unanswered: 1 },
      subjects: [
        {
          subject: "English",
          topics: [{ topicName: "Grammar", total: 2 }],
        },
      ],
      attempts: [
        {
          _id: "attempt-1",
          exam_number: 9,
          dateTaken: new Date("2026-01-02T00:00:00.000Z"),
          score: 1,
          total_score: 2,
          totalQuestions: 2,
          correctAnswers: 1,
          subjectMarks: [],
        },
      ],
    } as never);
    vi.spyOn(examAttemptService as any, "getExamOptions").mockResolvedValue([
      { examNumber: 9, title: "English Model Test" },
    ]);

    await expect(
      examAttemptService.getPerformanceOverview(
        "017",
        new Date("2026-01-01T00:00:00.000Z"),
        new Date("2026-01-30T23:59:59.999Z"),
        9
      )
    ).resolves.toMatchObject({
      filters: { examNumber: 9 },
      examOptions: [{ examNumber: 9 }],
      subjects: [{ subject: "English" }],
      topics: [{ topicName: "Grammar", subject: "English" }],
      chartPoints: [
        {
          attemptId: "attempt-1",
          examNumber: 9,
          score: 1,
          totalScore: 2,
          accuracy: 50,
        },
      ],
    });
  });

  it("marks attempts without an answer ledger as legacy without changing scores", async () => {
    vi.spyOn(ExamAttemptModel, "aggregate")
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([] as never);
    vi.spyOn(ExamAttemptModel, "find").mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: "legacy-1",
                exam_number: 9,
                score: 7,
                attemptAnswers: [],
              },
            ],
          }),
        }),
      }),
    } as never);
    vi.spyOn(ExamModel, "find").mockReturnValue({
      select: () => ({ lean: async () => [] }),
    } as never);

    const result = await examAttemptService.getPerformance(
      "017",
      new Date(0),
      new Date()
    );

    expect(result.attempts[0]).toMatchObject({
      score: 7,
      answerDetailsAvailable: false,
      dataAvailability: "legacy",
    });
  });
});
