import { wordShape } from '../game/word-shapes.js';
import { icon } from './icons.js';
import { drawCode } from './qr.js';
import { make } from './setup-parts.js';
import { LONGEST, TIMES, clockText } from './timer.js';

export const READ_ALOUD = ['question', 'tie-open', 'matira-read', 'clue', 'ten', 'four-question', 'four-intro', 'bonus-pick'];
const CALLS = { FACT: 'fact', BLUFF: 'bluff' };
const sizeOf = (text) => (text.length < 90 ? 'big' : text.length > 190 ? 'small' : '');
const tag = (word) => make('i', { class: `tag ${CALLS[word]}` }, wordShape(word));

export function createView(tools) {
  const { run, open } = tools;

  function wired(button, name, ...children) {
    const node = make('button', { class: name, ...(button.on === undefined ? {} : { 'aria-pressed': String(button.on) }) }, ...children);
    node.disabled = Boolean(button.off);
    if (!button.off && !button.still) node.addEventListener('click', () => (button.open ? open(button.open) : run(button, node)));
    return node;
  }

  const small = (text) => (text ? [make('small', {}, text)] : []);
  const drawSay = (text, key) => make('section', { class: `say ${sizeOf(text)}` }, make('h2', {}, icon('say'), ...(READ_ALOUD.includes(key) ? ['Read this aloud'] : [make('span', {}, 'You could say', make('small', {}, 'or use your own words'))])), make('p', {}, text));
  const drawSecret = ({ label, text }) => make('div', { class: 'secret' }, icon('secret'), make('span', {}, label), CALLS[text] ? tag(text) : make('strong', {}, text));
  const drawMain = (button) => wired(button, 'go', button.label, ...small(button.small));
  const drawSecond = (button) => wired(button, 'second', button.label);
  const drawPick = (button) => wired(button, 'pick', make('span', {}, button.label, ...small(button.small)), ...(button.truth ? [tag(button.truth)] : []), ...(button.side ? [make('em', {}, button.side)] : []), ...(button.on ? [icon('yes')] : []));

  function drawMore(list) {
    if (!list.length) return [];
    return [make('div', { class: list.length > 1 ? 'pair' : 'one' }, ...list.map(drawSecond))];
  }

  function drawSeconds() {
    const { seconds } = tools;
    const isOther = !TIMES.includes(seconds) || tools.isTyping;
    const row = make('div', { class: 'seg', role: 'group', 'aria-label': 'Seconds' }, ...TIMES.map((time) => make('button', { 'aria-pressed': String(!isOther && time === seconds), onclick: () => tools.setSeconds(time) }, time === 120 ? '2 min' : `${time} s`)), make('button', { 'aria-pressed': String(isOther), onclick: () => tools.setSeconds(seconds, true) }, 'Other'));
    if (!isOther) return row;
    const input = make('input', { inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'Other number of seconds', placeholder: 'Type the seconds' });
    if (!TIMES.includes(seconds)) input.value = String(seconds);
    input.addEventListener('change', () => {
      const typed = Number(input.value.trim());
      if (Number.isInteger(typed) && typed >= 1 && typed <= LONGEST) tools.setSeconds(typed, true);
      else {
        input.value = TIMES.includes(seconds) ? '' : String(seconds);
        tools.note(`Type a whole number of seconds from 1 to ${LONGEST}.`);
      }
    });
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); });
    return make('div', { class: 'choices' }, row, input);
  }

  function drawWays() {
    const isPhones = tools.buzzer?.mode === 'phones';
    const way = (label, mode, on) => wired({ on, still: on, buzz: `mode:${mode}` }, '', label);
    return make('div', { class: 'seg', role: 'group', 'aria-label': 'How teams answer' }, way('Raise hands', 'hands', !isPhones), way('Phone buzzers', 'phones', isPhones));
  }

  function drawPlayerCode() {
    const { buzzer } = tools;
    if (!buzzer?.link) return make('p', { class: 'hint' }, 'Connect the computer to the Wi-Fi first. Then the code appears here.');
    const canvas = make('canvas', { role: 'img', 'aria-label': 'Code for the players’ buzzers' });
    drawCode(canvas, buzzer.link);
    return make('section', { class: 'code' }, make('h2', {}, icon('bell'), 'Players’ buzzer code'), make('p', { class: 'for-all' }, 'One code for all teams. Each team scans it with its own phone, then taps its team name.'), canvas, make('p', {}, 'No camera? Open ', make('b', {}, buzzer.address), ' and type ', make('strong', {}, buzzer.code)));
  }

  const drawRow = ({ icon: name, tone = '', text, small: more, button }) => make('li', {}, make('i', { class: tone }, icon(name)), make('span', {}, text, ...small(more)), ...(button ? [wired(button, 'link', button.label)] : []));

  const BLOCKS = {
    rows: ({ rows }) => make('ul', { class: 'rows' }, ...rows.map(drawRow)),
    standing: ({ rows }) => make('ul', { class: 'rows' }, ...rows.map(({ name, points, small: more }) => make('li', {}, make('span', {}, name, ...small(more)), make('b', {}, points)))),
    steps: ({ title, steps }) => make('div', { class: 'choices' }, ...(title ? [make('h2', {}, title)] : []), make('ol', { class: 'steps' }, ...steps.map((text) => make('li', {}, make('span', {}, text))))),
    ideas: ({ title, list }) => make('section', { class: 'ideas' }, make('h2', {}, title), make('ul', {}, ...list.map((text) => make('li', {}, text)))),
    choices: ({ choices, small: isSmall }) => make('div', { class: `choices${isSmall ? ' tight' : ''}` }, ...choices.map(drawPick)),
    phones: ({ phones }) => make('ul', { class: 'phones' }, ...phones.map(({ name, on, text }) => make('li', { class: on ? 'on' : '' }, icon(on ? 'yes' : 'phone'), make('span', {}, name, ...small(text))))),
    reveal: ({ rows }) => make('div', { class: 'reveal' }, ...rows.map((row) => wired({ ...row, on: undefined }, row.on ? 'now' : '', make('span', {}, row.label, ...small(row.small)), ...(row.truth ? [tag(row.truth)] : []), ...(row.shown ? [make('em', {}, 'Shown')] : [])))),
    marks: ({ rows }) => make('div', { class: 'marks' }, ...rows.map(({ label, calls }) => make('div', { role: 'group', 'aria-label': label }, make('span', {}, label), ...calls.map((one) => {
      const node = wired(one, `mark ${CALLS[one.word]}`, wordShape(one.word));
      node.setAttribute('aria-label', `${label}: ${one.word}`);
      return node;
    })))),
    count: () => make('div', { class: 'count', role: 'timer' }, make('b', {}, ''), make('span', {}, '')),
    names: () => tools.names(),
    seconds: drawSeconds,
    ways: drawWays,
    code: drawPlayerCode,
  };
  const drawBlock = (block) => BLOCKS[block.type](block);

  function drawAct({ main, more, calls, judges, choices }) {
    const list = [];
    if (choices.length) list.push(make('div', { class: 'choices' }, ...choices.map(drawPick)));
    if (calls.length) list.push(make('div', { class: 'pair' }, ...calls.map((one) => {
      const node = wired(one, `call ${CALLS[one.word]}`, wordShape(one.word));
      node.setAttribute('aria-label', one.word);
      return node;
    })));
    if (judges.length) list.push(make('div', { class: 'pair' }, ...judges.map((one) => wired(one, `judge ${one.kind}`, make('span', {}, icon(one.kind === 'right' ? 'yes' : 'no'), one.label), ...small(one.small)))));
    if (!main) return [...list, ...drawMore(more)];
    return main.off ? [...list, drawMain(main), ...drawMore(more)] : [...drawMore(more), ...list, drawMain(main)];
  }

  function drawClock({ total, left, running }) {
    const timer = (action) => ({ command: { type: 'timer', action } });
    const again = left === 0 ? { label: 'Again', ...timer(`start:${total}`) } : running ? { label: 'Pause', ...timer('pause') } : { label: 'Go on', ...timer('resume') };
    return make('div', { class: `clock${left === 0 ? ' over' : ''}`, role: 'timer' }, make('b', {}, clockText(left)), make('span', {}, left === 0 ? 'Time is up' : running ? 'seconds left' : 'paused'), drawSecond(again));
  }

  return {
    wired,
    drawBlock,
    drawMain,
    drawSecond,
    drawPick,
    drawClock,
    drawWays,
    drawPlayerCode,
    body(step) {
      const parts = { body: step.body.map(drawBlock), secret: step.secret ? [drawSecret(step.secret)] : [], say: step.say ? [drawSay(step.say, step.key)] : [], after: step.after.map(drawBlock) };
      const order = { say: ['say', 'body', 'secret', 'after'], secret: ['body', 'secret', 'say', 'after'] }[step.first] ?? ['body', 'say', 'secret', 'after'];
      return order.flatMap((name) => parts[name]);
    },
    act: drawAct,
  };
}

export function patchCount(node, buzzer, left) {
  if (!node) return;
  const text = buzzer?.late || left <= 0 ? '0' : String(Math.ceil(left / 1_000));
  const [number, words] = node.children;
  if (number.textContent !== text) number.textContent = text;
  const more = text === '0' ? 'Time is up. You decide.' : 'seconds left to answer';
  if (words.textContent !== more) words.textContent = more;
  node.classList.toggle('over', text === '0');
}
