import { I, mark, wordmark, sheet } from './helpers.mjs';

const flashcards = (scale = 1) => `
<div style="position:relative;width:${520 * scale}px;height:${420 * scale}px">
  <div class="card" style="position:absolute;right:0;top:0;width:${380 * scale}px;height:${280 * scale}px;border-radius:${28 * scale}px;background:var(--accent);box-shadow:0 0 0 .5px rgba(0,0,0,.12),0 20px 50px rgba(43,92,255,.25);color:#fff;padding:${28 * scale}px;display:flex;flex-direction:column;justify-content:space-between">
    <div class="row between" style="font-size:${13 * scale}px;opacity:.8;font-weight:500"><span>Verso</span><span>English</span></div>
    <div style="font-size:${46 * scale}px;font-weight:650;letter-spacing:-0.04em;align-self:flex-end">Hello</div>
  </div>
  <div class="card" style="position:absolute;left:0;bottom:0;width:${380 * scale}px;height:${280 * scale}px;border-radius:${28 * scale}px;padding:${28 * scale}px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 0 0 .5px var(--ring),0 24px 60px rgba(0,0,0,.14)">
    <div class="row between" style="font-size:${13 * scale}px;color:var(--ink-2);font-weight:500"><span class="row gap6"><span class="flag fr" style="width:${18 * scale}px;height:${13 * scale}px"></span>Français · A1</span><span>Recto</span></div>
    <div>
      <div style="font-size:${54 * scale}px;font-weight:650;letter-spacing:-0.045em;line-height:1">Bonjour</div>
      <div class="row gap8" style="margin-top:${14 * scale}px"><span class="btn btn-gray sm">${I('volume', 's14')}Listen</span><span class="btn btn-gray sm">${I('restart', 's14')}Flip</span></div>
    </div>
  </div>
</div>`;

export const cover = () =>
  sheet({
    cls: 'canvas',
    body: `
<div class="row between" style="height:100%;align-items:stretch">
  <div class="col between" style="width:620px;padding:8px 0 40px">
    ${wordmark(30)}
    <div>
      <div class="label" style="margin-bottom:16px">ft_transcendence · refonte complète</div>
      <h1 class="t-display" style="font-size:84px">Système de design</h1>
      <p class="t-lead" style="margin-top:20px;max-width:540px">La nouvelle identité de l'application d'apprentissage des langues : un nom, un logo, des règles, chaque composant et chaque écran redessinés. Rien dans l'application n'est modifié ; ce dossier est la cible.</p>
    </div>
    <div class="row gap24 t-foot muted">
      <span>Version 1</span><span>3 décembre 2026</span><span>Écrans de référence : <span class="mono">docs-fr/shots/</span></span>
    </div>
  </div>
  <div class="col center" style="padding-right:24px">${flashcards(1.1)}</div>
</div>`,
  });

export const contents = () =>
  sheet({
    kicker: 'Sommaire',
    title: 'Ce que contient ce dossier',
    lead: "Lu dans l'ordre, il va du plus général au plus concret : la marque, les règles, les composants, puis chaque page de l'application telle qu'elle doit être refaite.",
    body: `
<div class="row gap24 start" style="margin-top:8px">
  ${[
    ['Marque', [['03', 'Le nom'], ['04', 'Le logo'], ['05', 'Principes']]],
    ['Fondations', [['06', 'Rayons concentriques'], ['07', 'Couleur'], ['08', 'Typographie'], ['09', 'Surfaces, verre, espacement']]],
    ['Composants', [['10', 'Boutons'], ['11', 'Champs et contrôles'], ['12', 'Navigation'], ['13', 'Contenu et retours']]],
    ['Écrans desktop', [['14', 'Accueil public'], ['15', 'Connexion, inscription'], ['16', 'Onboarding, placement'], ['17', "Aujourd'hui"], ['18', 'Toutes les leçons'], ['19', 'Fiche de leçon'], ['20', 'Lecteur de leçon'], ['21', 'Résultats'], ['22', 'Succès'], ['23', 'Amis'], ['24', 'Messages'], ['25', 'Profil et réglages'], ['26', 'Modifier le profil, 2FA'], ['27', 'Profil public, 404'], ['28', 'Mode sombre, menus']]],
    ['Mobile et suite', [['29', 'Mobile : apprendre'], ['30', 'Mobile : le reste'], ['31', 'Ce qu\'on refait, page par page'], ['32', 'Passer au code']]],
  ]
    .map(
      ([h, items]) => `<div class="list grow" style="padding:8px">
      <div class="label" style="padding:10px 12px 6px">${h}</div>
      ${items.map(([n, t]) => `<div class="li" style="min-height:38px;padding:7px 12px"><span class="mono faint tnum" style="width:22px">${n}</span><span class="t-callout">${t}</span></div>`).join('')}
    </div>`,
    )
    .join('')}
</div>`,
  });

