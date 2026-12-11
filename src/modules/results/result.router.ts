import { ROLES } from "@/constants/roles";
import { JwtInstance } from "@/lib/jwt";
import { PermissionEnum } from "@/modules/permission/permission.enum";
import { Router } from "express";
import { ResultController } from "./result.controller";
import { ExamAttemptController } from "../exam-attempt/exam-attempt.controller";

const router = Router();
router.get(
  "/:exam_number/source-summary",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.sourceSummary
);
router.post(
  "/",
  JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.createResult
);

router.post(
  "/proctoring-event",
  JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.recordProctoringEvent
);

router.get(
  "/:exam_number/leaderboard",
  JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.getExamLeaderboard
);

router.get(
  "/:exam_number/merit-export",
  JwtInstance.authenticate(Object.values(ROLES)),
  JwtInstance.hasPermissions(PermissionEnum.CHECK_RESULT),
  ResultController.getMeritListForExport
);

router.get(
  "/",
  JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.getResultsBySearch
);

router.patch(
  "/update-marks",
  // JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.updateMarks
);

router.get(
  "/:exam_number",
  // JwtInstance.authenticate(Object.values(ROLES)),
  ResultController.getResultByExamNumber
);

export const ResultRoutes = router;
