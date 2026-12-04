import type { Server } from "socket.io";

let io: Server | null = null;

export function setStudyRoomIo(server: Server) {
  io = server;
}

export function getStudyRoomIo(): Server | null {
  return io;
}

export function emitStudyRoomEvent(
  event: string,
  payload: unknown,
  target?: { roomChannel?: string; admin?: boolean }
) {
  if (!io) return;
  if (target?.roomChannel) {
    io.to(target.roomChannel).emit(event, payload);
  }
  if (target?.admin) {
    io.to("study-room:admin").emit(event, payload);
  }
  if (!target?.roomChannel && !target?.admin) {
    io.emit(event, payload);
  }
}

export const STUDY_ROOM_SOCKET_EVENTS = {
  CREATED: "study-room:created",
  UPDATED: "study-room:updated",
  OPENED: "study-room:opened",
  CLOSED: "study-room:closed",
  DELETED: "study-room:deleted",
  PARTICIPANT_JOINED: "study-room:participant-joined",
  PARTICIPANT_LEFT: "study-room:participant-left",
  CAPACITY_UPDATED: "study-room:capacity-updated",
  MESSAGE: "study-room:message",
} as const;