export const name = () =>
  sheet({
    kicker: 'Marque · 1',
    title: 'Le nom : Verso',
    lead: "Une carte de vocabulaire a deux faces. Le recto montre le mot, le verso montre ce qu'il veut dire. Apprendre une langue, c'est passer de l'un à l'autre, et c'est ce que l'application fait à chaque exercice.",
    body: `
<div class="row gap32 start" style="flex:1">
  <div class="col gap16" style="width:560px">
    <div class="card" style="padding:28px">
      <div class="label">Pourquoi ce nom marche</div>
      <div class="col gap16" style="margin-top:16px">
        ${[
          ['Il dit le produit', 'Recto, verso : le mot et son sens. Les flashcards sont le premier exercice de chaque leçon.'],
          ['Il se lit partout', 'Même orthographe et presque même son en français, anglais, allemand, italien et espagnol, les langues que l\'app enseigne ou enseignera.'],
          ['Il est court', 'Cinq lettres, deux syllabes. Il tient dans un onglet, une icône, une notification.'],
          ['Il laisse ft_transcendence à sa place', "Le nom du projet reste dans le dépôt et dans le pied de page ; le produit, lui, s'appelle Verso."],
        ]
          .map(([t, d]) => `<div class="row gap12 start"><span class="check on" style="margin-top:2px">${I('check', 's14')}</span><div><div style="font-weight:600">${t}</div><div class="t-callout muted">${d}</div></div></div>`)
          .join('')}
      </div>
    </div>
    <div class="card" style="padding:24px 28px">
      <div class="label">Phrase de marque</div>
      <div class="t-title2" style="margin-top:10px">Every word has another side.</div>
      <div class="t-callout muted" style="margin-top:4px">FR : Chaque mot a un verso. · DE : Jedes Wort hat eine Rückseite.</div>
    </div>
  </div>
  <div class="col gap16 grow">
    <div class="card" style="padding:28px">
      <div class="label">Le ton</div>
      <p class="t-callout muted" style="margin-top:8px">Un bon prof particulier : calme, précis, qui dit ce qui se passe et ce qu'on peut faire. Pas d'exclamation, pas d'emoji, pas de jargon. Les chiffres sont exacts.</p>
      <div class="col gap8" style="margin-top:18px">
        ${[
          ['Reach your daily goal to start a streak.', '0 of 3 lessons today. The next one takes 10 minutes.'],
          ['Learn a language with a tutor that adapts to you!', 'Lessons that follow your level, and a tutor that explains your mistakes.'],
          ['Oops! Something went wrong.', "We couldn't save your answer. Check your connection, then try again."],
          ['Enter a valid email address', 'That isn\'t an email address yet: it needs an @ and a domain.'],
        ]
          .map(
            ([bad, good]) => `<div class="row gap12" style="align-items:stretch">
          <div class="grow sunken" style="border-radius:12px;padding:10px 14px"><div class="t-caption" style="color:var(--danger)">Avant</div><div class="t-callout muted">${bad}</div></div>
          <div class="grow" style="border-radius:12px;padding:10px 14px;background:var(--success-soft)"><div class="t-caption" style="color:var(--success)">Verso</div><div class="t-callout">${good}</div></div>
        </div>`,
          )
          .join('')}
      </div>
    </div>
    <div class="card" style="padding:20px 28px" >
      <div class="row between"><div><div class="label">Langue de l'interface dans ce dossier</div><div class="t-callout muted" style="margin-top:4px">Les maquettes sont en anglais, comme les captures de <span class="mono">docs-fr/shots/</span>, pour comparer page à page. Les textes du dossier sont en français.</div></div></div>
    </div>
  </div>
</div>`,
  });

