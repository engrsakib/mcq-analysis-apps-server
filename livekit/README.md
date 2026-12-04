# Self-hosted LiveKit (MCQ Analysis Study Rooms)

## Quick start (local)

1. Copy `.env.example` to `.env` and set secrets (API secret ≥ 32 chars).
2. Set `LIVEKIT_WEBHOOK_URL` to your API reachable from Docker (`host.docker.internal` on Windows/Mac Docker Desktop).
3. From this directory:

```bash
docker compose up -d
```

4. In the main server `.env`, set matching `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_INTERNAL_URL=ws://127.0.0.1:7880`, `LIVEKIT_PUBLIC_URL=ws://localhost:7880`.

## Client URLs

| Client | `LIVEKIT_PUBLIC_URL` |
|--------|----------------------|
| Web browser (same machine) | `ws://localhost:7880` |
| Android emulator | `ws://10.0.2.2:7880` |
| Physical phone (LAN) | `ws://<your-lan-ip>:7880` |
| Production | `wss://livekit.yourdomain.com` |

## Production

- Terminate TLS at reverse proxy (nginx/Caddy) and expose **WSS**.
- Open UDP range (or configure TURN/coturn profile) for NAT traversal.
- Restrict LiveKit ports to application subnets; never expose API secret to clients.
- Webhook must hit `POST /api/v1/webhooks/livekit` with signature verification enabled.

## Compose with Mongo/Redis

From `server/`:

```bash
docker compose -f docker-compose.yml -f livekit/docker-compose.yml up -d
```
