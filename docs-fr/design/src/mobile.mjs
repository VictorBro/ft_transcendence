import { I, sheet, phone, mark } from './helpers.mjs';

const tabbar = (on) => `<div class="tabbar glass">${[['today', 'today', 'Today'], ['lessons', 'book', 'Lessons'], ['progress', 'trophy', 'Progress'], ['friends', 'users', 'Friends'], ['me', 'user', 'Me']].map(([k, ic, l]) => `<div class="tab ${on === k ? 'on' : ''}">${I(ic, 's20')}${l}</div>`).join('')}</div>`;
const top = (title, right = `<span class="avatar sm av-e" style="width:32px;height:32px;font-size:13px">E</span>`) => `<div class="row between" style="padding:6px 20px 0"><span class="select" style="height:32px;background:var(--glass-strong);box-shadow:var(--e-glass)"><span class="flag fr"></span>French · A1${I('down', 's14 muted')}</span>${right}</div><div class="t-title1" style="padding:14px 20px 0">${title}</div>`;
const row = (s, n, t, d, a) => `<div class="lesson" style="padding:10px"><span class="num ${s}">${n}</span><div class="grow"><div class="t" style="font-size:15px">${t}</div><div class="d">${d}</div></div>${a}</div>`;
const three = (kicker, title, lead, a, b, c) => sheet({ kicker, title, lead, compact: true, body: `<div class="row center" style="gap:56px;zoom:.9;margin-top:4px">${a}${b}${c}</div>` });

const todayBody = `${top('Today')}
<div class="t-callout muted" style="padding:4px 20px 0">0 of 3 lessons. The next one takes about 8 minutes.</div>
<div style="padding:16px 12px 0">
  <div class="card" style="padding:8px">
    <div style="border-radius:12px;background:var(--sunken);padding:16px"><span class="tag accent">Next up · 3 of 6</span><div class="t-title3" style="margin-top:10px">Saluer et dire au revoir</div><div class="t-foot muted" style="margin-top:2px">Everyday phrases · about 8 min left</div><div class="bar" style="margin-top:12px"><i style="width:50%"></i></div></div>
    <div style="padding:8px 4px 4px"><span class="btn btn-filled lg block">${I('play', 's16')}Resume lesson</span></div>
  </div>
  <div class="row gap8" style="margin-top:12px"><div class="stat grow" style="padding:12px"><div class="row gap8"><div class="ring" style="--p:.1;width:34px;height:34px"><span style="font-size:10px">0/3</span></div><div><div class="t-foot" style="font-weight:600">Daily goal</div><div class="t-caption muted">30 min</div></div></div></div><div class="stat grow" style="padding:12px"><div class="t-foot" style="font-weight:600">Challenge</div><div class="t-caption muted">Score 90 % · <span style="color:var(--accent)">+30 XP</span></div></div></div>
  <div class="section-h" style="margin:18px 8px 8px"><span>Today's plan</span></div>
  <div class="list" style="padding:6px">${row('now', '1', 'Saluer et dire au revoir', 'In progress', '')}${row('', '2', 'Les pronoms sujets', 'Grammar · 10 min', '')}${row('', '3', "L'alphabet et les accents", 'Vocabulary · 10 min', '')}${row('', '4', 'Le verbe être au présent', 'Grammar · 10 min', '')}</div>
</div>${tabbar('today')}`;

const playBody = `<div class="row gap12" style="padding:4px 16px 0"><span class="btn btn-glass icon lg">${I('x')}</span><div class="grow"><div class="bar thick"><i style="width:50%"></i></div></div><span class="t-callout tnum" style="font-weight:600">4/6</span></div>
<div class="card" style="margin:14px 12px 0;border-radius:32px;padding:22px 20px;height:560px">
  <div class="t-caption muted">Dialogue gaps</div><div class="t-title3" style="margin-top:6px;font-size:20px">Choose the expression that fits the gap.</div>
  <div class="col gap8" style="margin-top:18px">
    <div style="align-self:flex-start;background:var(--fill-2);border-radius:18px 18px 18px 6px;padding:10px 14px;font-size:16px">Il est midi. Je pars déjeuner.</div>
    <div style="align-self:flex-end;background:var(--accent-soft);border-radius:18px 18px 6px 18px;padding:10px 14px;font-size:16px"><span style="display:inline-block;width:80px;border-bottom:2px solid var(--accent)"></span>, Marc !</div>
  </div>
  <div class="col gap8" style="margin-top:22px">${[['Bon appétit', 1], ['Au revoir', 0], ['Ça va ?', 0], ['Bonsoir', 0]].map(([o, on]) => `<div class="row" style="height:52px;padding:0 16px;border-radius:16px;font-size:16px;${on ? 'background:var(--accent-soft);box-shadow:inset 0 0 0 1.5px var(--accent);font-weight:600' : 'box-shadow:inset 0 0 0 .5px var(--ring)'}">${o}</div>`).join('')}</div>
</div>
<div class="glass-strong" style="position:absolute;left:12px;right:12px;bottom:20px;border-radius:32px;padding:8px;display:flex;gap:8px"><span class="btn btn-glass lg">Skip</span><span class="btn btn-filled lg grow">Check</span></div>`;

