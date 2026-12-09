# Finir une leçon : concepts et questions

> Suite de [README.md](README.md), qui explique le code. Ici : les idées à savoir dire à voix haute, puis les questions qu'un correcteur peut poser.
> Rappel : ma route `PUT .../result` de #141 a été supprimée par Anaïs (#190). Ce qui est à moi et qui tourne : [goal.ts](../../../../apps/api/src/lessons/goal.ts), la transaction de `setGoal`, et le cœur de `applyFinish`.

## 8. Les concepts à savoir expliquer

**Transaction interactive Prisma.** `prisma.$transaction(async (tx) => { ... })`. Tout ce qui est fait avec `tx` est validé ensemble à la fin de la fonction. Si la fonction lance une erreur, tout est annulé. C'est ce qui permet de lire, décider en TypeScript, puis écrire.

**Verrou de ligne.** `SELECT ... FOR UPDATE` verrouille les lignes lues jusqu'à la fin de la transaction. Un autre `FOR UPDATE` ou une écriture sur ces lignes attend. Une lecture simple n'attend pas. C'est pour ça que `GET /today` reste rapide pendant qu'une leçon se termine.

**Niveau d'isolation.** Aucun `isolationLevel` n'est passé à `$transaction` dans l'API : c'est donc celui par défaut de PostgreSQL, READ COMMITTED. Chaque requête voit ce qui est validé au moment où elle démarre. C'est pour ça que la deuxième transaction, une fois le verrou obtenu, relit bien la ligne du cours et le compte du jour à jour. Et c'est aussi pour ça qu'il faut le verrou : sans lui, chacune ne verrait pas la ligne pas encore validée de l'autre.

**Pourquoi le verrou sur le cours et pas sur le résultat.** Ce qu'il faut protéger, c'est le **compte du jour** et le streak, qui appartiennent au cours. Deux leçons différentes écrivent deux lignes `LessonResult` différentes : un verrou sur ces lignes ne les ferait pas attendre l'une l'autre.

**Contrainte d'unicité.** `LessonResult` a la clé primaire `(userLevelId, lessonId)`. La base refuse une deuxième ligne pour la même paire. C'est ce qui rend `upsert` possible et ce qui fait que « compter les lignes » veut dire « compter les leçons ».

**Idempotence.** Finir deux fois la même leçon le même jour : une ligne, le meilleur score, compté une fois, objectif atteint une fois. Les quatre viennent de la clé primaire, de `merge`, de `countedToday` et de `metOn`.

**Le serveur décide.** Le navigateur envoie des réponses. Le serveur calcule le score, le jour, le compte et le streak. La réponse dit seulement ce qui s'est passé (`goalJustMet`).

**Injection de l'horloge.** `now` est créé dans le contrôleur et passé partout. Aucune fonction de `goal.ts` n'appelle `new Date()` pour connaître l'heure.

**Type `DATE` en base.** `day` et `lastGoalDay` n'ont pas d'heure. Le jour est déjà calculé dans le fuseau de l'apprenant avant d'être écrit. On ne refait jamais le calcul à partir d'une heure UTC.

## 9. Questions possibles à la défense

**Q : C'est quoi l'objectif quotidien, concrètement ?**

R : `dailyGoal` vaut 10, 30 ou 60 minutes. Une leçon vaut 10 minutes (`LESSON_MINUTES`). L'objectif est atteint quand le nombre de leçons finies ce jour-là est au moins `dailyGoal / 10`. Une leçon ratée compte aussi.

**Q : Comment le streak est-il calculé ?**

R : On garde `lastGoalDay`, le dernier jour atteint. Quand un nouveau jour est atteint : si c'est le lendemain, `streak + 1` ; sinon `streak = 1`. `bestStreak` garde le maximum. La règle est `metOn`, écrite par Anaïs. Mon `meetGoal` l'appelle et écrit le résultat.

**Q : Le streak retombe à zéro à minuit ? Il y a une tâche planifiée ?**

R : Non, aucune tâche. La base garde l'ancien nombre. À l'affichage, `currentStreak` (Anaïs) renvoie 0 si `lastGoalDay` n'est ni aujourd'hui ni hier. Et le prochain jour atteint après un trou écrit `1`.

**Q : C'est quoi « aujourd'hui » ?**

R : Le jour dans le fuseau de l'apprenant (`user.timeZone`), calculé par le serveur avec `Intl.DateTimeFormat`. Et jamais avant le dernier jour déjà enregistré pour ce cours, pour qu'un voyage vers l'ouest ne fasse pas revivre un jour fini.

