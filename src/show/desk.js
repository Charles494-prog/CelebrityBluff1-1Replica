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
