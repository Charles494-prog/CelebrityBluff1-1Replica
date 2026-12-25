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

const command = { id: isId, rev: (value) => typeof value === 'string' && value.length <= 64 };

const FROM_CONTROLLER = {
  page: { ...command, page: isPage },
  replay: command,
  black: { ...command, on: isFlag },
  act: { ...command, action: (value) => isText(value, 120) },
  timer: { ...command, action: (value) => typeof value === 'string' && /^(start:[1-9]\d{0,3}|pause|resume|stop)$/.test(value) },
  score: { ...command, action: (value) => isText(value, 120) },
  undo: command,
  restart: command,
  'restart-all': command,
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
const isStage = (value) => matches(value, {
  page: (page) => page === null || isPage(page),
  from: (from) => from === null || isPage(from),
  black: isFlag,
  loading: isFlag,
  sound: isFlag,
  answer: (value) => typeof value === 'string' && value.length <= 200,
  worth: (worth) => worth === null || matches(worth, { amount: Number.isInteger, given: (given) => ['', 'points', 'nobody'].includes(given), left: Number.isInteger }),
  note: (note) => typeof note === 'string' && note.length <= 300,
  timer: (timer) => timer === null || matches(timer, { total: Number.isInteger, left: Number.isInteger, running: isFlag }),
  rev: isId,
  actions: (list) => Array.isArray(list) && list.length <= 200 && list.every(isAction),
  teams: (list) => Array.isArray(list) && list.length <= 20 && list.every(isTeam),
  scoring: (list) => Array.isArray(list) && list.length <= 20 && list.every((id) => isText(id, 120)),
});
const isDone = (value) => matches(value, { id: isId, ok: isFlag, reason: isReason });

const FROM_SCREEN = {
  report: { stage: isStage, done: (list) => Array.isArray(list) && list.length <= 50 && list.every(isDone) },
  'code-screen': {},
  'code-close': {},
  network: { address: (value) => isText(value, 45) },
  remove: { guest: isId },
  'remove-all': {},
};

function check(shapes, body, extra = {}) {
  const shape = typeof body?.type === 'string' && Object.hasOwn(shapes, body.type) ? shapes[body.type] : null;
  return shape && matches(body, { type: () => true, ...extra, ...shape }) ? body : null;
}

export const COMMANDS = ['page', 'replay', 'black', 'timer', 'score', 'act', 'undo', 'restart', 'restart-all'];
export const checkController = (body) => check(FROM_CONTROLLER, body);
export const checkScreen = (body) => check(FROM_SCREEN, body, { screen: isId });

export function checkConnect(body) {
  if (matches(body, { local: (value) => value === true })) return body;
  const isSecret = (value) => typeof value === 'string' && SECRET.test(value);
  return matches(body, { code: isSecret, proof: isSecret }) ? body : null;
}
