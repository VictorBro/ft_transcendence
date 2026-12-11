# The header menu and the course cards

> PR involved: **#220** ("fix(web): header menu, course cards and phone layouts", squash `8586314`). Both commits of the PR are mine (`VYAntares`). **Created by me**: [header-menu.tsx](../../../../apps/web/components/menu/header-menu.tsx), [menu-icon.tsx](../../../../apps/web/components/menu/menu-icon.tsx), [scroll-lock.ts](../../../../apps/web/components/menu/scroll-lock.ts), [course-menu.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/course-menu.tsx), [course-menu-slot.ts](../../../../apps/web/lib/course-menu-slot.ts), [e2e/support/menu.ts](../../../../e2e/support/menu.ts). **Not mine** (I only modified them): `header-nav.tsx` (created by Victor, #27), `session-nav.tsx` (Victor, #5, then Luca and Anaïs), `shell.tsx` and `(dashboard)/layout.tsx` (Victor, in his #21 merged into my #20; the layout was moved under `[locale]` by Luca, #26), `dashboard-nav.tsx` and the course page `learn/[lang]/page.tsx` (Victor, #64, then Luca, Bastian, Anaïs), `course-switcher.tsx` (Victor), `language-switcher.tsx` (Luca), `log-out-button.tsx` (Victor), `connection-status.tsx` (Victor, #181). The e2e tests I touched were written by others: I only added opening the menu to them. After me, Luca reworked `header-nav.tsx` and `shell.tsx` (#225, the logo link). Then Victor added the friend request badge: `HeaderMenu` receives `requests`, its button shows `MenuBadge`, and the "Friends" row of the menu has its own badge. The snippets below are the **current** code.

## 1. What it is for

**The problem.** On a phone, the header (the bar at the top) of a signed-in user was too crowded. It had the logo, the course picker, the language picker, the profile, Friends, Messages, Sign out. In German, the words are long, and it overflowed.

Second problem, on a course page. The right-hand column (settings, rank, challenge, statistics, level test) went **below all the lessons** on a phone. You had to scroll all the way down to see it.

**My solution, in three pieces:**

1. **The account menu (`HeaderMenu`).** All these items go behind **a single** ☰ **button**. On every screen. The button also shows the number of unread messages (and, since then, of pending friend requests).
2. **The "My course" menu (`CourseMenu`).** On a narrow screen, the course cards go behind a "My course" button. This button takes the place of the logo. On a large screen, nothing changes: the cards stay in a column on the right.
3. **The scroll lock (`useScrollLock`).** When a menu is open, the page behind it no longer moves.

A **visitor** (not signed in) keeps the old header. They only have three items: Language, Sign in, Create account. They fit on one line. And hiding "Sign in" would be a bad idea.

The same PR also split the course column into **separate cards**, and fixed two pages on phones (the profile, and a friend row).

### Technical words

| Word | Simple explanation |
|---|---|
| **Header** | The bar at the top of every page. |
| **Server component** | A piece of the page built **on the server**. It can read the session cookie, so it knows who is signed in. It cannot react to a click. |
| **Client component** | A piece of the page that **also runs in the browser**. It can react to a click and remember a state (open / closed). It starts with `'use client'`. |
| **State** (`useState`) | A small memory of the component. When it changes, React redraws. |
| **`useEffect`** | "Do this after rendering." The function it returns is used to **clean up** (remove a listener, reset a style). |
| **Event listener** | A piece of code that waits for an event (a click, a key) to react to it. |
| **Hydration** | The moment when React, in the browser, wires the clicks onto the page received from the server. Before that, a click does nothing. Like a TV that is plugged in but not switched on yet. |
| **Portal** | Rendering an element **somewhere else** in the page than where it is written. |
| **Breakpoint** (`sm`, `lg`) | A screen width where the style changes. `sm` = 640 px, `lg` = 1024 px. `max-lg:` means "below 1024 px". |
| **`pathname`** | The path of the page, without the locale. For example `/learn/fr`. |

