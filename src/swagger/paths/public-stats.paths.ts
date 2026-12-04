import { securityRequirements } from "../components/security";
import { successResponse } from "../utils/helpers";

const platformStatsExample = {
  registeredStudents: 1250,
  examAttempts: 34000,
  routinesAndLiveClasses: 120,
  generatedAt: "2026-03-24T12:00:00.000Z",
};

export const publicStatsPaths = {
  "/public/platform-stats": {
    get: {
      tags: ["Public"],
      summary: "Public platform statistics",
      description:
        "Aggregate counts for marketing/docs pages: registered students, exam attempts, and active routines plus YouTube catalog entries. No authentication required.",
      operationId: "getPublicPlatformStats",
      security: securityRequirements.public,
      responses: {
        "200": successResponse(
          200,
          "Platform stats retrieved successfully",
          platformStatsExample
        ),
      },
    },
  },
};
