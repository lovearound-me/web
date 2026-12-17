import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tooManyKey } from '../src/js/limits.js';

test('a short wait says a minute', () => {
  assert.equal(tooManyKey(1), 'Слишком много попыток, попробуй через минуту');
  assert.equal(tooManyKey(90), 'Слишком много попыток, попробуй через минуту');
});

test('up to twenty minutes says a few minutes', () => {
  assert.equal(tooManyKey(91), 'Слишком много попыток, попробуй через несколько минут');
  assert.equal(tooManyKey(1200), 'Слишком много попыток, попробуй через несколько минут');
});

test('longer or unknown says an hour', () => {
  assert.equal(tooManyKey(1201), 'Слишком много попыток, попробуй через час');
  assert.equal(tooManyKey(null), 'Слишком много попыток, попробуй через час');
  assert.equal(tooManyKey(undefined), 'Слишком много попыток, попробуй через час');
});
