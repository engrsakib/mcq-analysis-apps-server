import { Router } from "express";
import { publicStatsController } from "./public-stats.controller";

const router = Router();

router.get("/platform-stats", publicStatsController.getPlatformStats);

export const PublicStatsRoutes = router;
