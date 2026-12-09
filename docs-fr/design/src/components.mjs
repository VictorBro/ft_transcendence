import { I, sheet, sidebar, toolbar, wordmark } from './helpers.mjs';

const cell = (inner, cap = '') => `<div class="col gap8" style="align-items:flex-start">${inner}${cap ? `<span class="spec">${cap}</span>` : ''}</div>`;

export const buttons = () =>
  sheet({
    kicker: 'Composants · 1',
    title: 'Boutons',
    lead: "Toujours une pilule, en 28, 32 ou 40. Le bouton rempli est l'action principale, un seul par écran ; toutes les autres actions sont en verre, avec au besoin un libellé teinté. Une icône seule fait un cercle.",
    body: `
<div class="row gap16" style="align-items:flex-start">
  <div class="card" style="flex:1.5;padding:24px 28px">
    <table style="border-collapse:collapse;width:100%">
      <tr class="spec"><td style="padding:0 0 12px;width:120px"></td><td>sm · 28</td><td>md · 32</td><td>lg · 40</td></tr>
      ${[
        ['Rempli', 'btn-filled', 'Continue'],
        ['Verre', 'btn-glass', 'Cancel'],
        ['Verre teinté', 'btn-tinted', 'Add friend'],
        ['Texte', 'btn-plain', 'Change level'],
        ['Destructif', 'btn-danger', 'Remove'],
        ['Destructif verre', 'btn-danger-glass', 'Sign out'],
      ]
        .map(
          ([n, cls, l]) => `<tr style="border-top:.5px solid var(--hairline)"><td style="padding:12px 0;font-size:13px;font-weight:550">${n}</td>${['sm', '', 'lg'].map((s) => `<td><span class="btn ${cls} ${s}">${l}</span></td>`).join('')}</tr>`,
        )
        .join('')}
    </table>
    <div class="hr" style="margin:12px 0 18px"></div>
    <div class="label" style="margin-bottom:14px">États · rempli et verre</div>
    <div class="row gap16 wrap">
      ${cell('<span class="btn btn-filled">Continue</span>', 'repos')}
      ${cell('<span class="btn btn-filled is-hover">Continue</span>', 'survol −4 %')}
      ${cell('<span class="btn btn-filled is-pressed">Continue</span>', 'appui · 0,97')}
      ${cell('<span class="btn btn-filled is-focus">Continue</span>', 'focus clavier')}
      ${cell('<span class="btn btn-filled is-disabled">Continue</span>', 'désactivé 38 %')}
      ${cell('<span class="btn btn-filled"><span class="spinner"></span>Saving</span>', 'en cours')}
      ${cell('<span class="btn btn-glass is-pressed">Cancel</span>', 'verre appuyé')}
    </div>
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:24px">
      <div class="label" style="margin-bottom:14px">Avec icône, icône seule</div>
      <div class="row gap12 wrap">
        <span class="btn btn-filled lg">${I('play', 's16')}Start lesson</span>
        <span class="btn btn-glass lg">${I('volume', 's16')}Listen</span>
        <span class="btn btn-gray">${I('plus', 's16')}Add a language</span>
      </div>
      <div class="row gap12" style="margin-top:14px">
        <span class="btn btn-filled icon lg">${I('arrow')}</span><span class="btn btn-glass icon lg">${I('volume')}</span><span class="btn btn-gray icon">${I('more')}</span><span class="btn btn-gray icon sm">${I('x', 's14')}</span><span class="btn btn-tinted icon">${I('send', 's16')}</span>
      </div>
    </div>
    <div style="height:330px;border-radius:20px;position:relative;overflow:hidden;background:#0d2a6b;padding:24px;color:#fff">
      <div style="position:absolute;inset:0;background:radial-gradient(120% 90% at 10% 10%,#2b5cff 0,transparent 55%),radial-gradient(90% 80% at 100% 100%,#17a058 0,transparent 60%);opacity:.9"></div>
      <div style="position:relative" class="col gap12">
        <div class="t-caption" style="opacity:.75">Sur un contenu en couleur : le verre prend la teinte du fond</div>
        <div class="row gap12 wrap dark" style="color:var(--ink)">
          <span class="btn btn-glass lg">Cancel</span><span class="btn btn-filled lg">Continue</span><span class="btn btn-danger lg">Delete</span><span class="btn btn-glass icon lg">${I('volume')}</span>
        </div>
        <div class="row gap12 wrap">
          <span class="btn btn-glass lg">Not now</span><span class="btn lg" style="background:#fff;color:#0b0b0c">Got it</span>
        </div>
      </div>
    </div>
    <div class="card" style="padding:18px 24px"><p class="note"><b>Règle.</b> Un libellé est un verbe à l'infinitif anglais : Start, Continue, Check, Save. Pas de « Click here », pas de point final.</p></div>
  </div>
</div>`,
  });

