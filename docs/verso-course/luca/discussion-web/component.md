# La fenêtre de discussion : le composant `Discussion`

> Suite de [README.md](README.md) (section 3, « Le code, morceau par morceau »). Le lecteur de flux (`sendDiscussion`) est expliqué là-bas, sections 3.2 à 3.5.
> Fichier principal : [discussion.tsx](../../../../apps/web/components/lesson/discussion.tsx), écrit par moi dans #205, retouché par Endrit (#214), Victor (#237) et moi (#241).

## 3. Le code, morceau par morceau (suite)

### 3.6 Le composant : ce qu'il garde en mémoire

Le fichier commence par `'use client'` : il a besoin d'état, de clics et de `fetch` depuis le navigateur.

```ts
  const [turns, setTurns] = useState<DiscussionTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState<Asking | null>(null);
  // A message refused before it left (zod, as the API checks it).
  const [invalid, setInvalid] = useState<string | null>(null);
  // After a 429: when the learner may ask again, and the clock that counts down to it.
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  // Whose limit it was: the learner's own (llm.tooManyMessages) or everyone's (llm.rateLimited).
  const [waitCode, setWaitCode] = useState('');
  // The running send: Stop aborts it, and so does the page going away.
  const running = useRef<AbortController | null>(null);
```

| État | Ce que c'est |
|---|---|
| `turns` | Les échanges **terminés** : question, réponse, question, réponse... C'est l'historique. |
| `draft` | Ce que l'apprenant est en train de taper dans la zone de texte. |
| `asking` | Le message **en cours** : `{ message, answer, error }`. `answer` grandit à chaque morceau. `null` quand rien n'est en cours. |
| `invalid` | Une phrase d'erreur si le message est refusé avant même de partir. |
| `waitUntil`, `now`, `waitCode` | Après un `429` : jusqu'à quand attendre, l'heure qu'il est, et quelle limite a été touchée. |
| `running` | L'`AbortController` de la requête en cours. Un `useRef` et pas un `useState` : le changer ne doit pas redessiner l'écran. |

Pourquoi séparer `turns` et `asking` ? Tant que la réponse arrive, elle n'est pas encore un échange terminé : elle peut échouer ou être arrêtée. Je ne la range dans `turns` qu'à la fin.

Trois valeurs sont **calculées** à partir de ces états, pas stockées :

```ts
  const streaming = asking !== null && asking.error === null;
  // ...
  const waiting = waitUntil !== null;
  const busy = streaming || waiting;
```

`streaming` : une réponse arrive. `waiting` : un compte à rebours tourne. `busy` : l'un ou l'autre, donc on ne peut pas envoyer.

### 3.7 `ask` : vérifier, puis envoyer

```ts
  async function ask(message: string, fromBox: boolean) {
    const parsed = LessonDiscussionSchema.safeParse({
      attemptId,
      message,
      history: turns.slice(-DISCUSSION_LIMITS.historyTurns),
    });
    if (!parsed.success) {
      setInvalid(errorMessage(parsed.error.issues[0]?.message ?? 'request.invalid'));
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setInvalid(null);
    if (fromBox) setDraft('');
    setAsking({ message: parsed.data.message, answer: '', error: null });

    let answer = '';
    const result = await sendDiscussion(
      lang,
      id,
      parsed.data,
      (text) => {
        answer += text;
        setAsking((current) => current && { ...current, answer });
      },
      controller.signal,
    );
    running.current = null;
```

- **Validation dans le navigateur.** `LessonDiscussionSchema` vient de `@ft/shared` : c'est **le même schéma** que l'API. Il enlève les espaces autour du message et refuse un message vide ou de plus de 500 caractères (`DISCUSSION_LIMITS.message`). Si ça échoue, j'affiche une phrase et je n'envoie rien. L'API revérifie de toute façon : ma vérification évite un aller-retour, elle ne remplace pas celle du serveur.
- **L'historique.** `turns.slice(-DISCUSSION_LIMITS.historyTurns)` : les **10 derniers** tours (`historyTurns` vaut 10). Le serveur ne garde rien entre deux messages, donc c'est le navigateur qui renvoie la conversation à chaque fois. Limiter à 10 évite d'envoyer (et de payer) une conversation qui grossit sans fin.
- **`fromBox`.** `true` si le message vient de la zone de texte : je la vide. `false` pour une question suggérée ou pour « Réessayer » : la zone de texte ne bouge pas.
- **Le streaming dans React.** `onText` ajoute le morceau à la variable locale `answer`, puis fait `setAsking(...)` avec la nouvelle réponse. Chaque `setAsking` redessine le composant : c'est ce qui fait apparaître le texte mot par mot. J'utilise la forme `setAsking((current) => ...)` pour partir de l'état le plus récent.

