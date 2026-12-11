# Profiles, avatars, friends and online status

> Defence row 11, the Standard user management module (Major, 2 points). Covers profile editing,
> the avatar upload, friends, user search, the public profile, "Recently active" and online status.

## In one minute

- **You edit only your own profile.** `PATCH /api/users/me` takes the user from the session. A display
  name has 3 to 32 letters, digits, `.`, `_` or `-`. Browser and API check it with the same Zod schema.
- **The avatar is checked three times.** The browser refuses a file over 2 MiB. Multer keeps only
  PNG, JPEG and WebP up to 2 MiB. The API then reads the first 12 bytes to confirm the real format.
- **The file gets a random UUID name** and is served as a static file under `/api/uploads/avatars/`.
  A new upload or **Remove avatar** deletes the old file. No avatar: a drawn circle with a letter.
- **One `Friendship` row per pair**, keyed by `pairKey` (both ids, smaller first). `pending` is a
  request, `accepted` a friendship. Decline, cancel and remove delete the row. Two crossing requests
  end as one friendship: one insert wins, the other gets `P2002`, reads again and accepts.
- **Every change shows live.** `friend:request`, `friend:accepted` or `friend:removed` go to both
  users, and the page renders again on the server.
- **Find people** by part of a name (20 at most) or in "Recently active" (the last 7 days).
  `GET /api/users/:id` answers every viewer the same: id, name, avatar, courses with level and streak.
- **Online status:** a Redis counter per user. Online from the first socket, offline 10 s after the
  last one closes. Only accepted friends see the dot.

## Words to know

| Word | Simple meaning |
| --- | --- |
| Zod schema | A rule set for data. The same object checks a form in the browser and a body in the API. |
| Multer | The library NestJS uses to receive files sent as `multipart/form-data`. |
| MIME type | The type a file claims, like `image/png`. The client sets it, so it can lie. |
| Magic bytes | The first bytes of a file, fixed by its format. A PNG always starts with `89 50 4E 47 0D 0A 1A 0A`. |
| Static file | A file sent as it is from a folder: no route handler, no guard. |
| `P2002` | Prisma's error code for "this unique key is already taken". |
| `INCR` / `DECR` | Redis commands that add or remove 1 and return the new value, one command at a time. |
| Room | A named group of sockets. All tabs of one user join `user:<id>`. |

## How it works

### 1. Edit the profile

1. `/profile/edit` is rendered on the server. `requireUser()` sends a visitor with no session to `/login`.
2. **Save changes** checks the name with `UpdateProfileSchema`, then sends `PATCH /api/users/me`.
3. The API checks the body again with the same schema (`UpdateProfileDto`, global `CodeValidationPipe`).
   A refusal is a code like `displayName.tooShort`; the browser turns it into a sentence.
4. `UsersService.updateProfile` writes the row. A taken name breaks the unique key on
   `User.displayName`: `P2002` becomes 409 `auth.displayNameTaken`.

[packages/shared/src/schemas/user.ts](../../../../packages/shared/src/schemas/user.ts)

```ts
export const DisplayNameSchema = z
  .string('displayName.tooShort')
  .min(3, 'displayName.tooShort')
  .max(32, 'displayName.tooLong')
  .regex(/^[\p{L}\p{N}._-]+$/u, 'displayName.invalidCharacters');
// ...
export const UpdateProfileSchema = z
  .object({
    displayName: DisplayNameSchema.optional(),
    locale: LocaleSchema.optional(),
    timeZone: TimeZoneSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'profile.noChanges');
```

`\p{L}` is any letter of any alphabet (é, ß, ж), `\p{N}` any digit. Only these three keys pass; a
body with none of them gets 400. `locale` and `timeZone` are sent by the app itself, not by the form.

### 2. The avatar: upload, serve, remove

1. **Browser.** The picker accepts `image/png,image/jpeg,image/webp`. Over `MAX_AVATAR_BYTES`
   (`2 * 1024 * 1024`, shared): "File is too large. Maximum size is 2 MiB.", and nothing is sent.
2. **Multer** (`POST /api/users/me/avatar`, field `avatar`). Another type is dropped, so `file` is
   undefined: 400 `avatar.invalidFile`. Over 2 MiB: 413, and `AvatarTooLargeFilter` swaps Nest's
   English sentence for the same code. The name is `randomUUID()` plus the extension from our table.
3. **Magic bytes.** `looksLikeItsMimeType` reads 12 bytes. PNG: the 8 bytes above. JPEG: `FF D8 FF`.
   WebP: `RIFF` at bytes 0-3 and `WEBP` at 8-11. No match: the file is deleted, 400.
