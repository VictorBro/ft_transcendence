import { I, sheet, win, appShell, wordmark, mark } from './helpers.mjs';

const U = 'trans.vyantares.ch/en';
const screen = (kicker, title, lead, body) => sheet({ kicker, title, lead, compact: true, body: `<div class="row gap24 start">${body}</div>` });
const two = (kicker, title, lead, a, b) => sheet({ kicker, title, lead, compact: true, body: `<div class="row gap32 start">${a}${b}</div>` });

const flash = `
<div style="position:relative;width:440px;height:360px">
  <div style="position:absolute;right:0;top:0;width:320px;height:230px;border-radius:24px;background:var(--accent);color:#fff;padding:24px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 0 0 .5px rgba(0,0,0,.12),0 20px 50px rgba(43,92,255,.28)"><div class="row between t-foot" style="opacity:.8"><span>Verso</span><span>English</span></div><div style="font-size:30px;font-weight:650;letter-spacing:-.035em;align-self:flex-end;margin-bottom:auto;margin-top:18px">Good evening</div></div>
  <div class="card" style="position:absolute;left:0;bottom:0;width:320px;height:230px;border-radius:24px;padding:24px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 0 0 .5px var(--ring),0 24px 60px rgba(0,0,0,.14)"><div class="row between t-foot muted"><span class="row gap6"><span class="flag fr"></span>Français · A1</span><span>Card 4 of 12</span></div><div><div style="font-size:46px;font-weight:650;letter-spacing:-.045em;line-height:1">Bonsoir</div><div class="row gap8" style="margin-top:14px"><span class="btn btn-gray sm">${I('volume', 's14')}Listen</span><span class="btn btn-gray sm">${I('restart', 's14')}Flip</span></div></div></div>
</div>`;

export const landing = () =>
  screen('Écrans · 1', 'Accueil public', "Le produit est l'image : la carte recto-verso remplace l'illustration. Une seule action principale. La barre du haut flotte en verre comme la pilule d'outils des pages connectées.",
    win({ url: U, body: `
<div class="app" style="background:var(--canvas)">
  <div class="glass" style="position:absolute;left:50%;transform:translateX(-50%);top:14px;width:1000px;height:52px;border-radius:999px;display:flex;align-items:center;padding:0 8px 0 20px;z-index:3">
    ${wordmark(18)}<div class="row gap24 t-callout muted" style="margin-left:40px"><span>How it works</span><span>Languages</span><span>Levels</span></div>
    <div class="row gap8" style="margin-left:auto"><span class="select" style="background:transparent">${I('globe', 's16 muted')}EN</span><span class="btn btn-plain" style="color:var(--ink)">Sign in</span><span class="btn btn-filled">Create account</span></div>
  </div>
  <div class="row" style="position:absolute;inset:0;padding:110px 140px 60px;gap:60px">
    <div class="col gap24" style="width:520px">
      <span class="tag accent" style="align-self:flex-start">French, English and German · A1 to C2</span>
      <h1 class="t-display" style="font-size:66px">Every word has another side.</h1>
      <p class="t-lead">Short lessons that follow your level, a placement test that finds it, and a tutor that explains your mistakes.</p>
      <div class="row gap12"><span class="btn btn-filled lg">Start learning</span><span class="btn btn-glass lg">I have an account</span></div>
      <div class="row gap32" style="margin-top:20px">
        ${[['120', 'lessons per level'], ['6', 'levels, A1 to C2'], ['10 min', 'per lesson']].map(([v, k]) => `<div><div style="font-size:24px;font-weight:650;letter-spacing:-.03em" class="tnum">${v}</div><div class="t-foot muted">${k}</div></div>`).join('')}
      </div>
    </div>
    <div class="grow col center" style="align-items:center;position:relative">${flash}
      <div class="glass-strong float" style="position:absolute;right:-10px;bottom:30px;width:230px;border-radius:20px;padding:14px"><div class="row between"><span class="t-caption muted">Today</span><span class="tag success" style="height:20px">On track</span></div><div class="t-callout" style="font-weight:600;margin-top:6px">2 of 3 lessons</div><div class="bar" style="margin-top:8px"><i style="width:66%"></i></div></div>
    </div>
  </div>
  <div class="row gap16 t-caption faint" style="position:absolute;bottom:18px;left:0;right:0;justify-content:center"><span>An academic project · ft_transcendence</span><span>Privacy</span><span>Terms</span></div>
</div>` }));

const authCard = (inner) => `<div class="app" style="background:var(--canvas)">
  <div class="row between" style="position:absolute;top:16px;left:16px;right:16px"><span class="btn btn-glass sm">${I('left', 's14')}Home</span><span class="select" style="background:var(--glass-strong);box-shadow:var(--e-glass)">${I('globe', 's16 muted')}English${I('updown', 's14 muted')}</span></div>
  <div class="card" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:420px;border-radius:28px;padding:32px">${inner}</div>
</div>`;

export const auth = () =>
  two('Écrans · 2', 'Connexion et inscription', "Une carte à rayon 28 sur la toile. Les erreurs disent quoi corriger, à côté du champ. L'inscription montre la solidité du mot de passe pendant la frappe et demande l'accord aux conditions.",
    win({ url: U + '/login', w: 640, body: authCard(`
      ${mark(40)}<div class="t-title2" style="margin-top:18px">Welcome back</div><p class="t-callout muted" style="margin-top:4px">Sign in to pick up where you left off.</p>
      <div class="col gap16" style="margin-top:24px">
        <div class="field"><label>Email</label><div class="input is-error"><span>eazr</span><span class="trail" style="color:var(--danger)">${I('alert', 's16')}</span></div><div class="err">That isn't an email address yet: it needs an @ and a domain.</div></div>
        <div class="field"><label class="row between">Password<span class="btn-plain t-foot" style="color:var(--accent);font-weight:500">Forgot?</span></label><div class="input"><span style="letter-spacing:2px">••••••••••••</span><span class="trail">${I('eye', 's16')}</span></div></div>
        <span class="btn btn-filled lg block" style="margin-top:4px">Sign in</span>
      </div>
      <div class="t-callout muted" style="text-align:center;margin-top:20px">New here? <span style="color:var(--accent);font-weight:500">Create an account</span></div>`) }),
    win({ url: U + '/signup', w: 640, body: authCard(`
      ${mark(40)}<div class="t-title2" style="margin-top:18px">Create your account</div><p class="t-callout muted" style="margin-top:4px">Free. Your first lesson takes 10 minutes.</p>
      <div class="col gap12" style="margin-top:20px">
        <div class="field"><label>Email</label><div class="input"><span>endroahm@hotmail.com</span><span class="trail" style="color:var(--success)">${I('check', 's16')}</span></div></div>
        <div class="field"><label>Display name</label><div class="input is-focus"><span>eazr</span></div><div class="hint">3 or more letters, digits, dots, underscores or hyphens. Others see it.</div></div>
        <div class="field"><label>Password</label><div class="input"><span style="letter-spacing:2px">••••••••••••</span><span class="trail">${I('eye', 's16')}</span></div><div class="row gap4">${[1, 1, 1, 0].map((x) => `<div class="bar grow ${x ? 'success' : ''}" style="height:4px"><i style="width:${x ? 100 : 0}%"></i></div>`).join('')}</div></div>
        <div class="row gap8 t-foot" style="margin-top:2px"><span class="check on">${I('check', 's14')}</span><span>I accept the <span style="color:var(--accent)">Terms</span> and the <span style="color:var(--accent)">Privacy Policy</span>.</span></div>
        <span class="btn btn-filled lg block" style="margin-top:6px">Create account</span>
      </div>`) }));

