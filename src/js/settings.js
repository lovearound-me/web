// What stays in this browser, as the desktop apps keep it on the computer:
// the own color, how a signal looks, pause, language. The server keeps the
// contacts, their names and colors.

const KEY = 'lovearound.settings';
export const FOREVER = 8.64e15;

const reducedMotion = (() => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
})();

const DEFAULTS = {
  myColor: 1,
  sound: false,
  calm: reducedMotion,
  emojiCount: 40,
  minGap: 1,
  acceptAnyone: true,
  /// "Получать сердечки в этом браузере": off, no signal shows here and the
  /// stream asks for none to anyone; sending still works.
  receiveHere: true,
  lastSent: {},
  pausedUntil: null,
  language: '',
  /// The note that the browser receives only while the tab is open, closed once.
  webNoteSeen: false,
};

/// Where versions before anyone-wait.js kept it.
export let olderAnyoneSentAt = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    // The colors are kept on the server now, the hour of a signal to anyone in anyone-wait.js.
    const { contactColors, anyoneSentAt, ...rest } = saved && typeof saved === 'object' ? saved : {};
    olderAnyoneSentAt ??= anyoneSentAt;
    return { ...DEFAULTS, ...rest };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private mode or storage off: the settings last as long as the tab.
  }
}

/// Another tab of the app changed them: take its values.
export function reload() {
  Object.assign(settings, load());
}

export const STORAGE_KEY = KEY;
