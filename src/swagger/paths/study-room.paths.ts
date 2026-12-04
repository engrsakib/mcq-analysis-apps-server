import { securityRequirements } from "../components/security";
import { successResponse } from "../utils/helpers";

export const studyRoomPaths = {
  "/study-room": {
    get: {
      tags: ["Study Room"],
      summary: "List study rooms (students)",
      security: securityRequirements.authenticated,
      operationId: "listStudyRooms",
      responses: {
        "200": successResponse(200, "Study rooms retrieved", []),
      },
    },
    post: {
      tags: ["Study Room"],
      summary: "Create study room (admin)",
      security: securityRequirements.authenticated,
      operationId: "createStudyRoom",
      responses: {
        "201": successResponse(201, "Study room created", {}),
      },
    },
  },
  "/study-room/{id}/join": {
    post: {
      tags: ["Study Room"],
      summary: "Join study room (atomic admission + LiveKit token)",
      security: securityRequirements.authenticated,
      operationId: "joinStudyRoom",
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string" } },
      ],
      responses: {
        "200": successResponse(200, "Joined study room", {}),
        "409": successResponse(409, "Room full", { code: "ROOM_FULL" }),
      },
    },
  },
  "/webhooks/livekit": {
    post: {
      tags: ["Study Room"],
      summary: "LiveKit webhook receiver",
      security: securityRequirements.public,
      operationId: "livekitWebhook",
      responses: {
        "200": successResponse(200, "OK", {}),
      },
    },
  },
};