export const onboarding = () =>
  two('Écrans · 3', 'Onboarding et test de placement', "L'onboarding tient en deux étapes visibles. Le test de placement devient un mode plein écran : pas de barre latérale, une question à la fois, le temps restant en anneau et le niveau estimé qui se précise.",
    win({ url: U + '/onboarding', w: 640, body: `
<div class="app" style="padding:56px 64px">
  <div class="row between"><span class="t-caption muted">Step 1 of 2</span><span class="btn btn-plain sm" style="color:var(--ink-2)">Skip</span></div>
  <div class="row gap6" style="margin-top:10px"><div class="bar grow"><i style="width:100%"></i></div><div class="bar grow"><i style="width:0"></i></div></div>
  <h2 class="t-title1" style="margin-top:32px">What do you want to learn?</h2>
  <p class="t-callout muted" style="margin-top:6px">You can add another language later.</p>
  <div class="row gap12" style="margin-top:24px">
    ${[['fr', 'French', '120 lessons at A1', true], ['de', 'German', '120 lessons at A1', false], ['en', 'English', '120 lessons at A1', false]].map(([f, n, d, on]) => `<div class="card grow" style="padding:16px;border-radius:20px;${on ? 'box-shadow:0 0 0 2px var(--accent),0 0 0 6px var(--accent-soft)' : ''}"><span class="flag lg ${f}"></span><div style="font-weight:600;margin-top:28px">${n}</div><div class="t-foot muted">${d}</div></div>`).join('')}
  </div>
  <div class="label" style="margin-top:28px">Daily goal</div>
  <div class="seg lg block" style="margin-top:10px"><span>10 min · 1 lesson</span><span class="on">30 min · 3 lessons</span><span>60 min · 6</span></div>
  <div class="row gap12" style="position:absolute;left:64px;right:64px;bottom:48px"><span class="btn btn-filled lg grow">Continue</span></div>
</div>` }),
    win({ url: U + '/learn/fr/placement', w: 640, body: `
<div class="app" style="background:var(--canvas)">
  <div class="row gap12" style="position:absolute;top:16px;left:16px;right:16px">
    <span class="btn btn-glass icon">${I('x', 's16')}</span>
    <div class="grow"><div class="bar thick"><i style="width:40%"></i></div></div>
    <span class="tag accent">Estimated A2</span>
  </div>
  <div class="card" style="position:absolute;left:40px;right:40px;top:76px;bottom:28px;border-radius:28px;padding:28px">
    <div class="row between"><span class="t-caption muted">Question 6 · Grammar</span><div class="ring" style="--p:.6;--c:var(--warning);width:40px;height:40px"><span class="tnum" style="font-size:11px">18</span></div></div>
    <div class="t-title2" style="margin-top:14px">Choose the right form.</div>
    <div class="sunken" style="border-radius:16px;padding:18px;margin-top:16px;font-size:20px;letter-spacing:-.01em">Nous <span style="display:inline-block;width:80px;border-bottom:2px solid var(--accent)"></span> au cinéma ce soir.</div>
    <div class="col gap8" style="margin-top:16px">
      ${[['allons', true], ['allez', false], ['vont', false], ['va', false]].map(([o, on]) => `<div class="row gap12" style="height:48px;padding:0 14px;border-radius:12px;${on ? 'background:var(--accent-soft);box-shadow:inset 0 0 0 1.5px var(--accent)' : 'box-shadow:inset 0 0 0 .5px var(--ring)'}"><span class="radio ${on ? 'on' : ''}"></span><span style="font-size:16px">${o}</span></div>`).join('')}
    </div>
    <div class="row between" style="position:absolute;left:28px;right:28px;bottom:24px"><span class="t-foot muted">The test stops as soon as it knows your level.</span><span class="btn btn-filled lg">Check</span></div>
  </div>
</div>` }));