Pourquoi une variable locale `answer` en plus de l'état ? Après le `await`, j'ai besoin de la réponse complète. L'état React vu par cette fonction est celui du moment où elle a démarré : il serait vide. La variable locale, elle, est à jour.

### 3.8 Comment un message se termine

Après `sendDiscussion`, quatre cas, dans cet ordre :

```ts
    if (result.ok || controller.signal.aborted) {
      setAsking(null);
      if (answer === '') {
        if (fromBox) restore(parsed.data.message);
      } else
        setTurns((current) => [
          ...current,
          { role: 'user', text: parsed.data.message },
          // The API takes no longer turn: a longer answer goes back cut.
          { role: 'assistant', text: answer.slice(0, DISCUSSION_LIMITS.turnText) },
        ]);
      return;
    }
    if (result.status === 409) {
      setAsking(null);
      onStale(result.code, result.status);
      return;
    }
    if (result.status === 429) {
      // Nothing was asked: the message waits in the box until the countdown ends.
      setAsking(null);
      if (fromBox) restore(parsed.data.message);
      const time = Date.now();
      setNow(time);
      setWaitCode(result.code);
      setWaitUntil(time + (result.retryAfter ?? 60) * 1000);
      return;
    }
    setAsking({
      message: parsed.data.message,
      answer,
      error: errorMessage(result.code, result.status),
    });
```

1. **Réussi, ou arrêté par l'apprenant.** La question et la réponse reçue jusque-là passent dans `turns`. Si rien n'a été reçu (arrêté avant le premier mot), je ne crée pas d'échange vide : je remets la question dans la zone de texte (`restore`, seulement si l'apprenant n'a rien tapé d'autre entre-temps).
2. **`409`.** La tentative a avancé ailleurs (un autre onglet, par exemple) : cette page n'est plus la bonne. Je préviens le lecteur avec `onStale`. Lui relit la tentative et affiche où en est l'apprenant (fonction `reread` de Bastian).
3. **`429`.** Une limite est dépassée. Rien n'a été demandé au modèle : la question retourne dans la zone de texte, et je démarre le compte à rebours avec `retryAfter` (60 secondes si l'API ne le donne pas).
4. **Tout le reste** (événement `error`, connexion coupée, `404`, `400`...). Je garde `asking` avec la réponse reçue jusque-là et une phrase d'erreur. L'écran montre le texte déjà reçu, la phrase, et « Réessayer ».

