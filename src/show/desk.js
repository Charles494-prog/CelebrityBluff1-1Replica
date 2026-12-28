import { randomId } from './link.js';

export const QUIET = 500;

export function createDesk({ send, now = () => performance.now(), quiet = QUIET, onBusy = () => {} }) {
  let busy = false;
  let last = -Infinity;
  let kind = '';
  return {
    get busy() {
      return busy;
    },
    async press(command, rev, { isSure = false } = {}) {
      if (busy || (!isSure && command.type === kind && now() - last < quiet)) return { ok: false, reason: 'double' };
      busy = true;
      last = now();
      kind = command.type;
      onBusy(true);
      try {
        return await send({ ...command, id: randomId(), rev });
      } finally {
        busy = false;
        onBusy(false);
      }
    },
  };
}

const CALLS = ['fact', 'bluff'];

export const isCall = ({ page, play }, command) => page === 'top-10' && play?.step === 'play' && command?.type === 'act' && CALLS.includes(command.action);

export function createCalls({ send, stage, onChange = () => {}, onFail = () => {}, now = () => performance.now(), quiet = 400, patience = 4_000, rest = 20 }) {
  let list = [];
  let work = null;
  let last = -Infinity;
  const wait = () => new Promise((done) => { setTimeout(done, rest); });
  const place = () => {
    const { page, play } = stage() ?? {};
    return page === 'top-10' && play?.step === 'play' ? play.at : null;
  };

  async function until(isTrue) {
    const from = now();
    while (!isTrue()) {
      if (now() - from > patience) return false;
      await wait();
    }
    return true;
  }

  async function sendAll() {
    while (list.length) {
      const { command, at } = list[0];
      const result = place() === at ? await send(command, stage().rev) : { ok: false, reason: 'changed' };
      const isDone = result.ok && await until(() => place() !== at);
      if (!isDone) {
        list = [];
        onChange();
        onFail(result.ok ? 'no-answer' : result.reason);
        return;
      }
      list = list.slice(1);
      onChange();
    }
  }

  function seen(real) {
    if (!list.length || place() === null) return real;
    const { play } = real;
    return { ...real, play: { ...play, at: Math.min(Math.max(play.at, list.at(-1).at + 1), play.list.length - 1) } };
  }

  return {
    seen,
    press(command) {
      const at = list.length ? list.at(-1).at + 1 : place();
      if (at === null || at >= stage().play.list.length || now() - last < quiet) return false;
      last = now();
      list = [...list, { command, at }];
      onChange();
      work ??= sendAll().finally(() => { work = null; });
      return true;
    },
    get work() {
      return work;
    },
  };
}

export function createConfirm({ now = () => performance.now(), soonest = 600, latest = 5_000 } = {}) {
  let asked = -Infinity;
  return {
    press() {
      const since = now() - asked;
      if (since < soonest) return 'wait';
      if (since <= latest) {
        asked = -Infinity;
        return 'yes';
      }
      asked = now();
      return 'ask';
    },
    clear() {
      asked = -Infinity;
    },
  };
}