export const today = () =>
  screen("Écrans · 4", "Aujourd'hui (accueil du cours)", "La prochaine leçon prend toute la largeur, avec son plan et un seul bouton. L'objectif du jour, le défi et le niveau passent dans une colonne de droite. Les statuts viennent d'une seule source : la leçon commencée dit Resume partout.",
    win({ url: U + '/learn/fr', body: appShell({ active: 'today', wide: true, inner: `
<div class="page-title">French</div><div class="page-lead">0 of 3 lessons today. The next one takes about 17 minutes.</div>
<div class="row gap16 start" style="margin-top:24px">
  <div class="col gap16" style="flex:1.6">
    <div class="card" style="padding:8px">
      <div style="border-radius:12px;background:var(--sunken);padding:20px">
        <div class="row between"><span class="tag accent">Next up · 3 of 6 steps done</span><span class="t-foot muted">Everyday phrases</span></div>
        <div class="t-title2" style="margin-top:14px">Saluer et dire au revoir</div>
        <p class="t-callout muted" style="margin-top:4px">Greet people and say goodbye at any time of the day, and ask how someone is with « Ça va ? ».</p>
        <div class="row gap6 wrap" style="margin-top:14px">${['Flashcards', 'Dialogue', 'Matching'].map((x) => `<span class="tag success">${I('check', 's14')}${x}</span>`).join('')}${['Dialogue gaps', 'Word order', 'Listening', 'Final exam'].map((x, i) => `<span class="tag ${i ? '' : 'accent'}">${x}</span>`).join('')}</div>
      </div>
      <div class="row between" style="padding:12px 12px 8px"><span class="t-foot muted row gap6">${I('clock', 's14')}About 8 minutes left</span><span class="btn btn-filled lg">${I('play', 's16')}Resume lesson</span></div>
    </div>
    <div class="section-h" style="margin:4px 0 0"><span>Today's plan</span><span style="color:var(--accent)">See all 120</span></div>
    <div class="list">
      ${[['now', '1', 'Saluer et dire au revoir', 'In progress · 3 of 6', '<span class="btn btn-filled sm">Resume</span>'], ['', '2', 'Les pronoms sujets : je, tu, il, elle…', 'Grammar · 10 min', '<span class="btn btn-gray sm">Start</span>'], ['', '3', "L'alphabet et les accents", 'Vocabulary · 10 min', '<span class="btn btn-gray sm">Start</span>']]
        .map(([s, n, t, d, a]) => `<div class="lesson"><span class="num ${s}">${n}</span><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>${a}</div>`).join('')}
    </div>
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:18px"><div class="row gap16"><div class="ring" style="--p:.12;width:60px;height:60px"><span class="tnum" style="font-size:13px">0/3</span></div><div><div style="font-weight:600">Daily goal</div><div class="t-foot muted">30 minutes, 3 lessons</div></div></div><div class="seg block" style="margin-top:14px"><span>10</span><span class="on">30</span><span>60 min</span></div></div>
    <div class="card" style="padding:18px"><div class="row between"><span class="t-caption muted">Today's challenge</span><span class="tag accent">+30 XP</span></div><div style="font-weight:600;margin-top:8px">Score 90 % or more in a lesson.</div></div>
    <div class="card" style="padding:18px"><div class="row between"><span class="t-caption muted">Level</span><span class="select" style="height:28px">A1${I('updown', 's14 muted')}</span></div><div style="font-weight:600;margin-top:8px" class="tnum">0 of 10 passed for A2</div><div class="bar" style="margin-top:10px"><i style="width:2%"></i></div></div>
    <div class="card row between" style="padding:14px 18px"><span class="row gap8 t-callout">${I('target', 's16 muted')}Take the placement test</span>${I('right', 's16 muted')}</div>
  </div>
</div>` }) }));

export const lessons = () =>
  screen('Écrans · 5', 'Toutes les leçons', "La colonne de filtres disparaît : recherche, type et tri tiennent sur une ligne, les statuts deviennent des puces comptées. Les leçons sont groupées par thème pour qu'on voie où on va.",
    win({ url: U + '/learn/fr/lessons', body: appShell({ active: 'lessons', wide: true, inner: `
<div class="row between end"><div><div class="page-title">All A1 lessons</div><div class="page-lead">120 lessons · 12 open now, 108 coming soon</div></div><span class="select">${I('book', 's16 muted')}Level A1${I('updown', 's14 muted')}</span></div>
<div class="row gap8" style="margin-top:22px"><div class="search lg grow">${I('search', 's16')}<span>Search a title or a word</span><span class="kbd">/</span></div><div class="seg lg"><span class="on">All</span><span>Grammar</span><span>Vocabulary</span><span>Phrases</span><span>Reading</span></div><span class="btn btn-gray lg icon">${I('filter', 's16')}</span></div>
<div class="row gap8" style="margin-top:12px">${[['Not started', '11', 'on'], ['In progress', '1', ''], ['Passed', '0', ''], ['Not passed yet', '0', ''], ['Coming soon', '108', '']].map(([l, n, on]) => `<span class="tag" style="height:28px;padding:0 12px;${on ? 'background:var(--ink);color:var(--bg)' : ''}">${l}<span class="tnum" style="opacity:.6">${n}</span></span>`).join('')}</div>
<div class="section-h"><span>Relations with others</span><span class="tnum">2 lessons</span></div>
<div class="list">${[['now', '1', 'Saluer et dire au revoir', 'Everyday phrases · in progress, 3 of 6', '<span class="btn btn-filled sm">Resume</span>'], ['', '2', 'Les pronoms sujets : je, tu, il, elle…', 'Grammar · pronouns · 10 min', '<span class="btn btn-gray sm">Start</span>']].map(([s, n, t, d, a]) => `<div class="lesson"><span class="num ${s}">${n}</span><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>${a}</div>`).join('')}</div>
<div class="section-h"><span>About yourself</span><span class="tnum">4 lessons</span></div>
<div class="list">${[['3', "L'alphabet et les accents", 'Vocabulary · language · 10 min'], ['4', 'Le verbe être au présent', 'Grammar · verb forms · 10 min'], ['5', 'Les pays et les nationalités', 'Vocabulary · about yourself · 10 min'], ['6', 'Se présenter et poser des questions', 'Everyday phrases · about yourself · 10 min']].map(([n, t, d]) => `<div class="lesson"><span class="num">${n}</span><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div><span class="btn btn-gray sm">Start</span></div>`).join('')}</div>` }) }));

export const lessonDetail = () =>
  screen('Écrans · 6', 'Fiche de leçon', "Le plan reste lisible d'un coup d'œil, les étapes déjà faites sont cochées. À droite, une carte fixe porte l'état, la durée restante et l'action. Le titre et la description sont dans la même langue.",
    win({ url: U + '/learn/fr/lessons/fr-greetings-and-goodbyes', body: appShell({ active: 'lessons', wide: true, inner: `
<div class="row gap8"><span class="btn btn-gray sm">${I('left', 's14')}Lessons</span><span class="t-foot muted">French · A1 · Everyday phrases</span></div>
<div class="row gap24 start" style="margin-top:18px">
  <div class="col gap16" style="flex:1.5">
    <div><div class="page-title">Saluer et dire au revoir</div><div class="page-lead">Saluer et prendre congé à tout moment de la journée, et demander « Ça va ? ».</div><div class="t-foot faint" style="margin-top:4px">Greet people and say goodbye at any time of the day.</div></div>
    <div class="card" style="padding:16px 18px;background:var(--sunken);box-shadow:none"><div class="t-caption muted">Scene</div><div class="t-callout" style="margin-top:4px">Two friends, Léa and Marc, meet in the morning and again in the evening.</div></div>
    <div class="list">
      ${[['A', 'Discover', '3 min', [['Flashcards', 1], ['Dialogue', 1]]], ['B', 'Practise', '8 min', [['Matching', 1], ['Dialogue gaps', 0], ['Word order', 0], ['Listening', 0]]], ['C', 'Final exam', '6 min', [['2 pages · 8 questions', 0]]]]
        .map(([k, t, d, steps]) => `<div style="padding:10px 12px"><div class="row between"><span class="row gap8"><span class="mono faint">${k}</span><span style="font-weight:600">${t}</span></span><span class="tag">${I('clock', 's14')}${d}</span></div><div class="row gap6 wrap" style="margin-top:10px">${steps.map(([s, done]) => `<span class="tag ${done ? 'success' : ''}" style="height:26px">${done ? I('check', 's14') : ''}${s}</span>`).join('')}</div></div>`).join('<div class="hr" style="margin:0 12px"></div>')}
    </div>
  </div>
  <div class="col gap12" style="flex:1">
    <div class="card" style="padding:20px"><div class="row gap16"><div class="ring" style="--p:.5;width:64px;height:64px"><span class="tnum">3/6</span></div><div><div style="font-weight:600">In progress</div><div class="t-foot muted">About 8 minutes left</div></div></div>
      <span class="btn btn-filled lg block" style="margin-top:18px">${I('play', 's16')}Resume lesson</span><span class="btn btn-gray block" style="margin-top:8px">${I('restart', 's14')}Start over</span>
      <div class="hr" style="margin:16px 0"></div><div class="row between t-callout"><span class="muted">Best score</span><span>—</span></div><div class="row between t-callout" style="margin-top:6px"><span class="muted">Pass mark</span><span>70 %</span></div></div>
    <div class="card" style="padding:16px 20px"><div class="t-caption muted">Words in this lesson</div><div class="row gap6 wrap" style="margin-top:10px">${['bonjour', 'bonsoir', 'salut', 'au revoir', 'ça va ?', 'à demain', 'bonne nuit'].map((w) => `<span class="tag" style="height:26px">${w}</span>`).join('')}</div></div>
  </div>
</div>` }) }));

