import { Server as HttpServer } from "http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { envConfig } from "@/config/index";
import { IJWtPayload } from "@/interfaces/common.interface";
import { ADMIN_ROLE_VALUES } from "@/constants/roles";
import { setStudyRoomIo } from "./study-room.realtime";

export function initStudyRoomSocket(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: envConfig.cors_origins.length ? envConfig.cors_origins : true,
      credentials: true,
    },
    path: "/socket.io",
  });

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined)?.trim() ||
      (socket.handshake.headers.authorization as string | undefined)?.trim();
    if (!token) {
      return next(new Error("Unauthorized"));
    }
    try {
      const payload = jwt.verify(token, envConfig.jwt.secret) as IJWtPayload;
      socket.data.user = payload;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as IJWtPayload | undefined;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    if (
      ADMIN_ROLE_VALUES.includes(
        user.role as (typeof ADMIN_ROLE_VALUES)[number]
      )
    ) {
      socket.join("study-room:admin");
    }

    socket.on("study-room:subscribe", (roomId: string) => {
      if (typeof roomId === "string" && roomId) {
        socket.join(`study-room:${roomId}`);
      }
    });

    socket.on("study-room:unsubscribe", (roomId: string) => {
      if (typeof roomId === "string" && roomId) {
        socket.leave(`study-room:${roomId}`);
      }
    });
  });

  setStudyRoomIo(io);
  return io;
}
