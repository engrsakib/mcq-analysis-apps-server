import { Router } from "express";
import { studyRoomWebhookController } from "./study-room.webhook.controller";

const router = Router();

router.post("/livekit", studyRoomWebhookController.handleLivekit);

export const StudyRoomWebhookRoutes = router;
