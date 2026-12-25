const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function randomId(length = 22) {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => alphabet[byte & 63]).join('');
}

const pause = (time) => new Promise((done) => setTimeout(done, time));

export async function post(url, body, { tries = 4, limit = 6_000, rest = 400, fetcher = fetch } = {}) {
  for (let turn = 0; turn < tries; turn += 1) {
    if (turn) await pause(rest * turn);
    try {
      const response = await fetcher(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(limit),
      });
      return { ...(await response.json()), status: response.status };
    } catch {
      continue;
    }
  }
  return { ok: false, reason: 'offline', status: 0 };
}

export function openStream(url, { onMessage, onLost, Source = globalThis.EventSource, silence = 8_000, slowest = 3_000 }) {
  let source = null;
  let watchdog = 0;
  let retry = 0;
  let wait = 400;
  let heard = 0;
  let stopped = false;

  function rest() {
    clearTimeout(watchdog);
    clearTimeout(retry);
    source?.close();
    source = null;
  }

  function lost() {
    if (stopped) return;
    rest();
    onLost();
    retry = setTimeout(open, wait);
    wait = Math.min(wait * 1.6, slowest);
  }

  function listen() {
    clearTimeout(watchdog);
    watchdog = setTimeout(lost, silence);
  }

  function open() {
    rest();
    if (stopped) return;
    const mine = new Source(url);
    source = mine;
    listen();
    mine.onmessage = ({ data }) => {
      if (source !== mine) return;
      heard = Date.now();
      wait = 400;
      listen();
      const message = JSON.parse(data);
      if (message.type !== 'ping') onMessage(message);
    };
    mine.onerror = () => {
      if (source === mine) lost();
    };
  }

  open();
  return {
    lost,
    wake() {
      if (!stopped && Date.now() - heard > 3_500) open();
    },
    stop() {
      stopped = true;
      rest();
    },
  };
}