const sheetBody = `<div style="position:absolute;inset:50px 0 0 0">${todayBody}</div><div style="position:absolute;inset:0;background:rgba(0,0,0,.25);z-index:6"></div>
<div class="glass-strong" style="position:absolute;left:8px;right:8px;bottom:8px;border-radius:36px;padding:10px 20px 24px;z-index:7;box-shadow:var(--e-float)">
  <div style="width:40px;height:5px;border-radius:999px;background:var(--fill-3);margin:0 auto 14px"></div>
  <div class="row between"><span class="t-title3">French course</span><span class="btn btn-gray icon sm">${I('x', 's14')}</span></div>
  <div class="list" style="margin-top:14px;padding:6px;background:var(--surface)">
    <div class="li" style="min-height:46px"><span class="grow t-callout">Level</span><span class="select" style="height:28px">A1${I('updown', 's14 muted')}</span></div><div class="hr" style="margin:0 12px"></div>
    <div class="li" style="min-height:46px"><span class="grow t-callout">Daily goal</span><span class="seg"><span>10</span><span class="on">30</span><span>60</span></span></div>
  </div>
  <div class="card" style="margin-top:10px;padding:14px 16px"><div class="row between"><span style="font-weight:600">Rank 1</span><span class="t-foot muted tnum">0 / 100 XP</span></div><div class="bar" style="margin-top:8px"><i style="width:3%"></i></div><div class="t-foot muted" style="margin-top:8px">Today's challenge: score 90 % in a lesson, +30 XP.</div></div>
  <div class="card row between" style="margin-top:10px;padding:14px 16px"><span class="row gap8 t-callout">${I('target', 's16 muted')}Take the placement test</span>${I('right', 's16 muted')}</div>
  <div class="spec" style="margin-top:12px;text-align:center">écran r 44 → inset 8 → panneau r 36</div>
</div>`;

export const mobileLearn = () =>
  three('Mobile · 1', 'Mobile : apprendre', "La barre d'onglets flotte en verre au-dessus de la liste qui défile dessous : c'est là que le verre a quelque chose à flouter. Les réglages du cours passent dans un panneau qui monte du bas, concentrique avec l'écran.",
    phone(todayBody), phone(playBody, {}), phone(sheetBody));

const lessonsBody = `${top('Lessons', `<span class="btn btn-gray icon">${I('filter', 's16')}</span>`)}
<div style="padding:12px 16px 0"><div class="search lg">${I('search', 's16')}<span>Search a title or a word</span></div></div>
<div class="row gap8" style="padding:12px 16px 0;overflow:hidden">${[['All', 1], ['Grammar'], ['Vocabulary'], ['Phrases'], ['Reading']].map(([l, on]) => `<span class="tag" style="height:30px;padding:0 12px;flex:none;${on ? 'background:var(--ink);color:var(--bg)' : ''}">${l}</span>`).join('')}</div>
<div style="padding:0 12px">
  <div class="section-h" style="margin:18px 8px 8px"><span>Relations with others</span><span>2</span></div>
  <div class="list" style="padding:6px">${row('now', '1', 'Saluer et dire au revoir', 'In progress · 3 of 6', `<span class="btn btn-filled sm">Resume</span>`)}${row('', '2', 'Les pronoms sujets', 'Grammar · 10 min', `<span class="btn btn-gray sm">Start</span>`)}</div>
  <div class="section-h" style="margin:18px 8px 8px"><span>About yourself</span><span>4</span></div>
  <div class="list" style="padding:6px">${row('', '3', "L'alphabet et les accents", 'Vocabulary · 10 min', `<span class="btn btn-gray sm">Start</span>`)}${row('', '4', 'Le verbe être au présent', 'Grammar · 10 min', `<span class="btn btn-gray sm">Start</span>`)}${row('', '5', 'Les pays et les nationalités', 'Vocabulary · 10 min', `<span class="btn btn-gray sm">Start</span>`)}</div>
</div>${tabbar('lessons')}`;