export const logo = () =>
  sheet({
    kicker: 'Marque · 2',
    title: 'Le logo',
    lead: "Deux cartes posées l'une sur l'autre : le recto devant, le verso derrière, décalé. La lettre v est tracée dans la carte du dessus. Les deux cartes ont le même rayon et le même décalage sur les deux axes ; la découpe entre elles fait 3 unités.",
    body: `
<div class="row gap16" style="align-items:stretch;height:330px">
  <div class="card col center" style="flex:1.3;align-items:center;gap:20px">${mark(132)}<span class="spec">Symbole · fond clair</span></div>
  <div class="col center dark" style="flex:1;align-items:center;gap:20px;background:#0b0b0c;border-radius:20px">${mark(96, 'dark')}<span class="spec" style="color:rgba(255,255,255,.4)">Fond sombre</span></div>
  <div class="col center" style="flex:1;align-items:center;gap:20px;background:var(--accent);border-radius:20px"><img src="assets/verso-app-icon.svg" width="112" height="112" alt="" style="border-radius:26px;box-shadow:0 10px 30px rgba(0,0,0,.2)"><span class="spec" style="color:rgba(255,255,255,.7)">Icône d'app · 1024</span></div>
  <div class="card col center" style="flex:1;align-items:center;gap:20px">${mark(96, 'mono')}<span class="spec">Une couleur</span></div>
</div>
<div class="row gap16" style="align-items:stretch;margin-top:16px;flex:1;max-height:330px">
  <div class="card col center" style="flex:1.3;align-items:center;gap:22px">${wordmark(56)}<span class="spec">Logotype · Geist 650, approche −0,045 em, toujours en minuscules</span></div>
  <div class="card" style="flex:1;padding:24px;position:relative">
    <div class="label">Construction</div>
    <svg viewBox="0 0 64 64" width="210" height="210" style="display:block;margin:12px auto 0;overflow:visible">
      <g stroke="var(--accent)" stroke-width=".25" fill="none" stroke-dasharray="1 1"><path d="M0 4h64M0 20h64M0 44h64M0 60h64M4 0v64M20 0v64M44 0v64M60 0v64"/></g>
      <rect x="20" y="4" width="40" height="40" rx="12" fill="var(--accent)" opacity=".22"/>
      <rect x="4" y="20" width="40" height="40" rx="12" fill="none" stroke="var(--ink)" stroke-width=".6"/>
      <path d="M15.5 33.5 24 46.5l8.5-13" fill="none" stroke="var(--ink)" stroke-width=".6" stroke-linecap="round"/>
      <circle cx="16" cy="32" r="12" fill="none" stroke="var(--accent)" stroke-width=".35"/>
    </svg>
    <div class="spec" style="text-align:center;margin-top:6px">cartes 40 × 40 · rayon 12 · décalage 16 · découpe 3</div>
  </div>
  <div class="card" style="flex:1;padding:24px">
    <div class="label">Règles</div>
    <div class="col gap12 t-callout" style="margin-top:14px">
      <div class="row gap12"><span class="row" style="width:56px;justify-content:center">${mark(16)}</span><span><b>16 px</b> minimum. En dessous, le favicon passe à la carte seule.</span></div>
      <div class="row gap12"><span class="row" style="width:56px;justify-content:center">${mark(32)}</span><span>Marge libre autour : un quart de la largeur.</span></div>
      <div class="row gap12 muted"><span class="row" style="width:56px;justify-content:center">${I('x', 's20')}</span><span>Ne pas le tourner, l'ombrer, le mettre en dégradé ni changer le bleu.</span></div>
    </div>
  </div>
</div>`,
  });

