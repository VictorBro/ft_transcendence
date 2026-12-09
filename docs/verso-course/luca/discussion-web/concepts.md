# La fenêtre de discussion : concepts et questions

> Suite de [README.md](README.md). À relire en dernier, après [component.md](component.md) et [tests.md](tests.md).

## 7. Les concepts à savoir expliquer

- **HTTP et streaming.** D'habitude, une réponse HTTP arrive entière. Ici le serveur n'annonce pas de longueur et écrit le corps au fur et à mesure. Le navigateur peut lire ce qui est déjà arrivé sans attendre la fin.
- **SSE.** Un format texte sur cette réponse ouverte : `event:`, `data:`, ligne vide. Un seul sens : du serveur vers le navigateur. C'est plus simple qu'un WebSocket, et suffisant ici : l'apprenant envoie une question (une requête), le serveur répond par un flux.
- **`fetch` et `ReadableStream`.** `response.body` est un flux. `getReader()` puis `read()` en boucle. Chaque `read()` donne des **octets** (`Uint8Array`), pas du texte, et pas forcément un événement entier.
- **`TextDecoder` avec `stream: true`.** En UTF-8, un caractère accentué prend plusieurs octets. Le décodeur garde les octets incomplets pour le prochain appel.
- **`AbortController`.** On crée un contrôleur, on donne son `signal` à `fetch`. `abort()` fait échouer le `fetch` et la lecture en cours. C'est le seul moyen standard d'annuler un `fetch`.
- **Composant client (`'use client'`).** Dans Next.js, un composant est rendu sur le serveur par défaut. `'use client'` dit : celui-ci tourne aussi dans le navigateur, il peut utiliser `useState`, `useEffect` et les clics. La discussion en a besoin pour tout.
- **`useState` et le redessin.** Chaque `setAsking` avec une réponse plus longue fait redessiner le composant. C'est ce qui produit l'effet « mot par mot ». Il n'y a pas d'animation : juste un état qui change souvent.
- **`useRef`.** Pour garder l'`AbortController` sans provoquer de redessin, et pour qu'il soit le même objet d'un affichage à l'autre.
- **`useEffect` et nettoyage.** La fonction renvoyée par un effet est appelée quand le composant disparaît (ou avant que l'effet recommence). Je m'en sers pour annuler la requête et pour arrêter le `setInterval`.
- **`key` dans React.** La clé dit à React si deux éléments sont « le même ». Changer la clé force un élément neuf. Je m'en sers deux fois : `key={view.attemptId}` (nouvelle tentative, état neuf) et `key="stop"` / `key="send"`.
- **Un schéma Zod partagé.** `LessonDiscussionSchema` est dans `@ft/shared`. Le navigateur et l'API l'importent tous les deux : impossible que les deux côtés ne soient pas d'accord sur les limites.
- **i18n des erreurs.** Le code ne contient jamais de phrase. L'API envoie un code (`llm.blocked`), le navigateur le traduit avec `next-intl` dans la langue de l'apprenant.
- **Serveur sans mémoire.** L'API ne stocke aucune discussion. L'historique vit dans l'état React et repart à chaque message. Recharger la page efface la discussion.

## 8. Questions possibles à la défense

**Q : Pourquoi `fetch` et pas `EventSource`, qui est fait pour le SSE ?**

R : `EventSource` ne fait que des `GET`, sans corps. Je dois envoyer un `POST` avec la question et l'historique. En plus, il ne me donnerait pas le statut ni le JSON d'un refus (`429` et `retryAfter`), et il se reconnecte tout seul, ce qui reposerait la question au modèle.

**Q : Comment tu lis un flux, concrètement ?**

R : `response.body.getReader()`, puis `reader.read()` en boucle. Chaque lecture donne des octets. Je les transforme en texte avec `TextDecoder`, je les ajoute à un tampon, et je coupe le tampon à chaque ligne vide : chaque bout est un événement.

**Q : Pourquoi un tampon ? Un `read()` ne donne pas un événement ?**

R : Non. Le réseau coupe où il veut : un paquet peut finir au milieu d'un événement, ou en contenir deux. Le tampon garde le bout incomplet jusqu'au paquet suivant. Un test coupe exprès le mot `delta` en deux pour le prouver.

**Q : À quoi sert `{ stream: true }` dans `decoder.decode` ?**

R : Un caractère comme « é » fait deux octets. Si la coupure tombe entre les deux, le décodeur garde le premier et attend le second. Sans l'option, on verrait un caractère cassé. Un test le vérifie avec « été ».

**Q : Comment une erreur arrive-t-elle au navigateur ?**

R : De deux façons. Avant le flux : un statut HTTP (`400`, `404`, `409`, `429`) avec un code en JSON. Pendant le flux : le statut `200` est déjà parti, donc l'API envoie un événement `error` avec un code. Dans les deux cas `sendDiscussion` renvoie `{ ok: false, code, status }`, et le composant traduit le code avec `useErrorMessage`.

**Q : Et si la connexion tombe sans événement `error` ?**

R : Le lecteur dit `done` sans que j'aie vu l'événement `done`. Je considère la réponse comme coupée : code `network.unreachable`. Je ne traite jamais une réponse comme complète sans son `done`.

**Q : Comment marche le bouton Arrêter ?**

R : Chaque envoi crée un `AbortController`, gardé dans un `useRef`. Arrêter appelle `abort()` : le `fetch` et la lecture s'arrêtent. Dans `ask`, je vois `controller.signal.aborted` et je range ce qui a été reçu comme une réponse normale, sans erreur. Côté serveur, l'API voit la connexion fermée et annule l'appel à Gemini.

**Q : Que se passe-t-il si l'apprenant quitte la page pendant une réponse ?**

R : Le `useEffect` de nettoyage appelle le même `abort()`. Même effet que le bouton Arrêter.

**Q : Qu'est-ce que le navigateur renvoie comme historique, et pourquoi ?**

R : Les 10 derniers tours (`DISCUSSION_LIMITS.historyTurns`), questions et réponses. Le serveur ne garde rien entre deux messages : sans historique, le tuteur oublierait la question d'avant. La limite borne la taille et le coût. Une réponse de plus de 6 000 caractères est renvoyée coupée (`turnText`).

**Q : Pourquoi vérifier le message dans le navigateur si l'API le revérifie ?**

R : Pour répondre tout de suite, sans aller-retour, et sans consommer une place dans les limites. C'est le même schéma Zod des deux côtés. La vérification du serveur reste la vraie : une requête faite à la main ne passe pas par mon composant.

**Q : Pourquoi l'état `asking` est-il séparé de `turns` ?**

R : Une réponse en cours peut encore échouer ou être arrêtée. Je ne la mets dans l'historique que quand elle est finie. Une réponse coupée par une erreur n'y entre jamais : « Réessayer » repose la même question sans tour en double.

**Q : Pourquoi trois textes différents pour un `429` ?**

R : Parce qu'il y a trois limites. La limite globale (`llm.rateLimited`) n'est pas la faute de l'apprenant : « le tuteur est très sollicité ». Sa limite par minute : « trop de questions », avec les secondes. Sa limite du jour : « reviens demain », sans compter des dizaines de milliers de secondes.

**Q : Comment les tests tournent-ils sans appeler Gemini ?**

R : L'API a un fournisseur `fixture`, choisi par défaut, qui renvoie une réponse fixe sans réseau et échoue exprès sur des mots comme `#fail-midstream`. Les tests unitaires du client utilisent un faux `fetch`. Et le `Makefile` refuse de lancer la suite navigateur sur un vrai fournisseur (ce garde-fou-là est de Victor).

**Q (piège) : Le Markdown des réponses et les trois points, c'est toi ?**

R : Non. Le Markdown (`TutorAnswer`) est d'Endrit, #214. Les trois points et `isThinking` sont de Victor, #237, même si `isThinking` est dans mon fichier `discussion-client.ts`. Dans ma version, la réponse était affichée en texte brut. Le lecteur de flux, lui, n'a pas changé depuis #205.

**Q (piège) : Ton `readEvent` est-il un vrai lecteur SSE ?**

R : Non, il lit seulement ce que notre API écrit : une ligne `event:`, une ligne `data:`, des fins de ligne `\n`. Le format SSE complet permet d'autres choses (un `data` sur plusieurs lignes, des `id`, des fins de ligne `\r\n`). Je ne les gère pas parce que notre serveur ne les envoie pas.

**Q (piège) : Que devient la discussion si on recharge la page ?**

R : Elle est perdue. Elle n'existe que dans l'état React. C'est voulu : rien n'est stocké, et la politique de confidentialité le dit.

**Q (piège) : Une réponse très longue reste-t-elle entière à l'écran ?**

R : Pendant qu'elle arrive, oui. Mais à la fin je range dans `turns` le texte coupé à 6 000 caractères (`answer.slice(0, DISCUSSION_LIMITS.turnText)`), et l'écran affiche `turns`. Depuis #241 (10 000 tokens), une réponse peut dépasser cette taille : d'après le code, elle serait alors raccourcie à l'écran une fois terminée. C'est une limite connue du code actuel, à vérifier à l'écran avec une vraie réponse longue.
