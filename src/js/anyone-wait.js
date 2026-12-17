// The hour between signals to anyone: how long until this account's next one.
// The server says it on the socket (`limits`) and in its answers to a send,
// and these come in any order. Kept in this browser apart from the settings
// and read anew each time, so the tabs never hold different times, nor does
// one tab's save bring back another's old one.
//
// Counted by the clock on the wall: a page has no other that surely goes on
// while the computer sleeps. If it is set, the socket opens anew (stream.js)
// and the server says the time again.

const HOUR = 3600_000;
/// When the last one went, by what the server said of the next; 0: it can go now.
const SENT = 'lovearound.anyoneSentAt';
/// When the server last answered a send from this browser: a socket opened
/// before that may still bring older news.
const ANSWERED = 'lovearound.anyoneAnsweredAt';
/// When one last went from this browser, for "Улетело".
const FLEW = 'lovearound.anyoneFlewAt';
export const ANYONE_KEYS = [SENT, ANSWERED, FLEW];

/// `anyone_in` of the socket's `limits`; null for anything but whole seconds
/// within the hour: what is known stays.
export function limitsSeconds(msg) {
  const seconds = msg.anyone_in;
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= 3600 ? seconds : null;
}

const browserStorage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

export class AnyoneWait {
  /// `olderSentAt`: what versions before this one kept among the settings.
  constructor(storage = browserStorage, clock = Date.now, olderSentAt = null) {
    this.storage = storage;
    this.clock = clock;
    /// Private mode or storage off: it lasts as long as the tab.
    this.own = new Map();
    if (olderSentAt && this.read(SENT) == null) this.write(SENT, olderSentAt);
  }

  read(key) {
    let value = null;
    try {
      value = this.storage.getItem(key);
    } catch {
      // Below.
    }
    return value == null ? this.own.get(key) ?? null : Number(value);
  }

  write(key, value) {
    this.own.set(key, value);
    try {
      this.storage.setItem(key, value);
    } catch {
      // Kept in `own`.
    }
  }

  /// When the next one can go; 0: now, as far as is known.
  get until() {
    const sentAt = this.read(SENT);
    // Over an hour: the clock was set back since.
    return sentAt ? Math.min(sentAt, this.clock()) + HOUR : 0;
  }

  /// Whole minutes until the next signal to anyone, or null if it can go now.
  minutes() {
    const left = this.until - this.clock();
    return left > 0 ? Math.ceil(left / 60_000) : null;
  }

  /// "Улетело" only right after, and only for one sent from this browser.
  justSent() {
    const ago = this.clock() - (this.read(FLEW) ?? 0);
    return ago >= 0 && ago < 120_000;
  }

  /// The socket's `limits`: replaces what was known. Only a socket opened
  /// before the last answer to a send can't shorten the wait: what it says
  /// may have been true before that send.
  told(seconds, openedAt) {
    const now = this.clock();
    const next = now + seconds * 1000;
    const answeredAt = this.read(ANSWERED) ?? 0;
    const older = answeredAt <= now && openedAt <= answeredAt;
    if (!older || next > this.until) this.write(SENT, next - HOUR);
  }

  /// 202 to a send begun at `startedAt`: the hour began somewhere between
  /// then and now. If `limits` has already said when, that stays.
  accepted(startedAt) {
    const now = this.clock();
    this.write(ANSWERED, now);
    this.write(FLEW, now);
    if (this.until < startedAt + HOUR) this.write(SENT, now);
  }

  /// 429: one went from elsewhere this hour. Never shortens a wait that
  /// `limits` brought while the answer was on its way. Without a time in it,
  /// a whole hour, unless something better is known.
  refused(retryAfter) {
    const now = this.clock();
    if (retryAfter == null) {
      if (this.minutes() == null) this.write(SENT, now);
      return;
    }
    this.write(ANSWERED, now);
    const next = now + Math.min(retryAfter, 3600) * 1000;
    if (next > this.until) this.write(SENT, next - HOUR);
  }

  /// Signed out: the next account has its own hour.
  clear() {
    for (const key of ANYONE_KEYS) this.write(key, 0);
  }
}