export const play = () =>
  screen('Écrans · 7', 'Lecteur de leçon', "Mode concentration : la barre latérale se range, il reste la progression, l'exercice et une barre d'action en verre en bas. Après la vérification, la réponse et l'explication arrivent dans cette même barre.",
    win({ url: U + '/learn/fr/lessons/fr-greetings-and-goodbyes/play', body: `
<div class="app" style="background:var(--canvas)">
  <div class="row gap16" style="position:absolute;top:16px;left:16px;right:16px;z-index:2"><span class="btn btn-glass icon lg">${I('x')}</span><div class="grow"><div class="bar thick"><i style="width:50%"></i></div></div><span class="t-callout tnum" style="font-weight:600">4 / 6</span><span class="btn btn-glass icon lg">${I('volume')}</span></div>
  <div class="glass" style="position:absolute;left:16px;top:76px;width:220px;border-radius:20px;padding:10px">
    ${[['Flashcards', 'done'], ['Dialogue', 'done'], ['Matching', 'done'], ['Dialogue gaps', 'now'], ['Word order', ''], ['Listening', ''], ['Final exam', '']].map(([s, st], i) => `<div class="row gap10" style="gap:10px;height:38px;padding:0 8px;border-radius:10px;${st === 'now' ? 'background:var(--fill-3)' : ''}"><span style="width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:600;${st === 'done' ? 'background:var(--success);color:#fff' : st === 'now' ? 'background:var(--accent);color:#fff' : 'box-shadow:inset 0 0 0 1.5px var(--ink-3);color:var(--ink-3)'}">${st === 'done' ? I('check', 's14') : i + 1}</span><span class="t-callout" style="${st ? '' : 'color:var(--ink-2)'};${st === 'now' ? 'font-weight:600' : ''}">${s}</span></div>`).join('')}
  </div>
  <div class="card" style="position:absolute;left:300px;right:80px;top:76px;bottom:132px;border-radius:28px;padding:32px 40px">
    <div class="t-caption muted">Dialogue gaps</div>
    <div class="t-title2" style="margin-top:6px">Choose the expression that fits the gap.</div>
    <div class="col gap10" style="gap:10px;margin-top:22px;max-width:560px">
      <div class="row gap10 start" style="gap:10px"><span class="avatar sm av-c">M</span><div style="background:var(--fill-2);border-radius:18px 18px 18px 6px;padding:10px 14px;font-size:16px">Il est midi. Je pars déjeuner.</div></div>
      <div class="row gap10 start" style="gap:10px;align-self:flex-end;flex-direction:row-reverse"><span class="avatar sm av-f">L</span><div style="background:var(--accent-soft);border-radius:18px 18px 6px 18px;padding:10px 14px;font-size:16px"><span style="display:inline-block;min-width:90px;border-bottom:2px solid var(--success);color:var(--success);font-weight:600">Bon appétit</span>, Marc !</div></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:26px;max-width:560px">
      ${[['Bon appétit', 'ok'], ['Au revoir', ''], ['Ça va ?', ''], ['Bonsoir', '']].map(([o, s]) => `<div class="row between" style="height:52px;padding:0 16px;border-radius:12px;font-size:16px;${s ? 'background:var(--success-soft);box-shadow:inset 0 0 0 1.5px var(--success);font-weight:600' : 'box-shadow:inset 0 0 0 .5px var(--ring);color:var(--ink-2)'}">${o}${s ? `<span style="color:var(--success)">${I('check')}</span>` : ''}</div>`).join('')}
    </div>
  </div>
  <div class="glass-strong float" style="position:absolute;left:300px;right:80px;bottom:20px;height:96px;border-radius:28px;padding:8px 8px 8px 24px;display:flex;align-items:center;gap:16px">
    <span style="width:40px;height:40px;border-radius:50%;background:var(--success);color:#fff;display:grid;place-items:center">${I('check')}</span>
    <div class="grow"><div style="font-weight:650;color:var(--success)">Correct</div><div class="t-callout muted">At midday, wish someone a good meal. « Bonjour » would have been odd: you've already met today.</div></div>
    <span class="btn btn-success lg" style="padding:0 28px">Continue</span>
  </div>
</div>` }));