const friendsBody = `<div class="t-title1" style="padding:20px 20px 0">Friends</div>
<div style="padding:12px 16px 0"><div class="seg block"><span class="on">Friends</span><span>Requests · 1</span><span>Discover</span></div></div>
<div style="padding:12px 12px 0">
  <div class="list" style="padding:6px">
    <div class="li"><span class="avatar av-a">D<span class="presence"></span></span><div class="grow"><div style="font-weight:550">demo.anna</div><div class="sub" style="color:var(--ink)">Tu as fini la leçon 2 ?</div></div><span class="badge" style="background:var(--accent)">2</span></div>
    <div class="li"><span class="avatar av-d">D</span><div class="grow"><div style="font-weight:550">demo.david</div><div class="sub">Thanks for the tip!</div></div><span class="t-foot muted">Tue</span></div>
  </div>
  <div class="section-h" style="margin:18px 8px 8px"><span>Recently active</span></div>
  <div class="list" style="padding:6px">${[['av-b', 'demo.ben', 'English and French'], ['av-c', 'demo.chloe', 'German and French'], ['av-e', 'demo.eva', 'German and French']].map(([c, n, d]) => `<div class="li"><span class="avatar ${c}">D</span><div class="grow"><div style="font-weight:550">${n}</div><div class="sub">${d}</div></div><span class="btn btn-tinted icon sm">${I('plus', 's14')}</span></div>`).join('')}</div>
</div>${tabbar('friends')}`;

const loginBody = `<div style="padding:30px 24px 0">
  ${mark(48)}<div class="t-title1" style="margin-top:24px">Welcome back</div><p class="t-callout muted" style="margin-top:6px">Sign in to pick up where you left off.</p>
  <div class="col gap16" style="margin-top:28px">
    <div class="field"><label>Email</label><div class="input"><span>endroahm@hotmail.com</span></div></div>
    <div class="field"><label class="row between">Password<span style="color:var(--accent);font-weight:500" class="t-foot">Forgot?</span></label><div class="input is-focus"><span style="letter-spacing:2px">••••••••</span><span class="trail">${I('eye', 's16')}</span></div></div>
  </div>
</div>
<div style="position:absolute;left:24px;right:24px;bottom:40px" class="col gap12"><span class="btn btn-filled lg block">Sign in</span><span class="btn btn-glass lg block">Create an account</span><div class="t-caption faint" style="text-align:center;margin-top:6px">Privacy · Terms</div></div>`;

export const mobileRest = () =>
  three('Mobile · 2', 'Mobile : le reste', "Mêmes composants, mêmes rayons. Les messages vivent dans Friends : une conversation commence par une personne. Sur mobile, chaque contrôle fait 40 de haut, la plus grande taille de Glisse.",
    phone(lessonsBody), phone(friendsBody), phone(loginBody));

