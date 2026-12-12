import { describe, expect, it } from "vitest";
import { ExamAttemptModel } from "./exam-attempt.model";

describe("exam attempt persistence compatibility", () => {
  it("accepts legacy attempts without answer ledger and defaults new fields", () => {
    const legacy = new ExamAttemptModel({
      student_name: "Legacy Student",
      student_phone: "01700000000",
      exam_number: 1,
      attempt_number: 1,
      is_official: false,
      total_score: 100,
      score: 50,
      totalQuestions: 10,
      correctAnswers: 5,
      wrongAnswers: 5,
      unanswered: 0,
      is_cheated: false,
      is_on_time: true,
      dateTaken: new Date(),
    });

    expect(legacy.validateSync()).toBeUndefined();
    expect(legacy.attemptAnswers).toEqual([]);
    expect(legacy.submissionSource).toBe("web");
  });

  it("persists null submittedAnswer for unanswered questions", () => {
    const attempt = new ExamAttemptModel({
      student_name: "Student",
      student_phone: "01700000000",
      exam_number: 2,
      attempt_number: 1,
      is_official: false,
      total_score: 1,
      score: 0,
      totalQuestions: 1,
      correctAnswers: 0,
      wrongAnswers: 0,
      unanswered: 1,
      is_cheated: false,
      is_on_time: true,
      dateTaken: new Date(),
      attemptAnswers: [
        {
          questionId: 1,
          subject: "বাংলা",
          submittedAnswer: null,
          status: "unanswered",
          marks: 1,
          earnedMarks: 0,
        },
      ],
    });

    expect(attempt.validateSync()).toBeUndefined();
    expect(attempt.attemptAnswers[0].submittedAnswer).toBeNull();
  });

  it("preserves app source, version, and question snapshot metadata", () => {
    const attempt = new ExamAttemptModel({
      student_name: "App Student",
      student_phone: "01700000001",
      exam_number: 3,
      attempt_number: 1,
      is_official: false,
      total_score: 1,
      score: 1,
      totalQuestions: 1,
      correctAnswers: 1,
      wrongAnswers: 0,
      unanswered: 0,
      is_cheated: false,
      is_on_time: true,
      dateTaken: new Date(),
      submissionSource: "app",
      appVersion: "3.2.1",
      attemptAnswers: [
        {
          questionId: 7,
          questionSnapshotId: "snapshot-7",
          subject: "English",
          topicId: "topic-7",
          topicName: "Grammar",
          submittedAnswer: "A",
          status: "correct",
          marks: 1,
          earnedMarks: 1,
        },
      ],
    });

    expect(attempt.validateSync()).toBeUndefined();
    expect(attempt.submissionSource).toBe("app");
    expect(attempt.appVersion).toBe("3.2.1");
    expect(attempt.attemptAnswers[0]).toMatchObject({
      questionSnapshotId: "snapshot-7",
      topicName: "Grammar",
      submittedAnswer: "A",
    });
  });
});
