import { ADMIN_ROLE_VALUES, IAdminRole } from "@/constants/roles";
import {
  ICreateResultInput,
  IMeritExportResult,
  IRecordProctoringEventInput,
  IRankedLeaderboardRow,
  IUpdateMarkPayload,
  MeritExportPhoneMode,
} from "./result.interface";
import {
  computeAttemptIsOnTime,
  resolveSessionStartedAt,
  sanitizeClientSubmittedAt,
} from "./result.timing.utils";
import { activityService } from "@/modules/activity/activity.service";
import {
  buildProctoringDescription,
  formatActivityClock12h,
} from "@/modules/activity/activity-datetime";
import { maskPhoneNumber } from "./result.utils";
import { ResultModel } from "./result.model";
import { ExamAttemptModel } from "../exam-attempt/exam-attempt.model";
import { IExamAttempt } from "../exam-attempt/exam-attempt.interface";
import { eventBus } from "@/events/EventBus";
import ApiError from "@/middlewares/error";
import { HttpStatusCode } from "@/lib/httpStatus";
import { ExamModel } from "../exam/exam.model";
import { QuestionModel } from "../questions/questuon.model";
import { QuestionStudyTopicModel } from "../question-study-topic/question-study-topic.model";
import { UserModel } from "../user/user.model";
import { IJWtPayload } from "@/interfaces/common.interface";
import { IRoles } from "@/constants/roles";
import { hasExamStarted, isExamWithinWindow } from "../exam/exam.utils";
import { buildAdminActivityPayload } from "@/modules/notification/notification.helpers";

function isMongoDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

function toResultResponse(
  attempt: IExamAttempt,
  studentName: string,
  studentPhone: string,
  examNumber: number
) {
  return {
    _id: attempt._id,
    student_name: studentName,
    student_phone: studentPhone,
    exam_number: examNumber,
    total_score: attempt.total_score,
    score: attempt.score,
    totalQuestions: attempt.totalQuestions,
    correctAnswers: attempt.correctAnswers,
    wrongAnswers: attempt.wrongAnswers,
    unanswered: attempt.unanswered,
    is_cheated: attempt.is_cheated,
    is_on_time: attempt.is_on_time,
    dateTaken: attempt.dateTaken,
    writtenExam: attempt.writtenExam,
    is_written_mark_updated: false,
    createdAt: attempt.createdAt,
    updatedAt: attempt.updatedAt,
  };
}

class service {
  private async gradeSubmission(
    exam: any,
    submitted: ICreateResultInput["answers"]
  ) {
    const questions = await QuestionModel.find({ _id: { $in: exam.questions } })
      .select("questionId answer marks category_id")
      .lean();
    const topics = await QuestionStudyTopicModel.find({
      _id: { $in: questions.map((q: any) => q.category_id).filter(Boolean) },
    })
      .select("name")
      .lean();
    const topicMap = new Map(topics.map((t: any) => [String(t._id), t.name]));
    const submittedMap = new Map(
      (submitted ?? []).map((a) => [a.questionId, a])
    );
    let correctAnswers = 0;
    let wrongAnswers = 0;
    let unanswered = 0;
    let earned = 0;
    const attemptAnswers = questions.map((q: any) => {
      const item = submittedMap.get(q.questionId);
      const value = item?.selectedOption ?? item?.submittedAnswer ?? null;
      const correctRaw = q.answer?.correctAnswer;
      const correctIndex = Number.parseInt(String(correctRaw ?? ""), 10) - 1;
      const hasAnswer =
        value !== null && value !== undefined && String(value).trim() !== "";
      const normalizedValue = typeof value === "string" ? value.trim() : value;
      const options = Array.isArray(q.answer?.options) ? q.answer.options : [];
      const correctOption = options[correctIndex];
      const optionText =
        typeof correctOption === "object" ? correctOption?.text : correctOption;
      const isCorrect =
        hasAnswer &&
        (normalizedValue === correctIndex ||
          normalizedValue === correctIndex + 1 ||
          String(normalizedValue) === String(correctRaw) ||
          String(normalizedValue) === String(optionText ?? "").trim());
      const status = !hasAnswer
        ? "unanswered"
        : isCorrect
          ? "correct"
          : "wrong";
      if (status === "correct") {
        correctAnswers += 1;
        earned += q.marks ?? 0;
      }
      if (status === "wrong") {
        wrongAnswers += 1;
        earned -= exam.negative_mark ?? 0;
      }
      if (status === "unanswered") unanswered += 1;
      return {
        questionId: q.questionId,
        questionSnapshotId: String(q._id),
        subject: exam.subject ?? "Model Test",
        topicId: q.category_id ? String(q.category_id) : undefined,
        topicName: q.category_id
          ? topicMap.get(String(q.category_id))
          : undefined,
        submittedAnswer: hasAnswer ? value : null,
        status,
        marks: q.marks ?? 0,
        earnedMarks:
          status === "correct"
            ? (q.marks ?? 0)
            : status === "wrong"
              ? -(exam.negative_mark ?? 0)
              : 0,
      };
    });
    return {
      correctAnswers,
      wrongAnswers,
      unanswered,
      score: Math.max(0, Math.min(earned, exam.total_marks)),
      attemptAnswers,
    };
  }