**Q : Que se passe-t-il si deux requêtes de fin de leçon arrivent en même temps ?**

R : Chacune ouvre une transaction et commence par `SELECT ... FOR UPDATE` sur la ligne du cours. La première passe, la deuxième attend. Quand la première a validé, la deuxième lit le cours à jour et compte la leçon de la première. Le jour est donc atteint une seule fois. Un test e2e le prouve en tenant le verrou lui-même.

**Q : Pourquoi un verrou et pas seulement une contrainte d'unicité ?**

R : La contrainte protège « une ligne par leçon ». Elle ne protège pas le **compte**. Deux leçons différentes écrivent deux lignes différentes, sans conflit, et chacune pourrait compter avant de voir l'autre. Il faut que les deux passent l'une après l'autre.

**Q : Pourquoi du SQL brut alors que vous utilisez un ORM ?**

R : Prisma n'a pas de `FOR UPDATE`. Le SQL brut ne fait que le verrou (`SELECT id`). La ligne est ensuite relue par Prisma pour garder les types. Les valeurs sont des paramètres, pas du texte collé.

**Q : Y a-t-il une écriture conditionnelle en SQL, du genre `UPDATE ... WHERE` ?**

R : Pas dans ce chemin. La condition (`justMet`) est calculée en TypeScript, puis on écrit. C'est sûr parce que le verrou est tenu entre la lecture et l'écriture. D'autres parties du projet mettent la condition dans le `where` (la 2FA) ; ici j'ai choisi le verrou.

**Q : Si je finis deux fois la même leçon ?**

R : Le même jour : une seule ligne (`upsert` sur la clé primaire), le meilleur score reste, `countedToday` est faux, le compte ne bouge pas. Un autre jour : la ligne passe à ce nouveau jour et compte pour lui.

**Q : Et si le navigateur envoie deux fois la même dernière page ?**

R : La deuxième attend le verrou, puis voit la tentative déjà finie et reçoit `409 attempt.stale`. Cette partie est le code d'Anaïs. Le verrou qui les met en file est le mien.

**Q : Pourquoi le serveur décide et pas le navigateur ?**

R : Tout ce qui vient du navigateur peut être envoyé à la main. Le score, le jour et le streak donnent des XP et des succès : le serveur les calcule à partir de ce qu'il a lui-même gardé.

**Q : Ta route d'origine recevait un score du navigateur. Ce n'était pas un problème ?**

R : Si, et je le savais. La page de leçon n'existait pas encore. La route était cachée derrière `LESSON_STUB`, jamais activée sur le serveur déployé, où elle répondait 404. Anaïs l'a remplacée dans #190 par les tentatives, où le serveur calcule le score. Ma route a été supprimée.

**Q : Alors qu'est-ce qui est vraiment de toi dans ce qui tourne aujourd'hui ?**

R : `goal.ts` (verrou, jour du cours, objectif, streak), la transaction de `setGoal`, et le cœur de `applyFinish` qu'Anaïs a déplacé. Les règles pures sont d'Anaïs, les tentatives et les XP aussi.

**Q : Quels codes HTTP la fin de leçon peut-elle renvoyer ?**

R : 200 avec la page de résultats. 401 `auth.sessionRequired`. 404 `course.notFound` ou `lesson.notFound`. 409 `course.notPlaced` ou `attempt.stale`. 400 `attempt.invalidAnswer`, ou `course.unknownLanguage` si la langue de l'URL n'existe pas. Pour `PATCH /api/courses/:lang` : 200, 400 `course.invalidGoal`, 401, 404 `course.notFound`. Mon ancienne route `PUT .../result` répondait 200, 400 `lesson.invalidScore`, 401, 404 ou 409 ; aujourd'hui elle répond 404 parce qu'elle n'existe plus.

**Q : Pourquoi changer l'objectif passe aussi par le verrou ?**

R : Baisser l'objectif peut atteindre le jour avec les leçons déjà faites. Si une fin de leçon arrive au même moment, les deux pourraient atteindre le même jour. Avec le même verrou, elles passent l'une après l'autre.

**Q : Une limite de ce choix ?**

R : Le verrou met en file toutes les écritures d'un même cours. Pour un seul apprenant sur une seule langue, c'est sans effet visible. Autre limite : la sécurité de `meetGoal` dépend de l'appelant, qui doit avoir pris le verrou avant. Rien dans le type ne l'oblige : c'est écrit dans le commentaire de la fonction, et les tests de `setGoal` et des deux fins en même temps vérifient que le verrou est bien pris.
