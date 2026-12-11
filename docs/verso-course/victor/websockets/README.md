# Real time with WebSockets

> Defence row 13, Real-time features via WebSockets (Major, 2 points): the socket.io gateway on
> `/ws`, its handshake, rooms, events and checks, and the tab's socket with its reconnect loop.

## In one minute

- **Three ways to talk.** REST for reads and most writes. A socket only where several clients must
  see a change: messages, online status, live course and friend updates. SSE only for the tutor.
- **One socket per tab** on `/ws`, same origin as the page. Its session cookie is the only
  credential: our `SessionIoAdapter` runs express-session on the handshake. Then: same Origin,
  account still exists, at most 20 sockets per session.
- **Rooms, never a broadcast.** Each socket joins `user:<id>` (to send) and `session:<sid>` (to
  close). `SocketsService.toUser()` is the only way the API sends.
- **Most events say "read again", not the data.** The page calls `router.refresh()` and the server
  renders it again. Services emit after the database commit.
- **Every inbound event is screened by hand** (Nest guards and pipes do not run on sockets): 20 per
  event name per 10 s, 16 KiB, one Zod schema per event.
- **Sockets end with their session:** on logout, on every new session id, and by a 60 s sweep.
- **The tab reconnects quietly:** 1, 2, 4, 8, then 10 s, asks `/healthz/api` before each dial,
  shows **Reconnecting…**, and a page with `RefreshOn` refreshes once back.

## Words to know

| Word | Simple meaning |
| --- | --- |
| WebSocket | A connection that stays open. Both sides can send at any time. It starts as one HTTP request that "upgrades". |
| Socket.IO | A library on top of WebSocket: named events, acks and rooms. `socket.io` in the API, `socket.io-client` in the web app. |
| engine.io | The transport layer inside Socket.IO. It answers the HTTP path (`/ws`) on the server. |
| Gateway | NestJS's class for socket events, like a controller for HTTP (`@WebSocketGateway`, `@SubscribeMessage`). |
| Handshake | The first HTTP request that opens the socket. It carries the cookie and the Origin header. |
| Room | A named group of sockets on the server. Emit to a room, and every socket in it gets the event. |
| Ack | A reply to one event: a callback the client passes as the last argument. |
| Backoff | A wait that grows after each failed retry. |

## How it works

### 1. Where the socket lives: `/ws`

"The gateway is mounted on `/ws`" means: engine.io listens on the HTTP path `/ws` (`SOCKET_PATH`)
of the API's own server (port 3001), not on Socket.IO's default `/socket.io`. Caddy routes by path:
`/api` and `/ws` go to `api:3001`, the pages go to Next.js. So the browser opens the socket on the
page's own origin, and the cookie goes with it. Caddy 2 handles the Upgrade inside `reverse_proxy`.

[apps/api/src/gateway/socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L97-L104)

```ts
export const GATEWAY_OPTIONS = {
  path: SOCKET_PATH,
  serveClient: false,
  // One transport: the handshake is a single upgrade and nothing long-polls.
  transports: ['websocket'],
  // Events are small; socket.io's 1 MB default would let 20 events be 20 MB of zod input.
  maxHttpBufferSize: 16_384,
} satisfies GatewayMetadata;
```

### 2. The handshake

