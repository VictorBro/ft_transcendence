# The docs site (GitHub Pages)

> PRs **#102** (the site and the data model pages), **#112** (live issue state), **#114** (the draft
> rename on the pages), **#118** (milestone 2 relations, NestJS modules) and **#170** (milestones 2
> and 3 refreshed, the milestone 3 data model page).
> A static website under `docs/`, published by GitHub Pages at
> https://victorbro.github.io/ft_transcendence/. It shows each milestone's issues, who works on them
> and what blocks what, and one data model page per milestone.

---

## 1. What it is for

The issues on GitHub say what to build, but with 40+ issues per milestone it was hard to see three
things: **which issue waits for which**, **who is on what**, and **what the data looks like across
layers** (shared schema → JSON file → Prisma model → API answer). I built a small site for that.

- **`docs/index.html`, the overview**: one section per milestone with its description, a dependency
  graph of its issues (each issue number linked, coloured by state), the groups of issues as cards
  with the responsible person and the linked PR, and a progress bar.
- **`docs/site/milestone1-data-model.html`**: the Onboarding milestone, **spec against code**: each
  format marked as specified, changed, added or not built, and a filterable table of every difference
  between the issues and `main`.
- **`docs/site/milestone2-data-model.html`**: the lessons data model, by layer: enums and constants,
  the shared contract, the lesson files, the CI checks and seed, the database, the player domain, the
  API schemas, service and helper types, the NestJS modules. Each card links the issues that name it.
- **`docs/site/milestone3-data-model.html`**: the same for the real-time and social milestone (socket
  contract, friends, messages, presence, profiles).
- **`docs/site/gh-status.js`**: loads the live state of every issue from the GitHub API, shared by
  all pages.

It is plain HTML, CSS and a little JavaScript, no build step: GitHub Pages serves the folder as it is
(Settings → Pages → "Deploy from a branch", `main`, `/docs`).

### Technical words

| Word | Plain meaning |
| --- | --- |
| **GitHub Pages** | GitHub's free static hosting: it serves the files of a folder of the repository as a website. |
| **Static site** | Only files (HTML, CSS, JS); no server code. Everything dynamic runs in the browser. |
| **REST API** | GitHub's HTTP API: `GET https://api.github.com/repos/<owner>/<repo>/issues` returns JSON. |
| **Rate limit** | Without a token, GitHub allows 60 API calls an hour per IP. |
| **Snapshot** | The issue states written into the page when it was last updated, shown when the API cannot be reached. |
| **`localStorage`** | Browser storage per site; here a 5-minute cache of the API result. |
| **Issue dependencies** | GitHub's "blocked by" links between issues; the API gives a count in `issue_dependencies_summary`. |
| **SVG path** | A vector line drawn by the browser; the graph's arrows are SVG paths between HTML boxes. |
| **`ResizeObserver`** | A browser API that calls a function when an element changes size. |
| **Dark mode** | `prefers-color-scheme: dark`; the pages use CSS variables so both themes work. |

---

## 2. The files

