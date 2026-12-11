// The /v1 client; the contract is in the server repo, docs/schema.md.

import { API, CLIENT } from './config.js';
import { token } from './auth.js';
import { tr } from './i18n.js';
import { tooManyKey } from './limits.js';

export class ApiError extends Error {
  constructor(status, text, retryAfter = null) {
    super(text || `HTTP ${status}`);
    this.status = status;
    this.text = text || '';
    /// A limit's wait in seconds (429), if the server said it.
    this.retryAfter = retryAfter;
  }
  /// Signed out, or the session can no longer be used.
  get endsSession() {
    return this.status === 401;
  }
  /// The account's email and password are fine, the address isn't confirmed yet.
  get notVerified() {
    return this.status === 403 && this.text === 'email_not_verified';
  }
}

/// Told of every 403 email_not_verified, whoever made the call (model.js).
let onNotVerified = () => {};
export const whenNotVerified = (fn) => {
  onNotVerified = fn;
};

async function request(method, path, body) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let bearer;
    try {
      bearer = await token(attempt > 0);
    } catch (e) {
      throw e.code === 'signed-out' || String(e.code).startsWith('auth/user') ? new ApiError(401, 'signed out') : new ApiError(0, 'network');
    }
    let response;
    try {
      response = await fetch(`${API}/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${bearer}`,
          'X-Client': CLIENT,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'network');
    }
    if (response.status === 401 && attempt === 0) continue;
    const text = await response.text().catch(() => '');
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    // `code` is for programs; `error` is the same in words and may change.
    if (!response.ok) {
      // The body's `retry_after`: a browser hides the Retry-After header.
      const wait = Number(json?.retry_after ?? response.headers.get('Retry-After'));
      const error = new ApiError(response.status, json?.code || json?.error, Number.isFinite(wait) && wait > 0 ? wait : null);
      if (error.notVerified) onNotVerified();
      throw error;
    }
    return json;
  }
  throw new ApiError(401, 'unauthorized');
}

export const me = () => request('GET', 'v1/me');
export const deleteMe = () => request('DELETE', 'v1/me');
export const contacts = async () => (await request('GET', 'v1/contacts'))?.contacts ?? [];
export const addContact = (code, label, close, color) => request('POST', 'v1/contacts', { code, label, close, color });
export const updateContact = (id, fields) => request('PATCH', `v1/contacts/${encodeURIComponent(id)}`, fields);
export const deleteContact = (id) => request('DELETE', `v1/contacts/${encodeURIComponent(id)}`);
export const signal = (id) => request('POST', 'v1/events', { type: 'signal', to: { contact: id } });
export const signalAnyone = () => request('POST', 'v1/events', { type: 'signal', to: { anyone: true } });
export const devices = async () => (await request('GET', 'v1/devices'))?.devices ?? [];
/// `{device, token}`: the token comes back only here, once.
export const addDevice = (name, capabilities) => request('POST', 'v1/devices', { name, kind: 'custom', capabilities });
export const deleteDevice = (id) => request('DELETE', `v1/devices/${encodeURIComponent(id)}`);
/// One device's name, switches, quiet hours or book: the device as it is after.
export const changeDevice = (id, fields) => request('PATCH', `v1/devices/${encodeURIComponent(id)}`, fields);
/// A board's new token, shown once; the old one stops at once.
export const newDeviceToken = (id) => request('POST', `v1/devices/${encodeURIComponent(id)}/token`);
/// A device's code: its card `{name, kind, capabilities, expires_in}`; then
/// the device joins this account. The code goes in the body, never the URL.
export const findPairing = (code) => request('POST', 'v1/pairing/find', { code });
export const confirmPairing = (code) => request('POST', 'v1/pairing/confirm', { code });
/// Another own account into this one (`other`: its ID token from a sign-in
/// just now); without `confirm`, only what would move.
export const merge = (other, confirm) => request('POST', 'v1/me/merge', { token: other, confirm });
/// A one-time ticket for the socket: a browser can't send headers there.
export const streamTicket = () => request('POST', 'v1/stream/ticket');

/// What the person reads, as in the apps.
export function apiMessage(e) {
  if (!(e instanceof ApiError)) return tr('Сервер не ответил, попробуй ещё раз');
  if (e.status === 0) return tr('Нет связи, проверь интернет');
  if (e.status === 401) return tr('Нужно войти заново');
  if (e.notVerified) return tr('Сначала подтверди почту');
  if (e.text === 'own_code') return tr('Это твоя собственная ссылка');
  if (e.status === 400 && e.text === 'code') return tr('Не похоже на ссылку-приглашение');
  if (e.text === 'book_full') return tr('В списке уже 200 человек');
  if (e.text === 'too_many_devices') return tr('Устройств уже много, отключи лишние');
  if (e.text === 'no_token') return tr('Подключи заново по коду');
  if (e.status === 404) return tr('Не нашли');
  if (e.text === 'too_many_close') return tr('Рядом уже 12 человек: сначала убери кого-нибудь.');
  if (e.status === 409) return tr('Уже есть в списке');
  if (e.status === 429) return tr(tooManyKey(e.retryAfter));
  return tr('Сервер не ответил, попробуй ещё раз');
}
