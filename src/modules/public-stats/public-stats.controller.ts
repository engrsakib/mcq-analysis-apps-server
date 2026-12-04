import { Request, Response } from "express";
import BaseController from "@/shared/baseController";
import { HttpStatusCode } from "@/lib/httpStatus";
import { publicStatsService } from "./public-stats.service";

class PublicStatsController extends BaseController {
  getPlatformStats = this.catchAsync(async (_req: Request, res: Response) => {
    const stats = await publicStatsService.getPlatformStats();

    res.set("Cache-Control", "public, max-age=300");

    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Platform stats retrieved successfully",
      data: stats,
    });
  });
}

export const publicStatsController = new PublicStatsController();