**Comment un code devient une phrase.** `errorMessage` vient de `useErrorMessage` ([error-message.ts](../../../../apps/web/lib/i18n/error-message.ts), que j'ai écrit dans ma PR i18n #26, retouché par Victor dans #27 et Anaïs dans #104 ; voir [../i18n/README.md](../i18n/README.md)). Il cherche le code dans le groupe `Errors` des messages de la langue courante. `llm.unavailable` devient « Le tuteur ne peut pas répondre pour le moment. Réessaie dans un instant. ». Un code inconnu devient la phrase générique `unknown`. Le mécanisme des codes est expliqué par Endrit dans [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md).

### 3.9 Arrêter une réponse

```ts
  useEffect(() => () => running.current?.abort(), []);
```

```tsx
        {streaming ? (
          <button
            key="stop"
            type="button"
            // The second click of a double-click on Send lands here: only single clicks stop.
            onClick={(event) => {
              if (event.detail <= 1) running.current?.abort();
            }}
            className={SECONDARY_BUTTON}
          >
            {t('stop')}
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            disabled={busy || draft.trim() === ''}
            // ...
```

- Pendant le streaming, le bouton **Envoyer** est remplacé par **Arrêter**. Un clic fait `running.current?.abort()`.
- `abort()` annule le `fetch`. Dans `sendDiscussion`, `reader.read()` lance une erreur, le `catch` renvoie `cut`. De retour dans `ask`, `controller.signal.aborted` est vrai : c'est le cas 1 ci-dessus, pas une erreur. Les mots déjà affichés restent.
- Côté serveur, l'API voit la connexion se fermer et annule l'appel à Gemini (voir [../discussion-api/README.md](../discussion-api/README.md)). On ne paie pas une réponse que personne ne lit.
- Le `useEffect` avec un tableau vide renvoie une fonction de **nettoyage** : React l'appelle quand le composant disparaît (l'apprenant quitte la page). Elle fait le même `abort()`.
- **`key="stop"` / `key="send"`.** Sans ces clés, React réutilise le même `<button>` et change juste son texte. L'arrêt est immédiat : le bouton redevenait « Envoyer » pendant que le clic sur « Arrêter » était encore en cours, et la fin de ce clic renvoyait le formulaire. Avec deux clés, ce sont deux éléments différents.
- **`event.detail`** est le numéro du clic dans une série rapide (2 pour le second clic d'un double-clic). Un double-clic sur Envoyer ne doit pas arrêter tout de suite, et un double-clic sur Arrêter ne doit pas renvoyer.

### 3.10 Le compte à rebours après un `429`

```ts
  useEffect(() => {
    if (waitUntil === null) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= waitUntil) setWaitUntil(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [waitUntil]);
```

```ts
  const seconds = waitUntil === null ? 0 : Math.max(1, Math.ceil((waitUntil - now) / 1000));
  const waitText =
    waitCode === 'llm.rateLimited'
      ? t('tutorBusy', { seconds })
      : seconds > 60
        ? t('comeBackTomorrow')
        : t('tooManyQuestions', { seconds });
```

- Je stocke **l'heure de fin** (`waitUntil`), pas un nombre de secondes qui descend. Chaque seconde, je relis l'heure. Si l'onglet dort un moment, le compte reste juste.
- Quand l'heure est passée, `waitUntil` redevient `null` : la zone de texte et les boutons se réactivent.
- Le texte dépend de **quelle** limite a été touchée :
  - `llm.rateLimited` : la limite de tout le monde. « Le tuteur est très sollicité. Réessaie dans N s. » Ce n'est pas la faute de l'apprenant, donc je ne lui dis pas qu'il a trop posé de questions.
  - sinon (`llm.tooManyMessages`), et plus de 60 secondes à attendre : c'est la limite du jour. « Tu as posé beaucoup de questions au tuteur aujourd'hui. Reviens demain. » Sans secondes : un compte à rebours de plusieurs heures n'aide personne.
  - sinon : la limite de la minute. « Trop de questions. Réessaie dans N s. »
- Pendant l'attente, la zone de texte est désactivée (`disabled={waiting}`). Le bouton « Passer à l'examen » du lecteur, lui, marche toujours.

C'est l'objet de mon dernier commit de #205 (« a 429 says whose limit it was ») : avant, tout `429` disait « Trop de questions », même pour un apprenant qui posait sa première question.

### 3.11 L'affichage, le branchement et les textes

**La liste affichée.**

```ts
  const shown: DiscussionTurn[] = asking
    ? [...turns, { role: 'user', text: asking.message }, { role: 'assistant', text: asking.answer }]
    : turns;
  // The index of an answer cut short by an error, or -1.
  const cut = asking?.error ? shown.length - 1 : -1;
```

`shown` = les échanges terminés, plus l'échange en cours. `cut` est la position de la réponse coupée par une erreur. Cette réponse-là est affichée en gris et se termine par « … » : sinon, coupée juste après un point, elle aurait l'air complète et l'erreur semblerait sortir de nulle part (mon commit « an answer cut short by an error reads as unfinished »). Dans le code actuel, le « … » est dessiné par `TutorAnswer` d'Endrit (prop `cut`) ; l'idée et le gris sont de moi.

Pour les lecteurs d'écran : la liste est `aria-live="polite"` avec `aria-busy={streaming}`, pour que la réponse soit lue une fois, en entier, et pas mot par mot. Chaque tour commence par un texte caché « Toi : » ou « Tuteur : ». Le compte à rebours est `role="status"`, et l'erreur est un `role="alert"` (composant `FormError`, de Victor, #5).

La zone de texte : Entrée envoie, Maj+Entrée fait un retour à la ligne, `maxLength={DISCUSSION_LIMITS.message}` (500).

**Le branchement dans le lecteur** (`player.tsx`, de Bastian). J'y ai ajouté trois choses :

```tsx
            {page.role === 'discussion' ? (
              <>
                <p className="text-slate-300">{t('discussionIntro')}</p>
                <Discussion
                  key={view.attemptId}
                  lang={lang}
                  id={id}
                  attemptId={view.attemptId}
                  onStale={(code, status) => void reread(code, status)}
                />
              </>
            ) : null}
```

- Le composant n'apparaît que sur la page dont le rôle est `discussion`. Cette page existait déjà dans le plan de leçon de Bastian (elle est placée juste avant la page d'information de l'examen) ; je l'ai remplie.
- `key={view.attemptId}` : une nouvelle tentative donne un nouveau composant, donc un état remis à zéro.
- `onStale` appelle `reread`, la fonction de Bastian qui relit la tentative.
- Le bouton principal de cette page s'appelle `continueToExam` (« Passer à l'examen »), et une phrase dit que le tuteur n'est pas disponible pendant l'examen (`tutorOffDuringExam`).

Dans `copy.ts` (de Bastian), j'ai changé l'instruction de la page : `L('Ask the tutor.', 'Demande au tuteur.', 'Frag den Tutor.')`. C'est le titre que l'apprenant voit.

**Les textes.** Dans le groupe `Lesson` de `en.json`, `fr.json` et `de.json`, #205 a remplacé `discussionSoon` par 15 clés : `discussionIntro`, `suggestions`, `explainMistakes`, `promptSummary`, `promptExample`, `yourQuestion`, `send`, `stop`, `you`, `tutor`, `tooManyQuestions`, `tutorBusy`, `comeBackTomorrow`, `continueToExam`, `tutorOffDuringExam`. Les phrases d'erreur du tuteur (`Errors.llm.*`) viennent de ma PR #201, sauf `quotaExhausted` (Victor, #237).

**Les mentions légales.** Dans #205 j'ai ajouté, dans les trois langues, un paragraphe qui dit que le tuteur fonctionne avec Google Gemini, ce qui part chez Google, et que la discussion n'est pas conservée. J'ai aussi retiré les phrases qui parlaient de conserver les conversations douze mois : aucune table ne les a jamais stockées. Endrit a ensuite réécrit une grande partie de ces textes (#206). Voir [../legal-pages/README.md](../legal-pages/README.md) et [../../endrit/privacy-and-tu/README.md](../../endrit/privacy-and-tu/README.md).

### 3.12 Ce qui a changé depuis #205

`git diff d5119d9 main` sur mes deux fichiers montre peu de changements, et le lecteur de flux (`sendDiscussion`, `readEvent`) est **identique** à ce que j'ai écrit.

| PR | Qui | Ce qui a changé |
|---|---|---|
| #214 | Endrit | La réponse du tuteur passe par `<TutorAnswer>` au lieu d'être affichée telle quelle (`{turn.text}`), pour dessiner le Markdown. Voir [../../endrit/tutor-and-voice/README.md](../../endrit/tutor-and-voice/README.md). Les boutons « Écouter » de cette PR ne concernent pas la discussion. |
| #237 | Victor | Les trois points avant le premier mot : `isThinking` (dans mon fichier client), `TutorThinking`, la variable `thinking` et le paragraphe `tutor-thinking-status` dans le composant, la clé `tutorThinking`. |
| #241 | moi | L'API laisse maintenant le tuteur écrire jusqu'à 10 000 tokens (avant : 1 000). Côté navigateur, **aucune ligne de code ne change**, seulement un commentaire. Mais son sens change : voir ci-dessous. |

**Ce que #241 change pour le navigateur.** La ligne suivante existait déjà dans #205 :

```ts
          { role: 'assistant', text: answer.slice(0, DISCUSSION_LIMITS.turnText) },
```

`turnText` vaut 6 000 caractères : l'API refuse un tour d'historique plus long. Avec une réponse limitée à 1 000 tokens, cette coupe ne servait jamais (ancien commentaire : « an answer never comes near it »). Avec 10 000 tokens, une réponse peut dépasser 6 000 caractères. La coupe sert alors vraiment : le navigateur garde le **début** de la réponse comme tour d'historique, pour que le coût de l'historique reste borné. D'où le nouveau commentaire : « a longer answer goes back cut ».
