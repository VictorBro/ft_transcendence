# Avatar upload

> PR: **#42**, "feat: avatar upload". The PR is a squash of **my commits and one commit of Victor's**
> (`f1c9a94`, "feat(api): avatar upload with a drawn default"), which reworked my first version.
> This page says clearly which part is which. **Much of the code on main today is Victor's rework.**
> Module claimed for the evaluation: part of user management (profile with an avatar, a default one
> if none).

## 1. What it is for

The subject asks that users can **upload an avatar**, with a **default** one if they don't. This
part lets a signed-in user send an image from the profile edit page. The API stores the file on
disk, saves its URL on the user row, and serves it back.

| Route | What it does |
| --- | --- |
| `POST /api/users/me/avatar` (multipart, field `avatar`) | Store a PNG, JPEG or WebP of at most 2 MiB as the user's avatar. |
| `DELETE /api/users/me/avatar` | Remove it, back to the default. (Victor's) |
| `GET /api/uploads/avatars/<file>` | The stored file, served as a static asset. |

### Technical words

| Word | Simple explanation |
| --- | --- |
| **multipart/form-data** | The format a browser uses to send a file in a form. |
| **Multer** | The Express library that reads multipart uploads. NestJS uses it through `FileInterceptor`. |
| **`diskStorage`** | Multer writes the file directly to a folder, with the name we choose. |
| **MIME type** | The type the client **says** the file has (`image/png`). The client can lie. |
| **Magic bytes** | The first bytes of a file that really say its format (a PNG starts with `89 50 4E 47 ...`). |
| **UUID** | A random identifier, like `3f2a...-...`. Impossible to guess. |
| **Static assets** | Files served as they are, without code: `useStaticAssets(folder, { prefix })`. |
| **Docker volume** | A folder that survives when the container is rebuilt. |

## 2. The files, and who wrote what

**My first version** (commits `348ecda` / `b9311d1`, then `b85eb71` for the edit page):

- the `POST me/avatar` route with Multer **`diskStorage`**;
- a **MIME whitelist** (PNG, JPEG, WebP) with the **extension taken from it**, never from the
  client's file name;
- **random UUID file names**;
- the **2 MiB limit**;
- the `AVATAR_STORAGE_DIR` folder, **served as static assets** under `/api/uploads/avatars`;
- the **Docker volume** `avatars-data` and the `mkdir` + `chown` in the Dockerfile;
- **deleting the old file** when a new avatar replaces it (with a file name pattern check);
- the **profile edit page** and the upload form; a default image; `components/common/avatar.tsx`.

**Victor's rework** (commit `f1c9a94`, in the same PR):

- **magic bytes check** (`looksLikeItsMimeType`): the file must really start like its type;
- the URL stored **relative** (`/api/uploads/avatars/<file>`), not built from the request's `Host`;
- `DELETE me/avatar` and `clearAvatar`; `replaceAvatar` shared by both;
- the **drawn default** (`lib/social/avatar.ts`: a colour from the name, and the initial) instead of a
  default image;
- `AvatarTooLargeFilter`: a too large file answers a code (`avatar.invalidFile`), not a sentence;
- `MAX_AVATAR_BYTES` moved to `@ft/shared`; `AVATAR_STORAGE_DIR` required at start;
- the API unit and e2e tests and the Playwright test.

| File | Role | Author today |
| --- | --- | --- |
| [apps/api/src/users/users.controller.ts](../../../../apps/api/src/users/users.controller.ts) | `uploadAvatar`, `removeAvatar`, `AVATAR_TYPES`, `looksLikeItsMimeType`, `AvatarTooLargeFilter`. | my design (diskStorage, whitelist, UUID, limit), reworked by Victor (`f1c9a94`) |
| [apps/api/src/users/users.service.ts](../../../../apps/api/src/users/users.service.ts) | `setAvatar`, `clearAvatar`, `replaceAvatar`, `deleteAvatarFile`. | my "delete the old file" idea; the code today is Victor's |
| [apps/api/src/app.setup.ts](../../../../apps/api/src/app.setup.ts) | `AVATAR_STORAGE_DIR`, `AVATAR_ROUTE`, `useStaticAssets`. | me first, Victor reworked |
| [apps/api/Dockerfile](../../../../apps/api/Dockerfile), [compose.yml](../../../../compose.yml) | The folder, its owner, the volume. | me, adjusted by Victor |
| [apps/web/app/[locale]/(main)/profile/edit/page.tsx](<../../../../apps/web/app/[locale]/(main)/profile/edit/page.tsx>), [profile-form.tsx](<../../../../apps/web/app/[locale]/(main)/profile/edit/profile-form.tsx>) | The edit page and the form. | me first; Victor moved and reworked the form |
| [apps/web/components/common/avatar.tsx](../../../../apps/web/components/common/avatar.tsx) | Shows the image, or the default. | me (#42); Victor changed it for the drawn default |
| [apps/web/lib/social/avatar.ts](../../../../apps/web/lib/social/avatar.ts) | `avatarHue`, `avatarInitial`: the drawn default. | **Victor** |
| [apps/api/test/users.e2e-spec.ts](../../../../apps/api/test/users.e2e-spec.ts), [users.service.spec.ts](../../../../apps/api/src/users/users.service.spec.ts), [e2e/tests/avatar.spec.ts](../../../../e2e/tests/avatar.spec.ts) | The tests. | **Victor** (first written in `f1c9a94`; the users e2e file grew later with other features) |

## 3. The code, piece by piece

### 3.1 The upload route (my design, Victor's final version)

```ts
@Post('me/avatar')
@UseInterceptors(
  FileInterceptor('avatar', {
    storage: diskStorage({
      destination: AVATAR_STORAGE_DIR,
      filename: (_req, file, callback) =>
        callback(null, `${randomUUID()}${AVATAR_TYPES[file.mimetype].extension}`),
    }),
    limits: { fileSize: MAX_AVATAR_BYTES },                   // 2 MiB
    fileFilter: (_req, file, callback) => callback(null, file.mimetype in AVATAR_TYPES),
  }),
)
@UseFilters(AvatarTooLargeFilter)
async uploadAvatar(@UploadedFile() file, @CurrentUser() user) {
  if (!file) throw new BadRequestException('avatar.invalidFile');
  if (!(await looksLikeItsMimeType(file.path, file.mimetype))) {
    await unlink(file.path).catch(() => undefined);
    throw new BadRequestException('avatar.invalidFile');
  }
  return this.users.setAvatar(user.id, file.filename);
}
```

Each protection, and why:

| Protection | Against | Whose |
| --- | --- | --- |
| `fileFilter`: only 3 MIME types | a `.html` or `.svg` file served back from our domain (an SVG can hold a script) | me |
| extension from the whitelist, not from the client's name | `photo.png.html` | me |
| `randomUUID()` file name | guessing another user's file; `../../` in a name | me |
| `fileSize: 2 MiB` | filling the disk | me |
| magic bytes check, then `unlink` | a file **renamed** to `.png` but not a PNG | Victor |
| `AvatarTooLargeFilter` | Multer's English sentence "File too large" instead of a code | Victor |

A file refused by `fileFilter` is dropped silently: `file` is then `undefined`, and the route
answers `400 avatar.invalidFile`.

### 3.2 The magic bytes (Victor's)

```ts
'image/png':  { extension: '.png',  matchesHead: (head) => head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
'image/jpeg': { extension: '.jpg',  matchesHead: (head) => head.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) },
'image/webp': { extension: '.webp', matchesHead: (head) => /* "RIFF" .... "WEBP" */ },
```

The first 12 bytes are read and compared with what each format really starts with. The MIME type
comes from the client, the bytes come from the file.

### 3.3 Saving and deleting the old file

```ts
async setAvatar(userId, filename) {
  return this.replaceAvatar(userId, `${AVATAR_URL_PREFIX}${filename}`);   // relative URL
}
private async replaceAvatar(userId, avatarUrl) {
  const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarUrl: true } });
  const user = await this.prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
  if (before.avatarUrl) await this.deleteAvatarFile(before.avatarUrl);
  return AuthService.toSessionUser(user);
}
private async deleteAvatarFile(avatarUrl) {
  if (!avatarUrl.startsWith(AVATAR_URL_PREFIX)) return;      // never unlink outside the folder
  const filename = avatarUrl.slice(AVATAR_URL_PREFIX.length);
  try { await unlink(join(AVATAR_STORAGE_DIR, basename(filename))); }
  catch (error) { /* ENOENT is fine; anything else is logged */ }
}
```

- **The old file is deleted** when a new one replaces it (my idea; I checked the file name against
  a UUID pattern, Victor checks the prefix and uses `basename`).
- **The file to delete comes from the user's own row**, never from the request.
- **Relative URL** (Victor): my first version built `https://<host>/api/...` from the request. A
  forged `Host` header would have been saved in the database. A relative path has no host.
- **Best effort**: the row is updated first. If the file cannot be deleted, it costs disk space,
  not a broken profile.

### 3.4 Serving the files, and keeping them

```ts
// app.setup.ts
export const AVATAR_ROUTE = `/${API_PREFIX}/uploads/avatars`;
(app as NestExpressApplication).useStaticAssets(AVATAR_STORAGE_DIR, { prefix: AVATAR_ROUTE });
```

```yaml
# compose.yml (the idea from my first version)
volumes:
  - avatars-data:/data/avatars
```

```dockerfile
# Dockerfile: created and given to the node user while still root,
# so the volume is not root-owned on first mount.
RUN mkdir -p /data/avatars && chown node:node /data/avatars
```

The files live in a **Docker volume**: rebuilding the API container does not lose the avatars.

### 3.5 The default avatar (Victor's)

```ts
export function avatarHue(name: string): number {
  let value = 0;
  for (const character of name) value = (value * 31 + (character.codePointAt(0) ?? 0)) % 360;
  return value;
}
export function avatarInitial(name: string): string {
  return [...name][0]?.toUpperCase() ?? '?';
}
```

No image file: a circle with a colour computed from the name (always the same for the same name)
and the first letter. `[...name]` splits by code points, so an emoji is not cut in half.

## 4. Diagrams

### 4.1 Sequence: an upload

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (profile edit)
  participant M as Multer (FileInterceptor)
  participant C as uploadAvatar
  participant S as UsersService
  participant FS as /data/avatars
  participant DB as PostgreSQL
  B->>M: POST /api/users/me/avatar (multipart)
  M->>M: MIME in whitelist? size <= 2 MiB?
  M->>FS: write <uuid>.png
  M->>C: file (or undefined)
  C->>FS: read first 12 bytes: really a PNG?
  C->>S: setAvatar(user.id, filename)
  S->>DB: read old avatarUrl, update to /api/uploads/avatars/<uuid>.png
  S->>FS: unlink the old file
  S-->>B: the session user with the new avatarUrl
```

### 4.2 Decision: accepted or refused?

```mermaid
flowchart TD
  A["file sent"] --> B{"> 2 MiB?"}
  B -->|"yes"| E413["413 avatar.invalidFile"]
  B -->|"no"| C{"MIME png, jpeg or webp?"}
  C -->|"no"| E400["400 avatar.invalidFile"]
  C -->|"yes"| D{"first bytes match the MIME?"}
  D -->|"no"| U["delete the file → 400 avatar.invalidFile"]
  D -->|"yes"| OK["store, delete the old one → 201"]
```

## 5. A concrete example

1. Alice opens her profile edit page and picks `me.png` (300 KB).
2. Multer checks `image/png` (allowed) and the size (under 2 MiB), and writes
   `/data/avatars/7c1e...-....png`.
3. The first 12 bytes start with `89 50 4E 47 0D 0A 1A 0A`: a real PNG.
4. `setAvatar`: the row gets `avatarUrl: '/api/uploads/avatars/7c1e....png'`. She had no avatar
   before, so nothing is deleted.
5. She uploads `holiday.jpg`. The row is updated, and `7c1e....png` is deleted from the disk.
6. She renames `virus.exe` to `cat.png` and sends it: `image/png` is claimed, but the bytes do not
   match. The file is deleted, and the answer is `400 avatar.invalidFile`.
7. She clicks "Remove": `DELETE me/avatar`. The row gets `null`, the file is deleted, and the app
   draws her initial on a colour from her name.

## 6. The tests (Victor's)

| File | What it checks |
| --- | --- |
| [users.e2e-spec.ts](../../../../apps/api/test/users.e2e-spec.ts) | Anonymous upload refused; a relative path stored and the file served back; the previous file deleted on replace; a non-image type refused with a code; bytes that are not the claimed type refused and nothing kept; an oversized file refused with a code; remove deletes the file; the profile `PATCH` cannot set an avatar URL. |
| [avatar.spec.ts](../../../../e2e/tests/avatar.spec.ts) | Playwright: a signed-out visitor cannot reach the edit page; upload, render, remove; a file that is not an image is refused. |
| [lib/social/avatar.test.ts](../../../../apps/web/lib/social/avatar.test.ts) | The drawn default: same colour for the same name, initial by code point. |

```sh
pnpm --filter @ft/web exec vitest run lib/social/avatar.test.ts
make ci     # includes test/users.e2e-spec.ts (needs make stores-up)
```

## 7. Concepts I must be able to explain

- **Never trust the client**: name, MIME type and size all come from the client. Whitelist, own
  extension, random name, limit, and magic bytes.
- **Why SVG and HTML are refused**: served from our domain, they could run a script.
- **Path traversal**: why the file name is a UUID, and why the delete uses the user's row and
  `basename`.
- **Host header injection**: why the URL is relative (Victor's fix).
- **Static files and volumes**: where the files live, and why they survive a rebuild.
- **What a code review changed**: my first version and Victor's rework.

## 8. Possible questions at the defence

**Q: Which part of the avatar upload is yours?**

A: The first version: the Multer `diskStorage` route, the MIME whitelist with the extension taken
from it, random UUID names, the 2 MiB limit, the static folder and its Docker volume, deleting the old
file, and the edit page. Victor then reworked it in the same PR: magic bytes, relative URLs,
`DELETE`, the drawn default, the error filter, and the tests.

**Q: Why not keep the file name the user sent?**

A: It could contain `../` or a misleading extension like `.png.html`, and it could collide with
another file. A random UUID plus the extension from our own table avoids all three.

**Q: The MIME type is checked. Why also check the bytes?**

A: The MIME type is sent by the client: anyone can claim `image/png` for any file. The first bytes of
the file show what it really is. That check was added by Victor.

**Q: Why refuse SVG?**

A: An SVG can contain JavaScript. Served from our domain, it would run with our origin.

**Q: Where are the files stored, and what happens on a redeploy?**

A: In `AVATAR_STORAGE_DIR` (`/data/avatars` in the container), on the Docker volume `avatars-data`.
The volume survives a rebuild of the container.

**Q: What happens to the old file when I upload a new avatar?**

A: It is deleted after the row is updated. The path comes from the user's own row, and the delete
refuses anything outside the avatars folder.

**Q: Why is the URL relative?**

A: My first version built it from the request's `Host` header. A forged header would have been
stored. Victor changed it to a relative path, which has no host.

**Q: What does a user without an avatar see?**

A: A circle with their initial, on a colour computed from their name (Victor's `lib/social/avatar.ts`).