export const beforeAfter = () =>
  sheet({
    kicker: 'Suite · 1',
    title: "Ce qu'on refait, page par page",
    lead: "À gauche, l'écran actuel tel que capturé dans docs-fr/shots/. À droite, ce qui change. Les problèmes relevés pendant la visite sont réglés dans les maquettes.",
    body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${[
      ['09-desktop-auth-course-home', "Aujourd'hui", 'En-tête + hamburger → barre latérale en verre et pilule d\'outils. Statut unique : la leçon commencée dit Resume partout (avant : Start sur l\'accueil, Resume sur la fiche).'],
      ['10-desktop-auth-all-lessons', 'Toutes les leçons', 'La colonne de filtres devient une ligne : recherche, type, tri, puces de statut comptées. Leçons groupées par thème.'],
      ['13-desktop-auth-lesson', 'Fiche de leçon', 'Même largeur que les autres pages (avant : en-tête collé au bord). Titre et description dans la même langue.'],
      ['14-desktop-auth-lesson-play', 'Lecteur', 'Mode concentration, réponse et explication dans une barre en verre en bas, barre d\'étapes à gauche.'],
      ['15-desktop-auth-lesson-results', 'Résultats', "N'existait pas (redirection). Nouvel écran : score, XP détaillé, erreurs à revoir, leçon suivante."],
      ['11-desktop-auth-achievements', 'Succès', 'Tuiles avec avancée en anneau, rangs en échelle avec la position actuelle.'],
      ['19-desktop-auth-friends', 'Amis', 'Trois onglets (amis, demandes, découvrir), actions secondaires dans le menu ···.'],
      ['21-desktop-auth-profile', 'Profil', "Profil et réglages fusionnés en groupes de lignes. Le test de la clé IA passe en Diagnostics, pour les admins seulement."],
      ['18-desktop-auth-onboarding', 'Onboarding', "Deux étapes visibles. Reste accessible après coup comme « Ajouter une langue », plus comme page d'accueil."],
      ['02-desktop-public-login', 'Connexion', 'Carte r 28, erreurs qui disent quoi corriger, lien mot de passe oublié.'],
    ]
      .map(([shot, t, d]) => `<div class="card row gap16" style="padding:8px;border-radius:20px"><img src="../shots/${shot}.png" alt="" style="width:150px;height:94px;object-fit:cover;object-position:top;border-radius:12px;box-shadow:0 0 0 .5px var(--ring);flex:none"><div class="grow" style="padding-right:8px"><div style="font-weight:600">${t}</div><div class="t-foot muted" style="margin-top:2px">${d}</div></div></div>`)
      .join('')}</div>`,
  });

export const handoff = () =>
  sheet({
    kicker: 'Suite · 2',
    title: 'Passer au code',
    lead: "Rien n'a été modifié dans apps/web. Quand on s'y met, on prend la librairie glisse (le Liquid Glass d'Apple en composants React) et on garde nos jetons pour le reste. Dans l'ordre :",
    body: `<div class="row gap16 start">
  <div class="col gap12" style="flex:1">
    ${[
      ['1', 'Jetons', "Copier les variables de styles.css (couleurs, rayons, ombres, hauteurs) dans le thème de apps/web. Brancher le bleu Verso sur --lg-fill, le rouge sur --lg-destructive, le vert sur --lg-on."],
      ['2', 'Glisse', "npm install glisse dans apps/web, puis npx skills add 0kzh/glisse pour que l'agent en suive les règles. Pas de onChange : onValueChange, onCheckedChange, onOpenChange."],
      ['3', 'Coquille', "Sidebar + Toolbar à la place de header-menu.tsx et header-nav.tsx, TabBar sur mobile. Une seule page d'abord, Aujourd'hui, pour valider le verre sur le vrai contenu."],
      ['4', 'Pages', "Dans l'ordre des planches 17 à 28, une pull request par page. Le lecteur et les résultats passent avant le social."],
      ['5', 'Vérifier', 'Chaque contrôle sans texte a un aria-label, chaque Dialog et Modal un titre. Les tests e2e de console et de mise en page (e2e/support/routes.ts) doivent rester verts.'],
    ]
      .map(([n, t, d]) => `<div class="card row gap16 start" style="padding:16px 18px"><span class="num" style="width:28px;height:28px;border-radius:8px;background:var(--accent);color:#fff;display:grid;place-items:center;font-size:13px;font-weight:600;flex:none">${n}</span><div><div style="font-weight:600">${t}</div><div class="t-foot muted" style="margin-top:2px">${d}</div></div></div>`)
      .join('')}
  </div>
  <div class="card" style="flex:1;padding:20px 24px">
    <div class="label">Ce qui remplace quoi</div>
    <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px">
      ${[
        ['Aujourd\'hui (apps/web/components)', 'Glisse'],
        ['header-menu.tsx, header-nav.tsx, dashboard-nav.tsx', 'Sidebar, Toolbar, TabBar'],
        ['course-switcher.tsx', 'Menu (items avec drapeau)'],
        ['language-switcher.tsx', 'Menu dans la Toolbar'],
        ['level-picker.tsx, change-level.tsx', 'Select'],
        ['session-nav.tsx, log-out-button.tsx', 'Menu, Button destructive'],
        ['friend-buttons.tsx, user-row.tsx', 'Button, Button tint, Menu ···'],
        ['gamification.tsx', 'Progress + nos tuiles (Glass)'],
        ['form.tsx (champs)', 'Input, SearchField, Checkbox'],
        ['Objectif quotidien', 'SegmentedControl'],
        ['Confirmer « Remove »', 'Dialog'],
        ['Modifier le profil, 2FA', 'Modal'],
        ['Mon cours (mobile)', 'Sheet'],
      ]
        .map((r, i) => `<tr style="${i ? 'border-top:.5px solid var(--hairline)' : ''}"><td style="padding:8px 4px;${i ? '' : 'color:var(--ink-2);font-size:12px;font-weight:500'}" class="${r[0].includes('.tsx') ? 'mono' : ''}">${r[0]}</td><td style="padding:8px 4px;${i ? '' : 'color:var(--ink-2);font-size:12px;font-weight:500'}">${r[1]}</td></tr>`)
        .join('')}
    </table>
    <p class="note" style="margin-top:12px">Glisse n'a pas de Table, Tooltip, Popover ni Accordion : on garde les nôtres, posés sur Glass.</p>
  </div>
</div>`,
  });

export const all = [mobileLearn, mobileRest, beforeAfter, handoff];
