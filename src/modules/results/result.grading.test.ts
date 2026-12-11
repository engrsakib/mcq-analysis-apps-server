import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionModel } from "@/modules/questions/questuon.model";
import { QuestionStudyTopicModel } from "@/modules/question-study-topic/question-study-topic.model";
import { resultService } from "./result.service";
import { ExamModel } from "@/modules/exam/exam.model";
import { ResultModel } from "./result.model";
import { ExamAttemptModel } from "@/modules/exam-attempt/exam-attempt.model";
import { UserModel } from "@/modules/user/user.model";

const query = (value: unknown) => ({
  select: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(value),
});

describe("result grading contract", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("grades correct, wrong, unanswered, and preserves subject/topic snapshots", async () => {
    vi.spyOn(QuestionModel, "find").mockReturnValue(
      query([
        {
          _id: "question-1",
          questionId: 1,
          category_id: "topic-1",
          marks: 1,
          answer: { correctAnswer: "1", options: ["ঢাকা", "চট্টগ্রাম"] },
        },
        {
          _id: "question-2",
          questionId: 2,
          category_id: "topic-1",
          marks: 1,
          answer: { correctAnswer: "2", options: ["A", "B"] },
        },
        {
          _id: "question-3",
          questionId: 3,
          category_id: "topic-2",
          marks: 2,
          answer: { correctAnswer: "1", options: ["X", "Y"] },
        },
      ]) as never
    );
    vi.spyOn(QuestionStudyTopicModel, "find").mockReturnValue(
      query([
        { _id: "topic-1", name: "বাংলা ব্যাকরণ" },
        { _id: "topic-2", name: "সাহিত্য" },
      ]) as never
    );

    const graded = await (resultService as any).gradeSubmission(
      {
        questions: [1, 2, 3],
        subject: "বাংলা",
        negative_mark: 0.25,
        total_marks: 4,
      },
      [
        { questionId: 1, selectedOption: 0 },
        { questionId: 2, selectedOption: "A" },
      ]
    );

    expect(graded.correctAnswers).toBe(1);
    expect(graded.wrongAnswers).toBe(1);
    expect(graded.unanswered).toBe(1);
    expect(graded.score).toBe(0.75);
    expect(graded.attemptAnswers).toMatchObject([
      {
        questionId: 1,
        submittedAnswer: 0,
        status: "correct",
        subject: "বাংলা",
        topicName: "বাংলা ব্যাকরণ",
      },
      {
        questionId: 2,
        submittedAnswer: "A",
        status: "wrong",
        topicName: "বাংলা ব্যাকরণ",
        earnedMarks: -0.25,
      },
      {
        questionId: 3,
        submittedAnswer: null,
        status: "unanswered",
        topicName: "সাহিত্য",
        earnedMarks: 0,
      },
    ]);
  });

  it("accepts Flutter text answers and treats blank text as unanswered", async () => {
    vi.spyOn(QuestionModel, "find").mockReturnValue(
      query([
        {
          _id: "question-1",
          questionId: 1,
          marks: 1,
          answer: { correctAnswer: "1", options: ["Answer"] },
        },
        {
          _id: "question-2",
          questionId: 2,
          marks: 1,
          answer: { correctAnswer: "1", options: ["Answer"] },
        },
      ]) as never
    );
    vi.spyOn(QuestionStudyTopicModel, "find").mockReturnValue(
      query([]) as never
    );

    const graded = await (resultService as any).gradeSubmission(
      {
        questions: [1, 2],
        subject: "English",
        negative_mark: 0,
        total_marks: 2,
      },
      [
        { questionId: 1, submittedAnswer: " Answer " },
        { questionId: 2, submittedAnswer: "   " },
      ]
    );

    expect(graded.correctAnswers).toBe(1);
    expect(graded.unanswered).toBe(1);
    expect(graded.attemptAnswers[0].submittedAnswer).toBe(" Answer ");
    expect(graded.attemptAnswers[1]).toMatchObject({
      submittedAnswer: null,
      status: "unanswered",
    });
  });

  it("updates the existing attempt when the same session is submitted twice", async () => {
    const sessionStartedAt = new Date("2026-01-01T00:00:00.000Z");
    const duplicate = {
      _id: "attempt-1",
      is_cheated: false,
      proctoringEvents: [],
      sessionStartedAt,
      score: 0,
      total_score: 1,
      totalQuestions: 1,
      correctAnswers: 0,
      wrongAnswers: 0,
      unanswered: 1,
      is_on_time: true,
      dateTaken: sessionStartedAt,
      writtenExam: [],
    };
    const lean = (value: unknown) => ({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(value),
    });
    vi.spyOn(ExamModel, "findOne").mockReturnValue(
      lean({
        exam_number: 7,
        exam_name: "Practice",
        subject: "বাংলা",
        exam_date_time: sessionStartedAt,
        duration_minutes: 60,
        total_marks: 1,
        negative_mark: 0,
        is_published: true,
        is_started: true,
        is_completed: false,
        is_practice_mode: true,
        questions: [1],
      }) as never
    );
    vi.spyOn(ResultModel, "findOne").mockReturnValue(lean(null) as never);
    vi.spyOn(UserModel, "findById").mockReturnValue(
      lean({
        name: "Student",
        phone_number: "017",
        status: "active",
        is_Deleted: false,
      }) as never
    );
    vi.spyOn(ExamAttemptModel, "countDocuments").mockResolvedValue(1 as never);
    vi.spyOn(ExamAttemptModel, "findOne").mockReturnValue(
      lean(duplicate) as never
    );
    vi.spyOn(ExamAttemptModel, "findById").mockReturnValue(
      lean({
        ...duplicate,
        score: 1,
        correctAnswers: 1,
        unanswered: 0,
      }) as never
    );
    const update = vi
      .spyOn(ExamAttemptModel, "updateOne")
      .mockResolvedValue({ acknowledged: true } as never);
    vi.spyOn(resultService as any, "gradeSubmission").mockResolvedValue({
      correctAnswers: 1,
      wrongAnswers: 0,
      unanswered: 0,
      score: 1,
      attemptAnswers: [],
    });

    const response = await resultService.createResult(
      {
        exam_number: 7,
        total_score: 1,
        score: 0,
        totalQuestions: 1,
        correctAnswers: 0,
        wrongAnswers: 0,
        unanswered: 1,
        sessionStartedAt: sessionStartedAt.toISOString(),
        answers: [{ questionId: 1, selectedOption: 0 }],
      },
      { id: "u1", name: "Student", phone_number: "017" } as never
    );

    expect(response).toMatchObject({ _id: "attempt-1", score: 1 });
    expect(update).toHaveBeenCalledWith(
      { _id: "attempt-1" },
      expect.objectContaining({ $set: expect.objectContaining({ score: 1 }) })
    );
  });
});
