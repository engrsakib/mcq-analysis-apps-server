import { ExamAttemptModel } from "./exam-attempt.model";
import { QuestionModel } from "../questions/questuon.model";
import { ExamModel } from "../exam/exam.model";
import { ResultModel } from "../results/result.model";
import { Types } from "mongoose";

class ExamAttemptService {
  async getPerformanceLegacy(phone: string, startDate: Date, endDate: Date) {
    const rows = await ExamAttemptModel.aggregate([
      {
        $match: {
          student_phone: phone,
          dateTaken: { $gte: startDate, $lte: endDate },
          attemptAnswers: { $exists: true, $ne: [] },
        },
      },
      { $unwind: "$attemptAnswers" },
      {
        $group: {
          _id: {
            subject: "$attemptAnswers.subject",
            topicId: "$attemptAnswers.topicId",
            topicName: "$attemptAnswers.topicName",
          },
          total: { $sum: 1 },
          correct: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "correct"] }, 1, 0],
            },
          },
          wrong: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "wrong"] }, 1, 0],
            },
          },
          unanswered: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "unanswered"] }, 1, 0],
            },
          },
          marks: { $sum: "$attemptAnswers.earnedMarks" },
        },
      },
      { $sort: { "_id.subject": 1, "_id.topicName": 1 } },
    ]);
    return rows.map((row: any) => ({
      subject: row._id.subject,
      topicId: row._id.topicId ?? null,
      topicName: row._id.topicName ?? null,
      total: row.total,
      correct: row.correct,
      wrong: row.wrong,
      unanswered: row.unanswered,
      effectiveWrong: row.wrong + row.unanswered,
      accuracy: row.total
        ? Math.round((row.correct / row.total) * 10000) / 100
        : 0,
      marks: row.marks,
    }));
  }

  async getPerformance(
    phone: string,
    startDate: Date,
    endDate: Date,
    examNumber?: number
  ) {
    const rows = await this.getPerformanceRows(
      phone,
      startDate,
      endDate,
      examNumber
    );
    const subjects = new Map<
      string,
      {
        subject: string;
        total: number;
        correct: number;
        wrong: number;
        unanswered: number;
        marks: number;
        topics: any[];
      }
    >();
    for (const row of rows as any[]) {
      const subject = row._id.subject || "Unknown";
      const topic = {
        topicId: row._id.topicId ?? null,
        topicName: row._id.topicName ?? "Uncategorized",
        total: row.total,
        correct: row.correct,
        wrong: row.wrong,
        unanswered: row.unanswered,
        effectiveWrong: row.wrong + row.unanswered,
        accuracy: row.total
          ? Math.round((row.correct / row.total) * 10000) / 100
          : 0,
        marks: row.marks,
      };
      const current: {
        subject: string;
        total: number;
        correct: number;
        wrong: number;
        unanswered: number;
        marks: number;
        topics: any[];
      } = subjects.get(subject) ?? {
        subject,
        total: 0,
        correct: 0,
        wrong: 0,
        unanswered: 0,
        marks: 0,
        topics: [],
      };
      current.total += topic.total;
      current.correct += topic.correct;
      current.wrong += topic.wrong;
      current.unanswered += topic.unanswered;
      current.marks += topic.marks;
      current.topics.push(topic);
      subjects.set(subject, current);
    }
    const subjectRows = Array.from(subjects.values()).map((item) => ({
      ...item,
      effectiveWrong: item.wrong + item.unanswered,
      accuracy: item.total
        ? Math.round((item.correct / item.total) * 10000) / 100
        : 0,
      topics: item.topics.sort((a: any, b: any) => a.accuracy - b.accuracy),
    }));
    const totals = subjectRows.reduce(
      (acc, item) => ({
        total: acc.total + item.total,
        correct: acc.correct + item.correct,
        wrong: acc.wrong + item.wrong,
        unanswered: acc.unanswered + item.unanswered,
        marks: acc.marks + item.marks,
      }),
      { total: 0, correct: 0, wrong: 0, unanswered: 0, marks: 0 }
    );
    const attempts = await ExamAttemptModel.find({
      student_phone: phone,
      dateTaken: { $gte: startDate, $lte: endDate },
      ...(examNumber === undefined ? {} : { exam_number: examNumber }),
    })
      .select(
        "_id exam_number dateTaken score total_score totalQuestions correctAnswers wrongAnswers unanswered is_on_time submissionSource"
      )
      .sort({ dateTaken: -1 })
      .limit(50)
      .lean();

    const attemptIds = attempts.map((attempt: any) => attempt._id);
    const examNumbers = Array.from(
      new Set(attempts.map((attempt: any) => attempt.exam_number))
    );
    const [subjectMarks, exams] = await Promise.all([
      attemptIds.length
        ? ExamAttemptModel.aggregate([
            { $match: { _id: { $in: attemptIds } } },
            { $unwind: "$attemptAnswers" },
            {
              $group: {
                _id: {
                  attemptId: "$_id",
                  subject: "$attemptAnswers.subject",
                },
                total: { $sum: 1 },
                correct: {
                  $sum: {
                    $cond: [
                      { $eq: ["$attemptAnswers.status", "correct"] },
                      1,
                      0,
                    ],
                  },
                },
                wrong: {
                  $sum: {
                    $cond: [{ $eq: ["$attemptAnswers.status", "wrong"] }, 1, 0],
                  },
                },
                unanswered: {
                  $sum: {
                    $cond: [
                      { $eq: ["$attemptAnswers.status", "unanswered"] },
                      1,
                      0,
                    ],
                  },
                },
                totalMarks: { $sum: "$attemptAnswers.marks" },
                earnedMarks: { $sum: "$attemptAnswers.earnedMarks" },
              },
            },
          ])
        : [],
      examNumbers.length
        ? ExamModel.find({ exam_number: { $in: examNumbers } })
            .select("exam_number exam_name exam_date_time subject")
            .lean()
        : [],
    ]);
    const marksByAttempt = new Map<string, any[]>();
    for (const row of subjectMarks as any[]) {
      const key = String(row._id.attemptId);
      const total = row.total ?? 0;
      const subjectRow = {
        subject: row._id.subject || "Unknown",
        total,
        correct: row.correct ?? 0,
        wrong: row.wrong ?? 0,
        unanswered: row.unanswered ?? 0,
        effectiveWrong: (row.wrong ?? 0) + (row.unanswered ?? 0),
        totalMarks: row.totalMarks ?? 0,
        earnedMarks: row.earnedMarks ?? 0,
        accuracy: total
          ? Math.round(((row.correct ?? 0) / total) * 10000) / 100
          : 0,
      };
      marksByAttempt.set(key, [...(marksByAttempt.get(key) ?? []), subjectRow]);
    }
    const examByNumber = new Map(
      (exams as any[]).map((exam) => [exam.exam_number, exam])
    );
    const enrichedAttempts = attempts.map((attempt: any) => {
      const exam = examByNumber.get(attempt.exam_number);
      return {
        ...attempt,
        exam_name: exam?.exam_name ?? null,
        exam_date_time: exam?.exam_date_time ?? null,
        exam_subject: exam?.subject ?? null,
        subjectMarks: marksByAttempt.get(String(attempt._id)) ?? [],
        answerDetailsAvailable:
          Array.isArray(attempt.attemptAnswers) &&
          attempt.attemptAnswers.length > 0,
        dataAvailability:
          Array.isArray(attempt.attemptAnswers) &&
          attempt.attemptAnswers.length > 0
            ? "complete"
            : "legacy",
      };
    });
    return {
      summary: {
        ...totals,
        effectiveWrong: totals.wrong + totals.unanswered,
        accuracy: totals.total
          ? Math.round((totals.correct / totals.total) * 10000) / 100
          : 0,
      },
      subjects: subjectRows,
      attempts: enrichedAttempts,
    };
  }

  private async getPerformanceRows(
    phone: string,
    startDate: Date,
    endDate: Date,
    examNumber?: number
  ) {
    return ExamAttemptModel.aggregate([
      {
        $match: {
          student_phone: phone,
          dateTaken: { $gte: startDate, $lte: endDate },
          ...(examNumber === undefined ? {} : { exam_number: examNumber }),
          attemptAnswers: { $exists: true, $ne: [] },
        },
      },
      { $unwind: "$attemptAnswers" },
      {
        $group: {
          _id: {
            subject: "$attemptAnswers.subject",
            topicId: "$attemptAnswers.topicId",
            topicName: "$attemptAnswers.topicName",
          },
          total: { $sum: 1 },
          correct: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "correct"] }, 1, 0],
            },
          },
          wrong: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "wrong"] }, 1, 0],
            },
          },
          unanswered: {
            $sum: {
              $cond: [{ $eq: ["$attemptAnswers.status", "unanswered"] }, 1, 0],
            },
          },
          marks: { $sum: "$attemptAnswers.earnedMarks" },
        },
      },
      { $sort: { "_id.subject": 1, "_id.topicName": 1 } },
    ]);
  }

  async getExamOptions(phone: string, startDate: Date, endDate: Date) {
    const attempts = await ExamAttemptModel.find({
      student_phone: phone,
      dateTaken: { $gte: startDate, $lte: endDate },
    })
      .select("exam_number dateTaken")
      .sort({ dateTaken: -1 })
      .lean();
    const examNumbers = Array.from(
      new Set(attempts.map((item) => item.exam_number))
    );
    const exams = examNumbers.length
      ? await ExamModel.find({ exam_number: { $in: examNumbers } })
          .select("exam_number exam_name exam_date_time subject total_marks")
          .lean()
      : [];
    const examMap = new Map(exams.map((exam: any) => [exam.exam_number, exam]));
    return examNumbers.map((examNumber) => {
      const exam = examMap.get(examNumber) as any;
      return {
        examNumber,
        examName: exam?.exam_name ?? `Exam ${examNumber}`,
        subject: exam?.subject ?? null,
        examDateTime: exam?.exam_date_time ?? null,
        totalMarks: exam?.total_marks ?? null,
      };
    });
  }

  async getPerformanceOverview(
    phone: string,
    startDate: Date,
    endDate: Date,
    examNumber?: number
  ) {
    const [performance, examOptions] = await Promise.all([
      this.getPerformance(phone, startDate, endDate, examNumber),
      this.getExamOptions(phone, startDate, endDate),
    ]);
    const chartPoints = performance.attempts
      .slice()
      .reverse()
      .map((attempt: any) => ({
        attemptId: String(attempt._id),
        examNumber: attempt.exam_number,
        date: attempt.dateTaken,
        score: attempt.score ?? 0,
        totalScore: attempt.total_score ?? 0,
        accuracy: attempt.totalQuestions
          ? Math.round(
              ((attempt.correctAnswers ?? 0) / attempt.totalQuestions) * 10000
            ) / 100
          : 0,
      }));
    return {
      filters: { startDate, endDate, examNumber: examNumber ?? null },
      examOptions,
      summary: performance.summary,
      subjects: performance.subjects,
      topics: performance.subjects.flatMap((subject: any) =>
        subject.topics.map((topic: any) => ({
          ...topic,
          subject: subject.subject,
        }))
      ),
      chartPoints,
      attempts: performance.attempts,
    };
  }

  async getAttemptReview(phone: string, attemptId: string) {
    const filter = Types.ObjectId.isValid(attemptId)
      ? { _id: attemptId, student_phone: phone }
      : { exam_number: Number(attemptId), student_phone: phone };
    const attempt = await ExamAttemptModel.findOne(filter)
      .select(
        "exam_number attempt_number dateTaken score total_score totalQuestions correctAnswers wrongAnswers unanswered is_on_time submissionSource attemptAnswers"
      )
      .lean();
    if (!attempt) return null;
    const answerLedger = Array.isArray(attempt.attemptAnswers)
      ? attempt.attemptAnswers
      : [];
    const questionIds = answerLedger.map((answer: any) => answer.questionId);
    const questions = await QuestionModel.find({
      questionId: { $in: questionIds },
    })
      .select("questionId question answer.options answer.correctAnswer")
      .lean();
    const questionMap = new Map(
      questions.map((question: any) => [question.questionId, question])
    );
    return {
      ...attempt,
      answers: answerLedger.map((answer: any) => {
        const question = questionMap.get(answer.questionId) as any;
        return {
          ...answer,
          question: question?.question ?? null,
          options: question?.answer?.options ?? [],
          correctAnswer: question?.answer?.correctAnswer ?? null,
        };
      }),
      attemptAnswers: answerLedger,
      answerDetailsAvailable: answerLedger.length > 0,
      dataAvailability: answerLedger.length > 0 ? "complete" : "legacy",
    };
  }

  private async getHistoricalRankTrend(
    phone: string,
    currentAttempts: any[],
    currentStartDate: Date,
    currentEndDate: Date,
    previousStartDate: Date,
    previousEndDate: Date
  ) {
    const previousAttempts = await ExamAttemptModel.find({
      student_phone: phone,
      dateTaken: { $gte: previousStartDate, $lte: previousEndDate },
    })
      .select("exam_number dateTaken")
      .lean();
    const allAttempts = [...currentAttempts, ...previousAttempts];
    const examNumbers = Array.from(
      new Set(
        allAttempts
          .map((attempt) => attempt.exam_number)
          .filter(Number.isFinite)
      )
    );
    if (!examNumbers.length) {
      return {
        currentRank: null,
        previousRank: null,
        delta: null,
        direction: "unknown",
        history: [],
      };
    }

    const results = await ResultModel.find({
      exam_number: { $in: examNumbers },
    })
      .select("exam_number student_phone score is_cheated is_on_time dateTaken")
      .lean();
    const history = examNumbers.flatMap((examNumber) => {
      const rows = results
        .filter((row: any) => row.exam_number === examNumber)
        .sort((a: any, b: any) => {
          if (Boolean(a.is_cheated) !== Boolean(b.is_cheated)) {
            return (
              Number(Boolean(a.is_cheated)) - Number(Boolean(b.is_cheated))
            );
          }
          if (Boolean(a.is_on_time) !== Boolean(b.is_on_time)) {
            return (
              Number(Boolean(b.is_on_time)) - Number(Boolean(a.is_on_time))
            );
          }
          if (b.score !== a.score) return b.score - a.score;
          return (
            new Date(a.dateTaken).getTime() - new Date(b.dateTaken).getTime()
          );
        });
      const student = rows.find((row: any) => row.student_phone === phone);
      if (!student || student.is_cheated) return [];
      const rank =
        rows.findIndex((row: any) => row.student_phone === phone) + 1;
      const attempt = allAttempts.find(
        (item) => item.exam_number === examNumber
      );
      const date = attempt?.dateTaken ? new Date(attempt.dateTaken) : null;
      return [
        {
          examNumber,
          rank,
          date: attempt?.dateTaken ?? null,
          period:
            date && date >= currentStartDate && date <= currentEndDate
              ? "current"
              : date && date >= previousStartDate && date <= previousEndDate
                ? "previous"
                : "outside",
        },
      ];
    });
    const current =
      history.find((item) => item.period === "current")?.rank ?? null;
    const previous =
      history.find((item) => item.period === "previous")?.rank ?? null;
    const delta =
      current !== null && previous !== null ? previous - current : null;
    return {
      currentRank: current,
      previousRank: previous,
      delta,
      direction:
        delta === null
          ? "unknown"
          : delta > 0
            ? "up"
            : delta < 0
              ? "down"
              : "flat",
      history,
    };
  }

  async getSourceSummary(examNumber: number) {
    return ExamAttemptModel.aggregate([
      { $match: { exam_number: examNumber } },
      {
        $group: {
          _id: "$submissionSource",
          submissions: { $sum: 1 },
          students: { $addToSet: "$student_phone" },
        },
      },
      {
        $project: {
          _id: 0,
          source: { $ifNull: ["$_id", "web"] },
          submissions: 1,
          students: { $size: "$students" },
        },
      },
    ]);
  }
  /**
   * Returns timeSeries grouped by day and a summary for the given phone and date range.
   */
  async getPersonalGrowth(phone: string, startDate: Date, endDate: Date) {
    const match: any = {
      student_phone: phone,
      dateTaken: { $gte: startDate, $lte: endDate },
    };

    const periodLengthMs = endDate.getTime() - startDate.getTime();
    const previousStartDate = new Date(
      startDate.getTime() - periodLengthMs - 1
    );
    const previousEndDate = new Date(startDate.getTime() - 1);
    const weeklyActivityPipeline = [
      { $match: match },
      {
        $project: {
          week: {
            $floor: {
              $divide: [
                {
                  $dateDiff: { startDate, endDate: "$dateTaken", unit: "day" },
                },
                7,
              ],
            },
          },
          score: 1,
          total_score: 1,
          correctAnswers: 1,
          totalQuestions: 1,
        },
      },
      {
        $group: {
          _id: "$week",
          attempts: { $sum: 1 },
          averageScore: { $avg: "$score" },
          averageAccuracy: {
            $avg: {
              $cond: [
                { $gt: ["$totalQuestions", 0] },
                { $divide: ["$correctAnswers", "$totalQuestions"] },
                0,
              ],
            },
          },
          marks: { $sum: "$score" },
        },
      },
      { $sort: { _id: 1 } },
    ];

    const timeSeriesPipeline = [
      { $match: match },
      {
        $project: {
          day: { $dateToString: { format: "%Y-%m-%d", date: "$dateTaken" } },
          score: "$score",
          total_score: "$total_score",
          correctAnswers: "$correctAnswers",
          totalQuestions: "$totalQuestions",
        },
      },
      {
        $group: {
          _id: "$day",
          avgScore: { $avg: "$score" },
          attempts: { $sum: 1 },
          avgCorrectRate: {
            $avg: {
              $cond: [
                { $gt: ["$totalQuestions", 0] },
                { $divide: ["$correctAnswers", "$totalQuestions"] },
                0,
              ],
            },
          },
          avgTotalScore: { $avg: "$total_score" },
        },
      },
      { $sort: { _id: 1 } },
    ];

    const summaryPipeline = [
      { $match: match },
      {
        $group: {
          _id: null,
          avgScore: { $avg: "$score" },
          avgTotalScore: { $avg: "$total_score" },
          attempts: { $sum: 1 },
          avgCorrectRate: {
            $avg: {
              $cond: [
                { $gt: ["$totalQuestions", 0] },
                { $divide: ["$correctAnswers", "$totalQuestions"] },
                0,
              ],
            },
          },
        },
      },
    ];

    const [timeSeriesRaw, summaryRaw, weeklyActivityRaw, currentPerformance] =
      await Promise.all([
        // aggregate typings can be strict; cast to any to keep pipeline flexible
        ExamAttemptModel.aggregate(timeSeriesPipeline as any),
        ExamAttemptModel.aggregate(summaryPipeline as any),
        ExamAttemptModel.aggregate(weeklyActivityPipeline as any),
        this.getPerformance(phone, startDate, endDate),
      ]);

    const timeSeries = (timeSeriesRaw || []).map((r: any) => ({
      date: r._id,
      avgScore: Math.round((r.avgScore ?? 0) * 100) / 100,
      attempts: r.attempts ?? 0,
      avgCorrectRate: Math.round((r.avgCorrectRate ?? 0) * 10000) / 10000,
      avgTotalScore: Math.round((r.avgTotalScore ?? 0) * 100) / 100,
    }));

    const summaryData = (summaryRaw && summaryRaw[0]) || {
      avgScore: 0,
      avgTotalScore: 0,
      attempts: 0,
      avgCorrectRate: 0,
    };

    const professionalGrade =
      summaryData.avgTotalScore > 0
        ? Math.round((summaryData.avgScore / summaryData.avgTotalScore) * 100)
        : Math.round(summaryData.avgScore ?? 0);

    const summary = {
      averageScore: Math.round((summaryData.avgScore ?? 0) * 100) / 100,
      totalAttempts: summaryData.attempts ?? 0,
      averageCorrectRate:
        Math.round((summaryData.avgCorrectRate ?? 0) * 10000) / 10000,
      professionalGrade,
    };
    const currentAccuracy =
      summaryData.avgTotalScore > 0
        ? (summaryData.avgScore ?? 0) / summaryData.avgTotalScore
        : (summaryData.avgCorrectRate ?? 0);
    const previousSummary = await this.getPersonalGrowthSummary(
      phone,
      previousStartDate,
      previousEndDate
    );
    const previousAccuracy =
      previousSummary.avgTotalScore > 0
        ? previousSummary.avgScore / previousSummary.avgTotalScore
        : previousSummary.avgCorrectRate;
    const weeklyActivity = (weeklyActivityRaw || []).map((row: any) => ({
      week: Number(row._id) + 1,
      startDate: new Date(
        startDate.getTime() + Number(row._id) * 7 * 24 * 60 * 60 * 1000
      ).toISOString(),
      attempts: row.attempts ?? 0,
      averageScore: Math.round((row.averageScore ?? 0) * 100) / 100,
      accuracy: Math.round((row.averageAccuracy ?? 0) * 10000) / 100,
      marks: Math.round((row.marks ?? 0) * 100) / 100,
    }));

    const rankTrend = await this.getHistoricalRankTrend(
      phone,
      currentPerformance.attempts,
      startDate,
      endDate,
      previousStartDate,
      previousEndDate
    );

    return {
      timeSeries,
      summary,
      weeklyActivity,
      comparison: {
        currentPeriod: { startDate, endDate },
        previousPeriod: {
          startDate: previousStartDate,
          endDate: previousEndDate,
        },
        attemptsChange: summary.totalAttempts - previousSummary.attempts,
        averageScoreChange:
          Math.round((summary.averageScore - previousSummary.avgScore) * 100) /
          100,
        accuracyChange:
          Math.round((currentAccuracy - previousAccuracy) * 10000) / 100,
      },
      subjectEvaluation: currentPerformance.subjects,
      examPerformance: currentPerformance.attempts,
      rank: null,
      rankTrend,
      trend: {
        direction:
          currentAccuracy > previousAccuracy
            ? "up"
            : currentAccuracy < previousAccuracy
              ? "down"
              : "flat",
        percentagePoints:
          Math.round((currentAccuracy - previousAccuracy) * 10000) / 100,
        isDefensible: true,
      },
    };
  }

  private async getPersonalGrowthSummary(
    phone: string,
    startDate: Date,
    endDate: Date
  ) {
    const rows = await ExamAttemptModel.aggregate([
      {
        $match: {
          student_phone: phone,
          dateTaken: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: null,
          avgScore: { $avg: "$score" },
          avgTotalScore: { $avg: "$total_score" },
          attempts: { $sum: 1 },
          avgCorrectRate: {
            $avg: {
              $cond: [
                { $gt: ["$totalQuestions", 0] },
                { $divide: ["$correctAnswers", "$totalQuestions"] },
                0,
              ],
            },
          },
        },
      },
    ]);
    return (
      rows[0] ?? {
        avgScore: 0,
        avgTotalScore: 0,
        attempts: 0,
        avgCorrectRate: 0,
      }
    );
  }
}

export const examAttemptService = new ExamAttemptService();
