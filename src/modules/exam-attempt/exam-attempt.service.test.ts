import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExamAttemptModel } from "./exam-attempt.model";
import { ExamModel } from "../exam/exam.model";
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
});