Express runs the session middleware for every REST request. But engine.io answers `/ws` **before**
Express sees the request, so that middleware would never run on a handshake. So
[app.setup.ts](../../../../apps/api/src/app.setup.ts#L96-L99) gives Nest our `SessionIoAdapter`. It
extends Nest's default `IoAdapter`, builds the Socket.IO server as usual, then hands the same
middleware to engine.io (one line). Same `ft.sid` cookie, same Redis store.

[apps/api/src/gateway/session-io.adapter.ts](../../../../apps/api/src/gateway/session-io.adapter.ts#L19-L23)

```ts
  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.engine.use(this.session);
    return server;
  }
```

Then [authenticate()](../../../../apps/api/src/gateway/socket.gateway.ts#L133-L188), a Socket.IO
middleware set in `afterInit`, checks in this order:

1. **Origin:** the `Origin` header's host must equal the `Host` header (`sameOrigin()`).
2. **Session:** `socket.request.session.userId` must exist.
3. **Cap:** fewer than 20 sockets in the room `session:<sid>` (`SESSION_SOCKET_LIMIT`), before any query.
4. **Account:** the user row must still exist. The first socket of the day also writes today's UTC
   date to `User.lastActiveDay` (for "Recently active" on `/friends`).
5. **Rooms:** `socket.data = { userId, sessionId }`, then join `user:<id>` and `session:<sid>`.
6. **Session again, after the join:** if `sess:<sid>` is gone from Redis (a logout ran meanwhile),
   leave the rooms and refuse. So no logout can slip between the session read and the join.

A refusal is `next(new Error(code))`, for example `auth.sessionRequired`. The browser gets a
CONNECT_ERROR with that code, which it does not log. Once connected, the new socket alone gets a
snapshot: one `presence:update` per friend, then `friend:pending`, then `dm:unread` (always last).

### 3. Rooms and the one way to send

[apps/api/src/gateway/sockets.service.ts](../../../../apps/api/src/gateway/sockets.service.ts#L43-L51)

```ts
  toUser<E extends ServerEventName>(
    userId: string,
    event: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    if (!this.server) return;
    this.server.to(userRoom(userId)).emit(event, ...args);
    // ...
  }
```

`user:<id>` holds every tab and device of one user: `toUser()` sends there. `session:<sid>` holds the
tabs of one login: `closeSession()` disconnects it. The payload is typed from `ServerToClientEvents`
in `@ft/shared`, so a wrong payload does not compile.

### 4. The events

Names and Zod schemas: [packages/shared/src/events/socket.ts](../../../../packages/shared/src/events/socket.ts),
imported by both the API and the web app.

| Event | Direction | What it means |
| --- | --- | --- |
| `course:updated { lang }` | server → browser | "Read this course again": goal or level changed, or a lesson attempt closed |
| `friend:request`, `friend:accepted`, `friend:removed` `{ userId }` | server → browser | "Read your friends again". Sent to both users of the pair |
| `friend:pending { count, at }` | server → browser | How many friend requests wait on you |
| `presence:update { userId, status, at }` | server → browser | A friend went `online` or `offline` |
| `dm:message { userId, message }` | server → browser | A stored message, to both users (the sender's other tabs too) |
| `dm:unread { counts, at }` | server → browser | All your unread counts, as one snapshot |
| `app:error { code }` | server → browser | A client event was refused and had no ack. To that socket only |
| `dm:send { userId, text }` | browser → server | Send a message. The ack answers the stored message or an error code |
| `dm:read { userId }` | browser → server | "I have read what they sent me". The answer is a new `dm:unread` |

`RefreshOn` listens for these events and calls `router.refresh()`: the server renders the page
again from REST. Services emit **after** the commit, so the refresh never reads an old row.

[apps/api/src/lessons/attempts.service.ts](../../../../apps/api/src/lessons/attempts.service.ts#L279-L283)

```ts
    // After the commit, as in start.
    if (closed) {
      lessonAttempts.inc({ lang, event: 'completed' });
      this.sockets.toUser(user.id, SERVER_EVENTS.COURSE_UPDATED, { lang });
    }
```

The course page renders `<RefreshOn events={[SERVER_EVENTS.COURSE_UPDATED]} />`. So a lesson
finished in tab A updates tab B:

```mermaid
sequenceDiagram
    participant A as Tab A
    participant B as Tab B (course page)
    participant N as API (NestJS)
    participant P as Postgres
    Note over B,N: on load, B opened wss /ws with ft.sid and joined the user room
    A->>N: POST /api/courses/de/lessons/ID/attempt/pages/INDEX (through Caddy)
    N->>P: transaction, COMMIT (the attempt closes)
    N->>B: course:updated with lang de, to the user room, over the open socket
    N-->>A: 200 page result
    B->>B: RefreshOn calls router.refresh(), the server renders /en/learn/de again
```

### 5. Every inbound event is screened

Nest's global guards, pipes and filters do not run on socket events. And one socket is one HTTP
upgrade, through which a client could emit thousands of events. So frames are capped at 16 KiB
(`maxHttpBufferSize`), and `handleConnection` adds a Socket.IO middleware,
[screen()](../../../../apps/api/src/gateway/socket.gateway.ts#L280-L320), which sees every event:

- **Rate:** 20 events of each name per 10 s, per socket (`EVENT_LIMIT`, `EVENT_WINDOW_MS`). Each
  name has its own window, so reads never use up the budget for sends.
- **Shape:** exactly one payload (plus the ack), parsed by that event's Zod schema from
  `CLIENT_EVENT_SCHEMAS`. An unknown event has no schema, so it is refused.
- **Answer:** an error code, never a crash: through the ack if any, else `app:error` to that socket.

What a handler throws goes to `SocketExceptionFilter` (`@UseFilters` on `MessagesGateway`): a
service's coded `HttpException` keeps its code (`message.notFriends`), anything else is logged and
answered `server.unexpected`. On top of the screen, each account may send 30 `dm:send` and 100
`dm:read` a minute across all its sockets ([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts)).

### 6. Sockets end with their session

- **New session id:** signup, login, 2FA verify, 2FA enable and 2FA disable make a fresh session id,
  then call `closeSession(oldId)` ([auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts)).
- **Logout:** the session is deleted from Redis first, then `closeSession(ended)`. Only that
  session's sockets close, not the user's other devices.
- **Expiry:** every 60 s, `closeEndedSessions()` asks Redis `EXISTS sess:<sid>` for each open
  socket's session (known keys, never a scan) and closes the sockets of the ones that are gone.

On the client, a server close (`io server disconnect`) gives one quiet retry after 1 s. A replaced
session reconnects with the new cookie. An ended one is refused with `auth.sessionRequired`: the tab
becomes `signedOut`, `ConnectionStatus` calls `router.refresh()`, and a guarded page goes to `/login`.

### 7. The client: one socket per tab

The socket lives in module scope in `tab-socket.ts`, not in a React provider. `SessionNav` renders
`ConnectionStatus` only for a signed-in user, and it calls `connectSocket()`. `tab-socket.ts` is the
only file of the web app that imports `socket.io-client`.

[apps/web/components/realtime/tab-socket.ts](../../../../apps/web/components/realtime/tab-socket.ts#L108-L119)

```ts
    const created: TabSocket = io({
      path: '/ws',
      // ...
      transports: ['websocket'],
      autoConnect: false,
      // Our own loop above instead, so nothing dials while the API is down.
      reconnection: false,
      // ...
      closeOnBeforeunload: true,
    });
```

`closeOnBeforeunload` closes the socket cleanly when a page unloads, so Firefox logs nothing. When
the connection is lost, the tab runs its own loop:

1. The status becomes `reconnecting`, so the **Reconnecting…** pill shows
   ([connection-status.tsx](../../../../apps/web/components/realtime/connection-status.tsx#L42-L46)).
2. Wait `backoffMs(attempt)`: 1, 2, 4, 8, then 10 s, each times a random factor from 0.75 to 1.25.
3. Ask `/healthz/api` ([route.ts](../../../../apps/web/app/healthz/api/route.ts)), a Next.js route
   that always answers 200 with `{ "api": "up" }` or `{ "api": "down" }`.
4. If up, dial. If down, wait the next, longer step and ask again.
5. On `connect`: reset the attempts, set `connected`. A page with `RefreshOn` refreshes once, since
   events sent while away were not received. The connect snapshot puts dots and badges right.

[apps/web/lib/realtime/reconnect.ts](../../../../apps/web/lib/realtime/reconnect.ts#L14-L17)

```ts
/** 1, 2, 4, 8, then 10 s, each spread by a quarter so tabs do not dial in step. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  return Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** attempt) * (0.75 + random() / 2);
}
```

### 8. Online status, in a few lines

[apps/api/src/presence/presence.service.ts](../../../../apps/api/src/presence/presence.service.ts#L33-L36)

```ts
  async connected(userId: string): Promise<boolean> {
    const count = await this.redis.client.incr(presenceKey(userId));
    return count === 1;
  }
```

- Redis keeps a counter per user, `presence:<id>`. `INCR` returns the new count. **`count === 1`
  means this is the user's only socket: they just came online**, so the gateway tells their friends.
- A closed socket comes off the count (`DECR`) only after 10 s (`PRESENCE_GRACE_MS`). A reload's new
  socket arrives within that time, so friends see nothing. `offline` goes out when the count is 0.
- Only accepted friends get `presence:update`. At boot every `presence:*` key is deleted.

## Why we built it this way

**Why Socket.IO and not raw WebSocket?** Raw WebSocket only moves unnamed messages. Socket.IO adds
named events, acks and rooms, which we use everywhere. NestJS wraps it as gateways, like controllers
for HTTP. See [api/09 §Socket.IO](../../../api/09-social-and-realtime.md#socketio).

**Why `/ws` and not the default `/socket.io`?** Caddy routes by path: on `/socket.io` the handshake
would reach Next.js. One origin also means a first-party cookie and no CORS. See
[realtime.md §2](../../../architecture/realtime.md#2-through-caddy).

**Why only the `websocket` transport, and not long-polling?** The handshake is one upgrade and no
request stays open as a poll. A polled 502 would be a console error, and the subject wants none.

**Why our own adapter, and not a token in the handshake?** engine.io answers `/ws` before Express,
so `app.use(sessionMiddleware)` never sees the handshake. `SessionIoAdapter` hands it to engine.io:
the `httpOnly` cookie stays the only credential, no second login. This is Nest's adapter, which
creates the Socket.IO server. Socket.IO's room adapter (the in-memory rooms) stays the default. See
[api/02 Step 7](../../../api/02-boot-and-request-flow.md#step-7--sessions-on-websockets-too).

**Why check the Origin when the cookie already says who you are?** `ft.sid` is `SameSite=Lax`, and
same-site is not same-origin: a page on a sibling subdomain would send our cookie too. Browsers
always send `Origin` on a WebSocket. See [sameOrigin()](../../../../apps/api/src/gateway/socket.gateway.ts#L55-L67).

**Why refuse in a Socket.IO middleware, and not in `handleConnection`?** A refused socket then never
connects, and the browser gets a CONNECT_ERROR, which it does not log. An HTTP 401 on the upgrade
would be a console error. See [afterInit](../../../../apps/api/src/gateway/socket.gateway.ts#L121-L127).

**Why rooms per user, and not a broadcast?** One user has many tabs and devices: the room is all of
them, with no hand-kept map. `toUser()` addresses one user only, so nothing reaches everyone by
mistake. That is our "efficient broadcasting": each event reaches only the people it concerns.

**Why events without data?** Pages are rendered on the server from REST, the one source of truth,
so the tab keeps no second copy. Direct messages carry the message, because they are frequent and a
full refresh of `/chat` costs several API calls. See [realtime.md §1](../../../architecture/realtime.md#1-the-split).

**Why our own reconnect loop, and not Socket.IO's?** Socket.IO would dial the API directly, and a
failed WebSocket dial is a console error no code can hide. Our loop asks `/healthz/api` first
(always a 200) and dials only when the API is up.

**Why module scope, and not a React `SocketProvider`?** Route groups remount on navigation and the
root layout remounts on a language switch: a provider would drop the socket and its pending retry.
See [web/03 §8](../../../web/03-shell-components.md#8-the-live-connection-one-socket-per-tab).

**Why REST for reads and SSE for the tutor?** The socket has to earn its place: only surfaces with
several clients use it. Reads stay on REST, which works with server rendering. The tutor is one
learner and one answer, so SSE on a `POST` reuses the REST cookie, guards, pipe and error codes.

## Show it at the defence

Keep DevTools open on the Console tab. Run `make run` and open the address it prints
(`https://localhost` by default). Use a normal window (user A) and a private window (user B).

1. **Two tabs, one user.** Sign up as A, finish onboarding, and open `/en/learn/<lang>` in two tabs.
   In the first, change **Daily goal** in the **This course** box (narrow window: **My course**
   first). The second tab shows it without a reload. Same with **Level** and **Save**.
2. **Friends.** Sign up as B. Both open **Friends** (`/friends`) from the header menu. A types B's
   name in **Search by display name**, clicks **Search**, then **Add friend**. B sees A under
   **Requests received** at once, with a red badge on the menu button. B clicks **Accept**: both
   see the other under **Your friends** with a green dot (**Online**).
3. **A message.** A clicks **Message** next to B. B opens **Messages** (`/chat`). A types in
   **Write a message** and clicks **Send**: it appears on B's side at once, with an unread badge.
4. **Online status.** Reload B's page: A still sees green (10 s grace). Close B's window: about
   10 s later, B's dot turns grey (**Offline**). Sign B in again in a new private window: green.
5. **API restart.** With A on the course page, from the repo root:
   `docker compose restart --no-deps api`. **Reconnecting…** shows at the bottom, then goes away.
   No console error. A is still signed in, and a goal change from another tab shows again.
6. **Sign out.** In one tab of A, open the header menu and click **Sign out**. A's other tabs lose
   their socket, and a page that needs a session sends them to the login page.
7. **Optional, metrics.** `/grafana` (user `admin`, password: `grep GRAFANA_ADMIN_PASSWORD .env`),
   dashboard **API**, row **WebSocket**: **Open connections** (`ft_ws_connections`) follows the tabs.

## Tests

| File | What it proves |
| --- | --- |
| [gateway.e2e-spec.ts](../../../../apps/api/test/gateway.e2e-spec.ts) | Real Postgres and Redis: refuses no session, a forged cookie, another origin, a 21st socket; closes sockets on logout, new login, expiry, 2FA change; `course:updated` reaches only the user's sockets; unknown event gets `app:error`; the per-socket limit |
| [socket.gateway.spec.ts](../../../../apps/api/src/gateway/socket.gateway.spec.ts) | Handshake checks, the screen (unknown, invalid, flood, ack), presence on connect and disconnect, the connect snapshot, the sweep |
| [sockets.service.spec.ts](../../../../apps/api/src/gateway/sockets.service.spec.ts), [socket-exception.filter.spec.ts](../../../../apps/api/src/gateway/socket-exception.filter.spec.ts) | Emits reach the user's room only; `closeSession` closes that session only; a handler error becomes a code |
| [presence.service.spec.ts](../../../../apps/api/src/presence/presence.service.spec.ts) | Offline only after the grace period, no second online on a reload, the boot reset |
| [socket.test.ts](../../../../packages/shared/src/events/socket.test.ts) | No event uses a name Socket.IO reserves; every inbound event has a schema |
| [reconnect.test.ts](../../../../apps/web/lib/realtime/reconnect.test.ts) | Backoff values and jitter, what follows each kind of disconnect, the API probe |
| [live.spec.ts](../../../../e2e/tests/live.spec.ts) | A goal or level changed in one tab shows in the other, with no console error |
| [restart.spec.ts](../../../../e2e/tests/restart.spec.ts) | A real API restart: **Reconnecting…** shows, a new socket joins, live updates work again, clean console |

```sh
make test       # unit tests of the whole workspace
make ci         # every CI check, with db and redis, including the API e2e tests
make test-e2e   # Playwright on Chromium against the production stack, then the restart test
pnpm --filter @ft/api exec vitest run src/gateway src/presence   # only this part's API unit tests
```

## Questions an evaluator may ask

**What is Socket.IO, and where is the client?** A library on top of WebSocket with named events,
acks and rooms. The API uses `socket.io` through `@nestjs/platform-socket.io`. The web app lists
`socket.io-client` in `apps/web/package.json` and imports it only in `components/realtime/tab-socket.ts`.

**What does "mounted on `/ws`" mean?** engine.io answers the HTTP path `/ws` on the API (port 3001).
Caddy sends `/ws` and `/ws/*` there, and the client dials `io({ path: '/ws' })` on the same origin.

**What happens to open sockets on logout?** The session is deleted, then every socket in
`session:<sid>` is closed. Their quiet retry is refused, and a guarded page goes to `/login`.

**How do you rate-limit socket events?** Per socket: 20 of each event name per 10 s, 16 KiB per
frame. Per session: 20 sockets. Per account: 30 `dm:send` and 100 `dm:read` a minute.

**What does `count === 1` mean in presence?** `INCR` returns the user's new number of sockets. 1
means this is the only one: the user just came online, so friends are told. More: a tab was open.
A reload counts 2, because the old socket comes off only after 10 s: no second "online".

**What is the backoff for, and what would happen without it?** Socket.IO's own reconnection is off,
so our loop brings the socket back. The waits grow (1, 2, 4, 8 s) instead of a fast fixed pace for
a whole outage, and stop at 10 s so a tab finds the API soon after it is back. The random ±25% keeps
tabs from dialing in step: without it, tabs that lost the API together would all dial together.

**What about events sent while a tab was offline?** On reconnect, `RefreshOn` refreshes the page,
the open chat fetches its newest messages, and the connect snapshot resends dots and counts.

**Can you run two API instances?** One API instance is enough for our load; rooms live in its
memory. To run several, we would add the Socket.IO Redis adapter, which carries room emits through
Redis. The shared types already keep an `InterServerEvents` slot for it.

## Go deeper

- [modules/websockets.md](../../../modules/websockets.md#how-to-show-it-at-the-defence): the module
  page, the full demo and every test.
- [architecture/realtime.md §3](../../../architecture/realtime.md#3-the-websocket-gateway): the gateway
  rules, the handshake and every event in detail; §1 is the REST / socket / SSE split.
- [api/09 gateway files](../../../api/09-social-and-realtime.md#gatewaysocketgatewayts): the gateway
  line by line, and the [table of every socket event](../../../api/09-social-and-realtime.md#every-socket-event).
- [web/03 §8 to §10](../../../web/03-shell-components.md#8-the-live-connection-one-socket-per-tab):
  the tab socket and its retry loop, the pill and `RefreshOn`.
