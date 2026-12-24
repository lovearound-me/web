// The kinds of device as every app shows them (server docs/superpowers/specs/2026-12-10-device-cards-design.md).
// docker run --rm -v "$PWD":/w -w /w node:22-slim node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindInfo, statusLine, sections, removal, groups } from '../src/js/device-kinds.js';

const now = new Date('2026-12-10T12:00:00Z');
const opts = { now, hhmm: (d) => d.toISOString().slice(11, 16), ago: () => 'AGO' };
const device = (kind, more = {}) => ({ id: 'x', kind, name: 'Name', capabilities: ['receive'], ...more });
const status = (d) => statusLine(d, opts);

test('kinds have their group, icon and name', () => {
  assert.deepEqual(kindInfo('ios'), { group: 'apps', icon: 'phone', name: 'iPhone' });
  assert.deepEqual(kindInfo('android'), { group: 'apps', icon: 'phone', name: 'Телефон Android' });
  assert.deepEqual(kindInfo('macos'), { group: 'apps', icon: 'laptop', name: 'Mac' });
  assert.deepEqual(kindInfo('linux'), { group: 'apps', icon: 'monitor', name: 'Linux' });
  assert.deepEqual(kindInfo('telegram'), { group: 'apps', icon: 'telegram', name: 'Telegram' });
  assert.deepEqual(kindInfo('watchos'), { group: 'things', icon: 'watch', name: 'Apple Watch' });
  assert.deepEqual(kindInfo('wearos'), { group: 'things', icon: 'watch', name: 'Часы Wear OS' });
  assert.deepEqual(kindInfo('custom'), { group: 'things', icon: 'cpu', name: 'Своя плата' });
});

test('an unknown kind is a device', () => {
  assert.deepEqual(kindInfo('fridge'), { group: 'things', icon: 'chip', name: 'Устройство' });
  assert.deepEqual(kindInfo(undefined), { group: 'things', icon: 'chip', name: 'Устройство' });
});

test('a paused phone says until when', () => {
  assert.deepEqual(status(device('ios', { paused_until: '2026-12-10T18:00:00Z' })), { key: 'на паузе до {time}', args: { time: '18:00' } });
});

test('a pause in the past or unreadable is no pause', () => {
  assert.deepEqual(status(device('ios', { paused_until: '2026-12-10T08:00:00Z' })), { key: 'принимает' });
  assert.deepEqual(status(device('android', { paused_until: 'soon' })), { key: 'принимает' });
  assert.deepEqual(status(device('android', { capabilities: [] })), { key: 'не принимает' });
});

test('telegram says when the bot is blocked', () => {
  assert.deepEqual(status(device('telegram', { capabilities: [], blocked: true })), { key: 'Не принимает: бот заблокирован', danger: true });
  assert.deepEqual(status(device('telegram')), { key: 'принимает' });
});

test('a computer says online or when it was', () => {
  assert.deepEqual(status(device('macos', { online: true })), { key: 'в сети', ok: true });
  assert.deepEqual(status(device('windows', { online: false, last_seen_at: '2026-12-09T12:00:00Z' })), { key: 'был в сети {ago}', args: { ago: 'AGO' } });
  assert.deepEqual(status(device('linux')), { key: 'ещё не подключался' });
});

test('a watch is never online', () => {
  assert.deepEqual(status(device('watchos', { capabilities: ['receive', 'send'], online: true })), { key: 'принимает и отправляет' });
});

test('a lamp says online or when it was', () => {
  assert.deepEqual(status(device('lamp', { online: true })), { key: 'в сети', ok: true });
  assert.deepEqual(status(device('lamp', { last_seen_at: '2026-12-09T12:00:00Z' })), { key: 'был в сети {ago}', args: { ago: 'AGO' } });
});

test('cards show what the kind can do', () => {
  const apps = ['receive', 'who', 'name'];
  assert.deepEqual(sections(device('ios')), apps);
  assert.deepEqual(sections(device('macos')), apps);
  assert.deepEqual(sections(device('telegram')), apps);
  assert.deepEqual(sections(device('wearos', { requested_capabilities: ['receive', 'send'] })), ['who', 'book', 'does', 'name']);
  assert.deepEqual(sections(device('custom')), ['who', 'book', 'does', 'name', 'token']);
  const unknown = sections(device('fridge', { requested_capabilities: ['receive'] }));
  assert.ok(unknown.includes('who') && unknown.includes('name') && !unknown.includes('receive'));
});

test('«Кто в списке» is on every device that can use the list, sending or not', () => {
  const shows = (more) => sections(device('lamp', { capabilities: ['receive'], requested_capabilities: ['receive'], ...more })).includes('book');
  const toy = (...parts) => shows({ link: 'phone', about: { parts } });
  assert.ok(shows({}) && shows({ link: 'server', about: { parts: [{ kind: 'light' }] } }));
  assert.ok(toy({ kind: 'screen' }) && toy({ kind: 'button', targets: ['favorites'] }));
  assert.ok(!toy({ kind: 'light' }, { kind: 'button' }) && !shows({ link: 'phone' }));
});

test('removal is worded by kind', () => {
  assert.equal(removal(device('ios')), 'hide');
  assert.equal(removal(device('macos')), 'hide');
  assert.equal(removal(device('telegram')), 'unlink');
  assert.equal(removal(device('lamp')), 'disconnect');
  assert.equal(removal(device('watchos')), 'disconnect');
});

test('groups keep the server order and drop empty ones', () => {
  const lamp = device('lamp'), board = device('custom'), mac = device('macos');
  assert.deepEqual(groups([lamp, board]), [['things', [lamp, board]]]);
  assert.deepEqual(groups([lamp, mac]), [['apps', [mac]], ['things', [lamp]]]);
});
