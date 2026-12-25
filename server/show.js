import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createShow } from './app.js';
import { firewallState } from './network.js';

const { values } = parseArgs({
  options: {
    questions: { type: 'string', default: resolve(import.meta.dirname, '../show-data') },
    port: { type: 'string', default: '4180' },
    folder: { type: 'string', default: resolve(import.meta.dirname, '../dist') },
    'no-open': { type: 'boolean', default: false },
  },
});
const port = Number(values.port);
const say = (text) => console.log(text);

function stop(text) {
  console.error(text);
  process.exit(1);
}

function openPage(address) {
  const [program, ...rest] = { darwin: ['open'], win32: ['cmd', '/c', 'start', ''] }[process.platform] ?? ['xdg-open'];
  spawn(program, [...rest, address], { detached: true, stdio: 'ignore' }).on('error', () => say('Open that address in a browser yourself.')).unref();
}

if (!Number.isInteger(port) || port < 1024 || port > 65535) stop('The port must be a whole number from 1024 to 65535.');
if (!existsSync(resolve(values.folder, 'show.html'))) stop('The show is not built yet. Run this first: npx vite build');

const show = createShow({ root: values.folder, store: resolve(values.questions), port, say });
try {
  const { address } = await show.open();
  say(`\nCelebrity Bluff is ready.\n\n  Big screen (this computer only): ${address}`);
  if (show.network) {
    say('  Controller: scan the code that appears on the big screen.\n');
    if (firewallState() === 'on') say(`This computer has a firewall. If the phone cannot open the page, run this once:\n  ${show.allow}\n`);
  } else say('  This computer is not on a network, so a phone cannot connect yet. The keyboard works: press M on the big screen.\n');
  say('To stop the show, press Ctrl and C here.');
  if (!values['no-open']) openPage(address);
} catch (error) {
  if (error.code !== 'EADDRINUSE') throw error;
  const open = `http://127.0.0.1:${port}/show.html`;
  const page = await fetch(open, { signal: AbortSignal.timeout(2_000) }).then((answer) => answer.text()).catch(() => '');
  if (page.includes('<title>Celebrity Bluff: big screen</title>')) {
    say(`The show is already running: ${open}`);
    if (!values['no-open']) openPage(open);
    await new Promise((done) => setTimeout(done, 300));
    process.exit(0);
  }
  stop(`Port ${port} is already in use. Another program is using it.\nClose the other program and start the game again.`);
}

['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, async () => {
  await show.close();
  process.exit(0);
}));