export const results = () =>
  screen('Écrans · 8', 'Résultats de leçon (nouvel écran)', "Aujourd'hui, /results renvoie à la fiche. Ici, il dit enfin ce qui s'est passé : réussi ou non, l'XP gagné et d'où il vient, les erreurs à revoir, et la suite.",
    win({ url: U + '/learn/fr/lessons/fr-greetings-and-goodbyes/results', body: appShell({ active: 'lessons', inner: `
<div class="card" style="padding:28px;border-radius:28px;text-align:center">
  <div class="ring" style="--p:.92;--c:var(--success);width:112px;height:112px;margin:0 auto"><span style="font-size:28px;font-weight:650;letter-spacing:-.03em" class="tnum">92<span style="font-size:15px">%</span></span></div>
  <div class="t-title1" style="margin-top:16px">Lesson passed</div><div class="page-lead">Saluer et dire au revoir · 14 minutes</div>
  <div class="row gap8" style="margin-top:20px">
    ${[['+10', 'Lesson finished'], ['+25', 'Best score, from 60 to 92'], ['+30', "Today's challenge"]].map(([v, k]) => `<div class="grow sunken" style="border-radius:12px;padding:12px"><div class="tnum" style="font-size:22px;font-weight:650;color:var(--accent)">${v} XP</div><div class="t-foot muted">${k}</div></div>`).join('')}
  </div>
</div>
<div class="section-h"><span>Review 2 mistakes</span><span style="color:var(--accent)">Practise them</span></div>
<div class="list">
  ${[['Listening', '« Bonne nuit »', 'You chose « Bonsoir ». « Bonne nuit » is only for going to bed.'], ['Word order', 'Ça va très bien, merci.', 'You wrote « Ça très va bien ». The adverb goes after the verb.']].map(([k, a, d]) => `<div class="li start" style="align-items:flex-start"><span class="num" style="width:28px;height:28px;border-radius:8px;background:var(--danger-soft);color:var(--danger);display:grid;place-items:center;flex:none">${I('x', 's14')}</span><div class="grow"><div class="t-caption muted">${k}</div><div style="font-weight:600">${a}</div><div class="t-foot muted">${d}</div></div></div>`).join('')}
</div>
<div class="row gap8" style="margin-top:20px"><span class="btn btn-gray lg">Back to today</span><span class="btn btn-filled lg grow">Next lesson: Les pronoms sujets${I('arrow', 's16')}</span></div>`, toolbarOpts: { streak: 1, xp: '65 / 100' } }) }));

export const achievements = () =>
  screen('Écrans · 9', 'Succès', "Les tuiles montrent l'avancée de chaque succès, pas seulement gagné ou non. Les règles d'XP et l'échelle des rangs deviennent une colonne de référence, avec la position actuelle marquée.",
    win({ url: U + '/learn/fr/achievements', body: appShell({ active: 'achievements', wide: true, inner: `
<div class="row between end"><div><div class="page-title">Achievements</div><div class="page-lead">1 of 16 earned</div></div><div style="width:220px"><div class="bar"><i style="width:6%"></i></div></div></div>
<div class="row gap16 start" style="margin-top:20px">
  <div class="col gap8" style="flex:1.5">
    <div class="section-h" style="margin:0 0 2px"><span>Lessons</span><span class="tnum">1 of 4</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">${[['First lesson', 'Finish 1 lesson', 1, 'success', 'check'], ['10 passed', '1 of 10', .1, 'accent', 'trophy'], ['25 passed', '1 of 25', .04, 'accent', 'trophy'], ['50 passed', '1 of 50', .02, 'accent', 'trophy']].map(([t, d, p, c, ic]) => `<div class="card" style="padding:14px;border-radius:20px;${p < 1 ? 'opacity:.6' : ''}"><div class="ring" style="--p:${p};--c:var(--${c});width:48px;height:48px"><span style="${p >= 1 ? 'color:var(--success)' : ''}">${I(ic, 's16')}</span></div><div class="t-callout" style="font-weight:600;margin-top:12px">${t}</div><div class="t-foot muted tnum">${d}</div></div>`).join('')}</div>
    <div class="section-h" style="margin:14px 0 2px"><span>Streaks</span><span class="tnum">0 of 4</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">${[['3 days', '1 of 3'], ['7 days', '1 of 7'], ['30 days', '1 of 30'], ['100 days', '1 of 100']].map(([t, d], i) => `<div class="card" style="padding:14px;border-radius:20px;opacity:.6"><div class="ring" style="--p:${[0.33, 0.14, 0.03, 0.01][i]};--c:var(--warning);width:48px;height:48px"><span style="color:var(--warning)">${I('flame', 's16')}</span></div><div class="t-callout" style="font-weight:600;margin-top:12px">${t}</div><div class="t-foot muted tnum">${d}</div></div>`).join('')}</div>
    <div class="section-h" style="margin:14px 0 2px"><span>Levels, challenges, friends</span><span class="tnum">0 of 8</span></div>
    <div class="card" style="padding:12px 16px" ><span class="t-callout muted">8 more achievements, shown the same way.</span></div>
  </div>
  <div class="card" style="flex:1;padding:20px">
    <div style="font-weight:600">How XP works</div>
    ${[['Finishing a lesson', 'once per lesson a day', '+10'], ['Each point added to your best score', 'from 60 to 85 % = +25', '+1'], ['Reaching your daily goal', '', '+20'], ["Doing the day's challenge", '', '+30']].map(([a, b, v]) => `<div class="row between" style="padding:8px 0;border-top:.5px solid var(--hairline)"><div><div class="t-callout">${a}</div>${b ? `<div class="t-foot muted">${b}</div>` : ''}</div><span class="tnum" style="color:var(--accent);font-weight:600">${v}</span></div>`).join('')}
    <div style="font-weight:600;margin-top:16px">Ranks</div>
    <div class="col" style="margin-top:6px">${[['1', '0', true], ['2', '100'], ['3', '300'], ['4', '600'], ['5', '1 000'], ['6', '1 500']].map(([r, x, on]) => `<div class="row between t-callout" style="height:30px;padding:0 10px;border-radius:10px;${on ? 'background:var(--accent-soft);color:var(--accent);font-weight:600' : ''}"><span>Rank ${r}${on ? ' · you' : ''}</span><span class="tnum ${on ? '' : 'muted'}">${x} XP</span></div>`).join('')}</div>
  </div>
</div>`, toolbarOpts: { streak: 1, xp: '65 / 100' } }) }));

export const friends = () =>
  screen('Écrans · 10', 'Amis', "Trois onglets au lieu d'une longue page : amis, demandes, découvrir. Chaque personne est une ligne avec sa présence, ses langues et une action ; le reste passe dans le menu ···.",
    win({ url: U + '/friends', body: appShell({ active: 'friends', inner: `
<div class="page-title">Friends</div>
<div class="row gap8" style="margin-top:20px"><div class="search lg grow">${I('search', 's16')}<span>Find people by display name</span></div></div>
<div class="seg" style="margin-top:14px"><span class="on">Friends · 1</span><span>Requests · 1</span><span>Discover</span></div>
<div class="list" style="margin-top:14px">
  <div class="li"><span class="avatar av-a">D<span class="presence"></span></span><div class="grow"><div style="font-weight:550">demo.anna</div><div class="sub">French B2 · online now</div></div><span class="btn btn-gray sm">${I('chat', 's14')}Message</span><span class="btn btn-gray icon sm">${I('more', 's14')}</span></div>
</div>
<div class="section-h"><span>Request</span></div>
<div class="list"><div class="li"><span class="avatar av-d">D</span><div class="grow"><div style="font-weight:550">demo.david</div><div class="sub">English and French · wants to be friends</div></div><span class="btn btn-gray sm">Decline</span><span class="btn btn-filled sm">Accept</span></div></div>
<div class="section-h"><span>Recently active</span><span>Learning French like you</span></div>
<div class="list">${[['av-b', 'demo.ben', 'English and French · 2 h ago'], ['av-c', 'demo.chloe', 'German and French · yesterday'], ['av-e', 'demo.eva', 'German and French · 3 days ago']].map(([c, n, d]) => `<div class="li"><span class="avatar ${c}">${n[5].toUpperCase()}</span><div class="grow"><div style="font-weight:550">${n}</div><div class="sub">${d}</div></div><span class="btn btn-tinted sm">${I('plus', 's14')}Add friend</span></div>`).join('')}</div>` }) }));

