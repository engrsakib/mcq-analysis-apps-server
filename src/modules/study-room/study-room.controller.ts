import { Request, Response } from "express";
import BaseController from "@/shared/baseController";
import { HttpStatusCode } from "@/lib/httpStatus";
import { studyRoomService } from "./study-room.service";

class StudyRoomController extends BaseController {
  create = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.createRoom(
      String(req.user!.id),
      req.body
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.CREATED,
      success: true,
      message: "Study room created",
      data,
    });
  });

  createBulk = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.createRooms(
      String(req.user!.id),
      req.body.rooms
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.CREATED,
      success: true,
      message: "Study rooms created",
      data,
    });
  });

  listForStudents = this.catchAsync(async (_req: Request, res: Response) => {
    const data = await studyRoomService.listForStudents();
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study rooms retrieved",
      data,
    });
  });

  listActive = this.catchAsync(async (_req: Request, res: Response) => {
    const data = await studyRoomService.listActive();
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Active study rooms retrieved",
      data,
    });
  });

  listUpcoming = this.catchAsync(async (_req: Request, res: Response) => {
    const data = await studyRoomService.listUpcoming();
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Upcoming study rooms retrieved",
      data,
    });
  });

  getById = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.getByIdForUser(req.params.id);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room retrieved",
      data,
    });
  });

  join = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.joinRoom(req.params.id, req.user!);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Joined study room",
      data,
    });
  });

  leave = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.leaveRoom(req.params.id, req.user!);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Left study room",
      data,
    });
  });

  releaseAdmission = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.releaseAdmission(
      req.params.id,
      req.user!
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Admission released",
      data,
    });
  });

  listMessages = this.catchAsync(async (req: Request, res: Response) => {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const data = await studyRoomService.listMessages(
      req.params.id,
      req.user!,
      page,
      limit
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Messages retrieved",
      data,
    });
  });

  postMessage = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.postMessage(
      req.params.id,
      req.user!,
      req.body.body
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.CREATED,
      success: true,
      message: "Message sent",
      data,
    });
  });

  adminList = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.adminList({
      status: req.query.status as string | undefined,
      page: Number(req.query.page || 1),
      limit: Number(req.query.limit || 20),
    });
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Admin study rooms retrieved",
      data,
    });
  });

  adminGet = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.adminGet(req.params.id);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room detail retrieved",
      data,
    });
  });

  adminUpdate = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.adminUpdate(req.params.id, req.body);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room updated",
      data,
    });
  });

  adminDelete = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.adminDelete(req.params.id);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room deleted",
      data,
    });
  });

  adminOpen = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.openRoom(req.params.id, true);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room opened",
      data,
    });
  });

  adminClose = this.catchAsync(async (req: Request, res: Response) => {
    const data = await studyRoomService.closeRoom(req.params.id, true);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Study room closed",
      data,
    });
  });

  adminRemoveParticipant = this.catchAsync(
    async (req: Request, res: Response) => {
      await studyRoomService.removeParticipant(req.params.id, req.body.userId);
      this.sendResponse(res, {
        statusCode: HttpStatusCode.OK,
        success: true,
        message: "Participant removed",
        data: { success: true },
      });
    }
  );
}

export const studyRoomController = new StudyRoomController();
