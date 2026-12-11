# Direct messages between friends

> Defence row 12, User interaction (Major, 2 points): basic chat, profiles and friends. This part
> covers how the three fit together, the `Conversation` and `Message` tables, sending over the
> socket, reading over REST, unread counts and the badge.

## In one minute

- **Three parts:** basic chat, profiles and friends. Friends and profiles are shared with Standard user
  management. Here, friends decide **who may write**, and the profile is **the way to reach someone**.
- **Only accepted friends can send.** A stranger, a pending request or yourself gets
  `message.notFriends`. After a friend is removed, both still read the history; neither can write.
- **One conversation per pair.** `Conversation` uses the same `pairKey` as `Friendship`: both user ids,
  smaller first. A message points to its conversation by `pairKey`.
- **Send over the socket, read over REST.** `dm:send` goes over Socket.IO and gets an answer (an
  ack). The history comes from `GET /api/conversations/:userId/messages`, 50 messages a page.
- **One Zod schema checks every message on both sides:** trimmed, 1 to 1,000 characters, no NUL
  character. The column is `VARCHAR(1000)`.
- **Two kinds of limits.** Per socket: 20 events of one name per 10 s, frames of 16 KiB at most. Per
  account, across all tabs: 30 `dm:send` and 100 `dm:read` a minute.
- **The server pushes, the page reacts.** After a send, `dm:message` goes to both users (every tab),
  and the receiver gets a fresh `dm:unread { counts, at }`. Opening the thread sends `dm:read`: the
  server sets `readAt` and sends new counts, so the badge clears.
- **Unread = `readAt` is null and I am not the sender.** The index `(pairKey, readAt)` makes that
  count cost what is unread, not the whole history.

## Words to know

| Word | Simple meaning |
| --- | --- |
| Ack | Socket.IO's reply: the server answers one event, like an HTTP response answers a request. |
| Room | A named group of sockets. `user:<id>` holds every open tab of one user. |
| `pairKey` | Both user ids, smaller first, joined by `:`. The same for (Anna, Ben) and (Ben, Anna). |
| Upsert | "Update or insert": update the row if it exists, create it if not. |
| Transaction | Several writes that succeed together or fail together. |
| Keyset paging | "The 50 messages before this one", instead of "page 3". |
| Snapshot | The whole count at one moment. It replaces the last one; it is never "+1". |
| Zod schema | A rule set for data, in `packages/shared`, used by the browser and the API. |

## How it works

### 1. Friends, profiles and chat: one module

