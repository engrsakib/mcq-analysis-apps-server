# Study rooms (LiveKit)

Self-hosted audio study rooms: Express API, Redis admission, MongoDB persistence, Socket.IO realtime, and `livekit/livekit-server` in Docker.

## Start stack

```bash
# Mongo + Redis (existing)
cd server && docker compose up -d

# LiveKit (separate compose)
cd server/livekit && docker compose up -d
```

Optional combined:

```bash
cd server
docker compose -f docker-compose.yml -f livekit/docker-compose.yml up -d
```

## Environment (API)

See `server/.env.example`:

| Variable | Purpose |
| -------- | ------- |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | Must match `server/livekit/livekit.yaml` keys |
| `LIVEKIT_INTERNAL_URL` | Server SDK → LiveKit (e.g. `ws://127.0.0.1:7880`) |
| `LIVEKIT_PUBLIC_URL` | Returned to clients (browser/emulator LAN IP in dev) |
| `LIVEKIT_WEBHOOK_API_KEY` | Webhook auth (configure in LiveKit) |
| `STUDY_ROOM_MAX_CAPACITY` | Hard cap (default 20) |
| `STUDY_ROOM_ADMISSION_TTL_SEC` | Reservation TTL before connect |
| `REDIS_URL` | Required for join; **fail-closed** if unavailable |

Webhook URL: `{SERVER_BASE_URL}/api/v1/webhooks/livekit`

## Admission design

- Redis keys: `sr:{roomId}:connected` (SET), `sr:{roomId}:reserved` (ZSET with expiry scores).
- Lua script reserves a seat atomically; overflow → HTTP **409** `{ code: "ROOM_FULL" }`.
- LiveKit webhooks (`participant_joined` / `participant_left` / `room_finished`) reconcile Mongo `StudyRoomSession` and Redis.
- Occupancy for UI comes from the server (never client-side counts alone).

## Clients

| Client | Path | Notes |
| ------ | ---- | ----- |
| Admin | `frontend/bcs-test-app-frontend` → `/dashboard/study-rooms` | Socket.IO + 30s poll on disconnect |
| Student web | `student-web` → `/study-rooms` | `livekit-client`, Socket.IO |
| Flutter | `exam-hub` → Settings → Study Room | `livekit_client`, API via Dio |

### Connection matrix (dev)

- **Web desktop:** `LIVEKIT_PUBLIC_URL=ws://localhost:7880`
- **Android emulator:** `ws://10.0.2.2:7880`
- **Physical device:** LAN IP of host, ports 7880/7881 + UDP range (see `server/livekit/README.md`)
- **Production:** WSS/TLS on reverse proxy; set `NEXT_PUBLIC_SOCKET_URL` if API host differs from Socket.IO origin

Student web env (`student-web/.env.example`):

- `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_SOCKET_URL` (optional; derived from API host if omitted)
- `NEXT_PUBLIC_LIVEKIT_URL` (optional override; join response includes URL from API)

## Multi-instance API

- Scheduler: Redis lock `sr:scheduler:lock` (55s TTL).
- Socket.IO: optional `@socket.io/redis-adapter` for horizontal scale (single instance works without it).

## Tests

```bash
cd server
npm test                 # Vitest: validation, utils, Redis admission (25 parallel)
npm run test:study-room-load  # LiveKit load script (needs tokens + running stack)
```

## Troubleshooting

- **Join always fails:** Check Redis ping and `REDIS_URL`.
- **Connected but no audio:** Mic permission; verify TURN/firewall for devices off-LAN.
- **Webhook drift:** Ensure LiveKit can reach `SERVER_BASE_URL`; verify signature keys.
- **Overbooking:** Should not occur with Redis enabled; if Redis down, joins are rejected by design.