export const principles = () =>
  sheet({
    kicker: 'Marque · 3',
    title: 'Six principes',
    lead: "Ils viennent de la logique de Glisse (le « Liquid Glass » d'Apple pour le web) appliquée à une app d'apprentissage. Chaque écran de ce dossier les respecte ; une maquette qui en casse un est fausse.",
    body: `
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;flex:1;max-height:740px">
  ${[
    ['1', 'Le contenu, puis le verre', "Le verre est réservé à ce qui flotte au-dessus du contenu : la barre latérale, la barre d'outils, les menus, la barre d'onglets mobile, les panneaux. Il a toujours quelque chose derrière lui, le contenu qui défile dessous : sur une page vide, ce ne serait qu'un contour. Les leçons et le texte reposent sur des surfaces opaques.",
      `<div style="position:relative;height:110px"><div class="col gap6" style="padding:10px 0 0 60px">${['Saluer et dire au revoir', 'Les pronoms sujets', "L'alphabet et les accents", 'Le verbe être au présent'].map((t) => `<div class="t-foot" style="padding:4px 10px;border-radius:8px;background:var(--fill-1)">${t}</div>`).join('')}</div><div class="glass" style="position:absolute;left:0;top:0;bottom:0;width:120px;border-radius:16px"></div></div>`],
    ['2', 'Rayons concentriques', "Un élément posé dans un autre a un rayon égal au rayon du parent moins l'écart entre eux. Les coins restent parallèles, comme les contours d'un même objet.",
      `<div style="position:relative;height:110px;display:grid;place-items:center"><div style="width:200px;height:104px;border-radius:28px;box-shadow:inset 0 0 0 1px var(--ring);padding:8px"><div style="height:100%;border-radius:20px;background:var(--fill-2);padding:8px"><div style="height:100%;border-radius:12px;background:var(--surface);box-shadow:var(--e-raised)"></div></div></div></div>`],
    ['3', 'Une seule couleur pour agir', "Le bleu Verso signale ce qu'on peut faire et ce qui est choisi, rien d'autre. Le vert veut dire réussi, l'ambre la série et l'attention, le rouge l'erreur et ce qui détruit.",
      `<div class="row gap8" style="height:110px"><span class="btn btn-filled lg">Continue</span><span class="tag success">Passed</span><span class="tag warning">${I('flame', 's14')}3 days</span><span class="tag danger">Wrong</span></div>`],
    ['4', 'Pilules pour agir, cartes pour lire', 'Tout ce qui se clique a des bouts ronds : boutons, champs de recherche, sélecteurs, onglets. Tout ce qui se lit est une carte à coins de 20. On sait ce qui se touche avant de le toucher.',
      `<div class="row gap12" style="height:110px"><div class="card" style="width:150px;height:84px;padding:12px"><div class="t-foot" style="font-weight:600">Lesson 4</div><div class="t-caption muted">Le verbe être</div></div><div class="col gap8"><span class="btn btn-glass">Open</span><span class="seg"><span class="on">Day</span><span>Week</span></span></div></div>`],
    ['5', "Des bords d'un demi-pixel", "Pas de bordure grise de 1 px. Une surface se détache par un anneau de 0,5 px et une ombre d'un pixel ; le verre ajoute un reflet clair en haut. Résultat : net, jamais lourd.",
      `<div class="row gap16" style="height:110px"><div style="width:120px;height:72px;border-radius:16px;border:1px solid #c9c9cc;display:grid;place-items:center" class="t-caption muted">1 px gris</div><div class="card" style="width:120px;height:72px;border-radius:16px;display:grid;place-items:center"><span class="t-caption">0,5 px + ombre</span></div></div>`],
    ['6', 'Pas de décor', "Ni dégradé décoratif, ni emoji, ni illustration générique, ni étincelles, ni titres en capitales. L'image, c'est le produit : une vraie carte, une vraie leçon, un vrai chiffre.",
      `<div class="row gap12" style="height:110px"><div class="col center" style="align-items:center;width:130px;height:80px;border-radius:16px;background:linear-gradient(135deg,#a855f7,#ec4899);color:#fff;font-weight:700;opacity:.35;text-decoration:line-through">AI POWERED</div><div class="card col center" style="width:150px;height:80px;padding:12px"><div class="t-caption muted">Passed</div><div style="font-size:22px;font-weight:650;letter-spacing:-.03em">7 of 12</div></div></div>`],
  ]
    .map(
      ([n, t, d, demo]) => `<div class="card col" style="padding:24px;gap:10px"><div class="row gap8"><span class="mono faint">${n}</span><span class="t-title3">${t}</span></div><p class="t-callout muted" style="min-height:84px">${d}</p><div style="margin-top:auto">${demo}</div></div>`,
    )
    .join('')}
</div>`,
  });

