import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { AnyoneWait, limitsSeconds } from '../src/js/anyone-wait.js';

const HOUR = 3600_000;
const START = 1_790_000_000_000;

let stored;
let now;
let wait;
/// Another tab, or the same one after a reload: the same storage and clock.
const tab = (olderSentAt) => new AnyoneWait({ getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)) }, () => now, olderSentAt);
const pass = (seconds) => {
  now += seconds * 1000;
};

beforeEach(() => {
  stored = new Map();
  now = START;
  wait = tab();
});

test('only whole seconds within the hour are read', () => {
  const read = (value) => limitsSeconds(JSON.parse(`{"type":"limits","anyone_in":${value}}`));
  assert.equal(read('3540'), 3540);
  assert.equal(read('0'), 0);
  assert.equal(read('3600'), 3600);
  for (const bad of ['"0"', '""', 'null', 'true', 'false', '0.5', '-1', '3601', '1e99', '{}', '[0]', '[]']) assert.equal(read(bad), null, bad);
  assert.equal(limitsSeconds({ type: 'limits' }), null);
});

test("the server's seconds replace what was known", () => {
  wait.told(3540, now);
  assert.equal(wait.minutes(), 59);
  wait.told(61, now);
  assert.equal(wait.minutes(), 2);
  wait.told(0, now);
  assert.equal(wait.minutes(), null);
});

test('it counts down to nothing', () => {
  wait.told(120, now);
  pass(60);
  assert.equal(wait.minutes(), 1);
  pass(60);
  assert.equal(wait.minutes(), null);
});

test('an hour at most, whatever the clock was set to', () => {
  wait.told(1800, now);
  now -= 30 * HOUR;
  assert.equal(wait.minutes(), 60);
});

test('202 is a whole hour, and flew from here for two minutes', () => {
  wait.accepted(now);
  assert.equal(wait.minutes(), 60);
  assert.equal(wait.justSent(), true);
  pass(119);
  assert.equal(wait.justSent(), true);
  pass(1);
  assert.equal(wait.justSent(), false);
});

test("another device's signal and a refusal never say «Улетело»", () => {
  wait.told(3600, now);
  assert.equal(wait.minutes(), 60);
  assert.equal(wait.justSent(), false);
  wait.refused(3600);
  assert.equal(wait.justSent(), false);
  wait.refused(null);
  assert.equal(wait.justSent(), false);
});

test('a late answer does not begin the hour again', () => {
  const started = now;
  pass(1);
  wait.told(3600, started - 5000);
  pass(59);
  wait.accepted(started);
  pass(1);
  assert.equal(wait.minutes(), 59);
  assert.equal(wait.justSent(), true);
});

test('an old zero during the send gives way to the answer', () => {
  wait.told(0, now - 100);
  wait.accepted(now);
  assert.equal(wait.minutes(), 60);
});

test('an old zero after the answer is not taken', () => {
  const opened = now;
  pass(1);
  wait.accepted(now);
  pass(1);
  wait.told(0, opened);
  assert.equal(wait.minutes(), 60);
});

test('a socket opened after the answer is believed', () => {
  wait.accepted(now);
  pass(60);
  wait.told(0, now);
  assert.equal(wait.minutes(), null);
});

test('refused waits exactly what the server says, within the hour', () => {
  wait.refused(25 * 60);
  assert.equal(wait.minutes(), 25);
  wait.told(0, now - 1000);
  assert.equal(wait.minutes(), 25);
  wait.clear();
  wait.refused(9000);
  assert.equal(wait.minutes(), 60);
});

test('refused without a time: an hour, unless something better is known', () => {
  wait.refused(null);
  assert.equal(wait.minutes(), 60);
  wait.told(1200, now - 1000);
  assert.equal(wait.minutes(), 20);
  wait.refused(null);
  assert.equal(wait.minutes(), 20);
});

test('a late refusal does not shorten a newer hour', () => {
  wait.told(3600, now - 5000);
  wait.refused(1);
  assert.equal(wait.minutes(), 60);
});

test('signed out: nothing is left, not even for a socket opened before', () => {
  wait.accepted(now);
  wait.clear();
  assert.equal(wait.minutes(), null);
  assert.equal(wait.justSent(), false);
  assert.equal(tab(now - 60_000).minutes(), null);
  wait.told(600, now - 1000);
  assert.equal(wait.minutes(), 10);
});

// ---- several tabs ----------------------------------------------------------------

test('every tab knows at once, with no event between them', () => {
  const other = tab();
  wait.told(1800, now);
  assert.equal(other.minutes(), 30);
  other.told(0, now);
  assert.equal(wait.minutes(), null);
});

test("another tab's old socket does not shorten the wait after this tab's answer", () => {
  const other = tab();
  const opened = now;
  pass(1);
  wait.accepted(now);
  pass(1);
  other.told(0, opened);
  assert.equal(wait.minutes(), 60);
});

test("another tab's `limits` does not take «Улетело» away", () => {
  const other = tab();
  wait.accepted(now);
  other.told(3600, now - 1000);
  assert.equal(wait.justSent(), true);
});

test('the time an older version kept counts, until something newer is known', () => {
  assert.equal(tab(now - 50 * 60_000).minutes(), 10);
  wait.told(0, now);
  assert.equal(tab(now - 50 * 60_000).minutes(), null);
});

test('without storage it lasts as long as the tab', () => {
  const none = () => {
    throw new Error('denied');
  };
  const alone = new AnyoneWait({ getItem: none, setItem: none }, () => now);
  alone.told(600, now);
  assert.equal(alone.minutes(), 10);
  alone.clear();
  assert.equal(alone.minutes(), null);
});

test('a clock set back does not make every later socket an old one', () => {
  wait.accepted(now);
  now -= 5 * HOUR;
  wait.told(0, now);
  assert.equal(wait.minutes(), null);
});

test('in every language the wait has the time after a dash: the tile shows only that', () => {
  const dir = new URL('../i18n/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const text = JSON.parse(readFileSync(new URL(file, dir)))['Кому-нибудь — через {n} мин'];
    if (file !== 'ru.json') assert.match(text ?? '', /^[^—]+ — [^—]*\{n\}[^—]*$/, file);
  }
});
