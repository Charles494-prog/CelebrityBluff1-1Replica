import { buzz, isLate, isLockedOut, judge, lookOf, nextChange, setMode, setRace, setSeconds, setTeams, start, timeLeft } from '../src/buzzer/turns.js';
import { createTries } from './guests.js';
import { MOST_STREAMS, createBuckets, createPlayers, newJoinCode } from './players.js';

export const PLAYER_COOKIE = 'celebrity_bluff_player';
const KEEP_OFF = 20_000;
const RESULTS = 200;
const TURN_ACTION = /^(right|wrong|nobody|open-all|give:)/;

function readCookie(request) {
  const part = (request.headers.cookie ?? '').split(';').map((text) => text.trim()).find((text) => text.startsWith(`${PLAYER_COOKIE}=`));
  return part ? part.slice(PLAYER_COOKIE.length + 1) : '';
}

export function createBuzzer({ now = Date.now, address, tellHosts, openStream, reply, most }) {
  const players = createPlayers({ now, most });
  const tries = createTries({ now });
  const visits = createBuckets({ now, size: 60, refill: 20 });
  const presses = createBuckets({ now, size: 10, refill: 5 });
  const results = new Map();
  const asked = new Set();
  let state = start();
  let code = null;
  let count = 0;
  let alarm = 0;
  let presence = '';

  function hostView() {
    const place = state.mode === 'phones' ? address() : null;
    return {
      mode: state.mode,
      seconds: state.seconds,
      code: state.mode === 'phones' ? code : null,
      address: place && `${place}/buzz`,
      link: place && `http://${place}/buzzer.html#j=${code}`,
      phase: state.phase,
      away: state.away,
      up: !state.away && state.race?.phase === 'open',
      word: state.race?.word ?? null,
      turn: state.turn,
      first: state.first,
      winner: state.winner,
      left: timeLeft(state.until, now()),
      late: isLate(state, now()),
      teams: state.teams.map(({ id, name }) => {
        const player = players.at(id);
        return { id, name, phone: !player ? 'none' : players.isOnline(player) ? 'on' : 'away', asked: asked.has(id), locked: isLockedOut(state, id) };
      }),
    };
  }

  function playerView(player, at = now()) {
    const look = lookOf(state, player.team, at);
    count += 1;
    return {
      type: 'player',
      count,
      turn: state.turn,
      seconds: state.seconds,
      notice: look.view === 'choose' ? player.notice : '',
      teams: look.view === 'choose' ? state.teams.map(({ id, name }) => ({ id, name, taken: Boolean(players.at(id)) })) : [],
      canLeave: ['wait', 'won', 'lost', 'done'].includes(look.view),
      ...look,
    };
  }

  function tellAll(at = now()) {
    players.all().forEach((player) => {
      if (!player.streams.size) return;
      const view = playerView(player, at);
      player.streams.forEach((stream) => stream.send(view));
    });
    tellHosts();
  }

  function plan(at = now()) {
    clearTimeout(alarm);
    const wait = nextChange(state, at);
    if (wait === null) return;
    alarm = setTimeout(() => {
      const then = now();
      tellAll(then);
      plan(then);
    }, Math.max(10, wait + 1));
    alarm.unref();
  }

  function apply(next) {
    if (next === state) return;
    state = next;
    const teams = new Set(state.teams.map(({ id }) => id));
    players.all().filter(({ team }) => team && !teams.has(team)).forEach((player) => {
      player.team = null;
      player.notice = 'out';
    });
    asked.forEach((id) => { if (!teams.has(id)) asked.delete(id); });
    tellAll();
    plan();
  }

  function end(player, reason) {
    player.streams.forEach((stream) => {
      stream.send({ type: 'gone', reason });
      stream.end();
    });
  }

  function command({ action, turn }) {
    const [name, value] = action.split(':');
    if (TURN_ACTION.test(action)) {
      if (turn !== state.turn) return { ok: false, reason: 'changed' };
      const next = judge(state, action, now());
      if (!next) return { ok: false, reason: 'nothing' };
      apply(next);
      return { ok: true };
    }
    if (name === 'mode') {
      if (value === 'phones') code ??= newJoinCode();
      apply(setMode(state, value, now()));
    }
    if (name === 'seconds') {
      const next = setSeconds(state, Number(value));
      if (next === state) return { ok: false, reason: 'nothing' };
      apply(next);
    }
    if (name === 'free') {
      const player = players.at(value);
      if (!player) return { ok: false, reason: 'nothing' };
      Object.assign(player, { team: null, notice: 'freed', blocked: { team: value, until: now() + KEEP_OFF } });
      asked.delete(value);
      tellAll();
    }
    if (name === 'new-code' || name === 'clear') {
      if (state.mode !== 'phones') return { ok: false, reason: 'nothing' };
      code = newJoinCode();
      if (name === 'clear') {
        const all = players.all();
        players.clear();
        asked.clear();
        all.forEach((player) => end(player, 'removed'));
      }
      tellAll();
    }
    return { ok: true };
  }

  function run(from, message) {
    const key = `${from}:${message.id}`;
    if (!results.has(key)) results.set(key, command(message));
    if (results.size > RESULTS) results.delete(results.keys().next().value);
    return results.get(key);
  }

  function join(request, response, message) {
    if (players.find(readCookie(request))) return reply(response, 200, { ok: true });
    if (state.mode !== 'phones') return reply(response, 403, { ok: false, reason: 'off' });
    const from = request.socket.remoteAddress;
    if (tries.isBlocked(from)) return reply(response, 429, { ok: false, reason: 'wait' });
    if (message.code !== code) {
      tries.add(from);
      return reply(response, 403, { ok: false, reason: 'unknown' });
    }
    const added = players.add();
    if (!added) return reply(response, 409, { ok: false, reason: 'full' });
    response.setHeader('Set-Cookie', `${PLAYER_COOKIE}=${added.secret}; HttpOnly; SameSite=Strict; Path=/api/buzzer; Max-Age=43200`);
    return reply(response, 200, { ok: true });
  }

  function choose(player, team) {
    if (state.mode !== 'phones') return 'off';
    if (player.team === team) return null;
    if (player.team) return 'has-team';
    if (!state.teams.some(({ id }) => id === team)) return 'no-team';
    if (player.blocked?.team === team && now() < player.blocked.until) return 'freed';
    if (players.at(team)) {
      asked.add(team);
      tellHosts();
      return 'taken';
    }
    Object.assign(player, { team, notice: '', blocked: null });
    asked.delete(team);
    tellAll();
    return null;
  }

  function leave(player) {
    if (!player.team) return null;
    if (!playerView(player).canLeave) return 'changed';
    Object.assign(player, { team: null, notice: '' });
    tellAll();
    return null;
  }

  function press(player, turn) {
    const { state: next, result } = buzz(state, { team: player.team, turn }, now());
    apply(next);
    return result;
  }

  return {
    update({ race = null, teams }) {
      apply(setRace(setTeams(state, teams.map(({ name }) => name), now()), race, now()));
    },
    run,
    view: hostView,
    message: () => ({ type: 'buzzer', buzzer: hostView() }),
    allows: (request) => visits.take(request.socket.remoteAddress),
    post(request, response, message) {
      if (message.type === 'join') return join(request, response, message);
      const player = players.find(readCookie(request));
      if (!player) return reply(response, 401, { ok: false, reason: 'none' });
      if (message.type === 'here') {
        this.look();
        return reply(response, 200, { ok: true });
      }
      if (!presses.take(player.key)) return reply(response, 429, { ok: false, reason: 'slow' });
      if (message.type === 'buzz') {
        const result = press(player, message.turn);
        return reply(response, 200, { ok: true, result, look: playerView(player) });
      }
      const reason = message.type === 'team' ? choose(player, message.team) : leave(player);
      return reply(response, 200, reason ? { ok: false, reason } : { ok: true, look: playerView(player) });
    },
    follow(request, response) {
      const secret = readCookie(request);
      const player = players.find(secret);
      const stream = openStream(request, response);
      if (!player) {
        stream.send({ type: 'gone', reason: secret ? 'ended' : 'none' });
        stream.end();
        return;
      }
      if (player.streams.size >= MOST_STREAMS) {
        const oldest = player.streams.values().next().value;
        player.streams.delete(oldest);
        oldest.end();
      }
      player.streams.add(stream);
      stream.onClose(() => {
        player.streams.delete(stream);
        this.look();
      });
      stream.send(playerView(player));
      this.look();
    },
    look() {
      const next = JSON.stringify(hostView().teams);
      if (next === presence) return;
      presence = next;
      tellHosts();
    },
    ping() {
      players.all().forEach(({ streams }) => streams.forEach((stream) => stream.send({ type: 'ping' })));
      this.look();
    },
    close: () => clearTimeout(alarm),
  };
}