| File | Role | Author |
| --- | --- | --- |
| [docs/index.html](../../../../docs/index.html) | The overview, 668 lines. | **created by me** (#102), updated in #112, #114, #118, #170. **Endrit** (#215) moved the other pages into `docs/site/`, fixed the links, and added the **"How a lesson works"** block (the 3,990 → 216 ladder, the attempt flow, the kinds); later one-line edits by Victor (#237) and Luca (#241). |
| [docs/site/gh-status.js](../../../../docs/site/gh-status.js) | Live issue state from the GitHub API. | **mine** (#112), moved unchanged by Endrit (#215) |
| [docs/site/milestone1-data-model.html](../../../../docs/site/milestone1-data-model.html) | Milestone 1: spec against code. | **mine** (#102, #112, #118); an update from Anaïs (#104, the placement result), small edits by Endrit (#215) and Victor (#237) |
| [docs/site/milestone2-data-model.html](../../../../docs/site/milestone2-data-model.html) | Milestone 2: the lessons data model. | **mine** (#102, #112, #114, #118, #170); updates by Endrit (#215, #143), Anaïs (#180), Victor (#237), Luca (#241) |
| [docs/site/milestone3-data-model.html](../../../../docs/site/milestone3-data-model.html) | Milestone 3: real-time and social. | **created by me** (#170); kept up to date by Victor (#193, #198, #200, #237) and Endrit (#195, #215) |

How much of each file still comes from my PRs (`git blame -M -C` on main, see section 6):
`index.html` about 530 of 668 lines, `milestone1` about 308 of 348, `milestone2` about 308 of 377,
`milestone3` about 227 of 281 (with `-C`, the page frame I copied from the other pages counts as
#102 and #112).

**Not part of the site:** the Markdown docs in `docs/` (architecture, modules, operations) are mostly
Endrit's and Victor's work (#215 reorganised them).

---

## 3. The code, piece by piece

### 3.1 A snapshot in the page, the live state on top

Each page ships the state of every issue as a JavaScript object, so it works with no network:

```js
/* Snapshot of each issue: state, assignees, and the PR linked in its Development panel
   (merged first, then open, then the newest). gh-status.js refreshes all three from the
   public API on load; this snapshot shows until then, or if GitHub cannot be reached. */
const ISSUES={43:{s:"closed",a:["VYAntares"],b:0,pr:[58, "VYAntares", "merged"]},
// ...
77:{s:"closed",a:["bastian-schnitzler"],b:0,pr:[103, "bastian-schnitzler", "merged"]},
// ...
```

`s` is the state, `a` the assignees, `b` the number of open issues blocking it, `pr` the linked PR
(number, author, state). Short keys keep the snapshot small: there are 60+ issues.

### 3.2 `gh-status.js`: the live state (#112)

```js
var REPO='VictorBro/ft_transcendence',API='https://api.github.com/repos/'+REPO;
var KEY='ftt-gh-status-v2',TTL=5*60*1000;
var CLOSES=/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/gi;
var RANK={merged:0,open:1,closed:2};

async function getAll(path){
  var out=[];
  for(var page=1;page<=5;page++){
    var r=await fetch(API+path+'&per_page=100&page='+page,{headers:{accept:'application/vnd.github+json'}});
    if(!r.ok)throw new Error('GitHub API '+r.status);
    var d=await r.json();
    out=out.concat(d);
    if(d.length<100)break;
  }
  return out;
}
```

- **Two lists, in parallel**: all issues and all PRs (`Promise.all`), 100 per page, up to 5 pages each.
  A page with fewer than 100 items is the last one.
- The issues endpoint also returns PRs; `if(g.pull_request)return;` skips them.
- **Which PR belongs to which issue**: the regex finds "closes #N", "fixes #N", "resolves #N" in the
  PR body, the same keywords GitHub uses for its Development panel. If several PRs close one issue,
  `RANK` keeps a merged one first, then open, then the newest.
- **"Blocked by"** comes from `issue_dependencies_summary.blocked_by` on each issue.
- **Cache**: the result goes to `localStorage` for 5 minutes, shared by all pages (same key). Without
  it, opening the four pages would use 8 of the 60 calls an hour allowed without a token.
- `window.ghStatus=load()` is a **promise**. Each page waits on it; `catch` keeps the snapshot.

### 3.3 The status of an issue

```js
/* Responsible: whoever opened the linked PR, else the first assignee. */
const responsible=i=>(i.pr&&i.pr[1])||i.a[0]||null;
/* Closed; else in work when someone is responsible; else ready when no open issue blocks it; else open. */
const statusOf=i=>i.s==='closed'?'closed':(responsible(i)?'work':(i.b===0?'ready':'open'));
```

Four states, each with a colour: **closed**, **in work** (someone has a PR or is assigned), **ready**
(nobody on it and nothing blocks it: "a good issue to take", added in #112), **open** (blocked).
The "responsible" person is the PR author first, because the assignee is often not who did the work.

### 3.4 Drawing the dependency graph

The milestone 2 graph existed as Mermaid source. On the site I rebuilt it in HTML (#102), so every
issue number is a real link with a title on hover. The boxes are normal HTML in a grid; the arrows are
drawn after layout:

```js
function drawGraph(G){
  const g=G.el.getBoundingClientRect();
  const box=id=>{const r=document.getElementById(id).getBoundingClientRect();return{l:r.left-g.left,r:r.right-g.left,t:r.top-g.top,b:r.bottom-g.top,cy:(r.top+r.bottom)/2-g.top};};
  // ...
  G.edges.forEach(([a,b,crit],i)=>{
    const s=box(a),t=box(b);
    // same column: a straight line down; else a cubic curve from the right side to the left side
    // ...
    p.setAttribute('d','M'+x1+','+y1+' C'+(x1+dx)+','+y1+' '+(x2-dx)+','+y2+' '+x2+','+y2);
    if(crit)p.setAttribute('class','crit');
  });
}
// ...
if('ResizeObserver' in window){const ro=new ResizeObserver(drawGraphs);GRAPHS.forEach(G=>ro.observe(G.el));}
addEventListener('load',drawGraphs);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(drawGraphs);
```

- Each edge reads the **real position** of its two boxes (`getBoundingClientRect`), so the arrows
  follow the layout at any width, including a phone.
- It redraws on resize, after load and after the fonts are ready, because each of those can move the
  boxes.
- `crit` edges (the critical path) get another class and arrow head.

### 3.5 Refresh, then re-render

```js
(window.ghStatus||Promise.reject(new Error('gh-status.js not loaded'))).then(live=>{
  Object.keys(ISSUES).forEach(n=>{
    const g=live[n];if(!g)return;
    const i=ISSUES[n];
    i.s=g.s;i.a=g.a;i.pr=g.pr;if(g.b!=null)i.b=g.b;
    // ...
  });
  renderIssues();
  document.querySelectorAll('section.ms').forEach(setProgress);
  syncGraphStates();
  document.getElementById('live').textContent='Now showing the live state from GitHub.';
}).catch(()=>{document.getElementById('live').textContent='GitHub could not be reached, so this is the snapshot.';});
```

The page renders the snapshot first, then the live data replaces it. The progress bar counts closed
chips (`setProgress`). A line at the top says which one you see. Titles from GitHub go through `esc()`
before `innerHTML`, so an issue title with `<` cannot inject HTML.

### 3.6 The data model pages

These are mostly hand-written content, checked against the code when I wrote them:

- **Milestone 1** (#102): each format of the onboarding issues (#43 to #54) checked against `main` at
  `e6bd06e`, marked specified, changed, added or not built yet, with a filterable table of the
  differences. For example the placement result became `targetLevel`, and Redis state is keyed by
  user, not by session.
- **Milestone 2** (#102, then #112, #114, #118, #170): one card per type, grouped by layer, each with
  its file, its fields and the issues that name it. #118 added a card for every type used in the issue
  signatures and the NestJS modules; #170 brought it to the replanned milestone (the #135 lesson files,
  `Lesson.ready`, `LessonAttempt`, the #144 views, the gamification tables) and removed the draft types.
- **Milestone 3** (#170): the same structure; cards that were only proposals from the issue text were
  marked "to check".

All pages share one header menu (overview, the three data model pages, production, the lesson
prototype, the GitHub repository, PRs, Kanban, milestones, issues), light and dark mode through CSS
variables, and Tabler icons from jsDelivr. Everything else is inline.

---

## 4. Diagrams

### What happens when someone opens the overview

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as index.html
  participant S as gh-status.js
  participant LS as localStorage
  participant GH as api.github.com
  B->>P: load
  P->>P: render the snapshot (ISSUES), draw the graphs
  P->>S: window.ghStatus
  S->>LS: cached less than 5 min ago?
  alt cached
    LS-->>S: data
  else not cached
    S->>GH: GET /issues?state=all and /pulls?state=all (pages of 100)
    GH-->>S: JSON
    S->>S: link PRs to issues (closes #N), blocked_by counts
    S->>LS: store with a timestamp
  end
  S-->>P: {number: {s, a, t, pr, b}}
  P->>P: re-render chips, progress bars, graph colours
  Note over P,GH: if the API fails or is rate-limited: keep the snapshot and say so
```

### The four states

```mermaid
flowchart LR
  I[issue] --> C{closed?}
  C -->|yes| K[closed]
  C -->|no| R{PR author or assignee?}
  R -->|yes| W[in work]
  R -->|no| B{open issues blocking it?}
  B -->|0| RD[ready]
  B -->|1 or more| O[open]
```

---

## 5. A concrete example

Issue #147 (vocabulary lessons), as the overview shows it today:

1. The snapshot says `147:{s:"closed",a:["avarrett"],b:0,pr:[197, "bastian-schnitzler", "merged"]}`.
2. `responsible`: the linked PR's author, `bastian-schnitzler`, not the assignee `avarrett`. That is
   why the rule takes the PR author first: Anaïs was assigned, but my PR #197 closed it.
3. `statusOf`: `closed`, so the chip is green-grey and the graph number gets the `closed` class.
4. `gh-status.js` loads: PR #197's body contains "Closes #147" (it closes #149 too), so `pr` stays
   `[197, "bastian-schnitzler", "merged"]`. Nothing changes on screen, and the line at the top says
   "Now showing the live state from GitHub".
5. On a train with no network: the fetch fails, the page keeps the snapshot and says "GitHub could not
   be reached, so this is the snapshot."

---

## 6. Tests

There are no automated tests for the site. How I checked it, and how to check it again:

```bash
# Open the pages (no server needed)
xdg-open docs/index.html        # or open it from the file browser

# Who wrote which lines (the counts in section 2)
git blame -M -C --line-porcelain origin/main -- docs/index.html | grep '^summary ' | sort | uniq -c | sort -rn
```

When writing this page I loaded the four pages in Chromium with Playwright at 1280 px and 390 px:
no script error, and no horizontal scroll at either width (`document.documentElement.scrollWidth`
equal to the window width). The data model pages showed "Live from GitHub". The #170 PR did the same
check in light and dark mode.

---

## 7. Concepts to be able to explain

- **Static hosting** and why it is enough here (no secrets, public data).
- **Progressive enhancement**: the snapshot works alone; the live data improves it.
- **Calling a public REST API from the browser**: pagination, rate limits, CORS (GitHub allows it),
  caching in `localStorage`.
- **Promises**, `Promise.all`, `async`/`await`, `.catch` as a fallback.
- **Linking PRs to issues** by the "closes #N" keywords.
- **Escaping before `innerHTML`** (XSS).
- **Layout-driven drawing**: `getBoundingClientRect`, SVG cubic Bézier paths, `ResizeObserver`.
- **Light and dark mode** with CSS variables; a layout that works at phone width.

---

## 8. Possible questions at the defence

**Q1. Why a separate site and not the GitHub project board?**
The board shows cards, not dependencies, and not the data model. The site shows which issue waits for
which, who is on it, and what the data looks like across layers, on one page per milestone.

**Q2. Why plain HTML and no framework?**
No build, no dependencies to update, GitHub Pages serves the folder directly. The pages are small and
mostly text.

**Q3. Why a snapshot in the page if you load the live state anyway?**
The API can fail or hit the 60-calls-an-hour limit. With the snapshot the page is always readable, and
it shows something at once, before the API answers.

**Q4. How does it know which PR closes an issue?**
The same rule as GitHub's Development panel: "closes", "fixes" or "resolves" followed by `#N` in the
PR body. When several PRs match, a merged one wins, then an open one, then the newest.

**Q5. Why cache in `localStorage` for 5 minutes?**
Without a token GitHub allows 60 calls an hour per IP, and one load costs two or more calls. With the
cache, moving between the four pages costs nothing more.

**Q6. Is it safe to put API data in `innerHTML`?**
Only after escaping: titles and logins go through `esc()`, which replaces `& < > "`. Numbers are
numbers.

**Q7. How are the graph arrows drawn?**
The boxes are HTML; after layout the script reads each box's position and draws an SVG path between
them: a straight line in the same column, a cubic curve otherwise. It redraws on resize and when the
fonts load.

**Q8. Why is "responsible" the PR author first?**
Because the assignee is not always who did the work. #147 was assigned to Anaïs, but my PR #197
closed it.

**Q9. Is the whole site yours?**
I created all of it and wrote most of it. Endrit moved it into `docs/site/` and added the "How a
lesson works" block to the overview in #215, and teammates kept the milestone 3 page up to date with
their features. The Markdown documentation in `docs/` is mostly theirs.