## 2. The files

| File | Role | Author |
|---|---|---|
| [header-menu.tsx](../../../../apps/web/components/menu/header-menu.tsx) | The ☰ button, the dark backdrop and the account menu panel. | me (#220) |
| [menu-icon.tsx](../../../../apps/web/components/menu/menu-icon.tsx) | The small icons of the menu rows, and the shared style of a row (`MENU_ROW`). | me (#220) |
| [scroll-lock.ts](../../../../apps/web/components/menu/scroll-lock.ts) | `useScrollLock`: locks page scrolling when a menu is open. | me (#220) |
| [course-menu.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/course-menu.tsx) | `CourseMenu`: the course cards, folded behind "My course" on a narrow screen. | me (#220) |
| [course-menu-slot.ts](../../../../apps/web/lib/course-menu-slot.ts) | The name of the header slot where the "My course" button goes. | me (#220) |
| [e2e/support/menu.ts](../../../../e2e/support/menu.ts) | `openMenu`: a helper so that the tests can open the menu. | me (#220) |
| [header-nav.tsx](../../../../apps/web/components/shell/header-nav.tsx) | The right side of the header (pages outside a course). I added: signed in → menu, visitor → one line. | Victor (#27), Luca; me |
| [dashboard-nav.tsx](../../../../apps/web/components/shell/dashboard-nav.tsx) | Same for the course pages, with the course picker as well. | Victor (#64), Luca; me |
| [session-nav.tsx](../../../../apps/web/components/shell/session-nav.tsx) | The account links. I turned them into menu rows with icons. | Victor (#5), Luca, Anaïs; me |
| [shell.tsx](../../../../apps/web/components/shell/shell.tsx) | The frame of every page. I put the header above the page (`z-50`) and hid the logo when "My course" is there. | Victor (#21), Luca; me |
| [(dashboard)/layout.tsx](../../../../apps/web/app/[locale]/(dashboard)/layout.tsx) | The frame of the course pages. I added the slot for "My course". | Victor (#21), Luca (#26); me |
| [learn/[lang]/page.tsx](../../../../apps/web/app/[locale]/(dashboard)/learn/[lang]/page.tsx) | The page of a course. I put the cards in `CourseMenu`. | Victor (#64), Luca, Bastian, Anaïs; me |
| [course-switcher.tsx](../../../../apps/web/components/courses/course-switcher.tsx), [language-switcher.tsx](../../../../apps/web/components/menu/language-switcher.tsx), [log-out-button.tsx](../../../../apps/web/components/menu/log-out-button.tsx) | The two dropdowns and the sign-out button. I added an icon and an "in the menu" style. | Victor, Luca; me |
| [connection-status.tsx](../../../../apps/web/components/realtime/connection-status.tsx) | The "Reconnecting…" pill. I added a class so that it stays visible. | Victor (#181); me |
| `messages/en.json`, `fr.json`, `de.json` | New strings: "Menu", "My course", "Your rank". | team; me |

### Diagram of the files and dependencies

```mermaid
flowchart LR
  DL["(dashboard)/layout.tsx"]
  ML["(main) and (messages) layout.tsx"]
  SHELL["shell.tsx (frame, logo)"]
  DN["dashboard-nav.tsx"]
  HN["header-nav.tsx"]
  HM["header-menu.tsx (account menu)"]
  SN["session-nav.tsx (account links)"]
  MI["menu-icon.tsx (icons, row style)"]
  SL["scroll-lock.ts (locks scrolling)"]
  SLOT["course-menu-slot.ts (slot name)"]
  PAGE["learn/[lang]/page.tsx (course page)"]
  CM["course-menu.tsx (My course menu)"]

  DL --> SHELL
  ML --> SHELL
  DL --> DN
  ML --> HN
  DL -->|"creates the slot"| SLOT
  DN -->|"if signed in"| HM
  HN -->|"if signed in"| HM
  HM -->|"contains"| SN
  SN --> MI
  HM --> SL
  PAGE --> CM
  CM --> SL
  CM -->|"puts its button in the slot"| SLOT
```

## 3. The code, piece by piece

> The snippets are shortened: `// ...` marks what is cut, and the comments that are not in the real code (such as `// in session-nav.tsx:`) are explanations added here. The exact code is in the linked file.

### 3.1 Signed in or not?

**In simple words.** The server looks at who is signed in. Visitor: we keep a simple line. Signed in: we put the same items in the menu.

```tsx
export async function HeaderNav() {
  const user = await currentUser();
  const items = (
    <>
      <LanguageSwitcher />
      <SessionNav />
    </>
  );

  if (user === null) {
    return <div className="flex ...">{items}</div>;
  }
  // Signed in only, so a visitor costs no extra call.
  return <HeaderMenu requests={await friendPending()}>{items}</HeaderMenu>;
}
```

`requests` (added after me, for the friend request badge): the number of pending requests, read by the server for the first render. After that, the tab keeps it up to date with the `friend:pending` event.

`DashboardNav` does the same for the course pages, with the course picker as well.

### 3.2 Open or closed?

**In simple words.** The menu does not remember "open: yes / no". It remembers **which page** it was opened on. It is open only if we are still on that page. So when you click a link and change page, it closes **by itself**.

Why this is useful: the header does not go away when you change page. Without this trick, the menu would stay open on the new page.

```tsx
const pathname = usePathname();
const [openOn, setOpenOn] = useState<string | null>(null);
const open = openOn === pathname;
useScrollLock(open);
// ...
onClick={() => setOpenOn(open ? null : pathname)}
```

### 3.3 Closing on a click elsewhere, or with Escape

**In simple words.** When the menu is open, we listen to presses on the whole page. If the press is outside the button and the panel, we close. The Escape key also closes, and puts the keyboard focus back on the button. When the menu closes, we remove the listener.

```tsx
useEffect(() => {
  if (!open) return;
  function onPointerDown(event: PointerEvent) {
    const target = event.target as Node;
    if (!button.current?.contains(target) && !panel.current?.contains(target)) setOpenOn(null);
  }
  document.addEventListener('pointerdown', onPointerDown);
  return () => document.removeEventListener('pointerdown', onPointerDown);
}, [open]);
```

`pointerdown` = "a press", with a mouse, a finger or a stylus.

### 3.4 The button, the dark backdrop and the panel

**In simple words.** There are three things on screen:

- **The dark backdrop** covers the whole page. But it lives *inside* the header, just behind it. Result: the page is dimmed, while the logo and the button stay clearly visible. For that, I put the header on a layer above the page (`relative z-50` in `shell.tsx`).
- **The** ☰ **button** carries the red badge for unread messages and, since then, for pending friend requests, as a single number (`MenuBadge`). A screen reader hears it as "Menu 1 unread message", or "Menu 1 friend request and 1 unread message".
- **The panel** holds the links. When closed, it is **invisible** but still there.

```tsx
<div aria-hidden className={`fixed inset-0 -z-10 bg-slate-950/75 ... ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />

<button aria-expanded={open} /* ... */>
  <span className="sr-only">{t('menu')}</span>
  {/* ... ☰ or ✕ icon */}
  <MenuBadge requests={requests} />
</button>

<div data-header-menu className={`${open ? '' : 'invisible'} absolute top-full ...`}>
  {children}
</div>
```

**Why "invisible" and not "hidden"?** The "Reconnecting…" pill lives in this panel. With "hidden" (`display: none`), all the content disappears, pill included. With "invisible", a child is allowed to make itself visible. The pill does that.

**`data-header-menu`** is a label on the panel. The dropdowns (course, language) detect it and switch to a "menu row" style (icon, comfortable height).

### 3.5 The menu rows

**In simple words.** Each row has an icon in a box of the same size. So all the texts start at the same place. A row is at least 44 px high: enough for a finger.

```tsx
export const MENU_ROW = 'flex min-h-11 w-full ... items-center gap-3 rounded-lg px-3 ...';
// in session-nav.tsx:
<Link href="/friends" className={MENU_ROW}>
  <MenuIcon name="friends" />
  {friends('title')}
  <span className="ml-auto flex">
    <FriendPendingBadge rendered={requests} />
  </span>
</Link>
```

### 3.6 Locking the scroll

**In simple words.** When a menu opens, we stop the page from scrolling. Otherwise, a finger swipe on the dark backdrop would move the page behind it.

Two details:

- **The scrollbar.** On a computer, hiding it widens the page by about 15 px. Everything would jump sideways. So we measure its width and put it back as a right padding. On a phone, it takes no space: nothing to do.
- **The counter.** Two menus can be open for a brief moment (you go from "My course" to ☰). Each open menu adds 1. Each closed menu removes 1. We only unlock at 0. Like the last person to leave the room turns off the light.

```ts
let holders = 0;

export function useScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    const root = document.documentElement;
    if (holders === 0) {
      const scrollbar = window.innerWidth - root.clientWidth;
      root.style.overflow = 'hidden';
      if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    }
    holders += 1;
    return () => {
      holders -= 1;
      if (holders === 0) {
        root.style.overflow = '';
        document.body.style.paddingRight = '';
      }
    };
  }, [locked]);
}
```

### 3.7 "My course": a button written in the page, shown in the header

**In simple words.** The "My course" button depends on the course page. But it has to appear in the header, which comes from another file (the layout). A two-step solution:

1. The layout prepares an **empty slot** in the header, next to the logo.
2. The course page, once loaded in the browser, finds this slot and **teleports** its button into it (that is the portal).

```tsx
// (dashboard)/layout.tsx
<Wordmark href="/learn" />
<div id={COURSE_MENU_SLOT} className="contents" />
```

```tsx
// course-menu.tsx
useEffect(() => {
  setSlot(document.getElementById(COURSE_MENU_SLOT));
}, []);
// ...
{slot === null ? null : createPortal(<button data-course-menu-button /* ... */>{t('myCourse')}</button>, slot)}
```

- `className="contents"`: the slot takes no space. The button is laid out as if it were directly in the header.
- We look for the slot in a `useEffect`, because the HTML page only exists in the browser, not on the server.

**Why is the slot name in its own file (`course-menu-slot.ts`)?** The layout runs on the server. If it imported this name from `course-menu.tsx` (a `'use client'` file), it would not get the text `'course-menu-slot'`, but a kind of "reference" to the browser. The `id` would be wrong. A small neutral file solves the problem.

### 3.8 The logo makes room

**In simple words.** On a narrow screen, if the "My course" button exists in the page, the logo hides. It is a CSS rule, no JavaScript. Until the button has arrived, the logo stays: the header is never empty.

```tsx
<Link href={href} className="... max-lg:[:root:has([data-course-menu-button])_&]:hidden">
```

`:has(...)` means "if the page contains…".

### 3.9 The cards panel

**In simple words.** It is the same block of cards on every screen. On a large screen: a normal column on the right. On a narrow screen: hidden when closed. When open, it floats below the header, with its own scrolling if it is too long.

```tsx
<aside className={`${className} ${open ? '' : 'max-lg:hidden'} max-lg:fixed max-lg:top-16 max-lg:overflow-y-auto ...`}>
  {children}
</aside>
```

In the course page, the old `<aside>` became `<CourseMenu>`, with five cards: the course settings, the rank, the daily challenge, the statistics, and the link to the level test. The rank and the challenge used to be at the top of the page, above the lessons.

## 4. The execution path

### 4.1 Opening the menu, then following a link

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant S as Next.js server
  participant HM as HeaderMenu (browser)
  participant SL as useScrollLock

  U->>S: opens /fr/friends
  S->>S: currentUser() finds the user
  S-->>HM: page with the Menu button and the invisible panel
  HM->>HM: hydration, openOn = null, so closed
  U->>HM: click on Menu
  HM->>HM: openOn = "/friends", so open
  HM->>SL: lock requested
  SL->>SL: counter 0 to 1, the page no longer scrolls
  U->>HM: click on Messages in the panel
  HM->>HM: the page becomes /chat, different from openOn, so closed
  HM->>SL: lock released
  SL->>SL: counter 1 to 0, the page scrolls again
```

### 4.2 When the menu closes

```mermaid
flowchart TD
  A["Menu open"] --> E{"What does the user do?"}
  E -->|"clicks the button again"| F["Closed"]
  E -->|"presses inside the panel"| K["Stays open"]
  E -->|"presses elsewhere (dark backdrop included)"| F
  E -->|"Escape key"| F2["Closed, keyboard focus on the button"]
  E -->|"changes page"| F
```

### 4.3 The scroll lock

```mermaid
flowchart TD
  A["A menu opens"] --> H{"Counter at 0?"}
  H -->|"yes"| M["Lock the page and make up for the scrollbar"]
  H -->|"no, another menu already locks"| INC
  M --> INC["Counter + 1"]
  INC --> C["A menu closes: counter - 1"]
  C --> Z{"Counter at 0?"}
  Z -->|"yes"| R["Unlock the page"]
  Z -->|"no"| W["Leave locked"]
```

### 4.4 What the header shows

```mermaid
flowchart TD
  A["The server prepares the header"] --> U{"Is someone signed in?"}
  U -->|"no"| V["One line: Language, Sign in, Create account"]
  U -->|"yes"| M["The Menu button"]
  M --> P{"Course page and narrow screen?"}
  P -->|"yes"| CB["My course button in place of the logo"]
  P -->|"no"| WM["The logo"]
```

## 5. A concrete example, step by step

**Alice is signed in, on a phone 360 px wide, in French. She has 1 unread message.**

1. She opens `/fr/learn/fr`. The server sees that she is signed in. It puts the ☰ button in the header, with a red "1" badge.
2. In the browser, the course page finds the header slot and puts the "My course" button in it. The logo hides.
3. She taps "My course". The menu remembers `/learn/fr`. It is open. The lock counter goes to 1. The scrollbar takes no space on a phone, so there is nothing to make up for.
4. The five cards appear below the header, on a dark backdrop. She swipes: the page behind does not move.
5. She taps ☰. That is outside the "My course" panel, so that one closes. The account menu opens. The lock stays in place.
6. She sees: Course, Language, her name with her avatar, Friends, Messages with the "1", then Sign out.
7. She taps "Messages". The page becomes `/chat`. It is no longer `/learn/fr`, so the menu closes by itself. The counter goes back to 0: the page scrolls again.

**Bob, on a computer.** His scrollbar is 15 px wide. He opens ☰: the page is locked, and 15 px of padding are added on the right. Nothing jumps. He presses Escape: the menu closes, and the keyboard focus goes back to ☰.

## 6. The tests

There is **no unit test** for these menus. They are tested in a real browser with **Playwright** (a robot that clicks in the page). Since the account links are now hidden behind ☰, I added "open the menu" to the existing tests.

| File | What is checked |
|---|---|
| [e2e/support/menu.ts](../../../../e2e/support/menu.ts) | `openMenu` clicks the button until it says "open". It retries, because a click before hydration does nothing. |
| [e2e/tests/messages.spec.ts](../../../../e2e/tests/messages.spec.ts) | The unread count arrives live **on the button** ("Menu 1 unread message"). In German on a phone, the header fits on the screen, with the menu closed **and** open. Following the link closes the menu. |
| [e2e/tests/auth.spec.ts](../../../../e2e/tests/auth.spec.ts) | Signing out, and seeing your name in the menu. |
| [e2e/tests/course.spec.ts](../../../../e2e/tests/course.spec.ts), [onboarding.spec.ts](../../../../e2e/tests/onboarding.spec.ts) | Switching course and adding a language from the menu. |
| [e2e/tests/locale.spec.ts](../../../../e2e/tests/locale.spec.ts), [time-zone.spec.ts](../../../../e2e/tests/time-zone.spec.ts) | Switching language or course from the menu. After the switch, the menu has closed: the test reads the value of a dropdown that has become invisible (`includeHidden: true`). |
| [e2e/tests/restart.spec.ts](../../../../e2e/tests/restart.spec.ts) | After an API restart, the "Menu" button is back. |

**Commands** (from the root of the repo):

```bash
make test-e2e                      # the app on the fixture tutor, then all the Playwright tests
make playwright                    # if the app is already running on the fixture tutor
pnpm --filter @ft/e2e run test:e2e tests/messages.spec.ts   # a single file
```

## 7. The concepts to be able to explain

- **The server chooses, the browser reacts.** The server knows who is signed in. The menu, in the browser, handles the clicks.
- **Remember the page rather than "open / closed".** The menu closes by itself when the page changes.
- **Listen only when it is useful**, and remove the listener on close.
- **The portal**: write a button in one place, show it in another.
- **"Invisible" is not "hidden"**: inside an invisible parent, a child can stay visible.
- **The lock counter**: only the last menu to close unlocks the page.
- **Make up for the scrollbar** so that the page does not jump.
- **Accessibility**: the button says whether it is open, it has a name read aloud, Escape gives the focus back to the button, the rows are big enough for a finger.

## 8. Possible questions at the oral defence

**Q: Why a menu on every screen, not only on phones?**

A: My first commit did it only on phones. The second one put it everywhere. A single header to maintain and test, and room to add links.

**Q: Why doesn't the visitor have a menu?**

A: They only have three items, which fit on one line. Hiding them would hide "Sign in", their most important link.

**Q: Why remember the page and not just "open"?**

A: The header stays in place when you change page. With a plain "open", the menu would stay open on the next page. By remembering the page, it closes by itself.

**Q: How does the menu close?**

A: Clicking the button again, pressing outside the menu, the Escape key, or changing page.

**Q: Why is the closed panel "invisible" and not "hidden"?**

A: The "Reconnecting…" pill is inside it. With "hidden", it would disappear too. With "invisible", it can stay visible.

**Q: What is the lock counter for?**

A: The two menus share the same lock. When you go from one to the other, both hold it for a moment. Without a counter, the first one to close would unlock the page while the other is open.

**Q: Why a right padding when locking the page?**

A: On a computer, locking the page hides the scrollbar. The page gets wider and everything jumps. The padding replaces the bar.

**Q: Why a portal for "My course"?**

A: The button belongs to the course page, but it has to be shown in the header, which comes from the layout. The portal shows it over there while keeping it tied to its page.

**Q: Why is the slot name in a separate file?**

A: The layout runs on the server. Imported from a `'use client'` file, it would get a reference to the browser and not the text. The `id` would be wrong.

**Q: How does the logo disappear?**

A: A CSS rule: on a narrow screen, if the page contains the "My course" button, the logo is hidden. Before the button arrives, the logo stays.

**Q: Why no unit test?**

A: The behaviour depends on the real browser: layout, visibility, hydration, navigation. Playwright tests it in a real browser, including "the header fits on a phone".

**Q: Why does `openMenu` retry?**

A: The button comes from the server. If the robot clicks before hydration, nothing happens. It clicks again until it sees the menu open.

**Q: Are all these files yours?**

A: No. I created the six menu files (menu, icons, lock, "My course", the slot, the test helper). The frame, the header, the account links, the layout and the course page were created by Victor, and reworked by Luca, Bastian and Anaïs. I modified them to plug in the menu.
