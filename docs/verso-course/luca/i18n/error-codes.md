# Les erreurs traduites : des codes, pas des phrases

> **PR concernée :** **#26** (la même que le reste du module i18n). Point d'entrée de la partie : [README.md](README.md).
> **Fichiers principaux :** [errors.ts](../../../../packages/shared/src/schemas/errors.ts), [error-message.ts](../../../../apps/web/lib/i18n/error-message.ts), les règles Zod de [user.ts](../../../../packages/shared/src/schemas/user.ts) et [two-factor.ts](../../../../packages/shared/src/schemas/two-factor.ts), l'espace de noms `Errors` des catalogues.
> **Pas à moi :** le pipe `CodeValidationPipe` et le filtre `ErrorCodeFilter` (Endrit, #126), le client HTTP actuel `api-client.ts` (Bastian, #57), et la plupart des 66 codes d'aujourd'hui (j'en ai posé 26 ; chacun, moi compris, en ajoute avec ses fonctionnalités).
> **Module du sujet :** le Minor i18n, point « All user-facing text must be translatable » : [../../../modules/i18n.md](../../../modules/i18n.md).
> **La suite de l'histoire :** [../../endrit/error-codes/README.md](../../endrit/error-codes/README.md) (#126).

## 1. À quoi ça sert

Un message d'erreur est du texte que l'utilisateur lit. Le sujet dit que **tout** le texte doit être traduisible. Donc « Mot de passe incorrect » doit s'afficher en français sur une page française.

**Le problème.** Avant #26, l'API écrivait la phrase elle-même : `throw new UnauthorizedException('Incorrect email or password')`. Or l'API **ne sait pas** dans quelle langue l'utilisateur lit. La langue est dans l'adresse du navigateur (`/fr/...`), pas dans la requête envoyée à l'API. Une fois la phrase anglaise partie, on ne peut plus la traduire.

Même problème pour les règles des formulaires. Elles sont écrites une seule fois dans `@ft/shared`, avec leur message, et ce message est fabriqué avant qu'on sache qui lit.

**Ma solution.** Plus aucune phrase ne voyage. À la place voyage un **code** : `auth.invalidCredentials`. La phrase n'existe qu'à un endroit : les catalogues `messages/{en,fr,de}.json`, dans le groupe `Errors`. Le navigateur fait la traduction au moment d'afficher.

Image : l'API envoie un **numéro de panneau**. Chaque pays a son panneau, avec le texte dans sa langue.

### Mots techniques

| Mot | Explication simple |
|---|---|
| **Code d'erreur** | Un nom court et stable, en deux parties : `auth.invalidCredentials`, `password.tooShort`. |
| **Contrat** | Une règle que deux programmes respectent tous les deux. Ici : « `message` contient un code de la liste ». |
| **`@ft/shared`** | Le paquet de code partagé entre l'API et le web (`packages/shared`). |
| **Zod** | La bibliothèque de validation. Chaque règle peut porter un message : `.min(12, 'password.tooShort')`. |
| **Issue** | Chez Zod, un problème trouvé. Elle a un `message` : chez nous, c'est le code. |
| **`HttpException`** | L'exception de NestJS qui devient une réponse HTTP : `UnauthorizedException` donne un 401, `ConflictException` un 409. |
| **Hook** | Une fonction React dont le nom commence par `use`. Elle ne s'appelle que dans un composant. |
| **`as const`** | Dit à TypeScript : cette liste ne changera pas, retiens ses valeurs exactes. |

## 2. Les fichiers

| Fichier | Rôle | Auteur |
|---|---|---|
| [packages/shared/src/schemas/errors.ts](../../../../packages/shared/src/schemas/errors.ts) | `ERROR_CODES` (la liste), le type `ErrorCode`, `isErrorCode()`. | Créé par moi (#26) avec 26 codes. Aujourd'hui 66 : Victor, Anaïs, Bastian, Endrit et moi en avons ajouté. |
| [packages/shared/src/schemas/user.ts](../../../../packages/shared/src/schemas/user.ts) | Les règles du nom, du mot de passe, de l'email. | Fichier de Victor (#2, #5). Dans #26 j'ai remplacé **chaque phrase par un code**. Le champ `locale` y était déjà (Victor). Retouché ensuite par Anaïs (#42), moi (#109), Endrit (#126), Victor (#189, #193, #200). |
| [packages/shared/src/schemas/two-factor.ts](../../../../packages/shared/src/schemas/two-factor.ts) | Les règles des codes 2FA. | Fichier de Victor (#5). Mêmes remplacements par moi (#26), complétés par Endrit (#126). |
| [apps/api/src/auth/auth.service.ts](../../../../apps/api/src/auth/auth.service.ts), [auth.controller.ts](../../../../apps/api/src/auth/auth.controller.ts), [two-factor.service.ts](../../../../apps/api/src/auth/two-factor.service.ts), [users.service.ts](../../../../apps/api/src/users/users.service.ts) | Les exceptions lancées par l'API. | Code de Victor. Dans #26 j'ai changé **seulement le texte** de 10 `throw` : une phrase devient un code. |
| [apps/api/src/app.setup.ts](../../../../apps/api/src/app.setup.ts) | La mise en route de l'API. | Fichier de Victor. Dans #26 : un commentaire qui écrit la règle. Endrit y a branché son pipe et son filtre (#126). |
| [apps/web/lib/i18n/error-message.ts](../../../../apps/web/lib/i18n/error-message.ts) | `useErrorMessage()` : un code devient une phrase. | moi (#26). Victor a raccourci le commentaire (#27). Anaïs a ajouté `useCallback` (#104). |
| [apps/web/lib/api/api-client.ts](../../../../apps/web/lib/api/api-client.ts) | `readCode()` : lit le code dans la réponse de l'API. | J'ai écrit `readCode` dans `auth-client.ts` (#26). Bastian l'a déplacé ici dans son client générique (#57). |
| [apps/web/lib/auth/auth-client.ts](../../../../apps/web/lib/auth/auth-client.ts) | Les appels du navigateur vers l'API (connexion, profil...). | Fichier de Victor (#5). Dans #26 : le résultat d'un échec porte `code` au lieu de `message`. Réécrit par Bastian (#57). |
| [apps/web/components/common/form.tsx](../../../../apps/web/components/common/form.tsx) | `Field`, `FormError`, `SubmitButton`. | Fichier de Victor (#5). Dans #26 : le texte « Working… » du bouton devient `t('working')`. `FormError` n'a pas changé : il affiche la phrase déjà traduite. |
| [apps/web/messages/fr.json](../../../../apps/web/messages/fr.json) (et `en`, `de`) | Le groupe `Errors` : une phrase par code. | moi (#26) pour les 26 premiers, puis toute l'équipe. |
| [apps/web/lib/i18n/messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts), [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) | Les deux tests qui tiennent le contrat. | moi (#26), cas ajoutés depuis par les autres. |

```mermaid
flowchart LR
  EC["shared/schemas/errors.ts (ERROR_CODES, isErrorCode)"]
  ZOD["shared/schemas/user.ts, two-factor.ts (règles Zod avec codes)"]
  API["apps/api : throw new ...Exception('code')"]
  PIPE["validation.pipe.ts, error-code.filter.ts - Endrit, 126"]
  CLIENT["web/lib/api/api-client.ts (readCode) - Bastian"]
  FORM["un formulaire, ex. login-form.tsx"]
  HOOK["web/lib/i18n/error-message.ts (useErrorMessage)"]
  CAT["messages/en, fr, de .json (groupe Errors)"]
  T1["schemas.test.ts"]
  T2["messages.test.ts"]

  ZOD -->|"messages"| EC
  API -->|"codes"| EC
  PIPE --> EC
  FORM -->|"valide avec"| ZOD
  FORM -->|"appelle l'API par"| CLIENT
  CLIENT -->|"lit message"| API
  FORM -->|"code"| HOOK
  HOOK --> EC
  HOOK -->|"t('code')"| CAT
  T1 --> ZOD
  T1 --> EC
  T2 --> CAT
  T2 --> EC
```

## 3. Le code, morceau par morceau

### 3.1 La liste : `ERROR_CODES`

```ts
export const ERROR_CODES = [
  'displayName.tooShort',
  'displayName.tooLong',
  // ...
  'auth.invalidCredentials',
  // ...
  /** The browser never reached the API: offline, DNS, proxy down. */
  'network.unreachable',
  /** A status the client has no specific wording for. Carries `{status}`. */
  'server.unexpected',
  // ...
  'unknown',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: string): value is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value);
}
```

- Une seule liste, dans le code partagé. L'API et le web importent la même.
- `as const` + `(typeof ERROR_CODES)[number]` : TypeScript fabrique le type « un de ces mots exacts ».
- `isErrorCode` répond à la question « ce mot est-il dans la liste ? ».
- Trois codes ne viennent pas de l'API : `network.unreachable` (le navigateur n'a pas pu joindre le serveur), `server.unexpected` (une réponse sans code lisible), `unknown` (le dernier recours).

### 3.2 Les règles Zod portent des codes

```ts
export const PasswordSchema = z
  .string('password.required')
  .min(12, 'password.tooShort')
  .max(128, 'password.tooLong')
  .regex(/[a-z]/, 'password.needsLowercase')
  .regex(/[A-Z]/, 'password.needsUppercase')
  .regex(/\d/, 'password.needsDigit');
```

Avant #26, le deuxième argument était une phrase : `'Password needs at least 12 characters'`. Je l'ai remplacé par un code, règle par règle. (Le `'password.required'` dans `z.string(...)` a été ajouté par Endrit dans #126.)

Le **même schéma** tourne à deux endroits : dans le navigateur, avant d'envoyer le formulaire, et dans l'API, à la réception. Les deux produisent donc le même code.

Un piège que j'ai trouvé en écrivant le test. Pour le second facteur, le champ accepte deux formats :

```ts
export const SecondFactorSchema = z.object({
  code: z.union([TotpCodeSchema, RecoveryCodeSchema], 'twoFactor.secondFactorFormat'),
});
```

Quand un `z.union` échoue, Zod ne donne pas le message d'une des deux branches. Il donne son propre message anglais, « Invalid input ». Il faut donc un code sur l'union elle-même.

### 3.3 L'API lance des codes

```ts
if (user === null) {
  await argon2.verify(await DUMMY_HASH, password).catch(() => false);
  throw new UnauthorizedException('auth.invalidCredentials');
}
```

La logique est celle de Victor. J'ai changé seulement la chaîne. NestJS transforme cette exception en réponse HTTP : statut `401`, et un corps JSON à la forme habituelle de Nest, `{ statusCode, message }`, où `message` vaut `"auth.invalidCredentials"`.

Le champ s'appelle toujours `message`, c'est le nom que NestJS lui donne. Seul son contenu a changé.

Les 10 remplacements de #26 : `auth.invalidCredentials` (2 fois), `auth.identityTaken`, `auth.passwordFirst` (2 fois), `auth.incorrectPassword`, `auth.displayNameTaken`, `twoFactor.invalidCode` (2 fois), `twoFactor.setupFirst`.

### 3.4 Le navigateur lit le code

```ts
export function readCode(body: unknown): string | null {
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const { message } = body as { message: unknown };
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message) && typeof message[0] === 'string') {
      return message[0];
    }
  }
  return null;
}
```

`message` peut être une chaîne (une exception) ou un tableau (plusieurs règles en échec). Dans le second cas on garde le premier. S'il n'y a rien : `null`, et l'appelant met `server.unexpected` à la place.

Le résultat d'un appel raté a cette forme : `{ ok: false, code, status }`. Avant #26 c'était `{ ok: false, message, status }`. C'est le changement de type qui force tout le web à passer par la traduction.

### 3.5 `useErrorMessage` : le seul endroit où un code devient une phrase

```ts
export function useErrorMessage(): (code: string, status?: number) => string {
  const t = useTranslations('Errors');

  return useCallback(
    (code, status = 0) => t(isErrorCode(code) ? code : 'unknown', { status }),
    [t],
  );
}
```

- `useTranslations('Errors')` : on lit dans le groupe `Errors` du catalogue de la langue en cours.
- `isErrorCode(code) ? code : 'unknown'` : si le code n'est pas dans la liste, on affiche la phrase générique **traduite**. Jamais un texte anglais brut au milieu d'une page française.
- `{ status }` : passé à chaque fois, parce que `server.unexpected` s'en sert (`"Le serveur a répondu HTTP {status}"`). Les autres messages l'ignorent.
- `useCallback` (ajouté par Anaïs, #104) : garde la même fonction d'un rendu à l'autre.

Dans le catalogue, les codes sont rangés en deux niveaux. Le point du code suit le chemin :

```json
"Errors": {
  "auth": {
    "invalidCredentials": "Adresse e-mail ou mot de passe incorrect",
```

### 3.6 Dans un formulaire

Dans [login-form.tsx](<../../../../apps/web/app/[locale]/(main)/login/login-form.tsx>) (composant de Victor, branché sur les codes par moi dans #26) :

```tsx
const parsed = LoginSchema.safeParse({
  email: form.get('email'),
  password: form.get('password'),
});
if (!parsed.success) {
  setError(errorMessage(parsed.error.issues[0].message));
  return;
}

const result = await logIn(parsed.data);
// ...
if (!result.ok) {
  setError(errorMessage(result.code, result.status));
  return;
}
```

Deux sources d'erreur, un seul chemin : le code d'une règle Zod (`issues[0].message`) et le code de l'API (`result.code`) passent tous les deux par `errorMessage`.

### 3.7 Ce que #26 a posé, ce que #126 a ajouté

| | Moi, #26 | Endrit, #126 |
|---|---|---|
| La liste `ERROR_CODES` et `isErrorCode` | oui | ajoute 8 codes |
| Un code sur chaque **règle** Zod de `user.ts` et `two-factor.ts` | oui | ajoute un code pour les champs absents ou du mauvais type |
| Un code dans chaque `throw` de `auth` et `users` | oui | fait pareil pour le guard de session et les cours |
| Le navigateur traduit (`readCode`, `useErrorMessage`, `Errors`) | oui | inchangé |
| Une requête refusée par la validation **de l'API** | **non** | `CodeValidationPipe` met les codes dans `message` |
| Trop de requêtes (429), JSON cassé, route inconnue, plantage | **non** | `ErrorCodeFilter` et `errorMessage` du throttler |
| Test qui vérifie toutes les sources côté API | non | `error-codes.e2e-spec.ts` |

Le trou de #26, dit simplement : le pipe de validation d'origine répondait `"message": "Validation failed"`, pas un code (c'est écrit dans le commentaire de [validation.pipe.ts](../../../../apps/api/src/validation.pipe.ts)). Le navigateur ne reconnaissait pas ce texte et affichait la phrase générique. Ça se voyait peu, parce que le formulaire valide avec le même schéma **avant** d'envoyer. Mais mon commentaire de #26 (« Nest reports Zod failures as an array of codes ») n'est devenu vrai qu'avec #126.

## 4. Diagrammes

### 4.1 Séquence : un mauvais mot de passe sur `/de/login`

```mermaid
sequenceDiagram
  autonumber
  participant U as Utilisateur
  participant F as login-form.tsx
  participant C as api-client.ts
  participant A as API (auth.service.ts)
  participant H as useErrorMessage
  participant J as messages/de.json

  U->>F: email et mauvais mot de passe
  F->>F: LoginSchema.safeParse réussit
  F->>C: logIn(données)
  C->>A: POST /api/auth/login
  A-->>C: 401 avec message auth.invalidCredentials
  C-->>F: ok false, code auth.invalidCredentials, status 401
  F->>H: errorMessage(code, 401)
  H->>H: isErrorCode(code) est vrai
  H->>J: t('auth.invalidCredentials')
  J-->>H: E-Mail-Adresse oder Passwort ist falsch
  H-->>F: la phrase allemande
  F-->>U: FormError affiche la phrase
```

### 4.2 Décision : quelle phrase afficher ?

```mermaid
flowchart TD
  A["Un appel à l'API échoue"] --> B{"Le navigateur a-t-il eu une réponse ?"}
  B -->|"non"| C["code = network.unreachable"]
  B -->|"oui"| D{"Le corps a un champ message lisible ?"}
  D -->|"non"| E["code = server.unexpected"]
  D -->|"oui"| F["code = message, ou son premier élément"]
  C --> G{"isErrorCode(code) ?"}
  E --> G
  F --> G
  G -->|"oui"| H["t(code) dans le groupe Errors"]
  G -->|"non"| I["t('unknown') : phrase générique traduite"]
```

## 5. Un exemple concret pas à pas

Sur `/fr/signup`, quelqu'un tape le mot de passe `abc`.

1. Le formulaire appelle `SignUpFormSchema.safeParse(...)` **dans le navigateur**.
2. La règle `.min(12, 'password.tooShort')` échoue. L'issue a `message: 'password.tooShort'`.
3. Le formulaire appelle `errorMessage('password.tooShort')`.
4. `isErrorCode('password.tooShort')` est vrai. `t('password.tooShort')` lit `Errors.password.tooShort` dans `fr.json`.
5. Résultat affiché : « Le mot de passe doit contenir au moins 12 caractères ». **Aucune requête n'est partie.**

Deuxième cas : le formulaire est correct, mais l'email est déjà pris.

1. `POST /api/auth/signup` part.
2. La base refuse le doublon (erreur Prisma `P2002`). `auth.service.ts` lance `new ConflictException('auth.identityTaken')`.
3. Réponse : statut `409`, `message: "auth.identityTaken"`.
4. `readCode` rend `'auth.identityTaken'`. Le formulaire reçoit `{ ok: false, code: 'auth.identityTaken', status: 409 }`.
5. `errorMessage` rend « Cette adresse e-mail ou ce nom d'affichage est déjà utilisé ».

## 6. Les tests

| Test | Ce qu'il prouve |
|---|---|
| [schemas.test.ts](../../../../packages/shared/src/schemas/schemas.test.ts) : `validation messages`, `%s reports codes, not prose` | Pour chaque schéma, une entrée refusée donne des issues dont le `message` est un code de la liste. Protège contre les messages anglais par défaut de Zod. J'ai écrit le test et ses 8 premiers cas (#26). Les autres cas ont été ajoutés depuis. |
| [messages.test.ts](../../../../apps/web/lib/i18n/messages.test.ts) : `translates exactly the declared error codes` | Dans chaque langue, les clés de `Errors` sont **exactement** `ERROR_CODES`. Un code sans phrase, ou une phrase sans code, fait échouer. |
| [auth-client.test.ts](../../../../apps/web/lib/auth/auth-client.test.ts) : `surfaces the first code of a validation array`, `falls back to a generic code...`, `reports a dead network rather than throwing` | Le client rend le premier code d'un tableau, `server.unexpected` sans code, `network.unreachable` sans réseau. Fichier de Victor, adapté aux codes par moi (#26), réécrit par Bastian (#57). |
| [error-codes.e2e-spec.ts](../../../../apps/api/test/error-codes.e2e-spec.ts) | Pas à moi : Endrit (#126). Une requête par source d'erreur de l'API. |

Les deux premiers tests sont les deux moitiés du contrat : le code partagé **n'émet que des codes**, et le web **doit une phrase à chaque code**.

```sh
# La moitié « on n'émet que des codes »
pnpm --filter @ft/shared test

# La moitié « chaque code a ses trois phrases »
pnpm --filter @ft/shared run build && pnpm --filter @ft/web exec vitest run lib/i18n/messages.test.ts
```

## 7. Les concepts à savoir expliquer

- **Séparer le quoi du comment.** L'API dit **ce qui** s'est passé (un code). Le navigateur décide **comment** le dire (la phrase, la langue).
- **Exceptions HTTP de NestJS.** `throw new UnauthorizedException('x')` arrête la requête. NestJS répond avec le statut 401 et un JSON `{ statusCode, message }`.
- **Zod partagé.** Un schéma écrit une fois, utilisé par le formulaire et par l'API. Même règle, même code.
- **Type union de chaînes.** `ErrorCode` est le type « un de ces 66 mots ». Il est calculé à partir de la liste, on ne le réécrit pas.
- **Hook React.** `useErrorMessage` est un hook parce qu'il appelle `useTranslations`. Il rend une fonction que le composant appelle quand il veut.
- **Valeur de repli.** Trois niveaux : pas de réseau, pas de code, code inconnu. Dans les trois cas l'utilisateur lit une phrase dans sa langue.

## 8. Questions possibles à la défense

**Q : Pourquoi l'API renvoie-t-elle des codes et pas des phrases ?**
R : L'API ne connaît pas la langue du lecteur. Elle est dans l'adresse du navigateur. Une phrase écrite côté serveur ne peut plus être traduite une fois envoyée. Un code, si.

**Q : L'API ne pourrait-elle pas lire `Accept-Language` et traduire elle-même ?**
R : C'est possible, mais il faudrait des catalogues dans l'API aussi, et l'en-tête dit la langue du navigateur, pas celle de la page. Quelqu'un peut lire `/de/...` avec un navigateur français. Avec les codes, il y a un seul endroit où sont les phrases.

**Q : Où un code devient-il une phrase ?**
R : À un seul endroit : `useErrorMessage()` dans `apps/web/lib/i18n/error-message.ts`. Il lit le groupe `Errors` du catalogue.

**Q : Que voit l'utilisateur si l'API envoie un code que le web ne connaît pas ?**
R : `isErrorCode` répond faux, donc on affiche `Errors.unknown` : « Une erreur est survenue. Réessaie. » dans sa langue. Pas le code brut, pas de l'anglais.

**Q : Comment ajoute-t-on un code ?**
R : On l'ajoute dans `ERROR_CODES`, on écrit sa phrase dans `Errors` des trois catalogues, puis on l'utilise dans un `throw` ou une règle Zod. Si on oublie une phrase, `messages.test.ts` échoue.

**Q : Qu'est-ce qui empêche une règle Zod de renvoyer de l'anglais ?**
R : Le test `validation messages` de `schemas.test.ts`. Il donne une mauvaise entrée à chaque schéma et vérifie que chaque `message` passe `isErrorCode`. C'est lui qui a trouvé le cas du `z.union`.

**Q : Pourquoi garder le champ `message` au lieu d'un champ `code` ?**
R : C'est le nom que NestJS donne dans ses réponses d'erreur. En gardant le format standard, toutes les exceptions de Nest passent sans code en plus. Seul le contenu change.

**Q : Pourquoi `readCode` ne garde que le premier code d'un tableau ?**
R : Le formulaire a déjà validé avec le même schéma avant d'envoyer. Un tableau de plusieurs codes venant de l'API est donc rare. Un seul message suffit.

**Q : C'est toi qui as écrit le filtre global des erreurs ? (piège)**
R : Non. `ErrorCodeFilter` et `CodeValidationPipe` sont d'Endrit, dans #126. Moi j'ai posé le contrat dans #26 : la liste, les codes dans les règles et dans les `throw` de `auth` et `users`, et la traduction dans le navigateur.

**Q : Après #26, toutes les erreurs de l'API étaient-elles des codes ? (piège)**
R : Non. Les `throw` que j'avais changés, oui. Mais une requête refusée par la validation de l'API répondait encore `Validation failed`, et le 429, une route inconnue ou un plantage répondaient en anglais. Le navigateur affichait alors la phrase générique. Endrit a fermé ces trous dans #126.

**Q : Les codes sont-ils aussi utilisés hors des formulaires ?**
R : Oui, depuis. Par exemple les erreurs du tuteur (`llm.unavailable`, `llm.rateLimited`...) que j'ai ajoutées dans #201 pour la discussion : voir [../discussion-api/README.md](../discussion-api/README.md).