export const concentric = () =>
  sheet({
    kicker: 'Fondations · 1',
    title: 'Rayons concentriques',
    lead: "La règle qui donne à tout l'ensemble son air d'objet unique. On ne choisit jamais un rayon à l'œil : on part du contenant et on soustrait l'écart.",
    body: `
<div class="row gap24" style="align-items:stretch;flex:1;max-height:600px">
  <div class="card" style="flex:1.45;padding:28px;position:relative">
    <div class="row between"><div class="label">Du plus grand au plus petit</div><div class="mono" style="font-size:15px">r<sub>enfant</sub> = r<sub>parent</sub> − écart</div></div>
    <div style="position:relative;margin:40px auto 0;width:560px;height:420px;border-radius:28px;background:var(--canvas);box-shadow:inset 0 0 0 1px var(--ring)">
      <span class="dim" style="left:-4px;top:-22px">fenêtre · r 28</span>
      <div class="glass" style="position:absolute;left:8px;top:8px;bottom:8px;width:230px;border-radius:20px;padding:10px">
        <span class="dim" style="left:14px;top:-1px;transform:translateY(-120%)"></span>
        <div style="height:40px;border-radius:999px;background:var(--surface);box-shadow:var(--e-raised)"></div>
        <div style="height:34px;border-radius:10px;background:var(--fill-3);margin-top:14px"></div>
        <div style="height:34px;border-radius:10px;margin-top:2px;background:var(--fill-1)"></div>
        <div style="height:34px;border-radius:10px;margin-top:2px;background:var(--fill-1)"></div>
      </div>
      <span class="dim" style="left:250px;top:30px">↖ panneau · inset 8 · r 20</span>
      <span class="dim" style="left:250px;top:92px">↖ élément de nav · inset 10 · r 10</span>
      <span class="dim" style="left:250px;top:54px;color:var(--ink-2)">↖ contrôle 40 de haut · pilule</span>
      <div class="card" style="position:absolute;right:20px;top:150px;width:290px;height:200px;padding:8px">
        <div style="height:56px;border-radius:12px;background:var(--fill-2);padding:4px;display:flex;align-items:center;gap:10px"><div style="width:48px;height:48px;border-radius:8px;background:var(--surface);box-shadow:var(--e-raised)"></div><div class="t-caption muted">r 12 → inset 4 → r 8</div></div>
        <div style="height:56px;border-radius:12px;margin-top:4px;background:var(--fill-1)"></div>
        <div style="margin:14px 6px 0" class="seg block"><span class="on">Day</span><span>Week</span><span>Month</span></div>
      </div>
      <span class="dim" style="right:20px;top:128px">carte · r 20 → inset 8 → ligne r 12</span>
      <span class="dim" style="right:20px;top:360px">piste pilule → inset 3 → curseur pilule</span>
    </div>
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:24px">
      <div class="label">La table</div>
      <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:14px" class="tnum">
        ${[['Contenant', 'Écart', 'Enfant'], ['Écran de téléphone 44', '16', 'Barre d\'onglets · pilule'], ['Fenêtre, panneau mobile 28', '8', 'Panneau flottant 20'], ['Panneau, carte 20', '8', 'Ligne, tuile 12'], ['Panneau 20', '10', 'Élément de nav 10'], ['Ligne 12', '4', 'Puce, vignette 8'], ['Piste de contrôle (pilule)', '3', 'Curseur (pilule)']]
          .map((r, i) => `<tr style="${i ? 'border-top:.5px solid var(--ring)' : ''}">${r.map((c) => `<td style="padding:9px 4px;${i ? '' : 'color:var(--ink-2);font-size:12px;font-weight:500'}">${c}</td>`).join('')}</tr>`)
          .join('')}
      </table>
      <p class="note" style="margin-top:12px">Minimum 6. Un enfant dont la hauteur est au plus deux fois son rayon devient une <b>pilule</b>.</p>
    </div>
    <div class="row gap16" style="flex:1;align-items:stretch">
      <div class="card col" style="flex:1;padding:20px;gap:12px"><div class="row gap6 t-caption" style="color:var(--danger)">${I('x', 's14')}Même rayon partout</div><div style="flex:1;border-radius:20px;background:var(--fill-2);padding:10px"><div style="height:100%;border-radius:20px;background:var(--surface);box-shadow:var(--e-raised)"></div></div><div class="t-foot muted">Les coins se pincent : l'intérieur paraît gonflé.</div></div>
      <div class="card col" style="flex:1;padding:20px;gap:12px"><div class="row gap6 t-caption" style="color:var(--success)">${I('check', 's14')}Concentrique</div><div style="flex:1;border-radius:20px;background:var(--fill-2);padding:10px"><div style="height:100%;border-radius:10px;background:var(--surface);box-shadow:var(--e-raised)"></div></div><div class="t-foot muted">L'écart reste le même tout autour, coins compris.</div></div>
    </div>
  </div>
</div>`,
  });