export const fields = () =>
  sheet({
    kicker: 'Composants · 2',
    title: 'Champs et contrôles',
    lead: "Les champs de saisie ont un rayon de 12 (ce sont des lignes, pas des boutons) ; tout ce qui se choisit ou se cherche est une pilule. Le focus est un anneau bleu de 1 px et un halo doux.",
    body: `
<div class="row gap16" style="align-items:flex-start">
  <div class="card col gap16" style="flex:1;padding:24px">
    <div class="label">Texte</div>
    <div class="field"><label>Email</label><div class="input"><span class="ph">you@example.com</span></div></div>
    <div class="field"><label>Email</label><div class="input is-focus"><span>endroahm@hot</span><span style="width:1.5px;height:18px;background:var(--accent);margin-left:-6px"></span></div></div>
    <div class="field"><label>Email</label><div class="input is-error"><span>eazr</span><span class="trail" style="color:var(--danger)">${I('alert', 's16')}</span></div><div class="err">That isn't an email address yet: it needs an @ and a domain.</div></div>
    <div class="field"><label>Password</label><div class="input"><span style="letter-spacing:2px">••••••••••••</span><span class="trail">${I('eye', 's16')}</span></div><div class="hint">At least 12 characters, with an uppercase letter, a lowercase letter and a digit.</div></div>
    <div class="field"><label>Password strength</label><div class="row gap4">${[1, 1, 1, 0].map((x) => `<div class="bar grow ${x ? 'success' : ''}" style="height:4px"><i style="width:${x ? 100 : 0}%"></i></div>`).join('')}</div><div class="hint">Strong enough. Add a symbol to make it stronger.</div></div>
  </div>
  <div class="card col gap16" style="flex:1;padding:24px">
    <div class="label">Recherche, sélection</div>
    <div class="search lg">${I('search', 's16')}<span>Search a title or a word</span><span class="kbd">/</span></div>
    <div class="search" style="background:var(--surface);box-shadow:inset 0 0 0 1px var(--accent),0 0 0 4px var(--accent-soft);color:var(--ink)">${I('search', 's16')}<span>être</span><span class="btn btn-gray icon sm" style="--h:20px;margin-left:auto">${I('x', 's14')}</span></div>
    <div class="row gap8 wrap"><span class="select"><span class="flag fr"></span>French${I('updown', 's14 muted')}</span><span class="select">A1${I('updown', 's14 muted')}</span><span class="select">Order${I('updown', 's14 muted')}</span></div>
    <div class="label" style="margin-top:6px">Segmenté</div>
    <div class="seg"><span class="on">10 min</span><span>30 min</span><span>60 min</span></div>
    <div class="seg lg block"><span>All</span><span class="on">Grammar</span><span>Vocabulary</span><span>Reading</span></div>
    <div class="label" style="margin-top:6px">Pas à pas</div>
    <div class="stepper"><span class="btn btn-plain icon" style="color:var(--ink)">${I('minus', 's16')}</span><b class="tnum">30 min</b><span class="btn btn-plain icon" style="color:var(--ink)">${I('plus', 's16')}</span></div>
  </div>
  <div class="card col gap16" style="flex:1;padding:24px">
    <div class="label">Interrupteurs, cases, curseur</div>
    ${[['Daily reminder', 'switch wide on'], ['Sound effects', 'switch wide'], ['Show translations', 'switch wide on']].map(([l, c]) => `<div class="row between"><span class="t-callout">${l}</span><span class="${c}"></span></div>`).join('')}
    <div class="hr"></div>
    ${[['Not started', 'on', '12'], ['Not passed yet', '', '0'], ['Passed', '', '0']].map(([l, c, n]) => `<div class="row gap12"><span class="check ${c}">${c ? I('check', 's14') : ''}</span><span class="t-callout grow">${l}</span><span class="t-foot muted tnum">${n}</span></div>`).join('')}
    <div class="hr"></div>
    ${[['Bonjour', 'on'], ['Bonsoir', ''], ['Au revoir', '']].map(([l, c]) => `<div class="row gap12"><span class="radio ${c}"></span><span class="t-callout">${l}</span></div>`).join('')}
    <div class="hr"></div>
    <div class="row between t-callout"><span>Speaking speed</span><span class="muted tnum">0.9×</span></div>
    <div class="slider"><div class="rail"><i style="width:45%"></i></div><div class="thumb" style="left:45%"></div></div>
  </div>
</div>`,
  });