export const messages = () =>
  screen('Écrans · 11', 'Messages', "Une liste et une conversation, dans un seul panneau. Les bulles suivent la règle concentrique (rayon 18, le coin côté expéditeur à 6). La saisie est une pilule en verre posée au-dessus du fil.",
    win({ url: U + '/chat', body: `<div class="app">${appShell({ active: 'messages', inner: '' }).replace('<main class="main"><div class="inner "></div></main>', '')}
<main class="main" style="padding:64px 24px 16px 16px">
  <div class="card" style="position:absolute;inset:64px 24px 16px 16px;border-radius:28px;display:flex;overflow:hidden;padding:8px">
    <div style="width:300px;padding:6px;border-right:.5px solid var(--hairline)" class="col gap4">
      <div class="search" style="margin:4px 4px 8px">${I('search', 's16')}<span>Search messages</span></div>
      ${[['av-a', 'demo.anna', 'Tu as fini la leçon 2 ?', '2 min', 2, true], ['av-d', 'demo.david', 'Thanks for the tip!', 'Tue', 0, false]].map(([c, n, m, t, u, on]) => `<div class="li" style="${on ? 'background:var(--fill-2)' : ''}"><span class="avatar ${c}">D${on ? '<span class="presence"></span>' : ''}</span><div class="grow"><div class="row between"><span style="font-weight:550">${n}</span><span class="t-foot muted">${t}</span></div><div class="row between"><span class="sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m}</span>${u ? `<span class="badge" style="background:var(--accent)">${u}</span>` : ''}</div></div></div>`).join('')}
    </div>
    <div class="grow col" style="position:relative">
      <div class="row gap12" style="padding:10px 16px;border-bottom:.5px solid var(--hairline)"><span class="avatar av-a">D<span class="presence"></span></span><div class="grow"><div style="font-weight:600">demo.anna</div><div class="t-foot muted">Online · French B2</div></div><span class="btn btn-gray sm">View profile</span></div>
      <div class="col gap8" style="padding:20px 24px">
        <div class="t-caption faint" style="text-align:center">Today 14:02</div>
        <div style="align-self:flex-start;max-width:70%;background:var(--fill-2);border-radius:18px 18px 18px 6px;padding:10px 14px">Salut ! Tu as commencé le français ?</div>
        <div style="align-self:flex-end;max-width:70%;background:var(--accent);color:#fff;border-radius:18px 18px 6px 18px;padding:10px 14px">Oui, je suis au niveau A1. La leçon sur les salutations est cool.</div>
        <div style="align-self:flex-start;max-width:70%;background:var(--fill-2);border-radius:18px 18px 18px 6px;padding:10px 14px">Super. Petit conseil : le soir, on dit « bonsoir », pas « bonjour ».</div>
        <div style="align-self:flex-start;max-width:70%;background:var(--fill-2);border-radius:18px 18px 18px 6px;padding:10px 14px">Tu as fini la leçon 2 ?</div>
        <div class="t-caption faint" style="align-self:flex-start;margin-left:6px">demo.anna is typing…</div>
      </div>
      <div class="glass-strong" style="position:absolute;left:16px;right:16px;bottom:12px;height:52px;border-radius:999px;display:flex;align-items:center;padding:0 6px 0 18px;gap:8px"><span class="faint grow">Write in French or English…</span><span class="btn btn-filled icon lg">${I('send', 's16')}</span></div>
    </div>
  </div>
</main></div>` }));

const settingsGroup = (title, rows) => `<div class="section-h" style="margin:18px 0 8px"><span>${title}</span></div><div class="list" style="padding:6px">${rows.map((r) => `<div class="li" style="min-height:46px">${r}</div>`).join('<div class="hr" style="margin:0 12px"></div>')}</div>`;

export const profile = () =>
  screen('Écrans · 12', 'Profil et réglages', "Le profil et les réglages fusionnent : une en-tête avec les chiffres, puis des groupes de lignes comme dans les réglages d'un téléphone. Le test de la clé IA passe dans Diagnostics, visible seulement pour les admins.",
    win({ url: U + '/profile', body: appShell({ active: 'profile', inner: `
<div class="card row gap16" style="padding:20px">
  <span class="avatar xl av-e" style="width:72px;height:72px;font-size:28px">E</span>
  <div class="grow"><div class="t-title2">eazr</div><div class="t-callout muted">endroahm@hotmail.com · joined 26 October 2026</div></div>
  <span class="btn btn-gray">${I('pen', 's14')}Edit profile</span>
</div>
<div class="row gap8" style="margin-top:12px">${[['Rank 1', '0 of 100 XP'], ['0 days', 'streak'], ['0 of 12', 'passed'], ['A1', 'French']].map(([v, k]) => `<div class="stat grow" style="padding:12px 14px"><div class="tnum" style="font-size:18px;font-weight:650;letter-spacing:-.02em">${v}</div><div class="t-foot muted">${k}</div></div>`).join('')}</div>
${settingsGroup('Security', [`${I('key', 's16 muted')}<span class="grow t-callout">Password</span><span class="t-foot muted">Changed 26 Oct</span>${I('right', 's16 muted')}`, `${I('shield', 's16 muted')}<span class="grow t-callout">Two-factor authentication</span><span class="tag warning">Off</span>${I('right', 's16 muted')}`])}
${settingsGroup('Preferences', [`${I('globe', 's16 muted')}<span class="grow t-callout">Interface language</span><span class="select" style="height:28px">English${I('updown', 's14 muted')}</span>`, `${I('moon', 's16 muted')}<span class="grow t-callout">Appearance</span><span class="seg"><span>Light</span><span>Dark</span><span class="on">System</span></span>`, `${I('clock', 's16 muted')}<span class="grow t-callout">Daily reminder at 19:00</span><span class="switch wide on"></span>`])}
<div class="row gap8" style="margin-top:16px"><span class="btn btn-danger-glass">${I('logout', 's14')}Sign out</span><span class="t-foot faint" style="margin-left:auto">Diagnostics (admins) · AI tutor: Google Gemini, gemini-4-hydrogen</span></div>` }) }));

const qr = () => {
  let s = '';
  let seed = 7;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    seed = (seed * 9301 + 49297) % 233280;
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    let on = seed / 233280 > 0.52;
    if (finder) { const lx = x % 14 > 6 ? x - 14 : x, ly = y % 14 > 6 ? y - 14 : y; const fx = x > 13 ? x - 14 : x, fy = y > 13 ? y - 14 : y; const d = Math.max(Math.abs(fx - 3), Math.abs(fy - 3)); on = d !== 2 && d <= 3; void lx; void ly; }
    if (on) s += `<rect x="${x}" y="${y}" width="1" height="1" rx=".25"/>`;
  }
  return `<svg viewBox="0 0 21 21" width="148" height="148" style="display:block" fill="var(--ink)">${s}</svg>`;
};

export const editAnd2fa = () =>
  two('Écrans · 13', 'Modifier le profil, activer la double authentification', "Les deux deviennent des panneaux au-dessus du profil, plus des pages séparées : on garde le contexte, on ferme et on y est. La 2FA tient en deux étapes numérotées.",
    win({ url: U + '/profile/edit', w: 640, body: `<div class="app" style="background:var(--canvas)"><div style="padding:48px 56px;filter:saturate(.9)"><div class="card row gap16" style="padding:20px"><span class="avatar av-e" style="width:64px;height:64px;font-size:24px">E</span><div class="grow"><div class="t-title2">eazr</div><div class="t-foot muted">endroahm@hotmail.com</div></div></div><div class="row gap8" style="margin-top:12px"><div class="stat grow" style="padding:12px"><div style="font-weight:650">Rank 1</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">0 days</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">0 of 12</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">A1</div></div></div><div class="list" style="margin-top:16px"><div class="li" style="min-height:44px"><span class="t-callout">Password</span></div><div class="li" style="min-height:44px"><span class="t-callout">Two-factor authentication</span></div><div class="li" style="min-height:44px"><span class="t-callout">Interface language</span></div><div class="li" style="min-height:44px"><span class="t-callout">Appearance</span></div><div class="li" style="min-height:44px"><span class="t-callout">Daily reminder</span></div></div></div><div style="position:absolute;inset:0;background:rgba(0,0,0,.22)"></div><div class="glass-strong float" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:440px;border-radius:28px;padding:24px">
      <div class="row between"><span class="t-title3">Edit profile</span><span class="btn btn-gray icon sm">${I('x', 's14')}</span></div>
      <div class="row gap16" style="margin-top:20px"><span class="avatar av-e" style="width:72px;height:72px;font-size:28px">E</span><div class="col gap6"><span class="btn btn-gray sm">${I('upload', 's14')}Upload a photo</span><span class="t-foot muted">PNG or JPG, up to 2 MB.</span></div></div>
      <div class="field" style="margin-top:20px"><label>Display name</label><div class="input is-focus"><span>eazr</span></div><div class="hint">Others see it on your profile and in Friends.</div></div>
      <div class="row gap8" style="margin-top:24px"><span class="btn btn-gray lg grow">Cancel</span><span class="btn btn-filled lg grow">Save</span></div>
    </div></div>` }),
    win({ url: U + '/settings/2fa', w: 640, body: `<div class="app" style="background:var(--canvas)"><div style="padding:48px 56px;filter:saturate(.9)"><div class="card row gap16" style="padding:20px"><span class="avatar av-e" style="width:64px;height:64px;font-size:24px">E</span><div class="grow"><div class="t-title2">eazr</div><div class="t-foot muted">endroahm@hotmail.com</div></div></div><div class="row gap8" style="margin-top:12px"><div class="stat grow" style="padding:12px"><div style="font-weight:650">Rank 1</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">0 days</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">0 of 12</div></div><div class="stat grow" style="padding:12px"><div style="font-weight:650">A1</div></div></div><div class="list" style="margin-top:16px"><div class="li" style="min-height:44px"><span class="t-callout">Password</span></div><div class="li" style="min-height:44px"><span class="t-callout">Two-factor authentication</span></div><div class="li" style="min-height:44px"><span class="t-callout">Interface language</span></div><div class="li" style="min-height:44px"><span class="t-callout">Appearance</span></div><div class="li" style="min-height:44px"><span class="t-callout">Daily reminder</span></div></div></div><div style="position:absolute;inset:0;background:rgba(0,0,0,.22)"></div><div class="glass-strong float" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:480px;border-radius:28px;padding:24px">
      <div class="row between"><span class="t-title3">Two-factor authentication</span><span class="btn btn-gray icon sm">${I('x', 's14')}</span></div>
      <p class="t-callout muted" style="margin-top:6px">A code from your authenticator app, on top of your password.</p>
      <div class="row gap16 start" style="margin-top:18px">
        <div class="card" style="padding:10px;border-radius:16px">${qr()}</div>
        <div class="col gap8 grow"><div class="row gap8"><span class="tag accent">1</span><span style="font-weight:600">Scan this code</span></div><p class="t-foot muted">Or type the key by hand:</p><div class="row gap6 sunken" style="border-radius:10px;padding:8px 10px"><span class="mono grow" style="font-size:12px">JBSW Y3DP EHPK 3PXP</span>${I('copy', 's14 muted')}</div></div>
      </div>
      <div class="row gap8" style="margin-top:18px"><span class="tag accent">2</span><span style="font-weight:600">Enter the 6-digit code</span></div>
      <div class="row gap8" style="margin-top:10px">${['4', '8', '1', '', '', ''].map((d, i) => `<div class="input tnum" style="width:52px;height:56px;justify-content:center;font-size:22px;font-weight:600;${i === 3 ? 'background:var(--surface);box-shadow:inset 0 0 0 1px var(--accent),0 0 0 4px var(--accent-soft)' : ''}">${d}</div>`).join('')}</div>
      <span class="btn btn-filled lg block is-disabled" style="margin-top:20px">Turn on</span>
    </div></div>` }));

export const publicAnd404 = () =>
  two('Écrans · 14', 'Profil public et page introuvable', "Le profil d'un autre apprenant montre ce qui sert à décider : sa présence, ses langues et niveaux, ses progrès. La 404 propose les deux endroits où l'on voulait sûrement aller.",
    win({ url: U + '/users/6cb9b6c0…', w: 640, body: `<div class="app"><div style="padding:56px 56px">
      <span class="btn btn-gray sm">${I('left', 's14')}Friends</span>
      <div class="row gap16" style="margin-top:20px"><span class="avatar av-a" style="width:80px;height:80px;font-size:30px">D<span class="presence" style="width:16px;height:16px;right:2px;bottom:2px;box-shadow:0 0 0 3px var(--bg)"></span></span><div class="grow"><div class="t-title1">demo.anna</div><div class="t-callout muted">Online · friends since November</div></div></div>
      <div class="row gap8" style="margin-top:18px"><span class="btn btn-filled">${I('chat', 's14')}Message</span><span class="btn btn-gray">${I('check', 's14')}Friends</span><span class="btn btn-gray icon">${I('more', 's16')}</span></div>
      <div class="section-h"><span>Courses</span></div>
      <div class="list">${[['fr', 'French', 'B2', .62, '74 of 120 passed'], ['en', 'English', 'A2', .18, '22 of 120 passed']].map(([f, n, l, p, d]) => `<div class="li"><span class="flag lg ${f}"></span><div class="grow"><div class="row gap8"><span style="font-weight:550">${n}</span><span class="tag" style="height:20px">${l}</span></div><div class="bar" style="margin-top:8px"><i style="width:${p * 100}%"></i></div></div><span class="t-foot muted" style="width:120px;text-align:right">${d}</span></div>`).join('')}</div>
      <div class="row gap8" style="margin-top:12px">${[['Rank 4', '640 XP'], ['12 days', 'streak'], ['9 of 16', 'achievements']].map(([v, k]) => `<div class="stat grow" style="padding:12px 14px"><div class="tnum" style="font-size:18px;font-weight:650">${v}</div><div class="t-foot muted">${k}</div></div>`).join('')}</div>
    </div></div>` }),
    win({ url: U + '/page-inexistante', w: 640, body: `<div class="app" style="background:var(--canvas)"><div class="col center" style="position:absolute;inset:0;align-items:center;text-align:center;padding:40px">
      <div style="position:relative;width:120px;height:96px;margin-bottom:24px"><div class="card" style="position:absolute;right:0;top:0;width:80px;height:64px;border-radius:16px;background:var(--fill-3);box-shadow:none"></div><div class="card" style="position:absolute;left:0;bottom:0;width:80px;height:64px;border-radius:16px;display:grid;place-items:center;font-weight:650;color:var(--ink-3)">?</div></div>
      <div class="t-caption muted">Error 404</div><div class="t-title1" style="margin-top:6px">This page has no other side.</div>
      <p class="t-callout muted" style="margin-top:8px;max-width:360px">The address may be mistyped, or the page has moved. Here is where most people meant to go.</p>
      <div class="row gap8" style="margin-top:22px"><span class="btn btn-filled lg">Go to Today</span><span class="btn btn-glass lg">${I('search', 's16')}Search lessons</span></div>
    </div></div>` }));

export const darkMenus = () =>
  screen('Écrans · 15', 'Mode sombre, menus ouverts', "Le même écran en sombre : les surfaces montent en clair au lieu de projeter une ombre, le verre devient fumé. Le menu des cours sort de la pilule de la barre latérale ; celui de l'XP, de la pilule d'outils.",
    win({ url: U + '/learn/fr', dark: true, body: `<div class="dark" style="position:absolute;inset:0">${appShell({ active: 'today', wide: true, dark: true, inner: `
<div class="page-title">French</div><div class="page-lead">1 of 3 lessons today. Two more for your goal.</div>
<div class="row gap16 start" style="margin-top:24px">
  <div class="col gap16" style="flex:1.6">
    <div class="card" style="padding:8px"><div style="border-radius:12px;background:var(--sunken);padding:20px"><span class="tag accent">Next up</span><div class="t-title2" style="margin-top:14px">Les pronoms sujets : je, tu, il, elle…</div><p class="t-callout muted" style="margin-top:4px">Employer je, tu, il, elle, on, nous, vous, ils et elles, et dire on à la place de nous à l'oral.</p></div><div class="row between" style="padding:12px 12px 8px"><span class="t-foot muted">About 10 minutes</span><span class="btn btn-filled lg">${I('play', 's16')}Start lesson</span></div></div>
    <div class="list">${[['done', I('check', 's16'), 'Saluer et dire au revoir', 'Passed · 92 %', '<span class="tag success">+65 XP</span>'], ['now', '2', 'Les pronoms sujets', 'Grammar · 10 min', '<span class="btn btn-filled sm">Start</span>'], ['', '3', "L'alphabet et les accents", 'Vocabulary · 10 min', '<span class="btn btn-gray sm">Start</span>']].map(([s, n, t, d, a]) => `<div class="lesson"><span class="num ${s}">${n}</span><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>${a}</div>`).join('')}</div>
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:18px"><div class="row gap16"><div class="ring" style="--p:.33;width:60px;height:60px"><span class="tnum" style="font-size:13px">1/3</span></div><div><div style="font-weight:600">Daily goal</div><div class="t-foot muted">30 minutes, 3 lessons</div></div></div></div>
    <div class="card" style="padding:18px"><div class="row between"><span class="t-caption muted">Today's challenge</span><span class="tag success">${I('check', 's14')}Done</span></div><div style="font-weight:600;margin-top:8px">Score 90 % or more in a lesson.</div></div>
  </div>
</div>`, toolbarOpts: { streak: 1, xp: '65 / 100' } })}
  <div class="menu glass-strong float" style="position:absolute;left:18px;top:104px;z-index:4">
    <div class="mh">Your courses</div>
    <div class="mi on"><span class="flag fr"></span><span class="grow">French</span><span class="t-foot muted">A1</span>${I('check', 's16')}</div>
    <div class="mi"><span class="flag de"></span><span class="grow">German</span><span class="t-foot muted">not started</span></div>
    <div class="sep"></div><div class="mi">${I('plus', 's16 muted')}Add a language</div>
  </div>
  <div class="glass-strong float" style="position:absolute;right:12px;top:60px;width:260px;border-radius:20px;padding:14px;z-index:4">
    <div class="row between"><span style="font-weight:600">Rank 1</span><span class="t-foot muted tnum">65 / 100 XP</span></div><div class="bar" style="margin-top:8px"><i style="width:65%"></i></div>
    <div class="t-foot muted" style="margin-top:10px">35 XP to Rank 2. Today: +10 lesson, +25 score, +30 challenge.</div>
    <span class="btn btn-gray sm block" style="margin-top:12px">See achievements</span>
  </div>
</div>` }));

export const all = [landing, auth, onboarding, today, lessons, lessonDetail, play, results, achievements, friends, messages, profile, editAnd2fa, publicAnd404, darkMenus];