const sw = (name, varName, light, dark, note = '') =>
  `<div class="row gap12" style="padding:7px 0;border-top:.5px solid var(--hairline)"><div style="width:44px;height:30px;border-radius:8px;background:${light};box-shadow:inset 0 0 0 .5px rgba(0,0,0,.12)"></div><div style="width:44px;height:30px;border-radius:8px;background:${dark};box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12),0 0 0 .5px rgba(0,0,0,.2)"></div><div class="grow"><div style="font-size:13px;font-weight:550">${name}</div><div class="spec">${varName}${note ? ' · ' + note : ''}</div></div><div class="spec" style="text-align:right">${light}<br>${dark}</div></div>`;

export const color = () =>
  sheet({
    kicker: 'Fondations · 2',
    title: 'Couleur',
    lead: "Des gris chauds, un bleu, trois couleurs d'état. Chaque teinte existe en clair (gauche) et en sombre (droite). Le bleu ne dépasse pas 10 % d'un écran : s'il est partout, il ne guide plus.",
    body: `
<div class="row gap24 start" style="flex:1">
  <div class="card" style="flex:1;padding:20px 24px">
    <div class="label" style="margin-bottom:8px">Neutres</div>
    ${sw('Page', '--bg', '#ffffff', '#0b0b0c')}
    ${sw('Toile', '--canvas', '#f6f5f3', '#111113', 'derrière les panneaux')}
    ${sw('Surface', '--surface', '#ffffff', '#1a1a1d', 'cartes')}
    ${sw('Creux', '--sunken', '#f1f0ee', '#141416')}
    ${sw('Remplissage 1 · 2 · 3', '--fill-1..3', 'rgba(20,16,12,.06)', 'rgba(255,255,255,.07)', '3,5 · 6 · 10 %')}
    ${sw('Texte', '--ink', '#0b0b0c', '#f5f5f7')}
    ${sw('Texte secondaire', '--ink-2', 'rgba(60,60,67,.64)', 'rgba(235,235,245,.62)')}
    ${sw('Texte discret', '--ink-3', 'rgba(60,60,67,.4)', 'rgba(235,235,245,.36)')}
    ${sw('Anneau', '--ring', 'rgba(0,0,0,.14)', 'rgba(255,255,255,.14)', 'toujours 0,5 px')}
  </div>
  <div class="col gap16" style="flex:1">
    <div class="card" style="padding:20px 24px">
      <div class="label" style="margin-bottom:8px">Action et états</div>
      ${sw('Bleu Verso', '--accent', '#2b5cff', '#4d78ff', 'action, sélection, focus')}
      ${sw('Bleu doux', '--accent-soft', 'rgba(43,92,255,.1)', 'rgba(77,120,255,.18)', 'bouton teinté, fond choisi')}
      ${sw('Réussi', '--success', '#17a058', '#2fc173', 'leçon réussie, bonne réponse')}
      ${sw('Série, attention', '--warning', '#e88a00', '#ffa31a', 'flamme, pas encore réussi')}
      ${sw('Erreur, destruction', '--danger', '#ef3e36', '#ff4d45', 'mauvaise réponse, supprimer')}
    </div>
    <div class="card" style="padding:20px 24px">
      <div class="label">Répartition sur un écran type</div>
      <div class="row" style="height:28px;border-radius:999px;overflow:hidden;margin-top:12px;box-shadow:inset 0 0 0 .5px var(--ring)">
        <div style="flex:62;background:#fff"></div><div style="flex:22;background:#f1f0ee"></div><div style="flex:8;background:#0b0b0c"></div><div style="flex:6;background:var(--accent)"></div><div style="flex:2;background:var(--success)"></div>
      </div>
      <div class="row between spec" style="margin-top:8px"><span>Page 62</span><span>Gris 22</span><span>Texte 8</span><span>Bleu 6</span><span>États 2</span></div>
      <p class="note" style="margin-top:14px">Contraste : texte sur page 19,8:1, secondaire 5,1:1, bleu sur blanc 5,3:1, blanc sur bleu 5,3:1. Tout passe AA.</p>
    </div>
  </div>
</div>`,
  });

