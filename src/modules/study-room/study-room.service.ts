import { v4 as uuidv4 } from "uuid";
import ApiError from "@/middlewares/error";
import { HttpStatusCode } from "@/lib/httpStatus";
import { envConfig } from "@/config/index";
import { IJWtPayload } from "@/interfaces/common.interface";
import { ADMIN_ROLE_VALUES } from "@/constants/roles";
import { StudyRoomStatus, StudyRoomSessionState } from "./study-room.interface";
import { StudyRoomModel } from "./study-room.model";
import { StudyRoomSessionModel } from "./study-room-session.model";
import { StudyRoomMessageModel } from "./study-room-message.model";
import { studyRoomAdmissionService } from "./study-room.admission.service";
import { studyRoomLivekitService } from "./study-room.livekit.service";
import { studyRoomRateLimitService } from "./study-room.rate-limit.service";
import {
  emitStudyRoomEvent,
  STUDY_ROOM_SOCKET_EVENTS,
} from "./study-room.realtime";
import { clampMaxParticipants, sanitizeMessage } from "./study-room.utils";

function isAppUser(role: string) {
  return role === "student" || role === "customer";
}

async function mapRoomPublic(room: any, occupancy?: number) {
  const occ =
    occupancy ??
    (await studyRoomAdmissionService.getOccupancy(String(room._id)));
  return {
    id: String(room._id),
    title: room.title,
    description: room.description,
    topic: room.topic,
    guidelines: room.guidelines,
    status: room.status,
    maxParticipants: room.maxParticipants,
    participantCount: occ,
    scheduledStartAt: room.scheduledStartAt,
    scheduledEndAt: room.scheduledEndAt,
    scheduleType: room.scheduleType,
    scheduleStartDate: room.scheduleStartDate,
    scheduleEndDate: room.scheduleEndDate,
    dailyStartTime: room.dailyStartTime,
    dailyEndTime: room.dailyEndTime,
    actualStartedAt: room.actualStartedAt,
    actualEndedAt: room.actualEndedAt,
    createdAt: room.createdAt,
  };
}

class StudyRoomService {
  async createRooms(adminId: string, rooms: Record<string, unknown>[]) {
    const created = [];
    for (const room of rooms) {
      created.push(await this.createRoom(adminId, room));
    }
    return created;
  }

