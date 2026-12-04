import { Request, Response } from "express";
import { WebhookReceiver } from "livekit-server-sdk";
import { envConfig } from "@/config/index";
import BaseController from "@/shared/baseController";
import { HttpStatusCode } from "@/lib/httpStatus";
import { studyRoomService } from "./study-room.service";

const receiver = new WebhookReceiver(
  envConfig.livekit.api_key,
  envConfig.livekit.api_secret
);

class StudyRoomWebhookController extends BaseController {
  handleLivekit = this.catchAsync(async (req: Request, res: Response) => {
    const authHeader = req.get("Authorization") || "";
    const body =
      typeof req.body === "string" ? req.body : String(req.body ?? "");

    let event;
    try {
      event = await receiver.receive(body, authHeader);
    } catch {
      res.status(HttpStatusCode.UNAUTHORIZED).json({
        success: false,
        message: "Invalid webhook signature",
      });
      return;
    }

    if (
      event.event === "participant_joined" &&
      event.room?.name &&
      event.participant?.identity
    ) {
      await studyRoomService.handleParticipantJoined(
        event.room.name,
        event.participant.identity
      );
    }
    if (
      event.event === "participant_left" &&
      event.room?.name &&
      event.participant?.identity
    ) {
      await studyRoomService.handleParticipantLeft(
        event.room.name,
        event.participant.identity
      );
    }
    if (event.event === "room_finished" && event.room?.name) {
      const room = event.room.name;
      await studyRoomService.handleParticipantLeft(room, "");
    }

    this.sendResponse(res, {
      statusCode: HttpStatusCode.OK,
      success: true,
      message: "Webhook processed",
      data: null,
    });
  });
}

export const studyRoomWebhookController = new StudyRoomWebhookController();