export const type = () =>
  sheet({
    kicker: 'Fondations · 3',
    title: 'Typographie',
    lead: 'Une seule famille, Geist, dessinée pour les écrans. Les grands titres sont serrés et gras, le texte courant reste à 15 px avec une interligne aérée. Les chiffres qui changent sont en chasse fixe.',
    body: `
<div class="card" style="padding:8px 28px;flex:1;max-height:760px">
  ${[
    ['Display', '60 / 1,02 · 700 · −0,04 em', '<span class="t-display">Every word has another side.</span>'],
    ['Titre 1', '34 / 1,1 · 700 · −0,03 em', '<span class="t-title1">Saluer et dire au revoir</span>'],
    ['Titre 2', '24 / 1,2 · 650 · −0,022 em', '<span class="t-title2">Two friends meet in the morning</span>'],
    ['Titre 3', '18 / 1,3 · 600 · −0,012 em', '<span class="t-title3">Choose the expression that fits the gap.</span>'],
    ['Corps', '15 / 1,5 · 400', '<span class="t-body">Greet people and say goodbye at any time of the day, and ask how someone is with « Ça va ? ».</span>'],
    ['Légende', '14 / 1,45 · 400 · secondaire', '<span class="t-callout muted">Employer je, tu, il, elle, on, nous, vous, ils et elles.</span>'],
    ['Note', '13 / 1,4 · 400', '<span class="t-foot muted">About 17 minutes · 6 steps · final exam of 8 questions</span>'],
    ['Étiquette', '12 / 1,3 · 500 · phrase normale', '<span class="t-caption muted">Learn</span><span class="faint t-caption" style="margin-left:16px">jamais EN CAPITALES</span>'],
    ['Chiffres', 'Geist 650 · tabular-nums', '<span class="tnum" style="font-size:34px;font-weight:650;letter-spacing:-.03em">1 250 XP</span><span class="mono muted" style="margin-left:20px">Geist Mono · code, raccourcis</span>'],
  ]
    .map(
      ([k, spec, sample], i) => `<div class="row gap24" style="padding:14px 0;${i ? 'border-top:.5px solid var(--hairline)' : ''}"><div style="width:180px;flex:none"><div style="font-size:13px;font-weight:600">${k}</div><div class="spec">${spec}</div></div><div class="grow" style="white-space:nowrap;overflow:hidden">${sample}</div></div>`,
    )
    .join('')}
</div>`,
  });