Friends and the profile page also count for [Standard user management](../../../modules/user-management.md) ([how it differs](../../../modules/user-interaction.md#how-it-differs-from-standard-user-management)):

| Part | Standard user management uses it for | This module uses it for |
| --- | --- | --- |
| Friends | The friends list and each friend's online dot | Who may write to whom |
| Profile page | Showing a user's data | Reaching someone: **Add friend** or **Message** |
| Chat | Not part of it | All of it |

The **Message** button ([message-link.tsx](../../../../apps/web/components/social/message-link.tsx)) sits on
each row of "Your friends" on `/friends` and on a friend's profile. It links to `/chat?with=<userId>`.

### 2. The two tables, and where the receiver is

[schema.prisma](../../../../apps/api/prisma/schema.prisma#L212-L245)

```prisma
model Conversation {
  // Both ids, smaller first (src/friends/pair.ts), so a pair cannot get two.
  pairKey       String    @id
  // The smaller id.
  userAId       String    @db.Uuid
  // ...
  userBId       String    @db.Uuid
  // ...
}

model Message {
  id           String       @id @default(uuid()) @db.Uuid
  pairKey      String
  conversation Conversation @relation(fields: [pairKey], references: [pairKey], onDelete: Cascade)
  senderId     String       @db.Uuid
  sender       User         @relation(fields: [senderId], references: [id], onDelete: Cascade)
  text         String       @db.VarChar(1000)
  createdAt    DateTime     @default(now())
  // Null until the other user reads it. Never sent.
  readAt       DateTime?

  // The history's keyset, newest first.
  @@index([pairKey, createdAt, id])
  // What a pair has unread, for the counts and a read: they cost what is
  // unread rather than the whole history.
  @@index([pairKey, readAt])
}
```

`Conversation.lastMessageAt`, set with each message, orders the conversation list.

**`senderId` and `sender` are one column, not two.** Prisma writes a relation as two fields.
`senderId` is the real column, a UUID. `sender` is **not** a column: it tells Prisma "`senderId`
points to `User.id`; delete the message with the user". So the migration [add_messages](../../../../apps/api/prisma/migrations/20261116224104_add_messages/migration.sql)
has a `"senderId" UUID NOT NULL` column, no `sender`, and the line
`FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE`; code can load the user through
`sender`. `User.messagesSent` is the other side, also not a column.

**No receiver column.** A conversation has exactly two people, so the receiver is always "the one of
the pair who is not the sender": in the pair `a:b`, a message with `senderId` `a` went to `b`. A
`receiverId` would store the same fact twice, and the two copies could disagree. The code finds the
other person like this:

- **Sending:** the browser names the receiver in `dm:send { userId, text }`; the key is
  `pairKey(me, them)`, with `me` from the session.
- **Reading:** "what they sent me" is `pairKey(me, them)` plus `senderId: them`.
- **Counting:** in my conversations, a message not sent by me was sent to me, so the sender id names
  the conversation.
- **Listing:** `row.userAId === me ? row.userB : row.userA`.

`read()` in [messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L82-L89), then `unreadCounts()` in [unread.ts](../../../../apps/api/src/messages/unread.ts#L10-L23):

```ts
      where: { pairKey: pairKey(me, them), senderId: them, readAt: null },
// ...
    by: ['senderId'],
    where: {
      readAt: null,
      senderId: { not: me },
      conversation: { OR: [{ userAId: me }, { userBId: me }] },
```

### 3. Sending a message

1. **The box checks first.** The Composer in [chat-thread.tsx](<../../../../apps/web/app/[locale]/(messages)/chat/chat-thread.tsx#L261-L335>)
   parses the text with `MessageTextSchema`. Enter sends, Shift+Enter starts a new line. The box is
   read-only until the answer, so one message is sent at a time.
2. **The tab emits with a timeout.** [send-message.ts](../../../../apps/web/lib/chat/send-message.ts#L39-L65)
   answers at once `network.unreachable` ("Could not reach the server") when the socket is not
   connected. Otherwise it emits `dm:send { userId, text }` and waits up to 10 s (`SEND_TIMEOUT_MS`).
3. **The gateway screens every event** before any handler
   ([socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L280-L320)): a known event
   name, at most 20 of that name in 10 s on this socket, exactly one payload, and a Zod parse with
   `DmSendSchema`. Socket.IO takes frames of at most 16,384 bytes (`maxHttpBufferSize`). A refusal
   answers the ack, for example `{ ok: false, code: 'message.tooLong' }`.
4. **The service stores it and tells both people**
   ([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L51-L79)):

   ```ts
       await this.spend('dm:send', me, SEND_LIMIT_PER_MINUTE);
       if (!(await areFriends(this.prisma, me, them))) {
         throw new ForbiddenException('message.notFriends');
       }
       const key = pairKey(me, them);
       const [userAId, userBId] = [me, them].sort();
       const [, row] = await this.prisma.$transaction([
         this.prisma.conversation.upsert({
           where: { pairKey: key },
           create: { pairKey: key, userAId, userBId, createdAt: now, lastMessageAt: now },
           update: { lastMessageAt: now },
         }),
         this.prisma.message.create({
           data: { pairKey: key, senderId: me, text, createdAt: now },
           select: MESSAGE_SELECT,
         }),
       ]);
       // ...
       this.sockets.toUser(them, SERVER_EVENTS.DM_MESSAGE, { userId: me, message });
       this.sockets.toUser(me, SERVER_EVENTS.DM_MESSAGE, { userId: them, message });
       // Not awaited: the message is stored and delivered, so the ack never waits on the count.
       void this.tellUnread(them);
       return message;
   ```

   - `spend` counts 30 sends a minute **per account**, in the HTTP throttler's counter store, so ten
     tabs do not get ten budgets. Past it: `server.rateLimited`.
   - `areFriends` ([friend-ids.ts](../../../../apps/api/src/friends/friend-ids.ts#L20-L26)) reads the `Friendship` row by `pairKey` and wants `status === 'accepted'`.
   - The upsert and the insert are **one transaction**, at one instant `now`.
   - `MESSAGE_SELECT` is `id, senderId, text, createdAt`: `readAt` never leaves the server.
5. **The return value becomes the ack** `{ ok: true, data: message }`
   ([messages.gateway.ts](../../../../apps/api/src/messages/messages.gateway.ts)). A thrown error goes
   to [SocketExceptionFilter](../../../../apps/api/src/gateway/socket-exception.filter.ts): a coded
   error keeps its code (`message.notFriends`), anything else is logged and becomes `server.unexpected`.
6. **The page shows it.** The thread adds each `dm:message` of this conversation, merged by id
   ([thread.ts](../../../../apps/web/lib/chat/thread.ts#L20-L24)). Then the ack arrives and the box empties.

### 4. Reading the history

| Route | Answer |
| --- | --- |
| `GET /api/conversations` | Your conversations, latest first, each with the other user and `unread` |
| `GET /api/conversations/:userId/messages?cursor=` | 50 messages, oldest first, and `nextCursor` |

[messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L121-L152)

```ts
      // (createdAt, id) strictly before the cursor: two messages may share a millisecond.
      before = {
        OR: [
          { createdAt: { lt: from.createdAt } },
          { createdAt: from.createdAt, id: { lt: from.id } },
        ],
      };
    // ...
      where: { pairKey: key, ...before },
      // ...
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGE_PAGE_SIZE + 1,
```

- The cursor is a message id. It must be a message of **this** pair, or the answer is 400
  `request.invalid`. The path names the other user, never a row id; the key is built with my id.
- It takes 51 rows. If 51 come back, an older page exists, and `nextCursor` is the oldest id shown.
- `/chat` is a server component, `force-dynamic`. It loads me, my conversations and my friends in
  parallel ([page.tsx](<../../../../apps/web/app/[locale]/(messages)/chat/page.tsx>)). `?with=<id>`
  opens a thread only for a friend or someone I already share a conversation with.
- **Load earlier messages** asks for the page before `nextCursor`. On **every** socket connect, the open
  thread fetches the newest page and merges it by id (`catchUp`): what came while offline shows up.

### 5. Unread counts, `readAt` and the badge

```mermaid
sequenceDiagram
  participant A as Anna's tab
  participant API as NestJS API
  participant DB as PostgreSQL
  participant B as Ben's tabs
  A->>API: dm:send { userId: Ben, text } + ack
  Note over API: screen, budget, areFriends
  API->>DB: one transaction: upsert Conversation, insert Message
  API->>B: dm:message { userId: Anna, message }
  API->>A: dm:message { userId: Ben, message }
  API->>DB: unreadCounts(Ben), not awaited
  API-->>A: ack { ok: true, data: message }
  API->>B: dm:unread { counts: { Anna: 1 }, at }
  Note over B: badge shows 1, Ben opens /chat?with=Anna
  B->>API: dm:read { userId: Anna }
  API->>DB: set readAt on Anna's unread messages
  API->>B: dm:unread { counts: {}, at } to every tab
  Note over B: badge clears
```

- **When counts are sent:** to each new socket (last of its start-up snapshot, empty included), to the
  receiver after each message, and to every tab of the reader after each read.
- **`at` is taken before the count.** Two snapshots can cross (a read and a new message). The tab
  keeps the one with the latest `at`, whatever order they arrive in
  ([lib/realtime/unread.ts](../../../../apps/web/lib/realtime/unread.ts#L39-L43)).
- **When the thread reads:** the tab is visible, the socket is connected, and this conversation has
  unread messages. Each new snapshot checks again, so a message that lands during a read gets read too.
- **The badges** ([unread-badge.tsx](../../../../apps/web/components/menu/unread-badge.tsx)): the header
  **Menu** button shows unread messages plus friend requests waiting; the **Messages** row in the menu
  shows the unread total; each conversation row shows its own count. Nothing at 0, `99+` above 99, and
  a screen reader hears "1 unread message".
- **Live list:** a `dm:message` moves its row to the top ([conversation-list.tsx](<../../../../apps/web/app/[locale]/(messages)/chat/conversation-list.tsx>)).
  On each friend event `/chat` renders again, so the box comes and goes with the friendship.

## Why we built it this way

**Why send over the socket but read over REST?** A read is one question with one answer: HTTP does
that well, and it works with the server render. The socket is for what several clients must see at
once: the message on the other side, the sender's other tabs, the counts
([realtime.md](../../../architecture/realtime.md#why-some-of-it-is-a-socket)).

**Why only friends can write, and why keep the history after unfriending?** A stranger cannot write
to someone who never accepted them. Removing a friend stops new messages, and the conversation stays
readable by both, as the privacy policy says ([legal-content/en.ts](../../../../apps/web/lib/legal/content/en.ts)).

**Why one `Conversation` keyed by `pairKey`, and not a participants table?** The chat is one to one,
so two user columns are enough. The primary key makes two conversations for one pair impossible. The
upsert runs as a native database upsert on that key, so two first messages at the same moment do not
collide ([data-model.md](../../../architecture/data-model.md#6-social)).

**Why wait for the ack, and not show the message at once (optimistic UI)?** The message enters the
thread one way only: as `dm:message`, with its real id and time, for both people and all tabs. No
fake message, no undo code. On failure the text stays in the box
([web/08-chat.md](../../../web/08-chat.md#theory-optimistic-ui-and-why-this-chat-waits)).

**Why answer at once when offline, and not let Socket.IO buffer?** Socket.IO would hold the event and
deliver it on reconnect, long after the page said it failed. Answering at once leaves the text in the
box, ready to send again ([send-message.ts](../../../../apps/web/lib/chat/send-message.ts#L34-L44)).

**Why keyset pages, and not OFFSET?** The cursor is a message, so a new message does not shift older
pages. The `(pairKey, createdAt, id)` index is built for this order. `id` breaks ties inside one
millisecond. A cursor from another pair gets 400, so it cannot probe other conversations
([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L121-L152)).

**Why counts as snapshots, and not +1 / −1?** A snapshot is the whole picture. A lost or reordered
event cannot leave a wrong number: the next snapshot fixes it, and `at` picks the latest
([realtime.md](../../../architecture/realtime.md#the-events)).

**Why the index `(pairKey, readAt)`, and not `(pairKey, senderId, readAt)`?** The count filters on
"sender is not me", which a B-tree index (Postgres's default kind) cannot seek on. So `readAt` right
after `pairKey` serves both the count and the read. `EXPLAIN ANALYZE` on 420k messages over 105
conversations: the count went from 45.7 ms to 1.7 ms, a read from 117 ms to 0.3 ms
([schema.prisma](../../../../apps/api/prisma/schema.prisma#L240-L244)).

**Why per-account budgets, on top of the per-socket screen?** Nest's HTTP throttler guard never runs
on socket events. The screen limits one socket, and one session may hold 20 sockets. So the service
also counts per account, all tabs together: 30 sends and 100 reads a minute (reads follow
`RATE_LIMIT_PER_MINUTE`, 100 by default) ([messages.service.ts](../../../../apps/api/src/messages/messages.service.ts#L22-L27)).

**Why one Zod schema in both places, and why refuse NUL?** The subject asks to validate every input in
the frontend and the backend; one schema in `packages/shared` means the two cannot drift. Postgres
refuses a NUL character in text, so the schema refuses it before the insert could fail
([message.ts](../../../../packages/shared/src/schemas/message.ts#L9-L19)).

**Why a `SocketExceptionFilter`?** Global filters do not reach gateway handlers, and Nest's own would
answer an `exception` event nobody listens to. Ours turns a service's coded error into the ack's
`{ ok: false, code }`, and the browser words the code in the reader's language
([socket-exception.filter.ts](../../../../apps/api/src/gateway/socket-exception.filter.ts#L13-L35)).

## Show it at the defence

`make run` starts the stack (`make` runs every check first). The app is at `https://localhost`, or the
address `make run` prints. Use two windows that do not share cookies: a normal one (W1) and a private
one (W2). Keep DevTools on the Console tab: no error, no warning.

1. **Two users.** In each window open `https://localhost/en/signup`, fill **Email**, **Display name**,
   **Password**, **Confirm password**, click **Create account**.
2. **Friends.** W1: header menu, **Friends**. The second user is under **Recently active** (or type 3+
   letters in **Search by display name**). Click the name to open `/users/<id>`, then **Add friend**.
   W2: **Friends**, **Requests received**, **Accept**. W1 shows **Message** and **Remove**, no reload.
3. **Chat.** W1: click **Message**: `/chat` opens with "No messages yet." W2: open any page.
4. W1: type in **Write a message**, press Enter. It shows in the thread. W2: the menu button shows **1**, no reload.
5. W2: menu, **Messages**, the first user's name. The message is there and the badge goes away.
6. W2: reply with Shift+Enter for a second line, then **Send**. W1 shows it at once.
7. **Reload** either window: the whole conversation is still there.
8. **Validation.** W1: paste more than 1,000 characters, Enter: "A message is limited to 1,000
   characters". Only spaces: "Write a message first". Nothing is sent.
9. **The API.** W1: open `https://localhost/api/conversations`: the conversation with `unread`.
   Swagger at `https://localhost/api/docs`, tag `messages`.
10. **Only friends write.** W1: on the profile, **Remove**, then **Remove** in the dialog. W2:
    **Messages**, the conversation: the old messages stay, and the box gives way to "Only friends can
    message each other. You can still read this conversation."
11. **Optional, the table.** `make studio`, open `http://127.0.0.1:5555`, table `Message`: `senderId`,
    `text`, and `readAt` filled on the read message.

## Tests

| File | What it proves |
| --- | --- |
| [messages.e2e-spec.ts](../../../../apps/api/test/messages.e2e-spec.ts) | Real Postgres, Redis and sockets: stranger, pending and self cannot send, nothing stored; a message reaches the receiver and every tab of the sender; counts on connect, after a message, after a read; refused events answer the ack; the 31st send in a minute is refused from any tab; after unfriending both read, neither sends; pages with no overlap. |
| [messages.service.spec.ts](../../../../apps/api/src/messages/messages.service.spec.ts) | One transaction at one instant; both rooms; the ack does not wait on the count; both budgets; read; paging by cursor; the list. |
| [unread.spec.ts](../../../../apps/api/src/messages/unread.spec.ts) | Counts per conversation; empty ones left out; stamped before the count. |
| [socket-exception.filter.spec.ts](../../../../apps/api/src/gateway/socket-exception.filter.spec.ts) | A service's code answers the ack; without an ack it is `app:error`. |
| [socket.test.ts](../../../../packages/shared/src/events/socket.test.ts) | "direct messages": trimmed 1 to 1,000 characters; empty, spaces only, too long, not text and NUL refused. |
| [thread.test.ts](../../../../apps/web/lib/chat/thread.test.ts), [send-message.test.ts](../../../../apps/web/lib/chat/send-message.test.ts), [unread.test.ts](../../../../apps/web/lib/realtime/unread.test.ts), [conversations-client.test.ts](../../../../apps/web/lib/chat/conversations-client.test.ts) | Merge and catch-up; send and ack, refused at once offline; the latest snapshot wins, `99+`; the history requests. |
| [e2e/tests/messages.spec.ts](../../../../e2e/tests/messages.spec.ts) | Two browsers: live message, badge, read clears it, reload keeps it; a message sent while the socket was down arrives; an ex-friend's thread stays readable, without a box. |

```sh
# unit tests of this part
pnpm --filter @ft/api exec vitest run src/messages src/gateway/socket-exception.filter.spec.ts
pnpm --filter @ft/web exec vitest run lib/chat/thread.test.ts lib/chat/send-message.test.ts lib/realtime/unread.test.ts lib/chat/conversations-client.test.ts
pnpm --filter @ft/shared exec vitest run src/events/socket.test.ts
make ci         # API e2e on real Postgres and Redis, with every other check
make test-e2e   # browsers, against the production stack
```

## Questions an evaluator may ask

1. **Why is there no `receiverId` on `Message`?** The pair names both people, so the receiver is the one
   who is not the sender. The sender names them in `dm:send { userId }`; a column would store it twice.
2. **Why both `senderId` and `sender`?** `senderId` is the column, a UUID. `sender` is only a Prisma
   relation field: it makes the migration write the foreign key to `User`, with `ON DELETE CASCADE`.
3. **Can I read another pair's messages by changing the id in the URL?** No. Every query is built from
   the session's user id plus the id in the path, so the key always includes me. A foreign cursor gets 400.
4. **What if a hacked client sends 5,000 characters?** The gateway parses it with the same Zod schema
   before the handler: the ack says `message.tooLong`, nothing is stored, and `VARCHAR(1000)` is the last guard.
5. **Can a message inject HTML?** No. React renders `{message.text}` as text, which escapes it.
6. **Ben is offline when Anna writes. What happens?** The message is stored. When Ben's tab connects,
   it gets a `dm:unread` snapshot, and an open thread fetches the newest page and merges it by id.
7. **The API restarts during a chat. Then?** The tab reconnects on its own (1, 2, 4, 8 s, then every
   10 s), shows "Reconnecting…", then catches up: the newest page plus a fresh count.
8. **Two first messages at the same moment: two conversations?** No. `pairKey` is the primary key, and
   the upsert and the insert are one transaction.
9. **Does the sender see that the message was read?** `readAt` is stored to count unread messages. It
   stays on the server, as the privacy policy says: the sender is never shown it.
10. **How do you limit spam?** Per socket 20 events of one name per 10 s, 20 sockets per session, and
   per account 30 sends and 100 reads a minute across all tabs.
11. **What if you ran two API instances?** One instance is enough for our load, by design. Rooms live
    in the API's memory; to run several, we would add the Socket.IO Redis adapter, which carries room
    events through Redis.

## Go deeper

- [modules/user-interaction.md](../../../modules/user-interaction.md): the subject's words, the full demo, every test name.
- [api/09-social-and-realtime.md](../../../api/09-social-and-realtime.md#the-whole-flow-anna-sends-ben-a-message): `MessagesService`, `unread.ts` and the full Anna-to-Ben diagram.
- [web/08-chat.md](../../../web/08-chat.md): the `/chat` page, the thread, the Composer, catch-up and the badge.
- [api/04-database.md](../../../api/04-database.md#conversation-and-message): the two models and their indexes; section 7 shows keyset paging.
- [architecture/realtime.md](../../../architecture/realtime.md#the-events): every DM event, the budgets and the snapshot rules.
- [modules/websockets.md](../../../modules/websockets.md): the gateway, rooms, handshake and reconnects the chat runs on.
