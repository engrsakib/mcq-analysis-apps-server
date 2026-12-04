import { ExamAttemptModel } from "@/modules/exam-attempt/exam-attempt.model";
import { ExamRoutine } from "@/modules/exam-routine/exam_routine.model";
import { GUIDELINE_STATUS } from "@/modules/exam-routine/exam_routine.interface";
import { UserModel } from "@/modules/user/user.model";
import { YoutubeModel } from "@/modules/youtube/youtube.model";
import { IPlatformPublicStats } from "./public-stats.interface";

class PublicStatsService {
  async getPlatformStats(): Promise<IPlatformPublicStats> {
    const [registeredStudents, examAttempts, activeRoutines, youtubeVideos] =
      await Promise.all([
        UserModel.countDocuments({ is_Deleted: false }),
        ExamAttemptModel.countDocuments(),
        ExamRoutine.countDocuments({ status: GUIDELINE_STATUS.ACTIVE }),
        YoutubeModel.countDocuments(),
      ]);

    return {
      registeredStudents,
      examAttempts,
      routinesAndLiveClasses: activeRoutines + youtubeVideos,
      generatedAt: new Date().toISOString(),
    };
  }
}

export const publicStatsService = new PublicStatsService();
