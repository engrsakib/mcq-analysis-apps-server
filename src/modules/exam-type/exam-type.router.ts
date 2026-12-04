import { Router } from "express";
import { JwtInstance } from "@/lib/jwt";
import { ROLES } from "@/constants/roles";
import { PermissionEnum } from "@/modules/permission/permission.enum";
import validateRequest from "@/middlewares/validateRequest";
import { ExamTypeController } from "./exam-type.controller";
import { examTypeValidations } from "./exam-type.validate";

const router = Router();
const authenticate = JwtInstance.authenticate(Object.values(ROLES));

router.get(
  "/",
  authenticate,
  JwtInstance.hasPermissions(PermissionEnum.VIEW_EXAM_TYPE),
  ExamTypeController.list
);
router.post(
  "/",
  authenticate,
  JwtInstance.hasPermissions(PermissionEnum.CREATE_EXAM_TYPE),
  validateRequest(examTypeValidations.create),
  ExamTypeController.create
);
router.patch(
  "/:id",
  authenticate,
  JwtInstance.hasPermissions(PermissionEnum.UPDATE_EXAM_TYPE),
  validateRequest(examTypeValidations.update),
  ExamTypeController.update
);
router.delete(
  "/:id",
  authenticate,
  JwtInstance.hasPermissions(PermissionEnum.DELETE_EXAM_TYPE),
  ExamTypeController.remove
);

export const ExamTypeRoutes = router;
