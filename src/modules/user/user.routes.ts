import { Router } from "express";
import { UserController } from "./user.controller";
import validateRequest from "@/middlewares/validateRequest";
import { UserValidations } from "./user.validate";
import { otpValidations } from "../otp/otp.validate";
import { loginValidation } from "@/common/validators/login.validator";
import { JwtInstance } from "@/lib/jwt";
import { ROLES } from "@/constants/roles";
import { loggerMiddleware } from "@/middlewares/logger";
import { resetPasswordValidation } from "@/common/validators/reset-password-validator";
import { changePasswordValidation } from "@/common/validators/change-password-validator";
// import { PermissionEnum } from "../permission/permission.enum";
import { ExamAttemptController } from "@/modules/exam-attempt/exam-attempt.controller";

const router = Router();

router.post(
  "/",
  validateRequest(UserValidations.create),
  loggerMiddleware,
  UserController.create
);

router.get("/auth/google-config", UserController.getGoogleAuthConfig);

router.post(
  "/auth/google",
  validateRequest(UserValidations.googleIdTokenBody),
  UserController.authWithGoogle
);

router.post(
  "/auth/google/register",
  validateRequest(UserValidations.googleRegister),
  UserController.registerWithGoogle
);

router.post(
  "/link-google",
  JwtInstance.authenticate(Object.values(ROLES)),
  validateRequest(UserValidations.googleIdTokenBody),
  UserController.linkGoogle
);

router.post(
  "/save-token",
  JwtInstance.authenticate(),
  UserController.saveToken
);

router.patch(
  "/self",
  validateRequest(UserValidations.update),
  JwtInstance.authenticate(Object.values(ROLES)),
  // JwtInstance.hasPermissions(PermissionEnum.USER_UPDATE),
  UserController.updateSelf
);

router.patch(
  "/reset-password",
  validateRequest(resetPasswordValidation),
  UserController.resetPassword
);

router.patch(
  "/change-password",
  JwtInstance.authenticate(Object.values(ROLES)),
  validateRequest(changePasswordValidation),
  UserController.changePassword
);

router.get(
  "/auth",
  JwtInstance.authenticate(Object.values(ROLES)),
  UserController.getLoggedInUser
);

router.get(
  "/personal-growth",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.personalGrowth
);

router.get(
  "/performance",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.performance
);

router.get(
  "/performance/overview",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.performanceOverview
);

router.get(
  "/performance/attempts/:attemptId",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.attemptReview
);

router.get(
  "/performance/answers/:attemptId",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.attemptReview
);

router.get(
  "/exam-attempts/:attemptId",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.attemptReview
);

router.patch(
  "/:id",
  validateRequest(UserValidations.update),
  JwtInstance.authenticate(Object.values(ROLES)),
  // JwtInstance.hasPermissions(PermissionEnum.UPDATE_STUDENT),
  UserController.updateUser
);

router.get(
  "/",
  JwtInstance.authenticate(Object.values(ROLES)),
  // JwtInstance.hasPermissions(PermissionEnum.VIEW_STUDENT),
  UserController.getAllCustomers
);

router.get(
  "/:id/personal-growth",
  JwtInstance.authenticate(Object.values(ROLES)),
  ExamAttemptController.personalGrowthByUserId
);

router.get(
  "/:id",
  JwtInstance.authenticate(Object.values(ROLES)),
  UserController.getUserById
);

router.delete(
  "/:id",
  JwtInstance.authenticate(Object.values(ROLES)),
  // JwtInstance.hasPermissions(PermissionEnum.DELETE_STUDENT),
  UserController.deleteUser
);

router.post(
  "/create-user-by-admin",
  validateRequest(UserValidations.create),
  loggerMiddleware,
  UserController.createByAdmin
);

router.post(
  "/verify",
  validateRequest(otpValidations.verifyOtp),
  loggerMiddleware,
  UserController.verifyAccount
);

router.post(
  "/resend-otp",
  validateRequest(otpValidations.resendOtp),
  loggerMiddleware,
  UserController.resendVerificationOtp
);

router.post(
  "/login",
  validateRequest(loginValidation),
  loggerMiddleware,
  UserController.login
);

router.post(
  "/refresh-token",
  validateRequest(UserValidations.refreshToken),
  loggerMiddleware,
  UserController.refreshToken
);

router.delete("/logout", UserController.logout);

export const UserRoutes = router;