  async createRoom(adminId: string, body: Record<string, unknown>) {
    const maxParticipants = clampMaxParticipants(
      Number(body.maxParticipants ?? envConfig.studyRoom.default_capacity)
    );
    const scheduledStartAt = body.scheduledStartAt
      ? new Date(String(body.scheduledStartAt))
      : undefined;
    const scheduledEndAt = body.scheduledEndAt
      ? new Date(String(body.scheduledEndAt))
      : undefined;
    if (
      scheduledStartAt &&
      scheduledEndAt &&
      scheduledEndAt <= scheduledStartAt
    ) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        "Closing time must be after opening time"
      );
    }

    const livekitRoomName = `sr_${uuidv4().replace(/-/g, "")}`;
    const now = new Date();
    let status = StudyRoomStatus.SCHEDULED;
    if (body.openImmediately === true) {
      status = StudyRoomStatus.ACTIVE;
    } else if (scheduledStartAt && scheduledStartAt <= now) {
      status = StudyRoomStatus.ACTIVE;
    }

    const room = await StudyRoomModel.create({
      title: body.title,
      description: body.description ?? "",
      topic: body.topic ?? "",
      guidelines: body.guidelines ?? "",
      createdBy: adminId,
      status,
      maxParticipants,
      scheduledStartAt,
      scheduledEndAt,
      scheduleType: body.scheduleType,
      scheduleStartDate: body.scheduleStartDate,
      scheduleEndDate: body.scheduleEndDate,
      dailyStartTime: body.dailyStartTime,
      dailyEndTime: body.dailyEndTime,
      actualStartedAt: status === StudyRoomStatus.ACTIVE ? now : undefined,
      livekitRoomName,
      manualStatusOverride: body.openImmediately === true,
    });

    if (status === StudyRoomStatus.ACTIVE) {
      await studyRoomLivekitService.ensureRoom(livekitRoomName);
    }

    const mapped = await mapRoomPublic(room.toObject());
    emitStudyRoomEvent(STUDY_ROOM_SOCKET_EVENTS.CREATED, mapped, {
      admin: true,
    });
    return mapped;
  }

  async listForStudents() {
    const rooms = await StudyRoomModel.find({
      isDeleted: false,
      status: { $in: [StudyRoomStatus.ACTIVE, StudyRoomStatus.SCHEDULED] },
    })
      .sort({ status: 1, scheduledStartAt: 1, createdAt: -1 })
      .lean();

    return Promise.all(rooms.map((r) => mapRoomPublic(r)));
  }

  async listActive() {
    const rooms = await StudyRoomModel.find({
      isDeleted: false,
      status: StudyRoomStatus.ACTIVE,
    })
      .sort({ actualStartedAt: -1 })
      .lean();
    return Promise.all(rooms.map((r) => mapRoomPublic(r)));
  }

  async listUpcoming() {
    const rooms = await StudyRoomModel.find({
      isDeleted: false,
      status: StudyRoomStatus.SCHEDULED,
    })
      .sort({ scheduledStartAt: 1 })
      .lean();
    return Promise.all(rooms.map((r) => mapRoomPublic(r)));
  }

  async getByIdForUser(roomId: string) {
    const room = await StudyRoomModel.findOne({
      _id: roomId,
      isDeleted: false,
    }).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    return mapRoomPublic(room);
  }

  async adminList(query: { status?: string; page?: number; limit?: number }) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const filter: Record<string, unknown> = { isDeleted: false };
    if (query.status) filter.status = query.status;

    const [items, total] = await Promise.all([
      StudyRoomModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StudyRoomModel.countDocuments(filter),
    ]);

    const mapped = await Promise.all(items.map((r) => mapRoomPublic(r)));
    const overview = await this.adminOverview();
    return { overview, meta: { page, limit, total }, data: mapped };
  }

  async adminOverview() {
    const [total, active, scheduled, closed] = await Promise.all([
      StudyRoomModel.countDocuments({ isDeleted: false }),
      StudyRoomModel.countDocuments({
        isDeleted: false,
        status: StudyRoomStatus.ACTIVE,
      }),
      StudyRoomModel.countDocuments({
        isDeleted: false,
        status: StudyRoomStatus.SCHEDULED,
      }),
      StudyRoomModel.countDocuments({
        isDeleted: false,
        status: StudyRoomStatus.CLOSED,
      }),
    ]);
    const activeRooms = await StudyRoomModel.find({
      status: StudyRoomStatus.ACTIVE,
      isDeleted: false,
    }).select("_id");
    let connectedParticipants = 0;
    for (const r of activeRooms) {
      connectedParticipants += await studyRoomAdmissionService.getOccupancy(
        String(r._id)
      );
    }
    return { total, active, scheduled, closed, connectedParticipants };
  }

  async adminGet(roomId: string) {
    const room = await StudyRoomModel.findOne({
      _id: roomId,
      isDeleted: false,
    }).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    const sessions = await StudyRoomSessionModel.find({
      roomId,
      state: {
        $in: [StudyRoomSessionState.CONNECTED, StudyRoomSessionState.RESERVED],
      },
    }).lean();
    return {
      room: await mapRoomPublic(room),
      participants: sessions.map((s) => ({
        userId: String(s.userId),
        userName: s.userName,
        state: s.state,
        livekitIdentity: s.livekitIdentity,
        connectedAt: s.connectedAt,
        reservedAt: s.reservedAt,
      })),
    };
  }

  async adminUpdate(roomId: string, body: Record<string, unknown>) {
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title;
    if (body.description !== undefined) updates.description = body.description;
    if (body.topic !== undefined) updates.topic = body.topic;
    if (body.guidelines !== undefined) updates.guidelines = body.guidelines;
    if (body.maxParticipants !== undefined) {
      updates.maxParticipants = clampMaxParticipants(
        Number(body.maxParticipants)
      );
    }
    if (body.scheduledStartAt !== undefined) {
      updates.scheduledStartAt = new Date(String(body.scheduledStartAt));
    }
    if (body.scheduledEndAt !== undefined) {
      updates.scheduledEndAt = new Date(String(body.scheduledEndAt));
    }

    const room = await StudyRoomModel.findOneAndUpdate(
      { _id: roomId, isDeleted: false },
      { $set: updates },
      { new: true }
    ).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    const mapped = await mapRoomPublic(room);
    emitStudyRoomEvent(STUDY_ROOM_SOCKET_EVENTS.UPDATED, mapped, {
      admin: true,
      roomChannel: `study-room:${roomId}`,
    });
    return mapped;
  }

  async adminDelete(roomId: string) {
    const room = await StudyRoomModel.findOneAndUpdate(
      { _id: roomId, isDeleted: false },
      { $set: { isDeleted: true, status: StudyRoomStatus.CANCELLED } },
      { new: true }
    ).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    await studyRoomLivekitService.deleteRoom(room.livekitRoomName);
    await studyRoomAdmissionService.clearRoom(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.DELETED,
      { id: roomId },
      {
        admin: true,
      }
    );
    return { id: roomId };
  }

  async openRoom(roomId: string, manual = true) {
    const now = new Date();
    const activeCount = await StudyRoomModel.countDocuments({
      isDeleted: false,
      status: StudyRoomStatus.ACTIVE,
      _id: { $ne: roomId },
    });
    if (activeCount >= envConfig.studyRoom.max_active_rooms) {
      throw new ApiError(
        HttpStatusCode.CONFLICT,
        `At most ${envConfig.studyRoom.max_active_rooms} study rooms can be active at once`
      );
    }
    const room = await StudyRoomModel.findOneAndUpdate(
      { _id: roomId, isDeleted: false },
      {
        $set: {
          status: StudyRoomStatus.ACTIVE,
          actualStartedAt: now,
          manualStatusOverride: manual,
        },
      },
      { new: true }
    ).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    await studyRoomLivekitService.ensureRoom(room.livekitRoomName);
    const mapped = await mapRoomPublic(room);
    emitStudyRoomEvent(STUDY_ROOM_SOCKET_EVENTS.OPENED, mapped, {
      admin: true,
      roomChannel: `study-room:${roomId}`,
    });
    return mapped;
  }

  async closeRoom(roomId: string, manual = true) {
    const now = new Date();
    const room = await StudyRoomModel.findOneAndUpdate(
      { _id: roomId, isDeleted: false },
      {
        $set: {
          status: StudyRoomStatus.CLOSED,
          actualEndedAt: now,
          manualStatusOverride: manual,
        },
      },
      { new: true }
    ).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    await studyRoomLivekitService.deleteRoom(room.livekitRoomName);
    await StudyRoomSessionModel.updateMany(
      { roomId, state: { $ne: StudyRoomSessionState.LEFT } },
      { $set: { state: StudyRoomSessionState.LEFT, leftAt: now } }
    );
    await studyRoomAdmissionService.clearRoom(roomId);
    const mapped = await mapRoomPublic(room);
    emitStudyRoomEvent(STUDY_ROOM_SOCKET_EVENTS.CLOSED, mapped, {
      admin: true,
      roomChannel: `study-room:${roomId}`,
    });
    return mapped;
  }

  async joinRoom(roomId: string, user: IJWtPayload) {
    if (!isAppUser(user.role)) {
      throw new ApiError(HttpStatusCode.FORBIDDEN, "Only students may join");
    }
    const room = await StudyRoomModel.findOne({
      _id: roomId,
      isDeleted: false,
    }).lean();
    if (!room) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Study room not found");
    }
    if (room.status !== StudyRoomStatus.ACTIVE) {
      throw new ApiError(
        HttpStatusCode.BAD_REQUEST,
        room.status === StudyRoomStatus.SCHEDULED
          ? "This room is not open yet"
          : "This room is closed"
      );
    }

    const userId = String(user.id);
    await studyRoomRateLimitService.assertJoinAllowed(roomId, userId);
    const reserve = await studyRoomAdmissionService.reserveSeat(
      roomId,
      userId,
      room.maxParticipants
    );
    if (reserve === "redis_unavailable") {
      throw new ApiError(
        HttpStatusCode.SERVICE_UNAVAILABLE,
        "Admission service unavailable"
      );
    }
    if (reserve === "full") {
      throw new ApiError(
        HttpStatusCode.CONFLICT,
        "This study room has reached its maximum participant capacity.",
        { code: "ROOM_FULL" }
      );
    }

    const identity = `u_${userId}`;
    const expiresAt = new Date(
      Date.now() + envConfig.studyRoom.admission_ttl_sec * 1000
    );
    await StudyRoomSessionModel.findOneAndUpdate(
      { roomId, userId },
      {
        $set: {
          userName: user.name || user.phone_number,
          livekitIdentity: identity,
          state: StudyRoomSessionState.RESERVED,
          reservedAt: new Date(),
          reservationExpiresAt: expiresAt,
        },
        $unset: { leftAt: 1 },
      },
      { upsert: true, new: true }
    );

    await studyRoomLivekitService.ensureRoom(room.livekitRoomName);
    const token = await studyRoomLivekitService.createJoinToken({
      roomName: room.livekitRoomName,
      identity,
      name: user.name || user.phone_number,
    });

    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.CAPACITY_UPDATED,
      {
        roomId,
        participantCount: occupancy,
        maxParticipants: room.maxParticipants,
      },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );

    return {
      token,
      livekitUrl: studyRoomLivekitService.getPublicUrl(),
      roomName: room.livekitRoomName,
      identity,
      room: await mapRoomPublic(room, occupancy),
    };
  }

  async leaveRoom(roomId: string, user: IJWtPayload) {
    const userId = String(user.id);
    await studyRoomAdmissionService.markDisconnected(roomId, userId);
    await StudyRoomSessionModel.updateOne(
      { roomId, userId },
      {
        $set: {
          state: StudyRoomSessionState.LEFT,
          leftAt: new Date(),
        },
      }
    );
    const room = await StudyRoomModel.findById(roomId).lean();
    if (room) {
      try {
        await studyRoomLivekitService.removeParticipant(
          room.livekitRoomName,
          `u_${userId}`
        );
      } catch {
        /* ignore */
      }
    }
    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.PARTICIPANT_LEFT,
      { roomId, userId, participantCount: occupancy },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );
    return { success: true };
  }

  async releaseAdmission(roomId: string, user: IJWtPayload) {
    const userId = String(user.id);
    await studyRoomAdmissionService.releaseReservation(roomId, userId);
    await StudyRoomSessionModel.updateOne(
      { roomId, userId, state: StudyRoomSessionState.RESERVED },
      { $set: { state: StudyRoomSessionState.LEFT, leftAt: new Date() } }
    );
    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.CAPACITY_UPDATED,
      { roomId, participantCount: occupancy },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );
    return { success: true };
  }

  async removeParticipant(roomId: string, targetUserId: string) {
    await studyRoomAdmissionService.markDisconnected(roomId, targetUserId);
    await StudyRoomSessionModel.updateOne(
      { roomId, userId: targetUserId },
      {
        $set: {
          state: StudyRoomSessionState.REMOVED,
          leftAt: new Date(),
        },
      }
    );
    const room = await StudyRoomModel.findById(roomId).lean();
    if (room) {
      await studyRoomLivekitService.removeParticipant(
        room.livekitRoomName,
        `u_${targetUserId}`
      );
    }
    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.PARTICIPANT_LEFT,
      {
        roomId,
        userId: targetUserId,
        participantCount: occupancy,
        removed: true,
      },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );
    return { success: true };
  }

  async handleParticipantJoined(roomName: string, identity: string) {
    const room = await StudyRoomModel.findOne({
      livekitRoomName: roomName,
    }).lean();
    if (!room) return;
    const userId = identity.startsWith("u_") ? identity.slice(2) : identity;
    const roomId = String(room._id);
    await studyRoomAdmissionService.markConnected(roomId, userId);
    await StudyRoomSessionModel.updateOne(
      { roomId, userId },
      {
        $set: {
          state: StudyRoomSessionState.CONNECTED,
          connectedAt: new Date(),
        },
      }
    );
    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.PARTICIPANT_JOINED,
      { roomId, userId, participantCount: occupancy },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );
  }

  async handleParticipantLeft(roomName: string, identity: string) {
    const room = await StudyRoomModel.findOne({
      livekitRoomName: roomName,
    }).lean();
    if (!room) return;
    const userId = identity.startsWith("u_") ? identity.slice(2) : identity;
    const roomId = String(room._id);
    await studyRoomAdmissionService.markDisconnected(roomId, userId);
    await StudyRoomSessionModel.updateOne(
      { roomId, userId },
      { $set: { state: StudyRoomSessionState.LEFT, leftAt: new Date() } }
    );
    const occupancy = await studyRoomAdmissionService.getOccupancy(roomId);
    emitStudyRoomEvent(
      STUDY_ROOM_SOCKET_EVENTS.PARTICIPANT_LEFT,
      { roomId, userId, participantCount: occupancy },
      { roomChannel: `study-room:${roomId}`, admin: true }
    );
  }

  async listMessages(roomId: string, user: IJWtPayload, page = 1, limit = 50) {
    const session = await StudyRoomSessionModel.findOne({
      roomId,
      userId: String(user.id),
      state: StudyRoomSessionState.CONNECTED,
    }).lean();
    if (!session && !ADMIN_ROLE_VALUES.includes(user.role as any)) {
      throw new ApiError(
        HttpStatusCode.FORBIDDEN,
        "Join the room to read chat"
      );
    }
    const messages = await StudyRoomMessageModel.find({ roomId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return messages.reverse().map((m) => ({
      id: String(m._id),
      senderName: m.senderName,
      body: m.body,
      createdAt: (m as any).createdAt,
      userId: String(m.userId),
    }));
  }

  async postMessage(roomId: string, user: IJWtPayload, body: string) {
    await studyRoomRateLimitService.assertChatAllowed(roomId, String(user.id));
    const clean = sanitizeMessage(body);
    if (!clean) {
      throw new ApiError(HttpStatusCode.BAD_REQUEST, "Message cannot be empty");
    }
    const session = await StudyRoomSessionModel.findOne({
      roomId,
      userId: String(user.id),
      state: StudyRoomSessionState.CONNECTED,
    }).lean();
    if (!session) {
      throw new ApiError(
        HttpStatusCode.FORBIDDEN,
        "Connect to the room to chat"
      );
    }
    const doc = await StudyRoomMessageModel.create({
      roomId,
      userId: String(user.id),
      senderName: user.name || user.phone_number,
      body: clean,
    });
    const payload = {
      id: String(doc._id),
      roomId,
      senderName: doc.senderName,
      body: doc.body,
      createdAt: (doc as any).createdAt,
      userId: String(doc.userId),
    };
    emitStudyRoomEvent(STUDY_ROOM_SOCKET_EVENTS.MESSAGE, payload, {
      roomChannel: `study-room:${roomId}`,
    });
    return payload;
  }
}

export const studyRoomService = new StudyRoomService();
