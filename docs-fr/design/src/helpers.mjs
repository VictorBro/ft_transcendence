// Small template helpers so every screen is built from the same parts as the components sheet.

export const I = (n, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

// Icons drawn for Verso on a 24 grid, 1.75 stroke, round joins.
const icons = {
  today: '<rect x="3.5" y="4.5" width="17" height="16" rx="4"/><path d="M8 3v3M16 3v3M3.5 9.5h17M9 14.5l2 2 4-4"/>',
  book: '<path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2zM12 6.5v14"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.5v1A3 3 0 0 0 8 10M16 6h2.5v1A3 3 0 0 1 16 10M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  users: '<circle cx="9" cy="8" r="3.25"/><path d="M3 19.5c.6-3 3-5 6-5s5.4 2 6 5M15.5 4.8a3.2 3.2 0 0 1 0 6.4M18 14.5c1.6.6 2.7 2.4 3 5"/>',
  chat: '<path d="M6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5v-8A2.5 2.5 0 0 1 6.5 4z"/>',
  user: '<circle cx="12" cy="8.5" r="3.75"/><path d="M5 20c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.25"/><path d="m20 20-4.5-4.5"/>',
  down: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
  up: '<path d="m6.5 14.5 5.5-5.5 5.5 5.5"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  updown: '<path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  flame: '<path d="M12 3c.6 3 4.75 5.2 4.75 10.25a4.75 4.75 0 0 1-9.5 0c0-2.3 1.2-3.8 2.4-4.8.3 1.6 1 2.7 2.3 3.2C11 8.8 11 6 12 3z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5s1.1-5.9 3.5-8.5z"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="4"/><path d="M9.5 4.5v15"/>',
  sliders: '<path d="M4.5 7h9.5M18 7h1.5M4.5 17h3.5M12 17h7.5"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  logout: '<path d="M14 4.5h3.5A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5H14M10 8l-4 4 4 4M6 12h9"/>',
  play: '<path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2A.8.8 0 0 0 8 5.8z" fill="currentColor" stroke="none"/>',
  volume: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  flag: '<path d="M5.5 21V4.5h11l-2 4 2 4h-11"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="3.75"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  more: '<circle cx="6" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18" cy="12" r="1.2" fill="currentColor"/>',
  send: '<path d="M5 12 19.5 5 16 19.5l-4-6zM12 13.5l7.5-8.5"/>',
  upload: '<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  bolt: '<path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z"/>',
  cards: '<rect x="3.5" y="8" width="12.5" height="12" rx="3"/><path d="M8 8V7a2.5 2.5 0 0 1 2.5-2.5H18A2.5 2.5 0 0 1 20.5 7v7.5A2.5 2.5 0 0 1 18 17h-2"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  filter: '<path d="M4.5 6.5h15M7.5 12h9M10.5 17.5h3"/>',
  sparkle: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4M12 17h.01"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.5H8"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
  pen: '<path d="M14.5 5.5l4 4L9 19H5v-4z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5"/>',
  home: '<path d="M4.5 10.5 12 4.5l7.5 6V18a2 2 0 0 1-2 2h-3v-5.5h-5V20h-3a2 2 0 0 1-2-2z"/>',
  wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.8a7.5 7.5 0 0 1 11 0M9.5 16a3 3 0 0 1 5 0"/>',
};
export const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(icons)
  .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`)
  .join('')}</defs></svg>`;

export const mark = (size = 24, variant = '') => `<img src="assets/verso-mark${variant ? '-' + variant : ''}.svg" width="${size}" height="${size}" alt="" style="display:block">`;
export const wordmark = (size = 18, variant = '') =>
  `<span class="row" style="gap:${Math.round(size * 0.42)}px">${mark(Math.round(size * 1.3), variant)}<span style="font-size:${size}px;font-weight:650;letter-spacing:-0.045em;line-height:1">verso</span></span>`;

let sheetNo = 0;
export const sheet = ({ kicker = '', title = '', lead = '', cls = '', body = '', compact = false }) => {
  sheetNo += 1;
  const head = title
    ? `<header class="sheet-head"${compact ? ' style="margin-bottom:20px"' : ''}><div><div class="kicker">${kicker}</div><h2${compact ? ' style="font-size:26px"' : ''}>${title}</h2>${lead ? `<p>${lead}</p>` : ''}</div></header>`
    : '';
  return `<section class="sheet ${cls}">${head}${body}<footer class="sheet-foot"><span>Verso · système de design v1</span><span class="tnum">${String(sheetNo).padStart(2, '0')}</span></footer></section>`;
};

export const win = ({ url, w = 1280, h = 720, body, dark = false, style = '' }) =>
  `<div class="window ${dark ? 'dark' : ''}" style="width:${w}px;${style}"><div class="chrome"><div class="lights"><i></i><i></i><i></i></div><div class="url">${I('lock', 's14')}${url}</div></div><div class="view" style="height:${h}px">${body}</div></div>`;

export const phone = (body, { dark = false, statusDark = false } = {}) =>
  `<div class="phone"><div class="screen ${dark ? 'dark' : ''}"><div class="island"></div><div class="status" style="${statusDark ? 'color:#fff' : ''}"><span class="tnum">9:41</span><span class="row gap6">${I('wifi', 's16')}<svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor"/><rect x="23" y="4" width="1.5" height="4" rx=".75" fill="currentColor" opacity=".4"/></svg></span></div>${body}</div></div>`;

// The signed-in shell: a floating glass sidebar, inset 8 from the window, and a toolbar pill top right.
export const sidebar = (active = 'today', { course = 'French', level = 'A1', unread = 0 } = {}) => {
  const ni = (key, icon, label, extra = '') =>
    `<div class="ni ${active === key ? 'on' : ''}">${I(icon)}<span>${label}</span>${extra}</div>`;
  return `<aside class="side glass">
    <div class="brand">${wordmark(18)}<span class="btn icon btn-gray sm" style="--h:30px">${I('sidebar', 's16')}</span></div>
    <div class="course-pill"><span class="flag fr"></span><span class="grow">${course}</span><span class="tag" style="height:20px">${level}</span>${I('updown', 's14')}</div>
    <div class="search">${I('search', 's16')}<span>Search lessons</span><span class="kbd">/</span></div>
    <div class="nav-h">Learn</div>
    <nav class="nav">${ni('today', 'today', 'Today')}${ni('lessons', 'book', 'Lessons')}${ni('achievements', 'trophy', 'Achievements')}${ni('placement', 'target', 'Placement test')}</nav>
    <div class="nav-h">People</div>
    <nav class="nav">${ni('friends', 'users', 'Friends')}${ni('messages', 'chat', 'Messages', unread ? `<span class="badge">${unread}</span>` : '')}</nav>
    <div class="me ${active === 'profile' ? 'on' : ''}" style="${active === 'profile' ? 'background:var(--fill-3)' : ''}"><span class="avatar av-e">E</span><div class="grow"><div style="font-size:14px;font-weight:550">eazr</div><div class="t-foot muted">Rank 1 · 0 XP</div></div>${I('sliders', 's16 muted')}</div>
  </aside>`;
};

export const toolbar = ({ streak = 0, xp = '0 / 100', dark = false } = {}) =>
  `<div class="toolbar glass"><span class="tb" style="color:var(--warning)">${I('flame', 's16')}<span class="tnum" style="color:var(--ink)">${streak}</span></span><span class="tb">${I('bolt', 's16 muted')}<span class="tnum">${xp}</span></span><span class="tb">${I('globe', 's16 muted')}EN</span><span class="tb icon">${I(dark ? 'sun' : 'moon', 's16')}</span></div>`;

export const appShell = ({ active, inner, wide = false, unread = 2, dark = false, toolbarOpts = {} }) =>
  `<div class="app ${dark ? 'dark' : ''}">${sidebar(active, { unread })}${toolbar({ ...toolbarOpts, dark })}<main class="main"><div class="inner ${wide ? 'wide' : ''}">${inner}</div></main></div>`;