  createResult = async (resultData: ICreateResultInput, user: IJWtPayload) => {
    const {
      exam_number,
      is_cheated,
      writtenExam,
      is_on_time: clientIsOnTime,
      clientSubmittedAt,
      sessionStartedAt,
      proctoringEvents,
      submittedOffline,
      answers,
      source = "web",
      appVersion,
    } = resultData;
    let total_score = resultData.total_score;
    let score = resultData.score;
    let totalQuestions = resultData.totalQuestions;
    let correctAnswers = resultData.correctAnswers;
    let wrongAnswers = resultData.wrongAnswers;
    let unanswered = resultData.unanswered;

    if (!exam_number) {
      throw new ApiError(HttpStatusCode.BAD_REQUEST, "Exam number is required");
    }

    const [exam, existingResult, userRecord, priorAttemptCount] =
      await Promise.all([
        ExamModel.findOne({ exam_number })
          .select(
            "exam_name subject exam_date_time duration_minutes total_marks negative_mark is_published is_started is_completed is_practice_mode results_published questions"
          )
          .lean(),
        ResultModel.findOne({
          exam_number,
          student_phone: user.phone_number,
        }).lean(),
        UserModel.findById(user.id)
          .select("name phone_number status is_Deleted")
          .lean(),
        ExamAttemptModel.countDocuments({
          exam_number,
          student_phone: user.phone_number,
        }),
      ]);

    if (!userRecord || userRecord.is_Deleted) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "User not found");
    }

    if (userRecord.status === "inactive") {
      throw new ApiError(HttpStatusCode.FORBIDDEN, "User account is inactive");
    }

    if (!exam) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam not found");
    }

    if (!exam.is_published) {
      throw new ApiError(HttpStatusCode.FORBIDDEN, "Exam is not published");
    }

    if (!hasExamStarted(exam)) {
      throw new ApiError(HttpStatusCode.FORBIDDEN, "Exam has not started yet");
    }

    if (
      exam.is_completed &&
      !exam.is_practice_mode &&
      isExamWithinWindow(exam, new Date())
    ) {
      throw new ApiError(
        HttpStatusCode.FORBIDDEN,
        "Exam has ended. Practice mode will be available shortly."
      );
    }

    const questionCount = exam.questions?.length ?? 0;
    if (!Array.isArray(exam.questions) || questionCount === 0) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "Exam questions could not be loaded for validation"
      );
    }
    if (questionCount !== totalQuestions) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "Question count does not match the exam"
      );
    }

    const graded = answers
      ? await this.gradeSubmission(exam, answers)
      : { correctAnswers, wrongAnswers, unanswered, score, attemptAnswers: [] };
    totalQuestions = questionCount;
    total_score = exam.total_marks;
    score = graded.score;
    correctAnswers = graded.correctAnswers;
    wrongAnswers = graded.wrongAnswers;
    unanswered = graded.unanswered;

    if (correctAnswers + wrongAnswers + unanswered !== totalQuestions) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "Answer counts do not match total questions"
      );
    }

    if (score < 0 || score > total_score) {
      throw new ApiError(HttpStatusCode.BAD_REQUEST, "Invalid score");
    }

    const studentName = userRecord.name || user.name || "";
    const cheated = Boolean(is_cheated);
    const sessionStart = resolveSessionStartedAt(sessionStartedAt);
    const serverNow = new Date();
    const submitInstant = sanitizeClientSubmittedAt({
      clientSubmittedAt,
      examStart: new Date(exam.exam_date_time),
      serverNow,
    });

    const withinWindow = isExamWithinWindow(exam, submitInstant);
    const attemptIsOnTime = computeAttemptIsOnTime({
      exam,
      submitInstant,
      sessionStartedAt: sessionStart,
      clientIsOnTime,
    });

    if (sessionStart) {
      const duplicateAttempt = await ExamAttemptModel.findOne({
        exam_number,
        student_phone: user.phone_number,
        sessionStartedAt: sessionStart,
      }).lean();

      if (duplicateAttempt) {
        const mergedCheated = Boolean(duplicateAttempt.is_cheated || cheated);

        await ExamAttemptModel.updateOne(
          { _id: duplicateAttempt._id },
          {
            $set: {
              score,
              total_score,
              totalQuestions,
              correctAnswers,
              wrongAnswers,
              unanswered,
              is_cheated: mergedCheated,
              is_on_time: attemptIsOnTime,
              dateTaken: submitInstant,
              proctoringEvents:
                proctoringEvents ?? duplicateAttempt.proctoringEvents ?? [],
              attemptAnswers: graded.attemptAnswers,
              submissionSource: source,
              appVersion: appVersion ?? "",
            },
          }
        );

        if (existingResult) {
          await ResultModel.updateOne(
            {
              exam_number,
              student_phone: user.phone_number,
            },
            {
              $set: {
                score,
                total_score,
                totalQuestions,
                correctAnswers,
                wrongAnswers,
                unanswered,
                is_cheated: mergedCheated,
                is_on_time: attemptIsOnTime,
                dateTaken: submitInstant,
              },
            }
          );
        } else if (mergedCheated) {
          const cheatedResultPayload = {
            student_name: studentName,
            student_phone: user.phone_number,
            exam_number,
            total_score,
            score,
            totalQuestions,
            correctAnswers,
            wrongAnswers,
            unanswered,
            is_cheated: true,
            is_on_time: attemptIsOnTime,
            dateTaken: submitInstant,
            writtenExam: writtenExam ?? [],
          };

          try {
            await ResultModel.create(cheatedResultPayload);
          } catch (error) {
            if (!isMongoDuplicateKeyError(error)) {
              throw error;
            }
            await ResultModel.updateOne(
              { exam_number, student_phone: user.phone_number },
              { $set: cheatedResultPayload }
            );
          }
        }

        const refreshedAttempt = await ExamAttemptModel.findById(
          duplicateAttempt._id
        ).lean();

        return toResultResponse(
          refreshedAttempt as unknown as IExamAttempt,
          studentName,
          user.phone_number,
          exam_number
        );
      }
    }

    const attemptNumber = priorAttemptCount + 1;

    const attempt = await ExamAttemptModel.create({
      student_name: studentName,
      student_phone: user.phone_number,
      exam_number,
      attempt_number: attemptNumber,
      is_official: false,
      total_score,
      score,
      totalQuestions,
      correctAnswers,
      wrongAnswers,
      unanswered,
      is_cheated: cheated,
      is_on_time: attemptIsOnTime,
      dateTaken: submitInstant,
      sessionStartedAt: sessionStart,
      proctoringEvents: proctoringEvents ?? [],
      writtenExam: writtenExam ?? [],
      attemptAnswers: graded.attemptAnswers,
      submissionSource: source,
      appVersion: appVersion ?? "",
    });

    const submitAction = cheated
      ? "exam_submitted_cheated"
      : submittedOffline
        ? "exam_submitted_offline"
        : "exam_submitted";
    const submitSeverity = cheated || submittedOffline ? "danger" : "normal";
    const submitTitle = cheated
      ? "Exam submitted (proctoring violation)"
      : submittedOffline
        ? "Exam submitted offline"
        : "Exam submitted";

    await activityService.record({
      actorId: String(user.id),
      actorName: studentName,
      action: submitAction,
      module: "exam",
      title: submitTitle,
      description: `${studentName} submitted exam "${exam.exam_name || exam_number}" (Score: ${score}/${total_score}) at ${formatActivityClock12h(submitInstant)}${submittedOffline ? " — synced from offline queue" : ""}`,
      entityType: "exam",
      entityId: String(exam_number),
      examNumber: exam_number,
      severity: submitSeverity,
    });

    await eventBus.publish({
      type: "EXAM_SUBMITTED",
      payload: buildAdminActivityPayload({
        actor: { id: String(user.id), name: studentName },
        action: "submitted",
        entityType: "exam",
        entityLabel: `${studentName} submitted exam ${exam.exam_name || "Exam"} (Score: ${score}/${total_score})`,
        entityId: String(exam_number),
        module: "result",
        title: "Exam Submitted",
        description: `${studentName} submitted exam ${exam.exam_name || "Exam"} (Score: ${score}/${total_score})`,
      }),
    });

    const shouldCreateRankedOfficialResult =
      !existingResult &&
      withinWindow &&
      !exam.is_completed &&
      !exam.is_practice_mode &&
      !cheated &&
      attemptIsOnTime;

    const shouldCreateCheatedLeaderboardResult = !existingResult && cheated;

    const leaderboardResultPayload = {
      student_name: studentName,
      student_phone: user.phone_number,
      exam_number,
      total_score,
      score,
      totalQuestions,
      correctAnswers,
      wrongAnswers,
      unanswered,
      is_cheated: cheated,
      is_on_time: attemptIsOnTime,
      dateTaken: submitInstant,
      writtenExam: writtenExam ?? [],
      submissionSource: source,
    };

    if (
      shouldCreateRankedOfficialResult ||
      shouldCreateCheatedLeaderboardResult
    ) {
      let result;
      try {
        result = await ResultModel.create(leaderboardResultPayload);
      } catch (error) {
        if (
          !shouldCreateCheatedLeaderboardResult ||
          !isMongoDuplicateKeyError(error)
        ) {
          throw error;
        }
        result = await ResultModel.findOneAndUpdate(
          { exam_number, student_phone: user.phone_number },
          { $set: leaderboardResultPayload },
          { new: true }
        );
      }

      if (!result) {
        throw new ApiError(
          HttpStatusCode.INTERNAL_SERVER_ERROR,
          "Could not save exam result"
        );
      }

      await ExamAttemptModel.updateOne(
        { _id: attempt._id },
        { $set: { is_official: true } }
      );

      if (shouldCreateRankedOfficialResult) {
        await eventBus.publish({
          type: "RESULT_PUBLISHED",
          payload: buildAdminActivityPayload({
            actor: { id: String(user.id), name: studentName },
            action: "submitted",
            entityType: "result",
            entityLabel: `${studentName} official result for ${exam.exam_name || "Exam"} (Score: ${score}/${total_score})`,
            entityId: result._id.toString(),
            module: "result",
            title: "Official Result Recorded",
            description: `${studentName} official result recorded for ${exam.exam_name || "Exam"} (Score: ${score}/${total_score})`,
          }),
        });
      }

      return result;
    }

    if (existingResult && cheated) {
      await ResultModel.updateOne(
        { exam_number, student_phone: user.phone_number },
        { $set: leaderboardResultPayload }
      );
    }

    return toResultResponse(
      attempt,
      studentName,
      user.phone_number,
      exam_number
    );
  };

  getResultsBySearch = async (
    phone?: string,
    examNum?: number,
    page: number = 1,
    limit: number = 10,
    source?: "web" | "app"
  ) => {
    const skip = (page - 1) * limit;

    const matchQuery: any = {};

    if (phone) {
      matchQuery.student_phone = phone;
    }
    if (examNum) {
      matchQuery.exam_number = examNum;
    }
    if (source === "web" || source === "app")
      matchQuery.submissionSource = source;

    const result = await ResultModel.aggregate([
      {
        $match: matchQuery,
      },

      {
        $facet: {
          // ক. ডাটা আনার পাইপলাইন
          data: [
            { $sort: { score: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                _id: 0,
                student_name: 1,
                student_phone: 1,
                exam_number: 1,
                total_score: 1,
                score: 1,
                is_on_time: 1,
                submissionSource: 1,
              },
            },
          ],

          totalCount: [{ $count: "total" }],
        },
      },
    ]);

    const data = result[0].data;
    const totalResult = result[0].totalCount[0]?.total || 0;
    const totalPages = Math.ceil(totalResult / limit);

    return {
      meta: {
        page,
        limit,
        totalResult,
        totalPages,
      },
      data,
    };
  };

  getResultsBySearchForUsers = async (
    loggedInUserPhone: string, // ১. লগইন ইউজারের ফোন নম্বর এখানে নিতে হবে
    phone?: string,
    examNum?: number,
    page: number = 1,
    limit: number = 10
  ) => {
    const skip = (page - 1) * limit;

    // ১. মেইন লিস্টের জন্য কুয়েরি (যা সার্চ বা ফিল্টার অনুযায়ী আসবে)
    const listMatchQuery: any = {};
    if (phone) listMatchQuery.student_phone = phone;
    if (examNum) listMatchQuery.exam_number = examNum;

    // ২. কারেন্ট ইউজারের জন্য কুয়েরি (লগইন ফোন নম্বর এবং নির্দিষ্ট এক্সাম নম্বর)
    const currentUserMatchQuery: any = {
      student_phone: loggedInUserPhone,
    };
    if (examNum) currentUserMatchQuery.exam_number = examNum;

    // ৩. কমন প্রোজেকশন (কি কি ফিল্ড দেখাবেন)
    const projectFields = {
      _id: 0,
      student_name: 1,
      student_phone: 1,
      exam_number: 1,
      total_score: 1,
      score: 1,
    };

    const result = await ResultModel.aggregate([
      {
        $facet: {
          // ক. মেইন ডাটা লিস্ট (লিডারবোর্ড বা রেজাল্ট লিস্ট)
          data: [
            { $match: listMatchQuery },
            { $sort: { score: -1 } }, // স্কোরের ভিত্তিতে সর্ট
            { $skip: skip },
            { $limit: limit },
            { $project: projectFields },
          ],

          // খ. মোট ডাটা কাউন্ট (পেজিনেশনের জন্য)
          totalCount: [{ $match: listMatchQuery }, { $count: "total" }],

          // গ. লগইন করা ইউজারের নিজের রেজাল্ট
          currentUser: [
            { $match: currentUserMatchQuery },
            { $project: projectFields },
            { $limit: 1 }, // একজন ইউজারের একটি এক্সামের একটাই রেজাল্ট দরকার
          ],
        },
      },
    ]);

    const data = result[0].data;
    const totalResult = result[0].totalCount[0]?.total || 0;
    const totalPages = Math.ceil(totalResult / limit);

    // কারেন্ট ইউজার ডাটা অ্যারে থেকে অবজেক্টে নেওয়া হলো (না থাকলে null)
    const currentUserData = result[0].currentUser[0] || null;

    // ৪. রেসপন্স রিটার্ন করা
    return {
      meta: {
        page,
        limit,
        totalResult,
        totalPages,
      },
      current_user: currentUserData, // এখানে লগইন ইউজারের ডাটা থাকবে
      data, // বাকি সবার ডাটা
    };
  };

  getSingleResultByExamNumber = async (
    examNum: number,
    student_phone?: string
  ) => {
    const result = await ResultModel.findOne({
      exam_number: examNum,
      student_phone,
    }).select("-dateTaken -createdAt -updatedAt -__v");

    if (!result) {
      throw new ApiError(
        HttpStatusCode.NOT_FOUND,
        "Result not found for this exam number!"
      );
    }

    return result;
  };

  updateStudentMarks = async (payload: IUpdateMarkPayload) => {
    const { exam_number, student_phone, amount, action } = payload;

    const incrementValue = action === "increase_marks" ? amount : -amount;

    const result = await ResultModel.findOneAndUpdate(
      {
        exam_number: exam_number,
        student_phone: student_phone,
      },
      {
        $inc: { score: incrementValue },
        $set: { is_written_mark_updated: true },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (result) {
      await eventBus.publish({
        type: "RESULT_UPDATED",
        payload: buildAdminActivityPayload({
          actor: { id: "system", name: "System" },
          action: "updated",
          entityType: "result",
          entityLabel: `marks for ${result.student_name || student_phone} in exam #${exam_number}`,
          entityId: result._id.toString(),
          module: "result",
          title: "Result Updated",
          description: `Marks updated for ${result.student_name || student_phone} in exam #${exam_number}`,
        }),
      });
    }

    if (!result) {
      throw new ApiError(
        HttpStatusCode.NOT_FOUND,
        "Result not found! Exam number or Phone did not match."
      );
    }

    return result;
  };

  getTopRankedStudents = async (
    examNum: number,
    limit = 3
  ): Promise<
    Array<
      IRankedLeaderboardRow & {
        rank: number;
      }
    >
  > => {
    const board = await this.buildRankedLeaderboard(examNum);
    return board
      .filter(
        (row): row is IRankedLeaderboardRow & { rank: number } =>
          typeof row.rank === "number"
      )
      .slice(0, limit);
  };

  private buildRankedLeaderboard = async (
    examNum: number
  ): Promise<IRankedLeaderboardRow[]> => {
    const allResults = await ResultModel.find({ exam_number: examNum })
      .sort({
        is_cheated: 1,
        is_on_time: -1,
        score: -1,
        dateTaken: 1,
      })
      .select(
        "student_name student_phone score exam_number dateTaken is_cheated is_on_time"
      )
      .lean();

    let currentRank = 1;

    return allResults.map((student) => {
      let rankDisplay: string | number | null = null;

      if (student.is_cheated) {
        rankDisplay = "Cheater";
      } else if (!student.is_on_time) {
        rankDisplay = null;
      } else {
        rankDisplay = currentRank++;
      }

      return {
        rank: rankDisplay,
        student_name: student.student_name,
        student_phone: student.student_phone,
        exam_number: student.exam_number ?? examNum,
        score: student.score,
        is_cheated: student.is_cheated,
        is_on_time: student.is_on_time,
      };
    });
  };

  getExamLeaderboard = async (
    loggedInUserPhone: string,
    examNum: number,
    query: any,
    userRole?: IRoles
  ) => {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;

    const isAdmin = userRole
      ? ADMIN_ROLE_VALUES.includes(userRole as IAdminRole)
      : false;

    const exam = await ExamModel.findOne({ exam_number: examNum })
      .select("results_published")
      .lean();

    if (!exam) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam not found");
    }

    const canViewResults = isAdmin || exam.results_published === true;

    if (!canViewResults) {
      return {
        meta: {
          page,
          limit,
          totalResult: 0,
          totalPages: 0,
        },
        current_user: null,
        data: [],
      };
    }

    const processedLeaderboard = await this.buildRankedLeaderboard(examNum);

    const currentUserData =
      processedLeaderboard.find(
        (item) => item.student_phone === loggedInUserPhone
      ) || null;

    const totalResult = processedLeaderboard.length;
    const totalPages = Math.ceil(totalResult / limit);
    const startIndex = (page - 1) * limit;
    const paginatedData = processedLeaderboard.slice(
      startIndex,
      startIndex + limit
    );

    return {
      meta: {
        page,
        limit,
        totalResult,
        totalPages,
      },
      current_user: currentUserData,
      data: paginatedData,
    };
  };

  getMeritListForExport = async (
    examNum: number,
    from: number,
    to: number,
    includePhone: boolean,
    phoneMode: MeritExportPhoneMode,
    userRole?: IRoles
  ): Promise<IMeritExportResult> => {
    const isAdmin = userRole
      ? ADMIN_ROLE_VALUES.includes(userRole as IAdminRole)
      : false;

    const exam = await ExamModel.findOne({ exam_number: examNum })
      .select("exam_name exam_date_time results_published")
      .lean();

    if (!exam) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam not found");
    }

    const canViewResults = isAdmin || exam.results_published === true;

    if (!canViewResults) {
      throw new ApiError(
        HttpStatusCode.FORBIDDEN,
        "Results are not published for this exam"
      );
    }

    const processedLeaderboard = await this.buildRankedLeaderboard(examNum);

    const rankedRows = processedLeaderboard.filter(
      (row): row is IRankedLeaderboardRow & { rank: number } =>
        typeof row.rank === "number"
    );

    const totalRanked = rankedRows.length;

    const filteredRows = rankedRows
      .filter((row) => row.rank >= from && row.rank <= to)
      .map((row) => {
        const exportRow: IMeritExportResult["rows"][number] = {
          rank: row.rank,
          student_name: row.student_name,
          score: row.score,
        };

        if (includePhone) {
          exportRow.student_phone =
            phoneMode === "full"
              ? row.student_phone
              : maskPhoneNumber(row.student_phone);
        }

        return exportRow;
      });

    return {
      exam_name: exam.exam_name,
      exam_date_time: new Date(exam.exam_date_time).toISOString(),
      exam_number: examNum,
      totalRanked,
      rows: filteredRows,
    };
  };

  getMixedLeaderboard = async (examNum: number, phone?: string) => {
    const results = await ResultModel.find({ exam_number: examNum })
      .sort({
        is_cheated: 1,
        is_on_time: -1,
        score: -1,
        dateTaken: 1,
      })
      .select(
        "student_name student_phone score is_cheated is_on_time exam_number"
      )
      .lean();

    let currentRank = 1;

    const fullLeaderboard = results.map((student) => {
      let rankDisplay: string | number;

      if (student.is_cheated) {
        rankDisplay = "Cheater";
      } else {
        rankDisplay = currentRank++;
      }

      return {
        rank: rankDisplay,
        name: student.student_name,
        phone: student.student_phone,
        score: student.score,
        status: getStatusText(student.is_cheated, student.is_on_time),
        exam_number: student.exam_number,
      };
    });

    if (phone) {
      const studentResult = fullLeaderboard.filter(
        (item) => item.phone === phone
      );
      return studentResult;
    }

    return fullLeaderboard;
  };

  recordProctoringEvent = async (
    payload: IRecordProctoringEventInput,
    user: IJWtPayload
  ) => {
    const examNumber = Number(payload.exam_number);
    if (!Number.isFinite(examNumber)) {
      throw new ApiError(HttpStatusCode.BAD_REQUEST, "Exam number is required");
    }

    const eventType = payload.eventType?.trim();
    const occurredAt = payload.occurredAt?.trim();
    const endedAt = payload.endedAt?.trim();
    if (!eventType || !occurredAt) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "eventType and occurredAt are required"
      );
    }

    const startedDate = new Date(occurredAt);
    if (Number.isNaN(startedDate.getTime())) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "occurredAt must be a valid ISO date"
      );
    }

    if (endedAt) {
      const endedDate = new Date(endedAt);
      if (Number.isNaN(endedDate.getTime())) {
        throw new ApiError(
          HttpStatusCode.BAD_REQUEST,
          "endedAt must be a valid ISO date"
        );
      }
    }

    const [exam, userRecord] = await Promise.all([
      ExamModel.findOne({ exam_number: examNumber })
        .select("exam_name exam_number")
        .lean(),
      UserModel.findById(user.id)
        .select("name phone_number is_Deleted status")
        .lean(),
    ]);

    if (!userRecord || userRecord.is_Deleted) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "User not found");
    }

    if (!exam) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam not found");
    }

    const actorName = userRecord.name || user.name || "Student";
    const examName = exam.exam_name || String(examNumber);
    const description = buildProctoringDescription({
      actorName,
      eventType,
      examName,
      startedAt: occurredAt,
      endedAt,
    });

    if (endedAt) {
      const updated = await activityService.updateProctoringDescription({
        actorId: String(user.id),
        examNumber,
        startedAt: occurredAt,
        description,
      });

      if (!updated) {
        await activityService.record({
          actorId: String(user.id),
          actorName,
          action: "proctoring_violation",
          module: "exam",
          title: "Exam proctoring violation",
          description,
          entityType: "exam",
          entityId: occurredAt,
          examNumber,
          severity: "danger",
        });
      }
    } else {
      await activityService.record({
        actorId: String(user.id),
        actorName,
        action: "proctoring_violation",
        module: "exam",
        title: "Exam proctoring violation",
        description,
        entityType: "exam",
        entityId: occurredAt,
        examNumber,
        severity: "danger",
      });
    }

    return {
      exam_number: examNumber,
      eventType,
      occurredAt,
      endedAt: endedAt || null,
    };
  };
}

const getStatusText = (isCheated: boolean, isOnTime: boolean): string => {
  if (isCheated) {
    return "Cheater";
  }
  if (isOnTime) {
    return "On Time";
  }
  return "Late Submission";
};

export const resultService = new service();
