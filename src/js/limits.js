// What a refused request (429) says, from the server's `retry_after` (seconds).

// Marks the keys for the i18n check; the caller translates them.
const tr = (key) => key;

/// The message's key: a minute, a few minutes, or an hour (also when the wait is unknown).
export function tooManyKey(retryAfter) {
  if (retryAfter == null) return tr('Слишком много попыток, попробуй через час');
  if (retryAfter <= 90) return tr('Слишком много попыток, попробуй через минуту');
  if (retryAfter <= 1200) return tr('Слишком много попыток, попробуй через несколько минут');
  return tr('Слишком много попыток, попробуй через час');
}
