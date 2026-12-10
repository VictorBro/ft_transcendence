**`generateStructured`** : l'entrée. Elle chronomètre l'appel, appelle `send`, compte `ok` ou la raison de l'échec pour Prometheus, puis renvoie la réponse ou relance l'erreur.

**`send`** : l'appel HTTP à Gemini. Elle envoie la requête, lit la réponse, gère les erreurs HTTP, puis extrait et valide le texte.

**`requestBody`** : construit le JSON envoyé à Google : consignes, message, et le schéma JSON que la réponse doit suivre.

**`unreachable`** : pas de réponse du tout (réseau, timeout) → `LlmError` retryable.

**`httpError`** : statut autre que 2xx → `LlmError`, retryable ou non selon le code.

**`isRetryable`** : dit si un statut HTTP vaut un nouvel essai (429, 5xx…).

**`quotaRefusal`** : lit un 429 pour savoir si c'est le quota du jour, qui n'est pas retryable.

**`parseJson`** : `JSON.parse` qui lève une `LlmError` retryable au lieu d'un `SyntaxError`.

**`record`** : logue les tokens et la durée, compte les tokens pour Prometheus.

**`replyText`** : sort le texte de la réponse. Prompt bloqué ou réponse coupée → erreur non retryable.

**`answerText`** : recolle les morceaux de texte de la réponse, sans le raisonnement (« thought »).

**`parseReply`** : `parseJson` puis validation Zod. Non conforme → erreur retryable.

```
generateStructured
 └→ send
     ├→ requestBody
     ├→ unreachable          (si fetch ou la lecture échoue)
     ├→ httpError            (si statut ≠ 2xx)
     │   ├→ isRetryable
     │   └→ quotaRefusal
     ├→ parseJson
     ├→ record
     ├→ replyText
     │   └→ answerText
     └→ parseReply
         └→ parseJson
```
