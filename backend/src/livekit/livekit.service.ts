import { Injectable } from '@nestjs/common';
import { AccessToken } from 'livekit-server-sdk';

@Injectable()
export class LivekitService {
  private readonly apiKey = process.env.LIVEKIT_API_KEY ?? 'GABDOC_DEV_KEY';
  private readonly apiSecret =
    process.env.LIVEKIT_API_SECRET ?? 'GABDOC_DEV_SECRET_CHANGE_IN_PRODUCTION';
  private readonly livekitUrl =
    process.env.LIVEKIT_URL ?? 'ws://localhost:7880';

  getPublicUrl() {
    return this.livekitUrl;
  }

  async createParticipantToken(params: {
    roomName: string;
    identity: string;
    name: string;
    expiresAt: Date;
  }) {
    const ttlSeconds = Math.max(
      60,
      Math.floor((params.expiresAt.getTime() - Date.now()) / 1000),
    );
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity: params.identity,
      name: params.name,
      ttl: ttlSeconds,
    });
    at.addGrant({
      roomJoin: true,
      room: params.roomName,
      canPublish: true,
      canSubscribe: true,
    });
    const token = await at.toJwt();
    return { token, url: this.livekitUrl, roomName: params.roomName };
  }
}