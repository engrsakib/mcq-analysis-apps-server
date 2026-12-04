import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import { envConfig } from "@/config/index";

function getHttpUrl(wsUrl: string): string {
  return wsUrl.replace(/^ws/i, "http");
}

export class StudyRoomLivekitService {
  private get client() {
    const url = getHttpUrl(envConfig.livekit.internal_url);
    return new RoomServiceClient(
      url,
      envConfig.livekit.api_key,
      envConfig.livekit.api_secret
    );
  }

  async ensureRoom(roomName: string) {
    try {
      await this.client.createRoom({ name: roomName, emptyTimeout: 300 });
    } catch (error: any) {
      if (!String(error?.message || "").includes("already exists")) {
        throw error;
      }
    }
  }

  async deleteRoom(roomName: string) {
    try {
      await this.client.deleteRoom(roomName);
    } catch {
      /* room may already be gone */
    }
  }

  async removeParticipant(roomName: string, identity: string) {
    await this.client.removeParticipant(roomName, identity);
  }

  async listParticipants(roomName: string) {
    const participants = await this.client.listParticipants(roomName);
    return participants;
  }

  async createJoinToken(options: {
    roomName: string;
    identity: string;
    name: string;
  }): Promise<string> {
    const at = new AccessToken(
      envConfig.livekit.api_key,
      envConfig.livekit.api_secret,
      {
        identity: options.identity,
        name: options.name,
        ttl: envConfig.studyRoom.token_ttl_sec,
      }
    );
    at.addGrant({
      roomJoin: true,
      room: options.roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    return await at.toJwt();
  }

  getPublicUrl() {
    return envConfig.livekit.public_url;
  }
}

export const studyRoomLivekitService = new StudyRoomLivekitService();
