import { Request, Response } from "express";
import BaseController from "@/shared/baseController";
import { HttpStatusCode } from "@/lib/httpStatus";
import { ExamTypeService } from "./exam-type.service";

class Controller extends BaseController {
  list = this.catchAsync(async (req: Request, res: Response) => {
    const data = await ExamTypeService.list(
      req.query.include_inactive === "true"
    );
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Exam types retrieved successfully",
      data,
    });
  });

  create = this.catchAsync(async (req: Request, res: Response) => {
    const data = await ExamTypeService.create(req.body, String(req.user?.id));
    this.sendResponse(res, {
      statusCode: HttpStatusCode.CREATED,
      success: true,
      message: "Exam type created successfully",
      data,
    });
  });

  update = this.catchAsync(async (req: Request, res: Response) => {
    const data = await ExamTypeService.update(req.params.id, req.body);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Exam type updated successfully",
      data,
    });
  });

  remove = this.catchAsync(async (req: Request, res: Response) => {
    const data = await ExamTypeService.remove(req.params.id);
    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Exam type deactivated successfully",
      data,
    });
  });
}

export const ExamTypeController = new Controller();
