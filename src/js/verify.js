// «Проверь почту»: an account made with an email and a password confirms the
// address by the link in Firebase's email. Shown right after making the
// account, at every sign-in or load until the address is confirmed, and
// whenever the server answers 403 email_not_verified: without «Позже», the
// app waits for it. From Settings (a way in added later), with «Позже».
//
// «Я подтвердил(а)» reloads the account and takes a fresh ID token (the old
// one still says email_verified: false). Coming back to the tab checks too,
// quietly. «Отправить ещё раз» waits a minute between emails: Firebase
// refuses more than a few.

import { h, icon } from './lib.js';
import { tr } from './i18n.js';
import { m, signOut, laterVerify, verified } from './model.js';
import * as auth from './auth.js';
import { slot } from './ui.js';

export function verifyScreen() {
  let busy = false;
  let message = null; // { text, ok }
  let ticker = null;

  const waitLeft = () => Math.max(0, auth.lastVerifySent() + auth.RESEND_AFTER - Date.now());

  async function check(quiet = false) {
    if (busy) return;
    busy = true;
    if (!quiet) message = null;
    update();
    try {
      if (await auth.checkVerified()) {
        busy = false;
        verified();
        return;
      }
      if (!quiet) message = { text: tr('Пока не видим подтверждения. Нажми ссылку в письме и попробуй ещё раз.') };
    } catch (e) {
      if (!quiet) message = { text: auth.authMessage(e) ?? tr('Вход не завершился, попробуй ещё раз') };
    }
    busy = false;
    update();
  }

  async function resend(first = false) {
    if (waitLeft() > 0) return;
    message = null;
    try {
      await auth.sendVerification();
      if (!first) message = { text: tr('Отправили ещё раз'), ok: true };
    } catch (e) {
      message = { text: auth.authMessage(e) ?? tr('Не получилось, попробуй ещё раз') };
    }
    update();
  }

  const lead = h('div', { class: 'muted' });
  const confirmButton = h('button', { class: 'primary', onclick: () => check() });
  const resendButton = h('button', { class: 'secondary', onclick: () => resend() });
  const laterButton = h('button', { type: 'button', class: 'link', onclick: laterVerify }, tr('Позже'));
  const spacer = h('span', { class: 'grow' });
  const say = slot();

  function update() {
    const address = m.email || auth.user()?.email || '';
    const text = !m.verifyMade
      ? tr('Осталось подтвердить почту: нажми ссылку в письме, которое пришло на {email}.', { email: '\u0000' })
      : tr('Отправили письмо на {email}. Нажми ссылку в нём, чтобы подтвердить, что почта твоя.', { email: '\u0000' });
    // The address stands out: it is the thing to check.
    const [before, after = ''] = text.split('\u0000');
    lead.replaceChildren(before, h('strong', { style: { color: 'var(--ink)', fontWeight: '600' } }, address), after);
    confirmButton.disabled = busy;
    confirmButton.textContent = busy ? tr('Проверяем…') : tr('Я подтвердил(а)');
    const left = waitLeft();
    resendButton.disabled = left > 0;
    resendButton.textContent = left > 0
      ? tr('Отправить ещё раз через {time}', { time: `0:${String(Math.ceil(left / 1000)).padStart(2, '0')}` })
      : tr('Отправить ещё раз');
    // Alone, without «Позже», the way out is in the middle like the rest.
    laterButton.hidden = spacer.hidden = m.verify !== 'soft';
    say.fill(message && (message.ok
      ? h('div', { class: 'notice center small' }, message.text)
      : h('div', { class: 'error', role: 'alert' }, icon('alert', 14), h('span', null, message.text))));
  }

  // The countdown on «Отправить ещё раз».
  ticker = setInterval(() => document.contains(el) ? update() : clearInterval(ticker), 1000);
  // Back from the email in another tab or app: maybe done already.
  const back = () => document.visibilityState === 'visible' && check(true);
  document.addEventListener('visibilitychange', back);

  const el = h('div', { class: 'page signin col', style: { gap: '16px' } },
    h('div', { class: 'col center', style: { gap: '10px', alignItems: 'center', paddingTop: '8px' } },
      h('div', { class: 'hello-heart' }, icon('mail', 28)),
      h('h1', { class: 'hello' }, tr('Проверь почту')),
      lead),
    h('div', { class: 'col', style: { gap: '8px' } }, confirmButton, resendButton, say),
    h('div', { class: 'note center' }, tr('Письма нет? Загляни в «Спам».')),
    h('div', { class: 'row', style: { fontSize: '13px', justifyContent: 'center' } },
      h('button', { type: 'button', class: 'muted', onclick: () => signOut() }, tr('Не та почта? Выйти')),
      spacer,
      laterButton));

  // Another account's screen, or none: no countdown, no listener left behind.
  let gone = false;
  const leave = () => {
    gone = true;
    clearInterval(ticker);
    document.removeEventListener('visibilitychange', back);
  };

  // Needed: maybe confirmed already elsewhere (Firebase's copy here is
  // older), so a quiet look first. Still not, and no email from this browser
  // lately (an account made before there were any): one goes now.
  if (m.verify === 'needed') {
    check(true).then(() => {
      if (m.verify && !gone && Date.now() - auth.lastVerifySent() > 3600_000) resend(true);
    });
  }

  update();
  return { el, update, leave };
}