export const surfaces = () =>
  sheet({
    kicker: 'Fondations · 4',
    title: 'Surfaces, verre, espacement',
    lead: "Quatre niveaux, pas un de plus. Le verre floute ce qu'il recouvre (22 px, saturation 1,8) et porte un reflet clair sur son bord haut ; c'est lui qui donne la profondeur, pas les ombres.",
    body: `
<div class="row gap16" style="align-items:stretch;height:380px">
  ${[
    ['Plat', 'Page, zones de texte', 'background: var(--bg)', ''],
    ['Posé', 'Cartes, listes, champs', '0 0 0 .5px ring, 0 1px 3px 6 %', 'card'],
    ['Flottant', 'Popovers, toasts, dialogues', '0 8px 28px 10 %', 'card float'],
    ['Verre', 'Barre latérale, outils, onglets, menus', 'blur 22 · saturate 1,8 · reflet', 'glass'],
  ]
    .map(
      ([t, use, spec, cls]) => `<div class="col" style="flex:1;border-radius:20px;background:var(--canvas);position:relative;overflow:hidden;padding:16px">
      <div class="col gap6" style="position:absolute;inset:16px 16px auto 16px;opacity:${cls === 'glass' ? 1 : 0}">${['Saluer et dire au revoir', 'Les pronoms sujets : je, tu, il, elle…', "L'alphabet et les accents", 'Le verbe être au présent', 'Les pays et les nationalités', 'Se présenter et poser des questions'].map((x, i) => `<div style="padding:8px 12px;border-radius:12px;background:${['#2b5cff', '#ffffff', '#17a058', '#ffffff', '#e88a00', '#ffffff'][i]};color:${i % 2 ? '#0b0b0c' : '#fff'};font-size:13px;font-weight:500;box-shadow:var(--e-raised)">${x}</div>`).join('')}</div>
      <div class="${cls}" style="margin-top:auto;position:relative;height:200px;border-radius:20px;padding:18px;${cls ? '' : 'background:var(--bg);box-shadow:inset 0 0 0 .5px var(--hairline)'}"><div class="t-title3">${t}</div><div class="t-callout muted">${use}</div><div class="spec" style="margin-top:12px">${spec}</div></div>
    </div>`,
    )
    .join('')}
</div>
<div class="row gap16" style="margin-top:16px;align-items:stretch;flex:1;max-height:300px">
  <div class="card" style="flex:1.3;padding:24px">
    <div class="label">Espacement · grille de 4</div>
    <div class="row gap16 end" style="margin-top:22px">${[4, 8, 12, 16, 20, 24, 32, 48, 64].map((n) => `<div class="col gap8" style="align-items:center"><div style="width:${n}px;height:${n}px;border-radius:${Math.min(8, n / 2)}px;background:var(--accent-soft);box-shadow:inset 0 0 0 1px var(--accent)"></div><span class="spec">${n}</span></div>`).join('')}</div>
    <p class="note" style="margin-top:22px">Écarts entre contenant et contenu : <b>4, 8, 12, 20</b>. Ils fixent aussi les rayons (planche précédente).</p>
  </div>
  <div class="card" style="flex:1;padding:24px">
    <div class="label">Hauteurs de contrôle</div>
    <div class="row gap12 end" style="margin-top:22px">${[['28', 'sm'], ['32', 'md'], ['40', 'lg']].map(([h, s]) => `<div class="col gap8" style="align-items:center"><span class="btn btn-gray ${s}">Button</span><span class="spec">${h} · ${s}</span></div>`).join('')}</div>
    <p class="note" style="margin-top:22px">Trois tailles, comme Glisse, jamais d'autre hauteur. 32 par défaut, 40 pour l'action principale et partout sur mobile.</p>
  </div>
</div>`,
  });