export const navigation = () =>
  sheet({
    kicker: 'Composants · 3',
    title: 'Navigation',
    lead: "Une barre latérale en verre qui flotte à 8 px du bord, comme dans Glisse ; elle remplace l'en-tête et le menu hamburger. En haut à droite, une pilule d'outils garde la série, l'XP, la langue et le thème toujours visibles.",
    body: `
<div class="row gap16" style="align-items:stretch;flex:1;max-height:770px">
  <div style="width:290px;border-radius:28px;background:var(--canvas);position:relative;flex:none;box-shadow:inset 0 0 0 .5px var(--ring)">
    ${sidebar('today', { unread: 2 }).replace('class="side glass"', 'class="side glass" style="width:auto;right:8px"')}
  </div>
  <div class="col gap16" style="flex:1">
    <div class="row gap16" style="align-items:stretch">
      <div class="card" style="flex:1;padding:24px;position:relative;height:250px;background:var(--canvas)">
        <div class="label">Pilule d'outils</div>
        <div style="position:relative;height:60px;margin-top:20px">${toolbar({ streak: 3, xp: '140 / 300' }).replace('class="toolbar glass"', 'class="toolbar glass" style="position:static;display:inline-flex"')}</div>
        <p class="note" style="margin-top:8px">Série, XP vers le rang suivant, langue de l'interface, thème clair ou sombre. Chaque élément ouvre un petit menu.</p>
      </div>
      <div class="card" style="flex:1.1;padding:24px;height:250px;background:var(--canvas);position:relative">
        <div class="label">Menu (cours)</div>
        <div class="menu glass-strong float" style="position:absolute;left:24px;top:56px">
          <div class="mh">Your courses</div>
          <div class="mi on"><span class="flag fr"></span><span class="grow">French</span><span class="t-foot muted">A1</span>${I('check', 's16')}</div>
          <div class="mi"><span class="flag de"></span><span class="grow">German</span><span class="t-foot muted">B1</span></div>
          <div class="sep"></div>
          <div class="mi">${I('plus', 's16 muted')}Add a language</div>
        </div>
        <div class="menu glass-strong float" style="position:absolute;right:24px;top:56px;width:200px">
          <div class="mi">${I('user', 's16 muted')}Profile</div>
          <div class="mi">${I('shield', 's16 muted')}Security</div>
          <div class="sep"></div>
          <div class="mi danger">${I('logout', 's16')}Sign out</div>
        </div>
      </div>
    </div>
    <div class="row gap16" style="align-items:stretch;flex:1">
      <div class="card" style="flex:1;padding:24px;background:var(--canvas);position:relative;overflow:hidden">
        <div class="label">Barre d'onglets mobile</div>
        <div class="tabbar glass" style="position:absolute;left:24px;right:24px;bottom:24px">
          <div class="tab on">${I('today', 's20')}Today</div><div class="tab">${I('book', 's20')}Lessons</div><div class="tab">${I('trophy', 's20')}Progress</div><div class="tab">${I('users', 's20')}Friends</div><div class="tab">${I('user', 's20')}Me</div>
        </div>
        <p class="note" style="margin-top:8px;max-width:420px">Elle flotte à 16 px des bords, en pilule ; l'onglet actif est une pilule plus petite à 4 px d'écart. Messages vit dans Friends, comme une conversation vit avec une personne.</p>
      </div>
      <div class="card col gap12" style="flex:.8;padding:24px">
        <div class="label">Retour, fil</div>
        <span class="btn btn-gray sm" style="align-self:flex-start">${I('left', 's14')}Lessons</span>
        <div class="row gap6 t-foot muted"><span>French</span>${I('right', 's14')}<span>A1</span>${I('right', 's14')}<span style="color:var(--ink)">Saluer et dire au revoir</span></div>
        <div class="hr"></div>
        <div class="label">Onglets de page</div>
        <div class="seg"><span class="on">Overview</span><span>Vocabulary</span><span>Discussion</span></div>
      </div>
    </div>
  </div>
</div>`,
  });

