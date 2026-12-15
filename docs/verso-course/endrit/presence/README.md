# Online status: the friends' green dot

> PR: **#195** ("feat: #157 online status", squash `477b3d4`). All 10 original commits of the PR are mine (`VYAntares`). Two of them answer reviews from Victor and Bastian.
> **My files (created in #195)**: [presence.service.ts](../../../../apps/api/src/presence/presence.service.ts) and its [test](../../../../apps/api/src/presence/presence.service.spec.ts), [presence.module.ts](../../../../apps/api/src/presence/presence.module.ts), [friend-ids.ts](../../../../apps/api/src/friends/friend-ids.ts) (the `friendIds` function), [presence-dot.tsx](../../../../apps/web/components/realtime/presence-dot.tsx) (the `PresenceDot` component), [lib/realtime/presence.ts](../../../../apps/web/lib/realtime/presence.ts) and its [test](../../../../apps/web/lib/realtime/presence.test.ts).
> **Not mine**: the real-time connection (WebSocket) is **Victor's** (VictorBro), PR **#181**: [socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts), [sockets.service.ts](../../../../apps/api/src/gateway/sockets.service.ts), [tab-socket.ts](../../../../apps/web/components/realtime/tab-socket.ts), the events in [socket.ts](../../../../packages/shared/src/events/socket.ts). Friends are his too (#189, #193): [friends.service.ts](../../../../apps/api/src/friends/friends.service.ts), [user-row.tsx](../../../../apps/web/components/social/user-row.tsx), the `/friends` and `/users/[id]` pages. **I added presence into those files.**
> **After me**: in his PR **#200** (private messages), Victor added `areFriends` in `friend-ids.ts`, `AvatarWithDot` in `presence-dot.tsx`, and unread messages in `arrived()`. Then, for the friend-request badge, `pendingRequests` in `friend-ids.ts` and sending `friend:pending` in `arrived()`, just before the unread messages. Those parts are his.

## 1. What it's for

### The need

On my friends page, I want to know **who is here right now**. A **green** dot: they're online. A **grey** dot: they're not. And the dot changes **on its own**, without reloading the page (ticket #157).

### What makes it less simple than it looks

- A person can open **several tabs**. They're online as long as **one** is left.
- **Reloading** a page closes the connection, then opens a new one. Friends must not see the dot flicker.
- **Only friends** see the dot. Someone who has just sent me a request doesn't see it. The privacy policy says so (updated in #195).
- If the server crashes, nobody should stay "online" forever.

### The idea in one picture

Picture a room with a **counter at the door** for each person. Each open tab is **one entry**: +1. Each closed tab: −1.

- The counter goes from 0 to 1? The person **arrives**. We tell their friends.
- It goes back to 0? The person **has left**. We tell their friends.
- But before taking 1 off, we **wait 10 seconds**. If they come back quickly (a reload), nobody notices anything.

This counter is stored in **Redis**. There are only two states: `online` and `offline`. I removed the `away` state: nothing in the app could detect it.

### Technical terms

| Term | Simple explanation |
|---|---|
| **WebSocket** | A phone line that stays open between the browser and the server. The server can talk **whenever it wants**, without being asked. |
| **Socket** | One of those open lines. In our app: **one per tab**. |
| **socket.io** | The library we use for these lines. It sends messages with a name, such as `presence:update`. |
| **Gateway** | The part of the server that receives the sockets. Here `SocketGateway`, written by Victor. |
| **Room** | A group of sockets. The `user:<id>` room holds **all the tabs** of one person. Writing to the room means writing to all their tabs. |
| **Redis** | A small, very fast database that keeps "name → value" pairs. We already store sessions in it. |
| **`INCR` / `DECR`** | Redis commands: "add 1" / "subtract 1", and give me the new total. A key that doesn't exist counts as 0. |
| **Grace period** | The 10 seconds of waiting before saying "left". In the code: `PRESENCE_GRACE_MS = 10_000` (in milliseconds). |
| **Snapshot** | A picture of the state at one moment. On each connection, the server sends the new tab the state of **all** its friends. |
| **Server rendering** | Next.js prepares the page on the server before sending it. So the dot already has a colour before the socket exists. |
| **Hydration** | The moment React "takes over" the page in the browser. It must see the same thing as the server, otherwise it complains. |

## 2. The files

| File | Role, in one sentence | Author |
|---|---|---|
| [presence.service.ts](../../../../apps/api/src/presence/presence.service.ts) | The counter in Redis: +1, −1 after 10 s, "who is online?", reset at startup. | me (#195) |
| [presence.module.ts](../../../../apps/api/src/presence/presence.module.ts) | Makes `PresenceService` usable by the other Nest modules. | me (#195) |
| [presence.service.spec.ts](../../../../apps/api/src/presence/presence.service.spec.ts) | 11 tests of the counter, with a fake Redis and a fake clock. | me (#195) |
| [friend-ids.ts](../../../../apps/api/src/friends/friend-ids.ts) | `friendIds`: the list of a person's **accepted** friends. | me (#195), `areFriends` by Victor (#200), `pendingRequests` by Victor (request badge) |
| [socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts) | The gateway. I added: when a tab opens or closes, tell the friends. | Victor (#181), presence by me |
| [socket.gateway.spec.ts](../../../../apps/api/src/gateway/socket.gateway.spec.ts) | I added 6 presence tests to it. | Victor (#181), me |
| [gateway.module.ts](../../../../apps/api/src/gateway/gateway.module.ts) | I added the `PresenceModule` import to it. | Victor (#181), me |
| [sockets.service.ts](../../../../apps/api/src/gateway/sockets.service.ts) | `toUser`: sends a message to all of a person's tabs. I use it as is. | Victor (#181) |
| [friends.service.ts](../../../../apps/api/src/friends/friends.service.ts) | I added `online` to each friend in `GET /api/friends`. | Victor (#189), me |
| [friends.module.ts](../../../../apps/api/src/friends/friends.module.ts) | I added the `PresenceModule` import to it. | Victor (#189), me |
| [redis.service.ts](../../../../apps/api/src/redis/redis.service.ts) | The single Redis connection. I only updated the comment. | Victor, comment by me |
| [socket.ts](../../../../packages/shared/src/events/socket.ts) | The messages shared between server and browser. I reduced the states to `online` / `offline`. | Victor (#181), me |
| [friend.ts](../../../../packages/shared/src/schemas/friend.ts) | I added `FriendSchema`: a user + `online`. | Victor (#189), me |
| [lib/realtime/presence.ts](../../../../apps/web/lib/realtime/presence.ts) | The tab's notebook: "this friend is online or not". | me (#195) |
| [lib/realtime/presence.test.ts](../../../../apps/web/lib/realtime/presence.test.ts) | 6 tests of the notebook. | me (#195) |
| [tab-socket.ts](../../../../apps/web/components/realtime/tab-socket.ts) | The tab's single socket. I plugged the notebook and the `useFriendOnline` hook into it. | Victor (#181), me |
| [presence-dot.tsx](../../../../apps/web/components/realtime/presence-dot.tsx) | `PresenceDot`: the green or grey dot. | me (#195), `AvatarWithDot` by Victor (#200) |
| [user-row.tsx](../../../../apps/web/components/social/user-row.tsx) | One row of a list. I added the `online` prop: without it, no dot. | Victor (#189), me |
| [friends/page.tsx](<../../../../apps/web/app/[locale]/(main)/friends/page.tsx>) | Gives `online` to the rows of the friends list, and only to them. | Victor (#189), me |
| [users/[id]/page.tsx](<../../../../apps/web/app/[locale]/(main)/users/[id]/page.tsx>) | The profile: a dot next to the name, if it's a friend. | Victor (#193), me |
| [friends.e2e-spec.ts](../../../../apps/api/test/friends.e2e-spec.ts) | I added a test: a friend is told, a mere requester is not. | Victor (#189), me |
| [e2e/tests/friends.spec.ts](../../../../e2e/tests/friends.spec.ts) | I added a test in a real browser: the dot turns grey, then green. | Victor (#189), me |

### Diagram of files and dependencies

```mermaid
flowchart LR
  subgraph API["Server (apps/api)"]
    GW["socket.gateway.ts - Victor + me"]
    PS["presence.service.ts - me"]
    FI["friend-ids.ts - me"]
    SS["sockets.service.ts (toUser) - Victor"]
    FS["friends.service.ts (GET /api/friends)"]
  end
  subgraph WEB["Browser (apps/web)"]
    TS["tab-socket.ts - Victor + me"]
    MAP["lib/realtime/presence.ts (notebook) - me"]
    DOT["presence-dot.tsx (dot) - me"]
    PAGES["/friends and /users/[id] pages"]
  end
  REDIS[("Redis: presence:userId")]
  PG[("PostgreSQL: friendships")]

  GW -->|"+1 / -1"| PS
  PS --> REDIS
  GW -->|"who are their friends?"| FI
  FI --> PG
  GW -->|"notify"| SS
  FS -->|"who is online?"| PS
  SS -.->|"WebSocket: presence:update"| TS
  TS --> MAP
  DOT -->|"reads"| MAP
  PAGES --> DOT
  PAGES -.->|"starting colour"| FS
```

## 3. The code, piece by piece

> The excerpts are shortened: `// ...` marks what is cut, and the explanatory comments were added here. The exact code is in the linked file.

### 3.1 The counter: one key per person

**What happens.** For each person, Redis keeps a number: how many tabs they have open. The key is `presence:` followed by their id. The waiting time is 10 seconds.

**Why 10 seconds?** It's long enough for a reloaded page to reopen its connection before friends see a departure.

```ts
export const PRESENCE_GRACE_MS = 10_000;

const presenceKey = (userId: string): string => `presence:${userId}`;
```

The same value is copied by hand into the browser test. That test can't import the server code. Both comments say: "change both together".

**Why Redis and not a plain variable in the server?** The code comment says it: the count must hold even with several servers. A variable only exists in one server. Redis is shared.

**Who does what?** This service **answers questions**: "is it their first tab?", "have they left?". It doesn't notify anyone. Notifying friends is the gateway's job.

### 3.2 A tab opens: `connected`

**What happens.** We add 1. If the total is 1, it's the **first** tab: the person has just arrived. If the total is 2 or more, they were already here: we say nothing.

```ts
async connected(userId: string): Promise<boolean> {
  const count = await this.redis.client.incr(presenceKey(userId));
  return count === 1;
}
```

Redis runs commands **one at a time**. So two tabs opened at the same moment give 1 then 2. Never 1 and 1.

### 3.3 A tab closes: `disconnected` (the heart of the module)

**What happens, in order:**

1. We **wait 10 seconds**.
2. **Only then** do we subtract 1.
3. If the total drops to 0, the person has left: we return `true`.

During the 10 seconds, the closed tab **still counts**. For everyone, the person is still online.

```ts
async disconnected(userId: string): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, PRESENCE_GRACE_MS).unref());
  const count = await this.redis.client.decr(presenceKey(userId));
  if (count < 0) await this.redis.client.set(presenceKey(userId), '0');
  return count <= 0;
}
```

Two details:

- If the total goes **below zero**, we reset it to 0. Otherwise the next tab would never make "1", and the arrival would never be announced.
- `.unref()` means: "this wait must not keep the server from shutting down".

**Why wait before subtracting 1, and not after?** My first version subtracted 1 right away, then waited. Victor asked for the change in review. Take a reload:

- **The old way**: close → total 0. New tab → total 1 → "they're here!". Friends get a second, useless "online".
- **The new way**: close → total still 1 during the wait. New tab → total 2 → nothing to say. After 10 s, −1 → total 1 → nothing to say. Friends saw nothing.

Another advantage: each close subtracts its 1 exactly 10 s after **itself**. So the drop to 0 happens 10 s after the **last** close. An old close can't announce a departure in place of a more recent one.

### 3.4 "Who is online?": `isOnline`

**What happens.** We pass a list of friends. The service reads all their counters **in one go**. It keeps those whose total is greater than 0.

```ts
async isOnline(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const counts = await this.redis.client.mGet(ids.map(presenceKey));
  return new Set(ids.filter((id, i) => Number(counts[i]) > 0));
}
```

- `mGet` reads several keys at once. A single question to Redis, even for 50 friends.
- A missing key comes back empty, which counts as 0: not online.
- Empty list: we don't ask anything, because Redis rejects an `mGet` with no key.

### 3.5 At startup: reset everything to zero

**The problem.** If the server crashes, the pending "−1"s never happen. Redis, though, keeps the counters. Someone would stay online forever.

**The solution.** At startup, we delete all `presence:*` keys. No tab survives a restart: everyone starts again from 0, and each tab that reconnects does +1 again.

```ts
async onApplicationBootstrap(): Promise<void> {
  for await (const keys of this.redis.client.scanIterator({ MATCH: 'presence:*' })) {
    if (keys.length > 0) await this.redis.client.del(keys);
  }
}
```

- `onApplicationBootstrap`: a method Nest calls **once**, at startup.
- `scanIterator` goes through the keys **in small batches**. Redis isn't blocked meanwhile. Sessions aren't touched.
- A limit written in the code: "Assumes one API instance". With two servers, the one restarting would also wipe the other's counters.

### 3.6 Who are my friends? `friendIds`

**What happens.** We look in the database for all **accepted** friendships where I'm on one side. We return the id of **the other** person.

```ts
export async function friendIds(prisma: PrismaService, me: string): Promise<string[]> {
  const rows = await prisma.friendship.findMany({
    where: { status: 'accepted', OR: [{ requesterId: me }, { addresseeId: me }] },
    // ...
  });
  return rows.map((row) => (row.requesterId === me ? row.addresseeId : row.requesterId));
}
```

- `status: 'accepted'` is the line that **protects privacy**. A pending request is not a friendship: that person gets nothing.
- **Why a function, and not a method of the friends service?** The friends module already imports the gateway. If the gateway imported the friends module, each would depend on the other: a **circular import**, which Nest rejects. A small function avoids that knot.

### 3.7 In the gateway: plugging in presence

**What happens.** Nest calls `handleConnection` when a tab connects, and `handleDisconnect` when it disconnects. These methods are Victor's. I added **one line** to each.

```ts
handleConnection(socket: AppSocket): void {
  // ... (Victor: monitoring counter, message checks)
  void this.arrived(socket);
}

handleDisconnect(socket: AppSocket): void {
  // ...
  void this.left(socket.data.userId);
}
```

`void` means: "start this work, but don't wait for it". Errors are caught inside `arrived` and `left`. Otherwise, an error nobody is waiting for would bring the server down.

`socket.data.userId` was filled in by Victor when he checked the session, at the start of the connection.

### 3.8 Someone arrives: `arrived`

**What happens, in two steps:**

1. **Tell the friends**, if it's the first tab.
2. **Send the snapshot** to the new tab: the state of each of their friends. Why? The page was prepared by the server a little earlier. A friend may have arrived or left in the meantime.

```ts
const [first, friends] = await Promise.all([
  this.presence.connected(userId),
  friendIds(this.prisma, userId),
]);
if (first) this.tellFriends(friends, userId, 'online');
const online = await this.presence.isOnline(friends);
for (const friend of friends) {
  const status = online.has(friend) ? 'online' : 'offline';
  socket.emit(SERVER_EVENTS.PRESENCE_UPDATE, presenceUpdate(friend, status));
  // ...
}
```

- `Promise.all` starts both questions **at the same time**: the +1 in Redis and the friends list in the database.
- `socket.emit` sends **to this tab only**. The others don't get the snapshot.

### 3.9 Someone leaves: `left` and `tellFriends`

**What happens.** We wait for the answer from `disconnected` (so 10 s). If a tab is left, we stop there, without even looking up the friends. Otherwise, we reread the friends list and tell them "offline".

```ts
private async left(userId: string): Promise<void> {
  // ... (try / catch)
  if (!(await this.presence.disconnected(userId))) return;
  this.tellFriends(await friendIds(this.prisma, userId), userId, 'offline');
}

private tellFriends(friends: string[], userId: string, status: PresenceStatus): void {
  const update = presenceUpdate(userId, status);
  for (const friend of friends) {
    this.sockets.toUser(friend, SERVER_EVENTS.PRESENCE_UPDATE, update);
  }
}
```

- **Why reread the friends on leaving?** Between arrival and departure, a friendship may have started or ended. We tell **today's** friends.
- `toUser` (Victor's) writes to the `user:<friend>` room: all of that friend's tabs, and **nobody else**.

The message sent is small: who, which state, and when.

```ts
{ userId, status, at: new Date().toISOString() }
```

The shared format accepts only two states:

```ts
export const PresenceStatusSchema = z.enum(['online', 'offline']);
```

### 3.10 The starting colour: `online` in `GET /api/friends`

**What happens.** When the `/friends` page is prepared, the server asks for the friends list. I added a step: ask `isOnline` who is online, and attach `online: true` or `false` to each friend.

```ts
const online = await this.presence.isOnline(friends.map((friend) => friend.id));
lists.friends = friends.map((friend) => ({ ...friend, online: online.has(friend.id) }));
```

Only the **friends** list gets `online`. Received and sent requests don't.

### 3.11 In the browser: the tab's notebook

**What happens.** Each tab keeps a **notebook**: "Bob → online, Zoé → offline". It's a `Map` (an id → yes/no dictionary). When a `presence:update` message arrives, we update the notebook. The dots that read the notebook are notified and redraw.

```ts
apply(update) {
  const next = update.status === 'online';
  if (online.get(update.userId) === next) return;
  online.set(update.userId, next);
  changed();
},
```

- We notify the dots **only if something changes**. The snapshot sent on connection often repeats what the tab already knows.
- For a friend the tab has **heard nothing** about, the notebook answers "I don't know" (`undefined`). The dot then keeps its starting colour.
- The notebook lives **as long as the tab**, not as long as a page. If you go back with the Back button, the page shows the last known state.

### 3.12 Who fills the notebook: `tab-socket.ts`

**What happens.** The notebook's "ears" are attached **with the socket**, once. That way no message is lost, even if no dot is on screen.

```ts
created.on('connect', () => {
  // ...
  presence.clear();
  // ...
});
created.on(SERVER_EVENTS.PRESENCE_UPDATE, (update) => presence.apply(update));
created.on(SERVER_EVENTS.FRIEND_REMOVED, ({ userId }) => presence.forget(userId));
created.on(SERVER_EVENTS.FRIEND_ACCEPTED, ({ userId }) => presence.forget(userId));
```

| When… | The notebook… | Why |
|---|---|---|
| the tab (re)connects | clears itself | A full snapshot is on its way. The old content may be wrong. |
| a `presence:update` arrives | updates itself | A friend arrives or leaves. |
| a friend is removed | forgets them | They're no longer a friend. |
| a request is accepted | forgets them | If they're already online, no message will come. The page refreshes and gives its starting colour. |
| I log out of the site | clears itself | The next user of the tab doesn't see my friends. |

The two rules "clear on connection" and "forget on accepted request" come from Bastian's review.

### 3.13 The dot: `useFriendOnline` and `PresenceDot`

**What happens.** The dot asks the notebook: "do you know anything about this friend?". Yes: it takes that value. No: it keeps the starting colour, the page's one.

```ts
export function useFriendOnline(userId: string, rendered: boolean): boolean {
  const heard = useSyncExternalStore(
    presence.subscribe,
    () => presence.get(userId),
    () => undefined,
  );
  return heard ?? rendered;
}
```

- `useSyncExternalStore` is a React tool for reading data stored **outside React**, like our notebook.
- The last argument says: "on the server, I know nothing". So the server and the first frame in the browser show the same colour. React doesn't complain.

The dot itself:

```tsx
<span
  role="img"
  aria-label={t(live ? 'online' : 'offline')}
  className={`size-3 shrink-0 rounded-full ... ${live ? 'bg-green-500' : 'bg-slate-500'}`}
/>
```

- `aria-label`: a screen reader says "Online" or "Offline". A blind person can't see the colour.
- `shrink-0`: next to a very long name, the dot stays round.

### 3.14 Only friends get a dot

In `UserRow`, the `online` prop is **optional**. No prop, no dot. The `/friends` page only gives it to the rows of the friends list:

```tsx
<UserRow key={user.id} user={user} online={user.online}>
```

On a profile, we look for the person in my friends list. If they're not in it, no dot:

```tsx
const friend = lists.friends.find((user) => user.id === profile.id);
```

## 4. The execution path

### 4.1 Alice opens a tab, the dot turns green for Bob

```mermaid
sequenceDiagram
  autonumber
  participant A as Alice's tab
  participant GW as Gateway (Victor + me)
  participant PS as PresenceService
  participant R as Redis
  participant DB as PostgreSQL
  participant B as Bob's tab

  A->>GW: opens the socket (with the session cookie)
  GW->>GW: Victor checks the session, puts the socket in the user:alice room
  GW->>PS: connected(alice)
  PS->>R: INCR presence:alice
  R-->>PS: 1
  PS-->>GW: true, first tab
  GW->>DB: friendIds(alice)
  DB-->>GW: [bob]
  GW->>B: presence:update, alice online (room user:bob)
  B->>B: the notebook records alice = online, the dot turns green
  GW->>PS: isOnline([bob])
  PS->>R: MGET presence:bob
  GW->>A: the snapshot: Bob's state (to this tab only)
```

The +1 and the friends list go out at the same time (`Promise.all`); the drawing shows them one after the other to stay readable.

### 4.2 Second tab, then closes

```mermaid
sequenceDiagram
  autonumber
  participant A1 as Alice's tab 1
  participant A2 as Alice's tab 2
  participant GW as Gateway
  participant PS as PresenceService
  participant R as Redis
  participant B as Bob's tabs

  Note over R: presence:alice = 1
  A2->>GW: opens a socket
  GW->>PS: connected(alice)
  PS->>R: INCR
  R-->>PS: 2
  PS-->>GW: false, nobody is told
  A1->>GW: closes
  GW->>PS: disconnected(alice)
  PS->>PS: waits 10 s, the counter stays at 2
  PS->>R: DECR
  R-->>PS: 1
  PS-->>GW: false, nothing to say
  A2->>GW: closes (last tab)
  GW->>PS: disconnected(alice)
  PS->>PS: waits 10 s, Alice stays online for everyone
  PS->>R: DECR
  R-->>PS: 0
  PS-->>GW: true
  GW->>GW: rereads Alice's friends
  GW->>B: presence:update, alice offline
  B->>B: grey dot
```

### 4.3 Decision: should we tell the friends?

```mermaid
flowchart TD
  E{"What is happening?"}
  E -->|"a tab opens"| I["+1 in Redis"]
  I --> I1{"Total = 1?"}
  I1 -->|"yes"| ON["Say online to each friend"]
  I1 -->|"no"| NO1["Say nothing"]
  ON --> SNAP["Send the friends snapshot to this tab"]
  NO1 --> SNAP
  E -->|"a tab closes"| W["Wait 10 s"]
  W --> D["-1 in Redis"]
  D --> Z{"Total at 0?"}
  Z -->|"yes"| OFF["Reread the friends, tell them offline"]
  Z -->|"no, a tab is left or came back"| NO2["Say nothing"]
```

### 4.4 Decision: which colour for the dot?

```mermaid
flowchart TD
  S["The dot is displayed"] --> Q{"Does the tab's notebook know this friend?"}
  Q -->|"yes"| H["Notebook colour"]
  Q -->|"no (heard nothing, or cleared)"| R["Starting colour, given by the page"]
  H --> C{"Online?"}
  R --> C
  C -->|"yes"| G["Green, Online"]
  C -->|"no"| Y["Grey, Offline"]
```

## 5. What actually happens: a step-by-step example

Alice and Bob are friends. Karim has only sent Alice a request. I write `alice`, `bob`, `karim` to keep it readable; in reality they're UUIDs. Bob is looking at his `/fr/friends` page.

**At 0 s, Alice opens the app.**

1. Redis: `presence:alice` goes from nothing to **1**. It's her first tab.
2. Her accepted friends: `['bob']`. Karim isn't there, his request is pending.
3. Bob receives `{ userId: 'alice', status: 'online', at: '<date>' }`. Alice's dot turns **green**.
4. Karim receives **nothing**.
5. Alice's tab receives the snapshot: Bob's state.

**At 30 s, Alice opens a second tab.** The counter goes to **2**. Bob receives nothing. The new tab still gets its snapshot.

**At 60 s, Alice reloads that second tab.**

- The old socket closes. The 10 s wait starts. The counter stays at **2**.
- Half a second later, the new socket opens: **3**. No new "online".
- At 70 s, −1: **2**. Nothing to say. Bob saw nothing.

**At 120 s, Alice closes both tabs.**

- Two 10 s waits start. Meanwhile, if Bob reloads his page, Alice is still marked **online**. That's intended: the page and the messages say the same thing.
- Around 130 s: −1 → **1**, nothing. Then −1 → **0**: Alice has left.
- We reread her friends: `['bob']`. Bob receives `offline`. The dot turns **grey**.

**And if the server crashes at 125 s?** The −1s never happen. Redis keeps `presence:alice`. On restart, all `presence:*` keys are deleted. Everyone starts again from 0.

## 6. The tests

| File | What it checks, in plain words |
|---|---|
| [presence.service.spec.ts](../../../../apps/api/src/presence/presence.service.spec.ts) | 11 tests. Redis is replaced by a `Map`, and the clock by a fake clock moved forward by hand. They check: only the first tab says "arrived"; no departure while a tab is left; the departure comes at exactly 10 s, not before; during the wait, the person still counts as online; a reload gives neither a departure nor a second arrival; the departure follows the **last** close; a negative total goes back to 0; startup wipes the counters but not the sessions. |
| [socket.gateway.spec.ts](../../../../apps/api/src/gateway/socket.gateway.spec.ts) (the `SocketGateway presence` part) | 6 tests: friends are told on the first tab, not the second; the snapshot goes to the new tab only; friends are told when the last tab has stayed closed; nothing is done if a tab came back; a Redis failure is logged without bringing the server down. |
| [friends.service.spec.ts](../../../../apps/api/src/friends/friends.service.spec.ts) | Each friend gets `online`, and the question is asked only once, for friends only. |
| [socket.test.ts](../../../../packages/shared/src/events/socket.test.ts) | The `away` state is rejected. |
| [presence.test.ts](../../../../apps/web/lib/realtime/presence.test.ts) | 6 tests of the notebook: empty at first, keeps the last state, notifies only on change, can forget and clear itself. |
| [friends.e2e-spec.ts](../../../../apps/api/test/friends.e2e-spec.ts) | Real server, real sockets: the friend is told; someone who only sent a request is not. |
| [e2e/tests/friends.spec.ts](../../../../e2e/tests/friends.spec.ts) | Two real browsers: we close the friend's only tab, their dot becomes "Offline"; we reopen it, it becomes "Online" again. Without reloading the watching page. |

**Commands:**

```bash
# Server tests related to presence (run: 3 files, 62 tests, all pass)
pnpm --filter @ft/api exec vitest run src/presence src/gateway/socket.gateway.spec.ts src/friends

# Browser-side notebook test (run: 6 tests, all pass)
pnpm --filter @ft/web exec vitest run lib/realtime/presence.test.ts

# All the project's unit tests
make test

# Server e2e tests: PostgreSQL and Redis must be running
# (`make ci` starts them, applies the migrations, then runs this command)
pnpm --filter @ft/api run test:e2e

# Tests in real browsers (starts the app if needed)
make test-e2e
```

## 7. The concepts I should be able to explain

- **A counter, not a yes/no.** With a plain yes/no, closing one tab out of two would say "left". The counter tells the truth: online as long as the total is above 0.
- **We only speak on changes.** We tell friends only when the total goes from 0 to 1, or back to 0. A third tab changes nothing for them.
- **Wait before subtracting 1.** During the 10 s, the closed tab still counts. A reload makes the total go up instead of passing through 0. No flicker.
- **The snapshot on connection.** The page is prepared a little before the socket opens. The snapshot fills that small gap.
- **Starting colour, then heard colour.** The dot starts with the page's value, then follows what the tab hears. So server and browser first show the same thing.
- **Rooms.** Writing to `user:<id>` means writing to all of that person's tabs, and only theirs. Never to everyone.
- **Privacy by construction.** We don't check afterwards who is allowed. We simply send the information only to accepted friends.
- **Cleanup at startup.** A crash leaves wrong counters. We wipe them at startup. Assumption: a single server.
- **Avoid two modules depending on each other.** Hence `friendIds` as a plain function.

## 8. Possible questions at the oral

**Q: What's yours, and what's Victor's?**

A: Victor built the real-time connection (#181): the gateway, the rooms, `toUser`, the tab's socket. In #195, I built the counter (`PresenceService`), `friendIds`, the tab's notebook and the dot. And I plugged all of that into his files. Later, in #200, he added unread messages and `AvatarWithDot`.

**Q: Why Redis, and not a variable in the server?**

A: Redis is already there for sessions. And the count stays correct even with several servers, because Redis is shared. A variable would only exist in one server.

**Q: Why a counter and not just "online: yes/no"?**

A: Because of multiple tabs. Closing one tab out of two would set "no" while the other is still open.

**Q: Why a 10-second wait?**

A: For reloads. The page closes its connection then opens a new one. Without the wait, friends would see grey then green.

**Q: Why wait **before** subtracting 1? That's an important choice.**

A: My first version (commit `d5d409d`) subtracted 1 right away, then waited and reread. Victor asked for the change in review (commit `f4f825b`). The old way, a reload went 1 → 0 → 1: friends got a second "online". And an old close could answer in place of a more recent one. Now, the closed tab counts for 10 s, and the departure lands 10 s after the last close, only once.

**Q: And if the server crashes? Does someone stay online forever?**

A: No. At startup, we delete all `presence:*` keys. No tab survives a restart, so everyone starts again from 0.

**Q: How are you sure only friends see the status?**

A: Messages only go to `friendIds`, which keeps only accepted friendships. In the REST list, only friends have `online`. And an e2e test checks that a mere requester receives nothing.

**Q: What is the snapshot sent on connection for?**

A: The page is prepared by the server just before the socket opens. In between, a friend may have arrived or left. The snapshot brings everything up to date.

**Q: Why is the notebook in `tab-socket.ts` and not in the dot component?**

A: So nothing is missed. It listens as soon as the socket exists, even when no dot is on screen. And a page reached with the Back button shows the last state.

**Q: Why does the dot start from the page's value?**

A: The server doesn't know the tab's notebook. If the browser showed something else on the first render, React would see a mismatch. So we start from the same value on both sides, then the notebook takes over.

**Q: Why forget a friend when a request is accepted?**

A: Bastian's remark. If the new friend is already online, no message will come, because nothing changes for them. So we have to start from the refreshed page, which holds the right value.

**Q: Why is `friendIds` a function, and not in the friends service?**

A: The friends module imports the gateway. If the gateway imported the friends module, the two would depend on each other. A function avoids that loop.

**Q: Why reread the friends on leaving?**

A: A friendship may have started or ended while the person was connected. We tell the current friends.

**Q: Why no "away" state?**

A: Nothing in the app could detect it. I removed it, and a test checks that it's rejected.

**Q: What happens if Redis goes down?**

A: The error is caught and written to the logs. The server keeps running. A test checks it.