4. **Save.** `User.avatarUrl` gets the relative path `/api/uploads/avatars/<uuid>.png`, then the old
   file is deleted. Answer: 201 with the session user.

[apps/api/src/users/users.controller.ts](../../../../apps/api/src/users/users.controller.ts#L163-L189)

```ts
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: diskStorage({
        destination: AVATAR_STORAGE_DIR,
        filename: (_req, file, callback) =>
          callback(null, `${randomUUID()}${AVATAR_TYPES[file.mimetype].extension}`),
      }),
      limits: { fileSize: MAX_AVATAR_BYTES },
      // ...
      fileFilter: (_req, file, callback) => callback(null, file.mimetype in AVATAR_TYPES),
    }),
  )
  // ...
    if (!(await looksLikeItsMimeType(file.path, file.mimetype))) {
      await unlink(file.path).catch(() => undefined);
      throw new BadRequestException('avatar.invalidFile');
    }

    return this.users.setAvatar(user.id, file.filename);
```

5. **Serve.** [app.setup.ts](../../../../apps/api/src/app.setup.ts#L59-L60) calls
   `useStaticAssets(AVATAR_STORAGE_DIR, { prefix: AVATAR_ROUTE })`: Express serves the folder at
   `/api/uploads/avatars`. This runs before the session middleware, and Nest guards only run on Nest
   routes, so loading an avatar needs no login. Caddy forwards every `/api/*` path to the API.
6. **Remove.** `DELETE /api/users/me/avatar` sets `avatarUrl` to null and deletes the file (200). The
   file to delete comes from the user's own row, and only inside the avatar folder.
7. **Storage.** The API does not start without `AVATAR_STORAGE_DIR`. In Docker it is `/data/avatars`
   on the `avatars-data` volume, so files survive a restart.
8. **Default.** With no `avatarUrl`, [avatar.tsx](../../../../apps/web/components/common/avatar.tsx) draws an
   SVG circle with the first letter, its colour a hash of the name: same person, same colour.

### 3. Friends: one row per pair

`Friendship` holds `pairKey` (primary key), `requesterId`, `addresseeId` and `status`. Both user
relations are `onDelete: Cascade`: deleting an account deletes its rows.
[pair.ts](../../../../apps/api/src/friends/pair.ts) joins the two ids with `:`, smaller first, so
(Anna, Ben) and (Ben, Anna) give the same key. The routes
([friends.controller.ts](../../../../apps/api/src/friends/friends.controller.ts)) name the other user
by id, and the key is built from your own id, so a row without you is unreachable.

1. `GET /api/friends`: your `friends` (each with `online`), `received` and `sent`, newest first.
   `GET /api/friends/pending`: how many requests wait on you, for the header badge.
2. `POST /api/friends/requests/:userId`, 10 a minute per account. No row: create it `pending`, answer
   `{ status: 'pending' }`. Already friends: 409 `friend.alreadyFriends`. Your own pending request:
   409 `friend.alreadyRequested`. **Their** pending request: accept it, answer `{ status: 'accepted' }`.
   Yourself: 400 `friend.self`. Unknown id: 404 `user.notFound`.
3. `POST /api/friends/requests/:userId/accept`: one `updateMany` where `pairKey`, `requesterId: them`,
   `status: 'pending'`. 0 rows: 404 `friend.requestNotFound`. You can only accept a request sent **to** you.
4. `DELETE /api/friends/requests/:userId` declines theirs or cancels yours: deletes only a `pending`
   row. `DELETE /api/friends/:userId` removes a friend: deletes only an `accepted` row. Both 204.

**Two people ask each other at the same moment.** Both read "no row". Both insert. The primary key
lets only one in. The other gets `P2002`, reads again, finds the winner's request and accepts it.

[apps/api/src/friends/friends.service.ts](../../../../apps/api/src/friends/friends.service.ts#L77-L90)

```ts
  async send(me: string, them: string): Promise<FriendRequestResult> {
    if (them === me) {
      throw new BadRequestException('friend.self');
    }
    try {
      return await this.trySend(me, them);
    } catch (error) {
      // ...
      if (hasCode(error, 'P2002')) return this.trySend(me, them);
      throw error;
    }
  }
```

### 4. Live: a request accepted in two windows

After each write, `notify()` sends the event, with only `{ userId }`, to the room `user:<id>` of both
users: the other person and your own other tabs. `friend:pending { count, at }` feeds the header
badge. On `/friends` and `/users/<id>`, `<RefreshOn events={FRIEND_EVENTS} />` calls `router.refresh()`
on each event, so Next.js renders the page again on the server. It also refreshes once after a
reconnect, so a change made while the tab was away still shows.

```mermaid
sequenceDiagram
  participant A as Window A (Anna)
  participant API as NestJS API
  participant DB as Postgres
  participant B as Window B (Ben)
  A->>API: POST /api/friends/requests/ben-id
  API->>DB: insert Friendship (pending)
  API-->>A: friend:request
  API-->>B: friend:request + friend:pending (count 1)
  API->>A: 201 status pending
  Note over A: refresh, Requests sent
  Note over B: RefreshOn, Requests received
  B->>API: POST /api/friends/requests/anna-id/accept
  API->>DB: update pending to accepted
  API-->>A: friend:accepted
  API-->>B: friend:accepted + friend:pending (count 0)
  API->>B: 204
  Note over A,B: both pages render again, Your friends
```

### 5. Finding people: search and Recently active

- **Search**, `GET /api/users?q=`. `q` is trimmed and checked like a display name (3 to 32
  characters), so a full name always finds its person. Match: "contains", any case (`ILIKE`). `_`
  (allowed in names) is escaped, so it means itself, not "any character". Never you, sorted by
  name, 20 at most (`USER_SEARCH_LIMIT`). The query is in the URL (`/friends?q=...`), so the server
  renders the results with the right button on each row.
- **Recently active**, `GET /api/users/recently-active`. The socket handshake stores the UTC day in
  `User.lastActiveDay` (a date column) only when it changed, so the first tab of the day writes and
  the others just read ([socket.gateway.ts](../../../../apps/api/src/gateway/socket.gateway.ts#L165-L169)).
  The list ([users.service.ts](../../../../apps/api/src/users/users.service.ts#L82-L103)) keeps today
  and the 6 days before. It leaves out you and anyone you have a request or friendship with, either
  way, so the only button is **Add friend**. Sorted by name, no date, 20 at most, with each person's
  languages.

### 6. The public profile

`/users/<id>` first calls `requireUser()` (anonymous: `/login`). An id that is not a UUID gives the
404 page. Then it loads `GET /api/users/:id` and your own `GET /api/friends` in parallel. The API's
`profile()` takes only the id, never the caller. It selects through an allowlist and adds
each course's `lang`, `level` and current `streak`, counted on the owner's day: the time zone is read
for that and never sent. Unknown id: 404 `user.notFound`. Not a UUID: 400.

[apps/api/src/users/public-user.ts](../../../../apps/api/src/users/public-user.ts)

```ts
export const PUBLIC_USER_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
} as const satisfies Record<keyof PublicUser, true>;
```

`satisfies` makes TypeScript check these keys against the shared `PublicUserSchema`. The page picks
the buttons from your own lists: **Add friend**, **Cancel request**, **Accept** / **Decline**, or
**Message** and **Remove**; on your own id, **Edit profile**. The dot shows only for a friend.

### 7. Online status (short)

1. Each signed-in tab opens one WebSocket to `/ws`. The handshake needs a valid session.
2. **Connect:** `INCR presence:<id>`. Result 1 means first socket: each accepted friend gets
   `presence:update` `online`. The new socket also gets each friend's status, since the page may be
   a moment old.
3. **Disconnect:** wait `PRESENCE_GRACE_MS` (10 s), then `DECR`. At 0 or less, the friends (read again
   now) get `offline`.
4. `GET /api/friends` adds `online` to each friend with one `MGET`, so the first paint is right. In
   the page, `PresenceDot` (green or grey, "Online" or "Offline" for a screen reader) then follows
   the live events.
5. At start, the API deletes every `presence:*` key (`SCAN`): no socket survives a restart.

[apps/api/src/presence/presence.service.ts](../../../../apps/api/src/presence/presence.service.ts#L33-L53)

```ts
  async connected(userId: string): Promise<boolean> {
    const count = await this.redis.client.incr(presenceKey(userId));
    return count === 1;
  }
  // ...
  async disconnected(userId: string): Promise<boolean> {
    // unref: a pending wait must not hold the process open on shutdown.
    await new Promise((resolve) => setTimeout(resolve, PRESENCE_GRACE_MS).unref());
    const count = await this.redis.client.decr(presenceKey(userId));
    if (count < 0) await this.redis.client.set(presenceKey(userId), '0');
    return count <= 0;
  }
```

## Why we built it this way

**Why `PATCH /api/users/me`, and not `PATCH /api/users/:id`?** The user comes from the session, so a
user can only change their own row. No id in the path means no id check to forget
([users.controller.ts](../../../../apps/api/src/users/users.controller.ts#L136-L148)).

**Why one Zod schema for the form and the API?** The subject asks for validation on both sides. One
schema in `@ft/shared` cannot disagree with itself. Each rule's message is a code, so the API stays
language-neutral and the browser translates ([user.ts](../../../../packages/shared/src/schemas/user.ts#L19-L28)).

**Why read the magic bytes, when Multer already checks the type?** The MIME type is only what the
client says. Without the bytes, any file renamed `.png` would be stored and served back as an image.
Caddy also sends `X-Content-Type-Options: nosniff`, so the browser never guesses a type
([users.controller.ts](../../../../apps/api/src/users/users.controller.ts#L53-L84), [Caddyfile](../../../../infra/caddy/Caddyfile#L41-L46)).

**Why a random UUID name and a relative `avatarUrl`?** Name and extension come from us: no
`../../x.sh`, and no name to guess. A full URL built from the request would carry a forged `Host`
header into the database. One origin behind Caddy, so a path is enough
([users.service.ts](../../../../apps/api/src/users/users.service.ts#L124-L131)).

**Why is `avatarUrl` not in the PATCH body?** It names a file on our disk. A caller who could set it
could point it at someone else's file, and the next upload or remove would delete that file
([user.ts](../../../../packages/shared/src/schemas/user.ts#L166-L181)).

**Why serve avatars as static files, with no login?** Other users already see your picture in lists
and on your profile, and `/privacy` says so. A static file is simple and cheap: no session load, no
database query. The random UUID name means nobody finds a picture without its address
([app.setup.ts](../../../../apps/api/src/app.setup.ts#L59-L60)).

**Why one `Friendship` row per pair, and not two directed rows?** A to B and B to A share one
`pairKey`, so the database itself forbids a second row. Crossing requests end as one friendship, and
accept, decline and remove are each one conditional write
([data-model.md](../../../architecture/data-model.md#6-social)).

**Why the same public profile for every viewer?** An answer that depends on who asks was avoided on
purpose. It is one fixed shape, what `/privacy` says others see, so the e2e test pins its exact keys.
"Where you stand" already comes from your own `GET /api/friends`, the same lists the search rows use
(`relationTo`), so one function picks the buttons everywhere ([user.ts](../../../../packages/shared/src/schemas/user.ts#L111-L114)).

**Why a day for "Recently active", and not a "last seen" time?** A time would give strangers a live
"last seen", and an order by activity would show each learner's first visit of the day. The UTC day,
sorted by name with no date, tells no more than "came back after more than a week away", as
`/privacy` says. Only the first tab of the day writes it; the others just read ([active-day.ts](../../../../apps/api/src/users/active-day.ts)).

**Why `return count === 1` for "came online"?** `INCR` is atomic, counts a missing key as 0 and
returns the new value, so exactly one socket sees 1, even if two tabs open at once. A second tab
sees 2: no second "online". On a reload, the old socket's `DECR` waits 10 s, so the new socket sees
2 and the late `DECR` leaves 1: friends see nothing. The boot reset and the "below zero back to 0"
line keep the count starting at 0 ([presence.service.ts](../../../../apps/api/src/presence/presence.service.ts#L22-L53)).

## Show it at the defence

The stack runs (`make run`, or `make` for every check first) at `https://localhost` or the address
`make run` prints. Window 1 is normal, window 2 is private.

1. Window 1: `https://localhost/en/signup`, fill **Email**, **Display name**, **Password**, **Confirm
   password**, **Create account**. Header menu, click your name: the drawn default avatar.
2. **Edit profile**, **Display name** `ab`, **Save changes**: "Display name needs at least 3
   characters". A valid name: it shows on **Profile** and in the header.
3. Server side: copy the `ft.sid` cookie from DevTools. The answer is 400 `displayName.tooShort`:
   ```sh
   curl -k -X PATCH https://localhost/api/users/me \
     -H 'Content-Type: application/json' -H 'Cookie: ft.sid=<value>' \
     -d '{"displayName":"ab"}'
   ```
4. **Upload avatar** with a PNG, JPEG or WebP under 2 MiB: the picture replaces the circle.
5. A PDF renamed `fake.png`: "That file could not be used as an avatar. Try a PNG, JPEG or WebP." An
   image over 2 MiB: "File is too large. Maximum size is 2 MiB." **Remove avatar**: the circle is back.
6. Window 2: sign up a second user.
7. Window 1: menu, **Friends**. The second user is under **Recently active**, or type 3+ characters in
   **Search by display name**, **Search**.
8. Click their name: `/users/<id>` with name, avatar, **Courses**. **Add friend**: "Request sent".
9. Window 2: **Friends**, **Requests received**, **Accept**. Window 1 shows "Already friends",
   **Message** and **Remove**, with no reload.
10. Window 1, **Friends**, **Your friends**: green dot. Close window 2: about 10 s later, grey. Sign in
    again in a private window: green.
11. Window 1: `https://localhost/api/users/<id>` returns only `id`, `displayName`, `avatarUrl`,
    `courses`. No email. The routes are also in `https://localhost/api/docs` (`users`, `friends`).

## Tests

| File | What it proves |
| --- | --- |
| [users.e2e-spec.ts](../../../../apps/api/test/users.e2e-spec.ts) | Avatar served back with no cookie; old file deleted; wrong bytes refused, nothing kept; 413 with a code; PATCH cannot set `avatarUrl`; the profile has only the public keys. |
| [friends.e2e-spec.ts](../../../../apps/api/test/friends.e2e-spec.ts) | Search, Recently active; events reach both users, no stranger; crossing requests; 10 a minute; only a friend hears you come online. |
| [users.service.spec.ts](../../../../apps/api/src/users/users.service.spec.ts) | "never unlinks outside the storage directory"; a taken name is a conflict; streak on the owner's day. |
| [friends.service.spec.ts](../../../../apps/api/src/friends/friends.service.spec.ts) | `pairKey` both ways; the `P2002` retry accepts; deletes only a row in the right state. |
| [presence.service.spec.ts](../../../../apps/api/src/presence/presence.service.spec.ts) | Online on the first socket only, offline only after the grace period, no flicker on reload, reset at start. |
| [avatar.spec.ts](../../../../e2e/tests/avatar.spec.ts), [friends.spec.ts](../../../../e2e/tests/friends.spec.ts) | Playwright: upload and remove; a non-image refused; a request live in two browsers; the dot goes grey and green. |

```sh
pnpm --filter @ft/api exec vitest run src/users src/friends src/presence src/gateway/socket.gateway.spec.ts
pnpm --filter @ft/web exec vitest run lib/social/avatar.test.ts lib/realtime/presence.test.ts lib/social/friends.test.ts
make test       # all unit tests
make ci         # everything CI runs, with the API e2e suite on real Postgres and Redis
make test-e2e   # Playwright on Chromium against the production stack
```

## Questions an evaluator may ask

1. **Can I load an avatar without logging in?** Yes. Avatars are static files, served before the
   session and the guards. The name is a random UUID, so you need the exact address.
2. **What if I upload an HTML page renamed `.png`?** Its first bytes are not a PNG's, so the API
   deletes it and answers 400. A stored file always has our extension and matching bytes.
3. **Two people send each other a request at the same moment?** One insert wins on the primary key;
   the other gets `P2002`, reads again and accepts. Both get 201 (`pending` and `accepted`), one row.
4. **Can I accept a request I sent?** No: accept needs a `pending` row sent by the other person. Else 404.
5. **Who sees that I am online?** Only accepted friends. Someone who only sent you a request, or a
   stranger on your profile, gets no dot and no event.
6. **Why does a friend event carry only a user id?** Pages are rendered on the server, so the server
   is the one truth. The event only says "changed", and the page renders again with committed data.
7. **What does a stranger see on my profile?** Id, display name, avatar, and each course with level
   and streak. Never the email, time zone or 2FA settings.
8. **Can I spam friend requests?** 10 a minute per account (the global default is 100). The 11th
   gets 429 `server.rateLimited`.
9. **Why are user ids lower-cased?** A UUID in upper case is the same person; compared as typed, one
   person could pass for two. Adding yourself with your id in upper case still gets `friend.self`.
10. **And after an API restart?** The API clears every `presence:*` count at start. Each tab
    reconnects and counts again, and friends hear "online".

## Go deeper

- [modules/user-management.md](../../../modules/user-management.md): the subject's words, the full demo, every test.
- [modules/user-interaction.md](../../../modules/user-interaction.md#friends): friends and profiles in the chat module.
- [api/05-auth-and-users.md](../../../api/05-auth-and-users.md): the users controller and service line by line, with the upload checks.
- [api/09-social-and-realtime.md](../../../api/09-social-and-realtime.md): the gateway, presence, `pairKey`, the friend request life cycle.
- [web/05-account-pages.md](../../../web/05-account-pages.md): the avatar, the edit form, the friends components and pages.
- [architecture/realtime.md](../../../architecture/realtime.md#the-events): every friend and presence event, and the browser side.
- [architecture/data-model.md](../../../architecture/data-model.md#6-social): the `Friendship` table; [§7](../../../architecture/data-model.md#7-what-redis-holds) lists the `presence:<id>` key.