export const content = () =>
  sheet({
    kicker: 'Composants · 4',
    title: 'Contenu et retours',
    lead: "Une ligne de leçon dit toujours trois choses : où on en est (la pastille), de quoi ça parle, ce qu'on peut faire. Les mêmes états partout : pas commencé, en cours, réussi, pas encore réussi, bientôt.",
    body: `
<div class="row gap16" style="align-items:flex-start">
  <div class="col gap16" style="flex:1.25">
    <div class="list">
      ${[
        ['done', I('check', 's16'), 'Saluer et dire au revoir', 'Everyday phrases · 10 min', '<span class="tag success">Passed · 92 %</span>'],
        ['now', '2', 'Les pronoms sujets : je, tu, il, elle…', 'Grammar · 3 of 6 steps', '<span class="btn btn-filled sm">Resume</span>'],
        ['', '3', "L'alphabet et les accents", 'Vocabulary · 10 min', '<span class="btn btn-gray sm">Start</span>'],
        ['warn', '4', 'Le verbe être au présent', 'Grammar · best 58 %, 70 % to pass', '<span class="tag warning">Not passed yet</span>'],
        ['soon', I('lock', 's14'), 'Les nombres de 0 à 100', 'Vocabulary · coming soon', '<span class="tag">Soon</span>'],
      ]
        .map(
          ([s, n, t, d, a], i) => `<div class="lesson" style="${i === 1 ? 'background:var(--fill-2)' : ''};${s === 'soon' ? 'opacity:.5' : ''}"><span class="num ${s === 'done' ? 'done' : s === 'now' ? 'now' : ''}" style="${s === 'warn' ? 'background:var(--warning-soft);color:var(--warning)' : ''}">${n}</span><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>${a}</div>`,
        )
        .join('')}
    </div>
    <div class="row gap16" style="align-items:stretch">
      <div class="stat grow"><div class="row between"><div><div class="v tnum">7<span class="muted" style="font-size:18px"> / 12</span></div><div class="k">Passed, 10 needed for A2</div></div><div class="ring" style="--p:.58;--c:var(--success)"><span class="tnum">58</span></div></div></div>
      <div class="stat grow"><div class="v tnum row gap6"><span style="color:var(--warning)">${I('flame', 's24')}</span>3 days</div><div class="k">Best streak: 9 days</div></div>
      <div class="stat grow"><div class="v tnum">140</div><div class="k">XP · 160 to Rank 3</div><div class="bar" style="margin-top:10px"><i style="width:47%"></i></div></div>
    </div>
    <div class="row gap8 wrap"><span class="tag">Not started</span><span class="tag accent">In progress</span><span class="tag success"><span class="dot"></span>Passed</span><span class="tag warning">Not passed yet</span><span class="tag danger">Wrong</span><span class="tag">Grammar</span><span class="tag">A1</span><span class="badge">2</span></div>
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:8px">
      <div class="li"><span class="avatar av-a">D<span class="presence"></span></span><div class="grow"><div style="font-weight:550">demo.anna</div><div class="sub">French A2 · online</div></div><span class="btn btn-gray sm">${I('chat', 's14')}Message</span><span class="btn btn-gray icon sm">${I('more', 's14')}</span></div>
      <div class="li"><span class="avatar av-c">D</span><div class="grow"><div style="font-weight:550">demo.chloe</div><div class="sub">German and French</div></div><span class="btn btn-tinted sm">${I('plus', 's14')}Add friend</span></div>
    </div>
    <div class="card" style="padding:18px;display:flex;gap:14px;align-items:flex-start;background:var(--canvas)">
      <div class="card" style="width:96px;padding:12px;text-align:center;border-radius:16px"><div class="ring" style="--p:1;--c:var(--warning);margin:0 auto;width:48px;height:48px"><span>${I('flame', 's16')}</span></div><div class="t-caption" style="margin-top:8px">3-day streak</div></div>
      <div class="card" style="width:96px;padding:12px;text-align:center;border-radius:16px;opacity:.55"><div class="ring" style="--p:.3;margin:0 auto;width:48px;height:48px"><span>${I('trophy', 's16')}</span></div><div class="t-caption" style="margin-top:8px">10 passed</div></div>
      <div class="grow"><div class="t-callout" style="font-weight:600">Tuile de succès</div><div class="t-foot muted">Gagné : anneau plein, couleur de la famille. Pas encore : 55 % d'opacité, anneau qui montre l'avancée.</div></div>
    </div>
    <div class="row gap12">
      <div class="glass-strong float row gap12" style="border-radius:999px;padding:6px 6px 6px 14px;flex:1"><span style="color:var(--success)">${I('check', 's16')}</span><span class="t-callout grow">Saved. Your name is now eazr.</span><span class="btn btn-gray sm">Undo</span></div>
    </div>
    <div class="glass-strong float" style="border-radius:28px;padding:20px">
      <div class="t-title3">Remove demo.anna?</div>
      <p class="t-callout muted" style="margin-top:6px">You'll stop seeing each other's progress. Your messages stay.</p>
      <div class="row gap8" style="margin-top:18px"><span class="btn btn-gray lg grow">Cancel</span><span class="btn btn-danger lg grow">Remove</span></div>
      <div class="spec" style="margin-top:10px">dialogue · r 28 → inset 20 → boutons pilule</div>
    </div>
  </div>
</div>`,
  });
