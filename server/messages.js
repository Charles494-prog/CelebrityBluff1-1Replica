import { RACES } from '../src/buzzer/turns.js';
import { findPage } from '../src/show/pages.js';

const SECRET = /^[A-Za-z0-9_-]{43}$/;
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const isId = (value) => typeof value === 'string' && ID.test(value);
const isText = (value, most) => typeof value === 'string' && value.length > 0 && value.length <= most;
const isFlag = (value) => typeof value === 'boolean';
const isPage = (value) => typeof value === 'string' && findPage(value) !== null;
const isReason = (value) => value === undefined || isText(value, 40);

function matches(value, shape) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.keys(value).every((key) => Object.hasOwn(shape, key)) && Object.entries(shape).every(([key, isGood]) => isGood(value[key]));
}

const BUZZER = /^(mode:(hands|phones)|seconds:[1-9]\d?|right|wrong|nobody|open-all|give:team-\d{1,5}|free:team-\d{1,5}|new-code|clear)$/;
const isTurn = (value) => Number.isSafeInteger(value) && value >= 0;
const isTeamId = (value) => typeof value === 'string' && /^team-\d{1,5}$/.test(value);
const isRace = (value) => value === undefined || value === null || matches(value, { word: (word) => Number.isInteger(word) && word >= 0 && word < 100, phase: (phase) => RACES.includes(phase), sit: (sit) => sit === undefined || (Array.isArray(sit) && sit.length <= 20 && sit.every((at) => Number.isInteger(at) && at >= 0 && at < 20)) });
const buzzer = { id: isId, turn: isTurn, action: (value) => typeof value === 'string' && BUZZER.test(value) };

const command = { id: isId, rev: (value) => typeof value === 'string' && value.length <= 64 };

const FROM_CONTROLLER = {
  page: { ...command, page: isPage },
  replay: command,
  black: { ...command, on: isFlag },
  act: { ...command, action: (value) => isText(value, 120) },
  guide: { ...command, action: (value) => typeof value === 'string' && /^(talk:[a-z0-9-]{1,20}|begin:[1-9]\d{0,3}|chance:[1-9]\d{0,3}|final|peek|return)$/.test(value) },
  timer: { ...command, action: (value) => typeof value === 'string' && /^(start:[1-9]\d{0,3}|pause|resume|stop)$/.test(value) },
  score: { ...command, action: (value) => isText(value, 120) },
  undo: command,
  restart: command,
  'restart-all': command,
  buzzer,
  'code-here': {},
  'code-screen': {},
  'code-close': {},
  remove: { guest: isId },
};

const isAction = (value) => matches(value, {
  id: (id) => isText(id, 120),
  label: (label) => isText(label, 300),
  main: isFlag,
  key: (key) => key === null || isText(key, 20),
  mark: (mark) => ['', 'right', 'wrong'].includes(mark),
  used: isFlag,
  truth: (truth) => ['', 'FACT', 'BLUFF'].includes(truth),
});
const isTeam = (value) => matches(value, { name: (name) => isText(name, 200), points: Number.isInteger });
const isPlaceOf = (team) => team === null || Number.isInteger(team);
const isOptionalFlag = (value) => value === undefined || isFlag(value);
const isAmounts = (list) => Array.isArray(list) && list.length <= 20 && list.every(Number.isInteger);
function isPlain(value, deep) {
  if (value === null || isFlag(value) || Number.isFinite(value)) return true;
  if (typeof value === 'string') return value.length <= 400;
  if (typeof value !== 'object' || deep === 0) return false;
  const parts = Object.values(value);
  return parts.length <= 40 && parts.every((part) => isPlain(part, deep - 1));
}
const isStage = (value) => matches(value, {
  page: (page) => page === null || isPage(page),
  from: (from) => from === null || isPage(from),
  black: isFlag,
  loading: isFlag,
  sound: isFlag,
  answer: (value) => typeof value === 'string' && value.length <= 200,
  worth: (worth) => worth === null || matches(worth, { amount: Number.isInteger, given: (given) => ['', 'points', 'nobody'].includes(given), left: Number.isInteger, team: (team) => team === undefined || isPlaceOf(team), right: (right) => right === undefined || right === null || isFlag(right) }),
  talk: (talk) => talk === undefined || talk === null || (typeof talk === 'string' && /^[a-z0-9-]{1,20}$/.test(talk)),
  over: isOptionalFlag,
  peek: (peek) => peek === undefined || peek === null || isPage(peek),
  undo: isOptionalFlag,
  finalist: (team) => team === undefined || isPlaceOf(team),
  play: (play) => play === undefined || play === null || (isPlain(play, 3) && !Array.isArray(play)),
  prizes: (prizes) => prizes === undefined || matches(prizes, { prize: Number.isInteger, four: isAmounts, ten: isAmounts }),
  group: (group) => group === undefined || group === null || matches(group, { team: (team) => team === null || Number.isInteger(team), played: (list) => Array.isArray(list) && list.length <= 20 && list.every(Number.isInteger) }),
  note: (note) => typeof note === 'string' && note.length <= 300,
  timer: (timer) => timer === null || matches(timer, { total: Number.isInteger, left: Number.isInteger, running: isFlag }),
  race: isRace,
  rev: isId,
  actions: (list) => Array.isArray(list) && list.length <= 200 && list.every(isAction),
  teams: (list) => Array.isArray(list) && list.length <= 20 && list.every(isTeam),
  scoring: (list) => Array.isArray(list) && list.length <= 20 && list.every((id) => isText(id, 120)),
});
const isDone = (value) => matches(value, { id: isId, ok: isFlag, reason: isReason });

const FROM_SCREEN = {
  report: { stage: isStage, done: (list) => Array.isArray(list) && list.length <= 50 && list.every(isDone) },
  buzzer,
  'code-screen': {},
  'code-close': {},
  network: { address: (value) => isText(value, 45) },
  remove: { guest: isId },
  'remove-all': {},
};

const FROM_PLAYER = {
  join: { code: (value) => typeof value === 'string' && /^[A-Z2-9]{6}$/.test(value) },
  team: { team: isTeamId },
  buzz: { turn: isTurn },
  leave: {},
  here: {},
};

function check(shapes, body, extra = {}) {
  const shape = typeof body?.type === 'string' && Object.hasOwn(shapes, body.type) ? shapes[body.type] : null;
  return shape && matches(body, { type: () => true, ...extra, ...shape }) ? body : null;
}

export const COMMANDS = ['page', 'replay', 'black', 'timer', 'score', 'act', 'guide', 'undo', 'restart', 'restart-all'];
export const checkController = (body) => check(FROM_CONTROLLER, body);
export const checkPlayer = (body) => check(FROM_PLAYER, body);
export const checkScreen = (body) => check(FROM_SCREEN, body, { screen: isId });

export function checkConnect(body) {
  if (matches(body, { local: (value) => value === true })) return body;
  const isSecret = (value) => typeof value === 'string' && SECRET.test(value);
  return matches(body, { code: isSecret, proof: isSecret }) ? body : null;
}
