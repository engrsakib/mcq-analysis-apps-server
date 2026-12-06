import { Router } from "express";
import { JwtInstance } from "@/lib/jwt";
import { ADMIN_ROLE_VALUES, APP_USER_ROLES, ROLES } from "@/constants/roles";
import { PermissionEnum } from "../permission/permission.enum";
import validateRequest from "@/middlewares/validateRequest";
import { studyRoomController } from "./study-room.controller";
import { studyRoomValidations } from "./study-room.validate";

const router = Router();
const authenticateAll = JwtInstance.authenticate(Object.values(ROLES));
const authenticateStudents = JwtInstance.authenticate([...APP_USER_ROLES]);
const authenticateAdmin = JwtInstance.authenticate([...ADMIN_ROLE_VALUES]);

router.post(
  "/",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.CREATE_STUDY_ROOM),
  validateRequest(studyRoomValidations.create),
  studyRoomController.create
);

router.post(
  "/admin/bulk",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.CREATE_STUDY_ROOM),
  validateRequest(studyRoomValidations.createBulk),
  studyRoomController.createBulk
);

router.get(
  "/admin",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.VIEW_STUDY_ROOM),
  studyRoomController.adminList
);

router.get(
  "/admin/:id",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.VIEW_STUDY_ROOM),
  studyRoomController.adminGet
);

router.patch(
  "/admin/:id",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.UPDATE_STUDY_ROOM),
  validateRequest(studyRoomValidations.update),
  studyRoomController.adminUpdate
);

router.delete(
  "/admin/:id",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.DELETE_STUDY_ROOM),
  studyRoomController.adminDelete
);

router.post(
  "/admin/:id/open",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.MANAGE_STUDY_ROOM),
  studyRoomController.adminOpen
);

router.post(
  "/admin/:id/close",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.MANAGE_STUDY_ROOM),
  studyRoomController.adminClose
);

router.post(
  "/admin/:id/remove-participant",
  authenticateAdmin,
  JwtInstance.hasPermissions(PermissionEnum.MANAGE_STUDY_ROOM),
  validateRequest(studyRoomValidations.removeParticipant),
  studyRoomController.adminRemoveParticipant
);

router.get("/active", authenticateAll, studyRoomController.listActive);
router.get("/upcoming", authenticateAll, studyRoomController.listUpcoming);

router.get("/", authenticateAll, studyRoomController.listForStudents);

router.get("/:id/messages", authenticateAll, studyRoomController.listMessages);
router.post(
  "/:id/messages",
  authenticateStudents,
  validateRequest(studyRoomValidations.message),
  studyRoomController.postMessage
);

router.post("/:id/join", authenticateStudents, studyRoomController.join);
router.post("/:id/leave", authenticateStudents, studyRoomController.leave);
router.post(
  "/:id/admission-release",
  authenticateStudents,
  studyRoomController.releaseAdmission
);

router.get("/:id", authenticateAll, studyRoomController.getById);

export const StudyRoomRoutes = router;
