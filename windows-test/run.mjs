import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openFakeRelease } from './fake-release.mjs';

if (process.platform !== 'win32') {
  console.error('This test needs Windows.');
  process.exit(2);
}

const from = resolve(process.argv[2] ?? 'download');
const logs = resolve(process.argv[3] ?? 'evidence');
const root = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'celebrity bluff '));
const windows = process.env.SystemRoot;
const system = join(windows, 'System32');
const powershell = join(system, 'WindowsPowerShell/v1.0/powershell.exe');
const BATS = ['Install Celebrity Bluff.bat', 'Start Celebrity Bluff.bat'];
const [INSTALL, START] = BATS;
const PORT = 4180;
const PAGE = `http://127.0.0.1:${PORT}/show.html`;
const TITLE = '<title>Celebrity Bluff: big screen</title>';
const BROWSERS = ['msedge.exe', 'chrome.exe', 'firefox.exe'];
const running = new Set();
const lines = [];
let failed = 0;
let runs = 0;

mkdirSync(logs, { recursive: true });
const wait = (time) => new Promise((done) => setTimeout(done, time));
const sumOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const write = (line) => {
  lines.push(line);
  console.log(line);
  writeFileSync(join(logs, 'result.txt'), `${lines.join('\n')}\n`);
};
const check = (name, isGood, more = '') => {
  failed += isGood ? 0 : 1;
  write(`${isGood ? 'ok  ' : 'FAIL'} ${name}${more ? ` (${more})` : ''}`);
};

function studentEnv(first = []) {
  const kept = Object.entries(process.env).filter(([name]) => !/^(path|node_.*|npm_.*|celebrity_bluff_.*)$/i.test(name));
  const path = [...first, system, windows, join(system, 'Wbem'), join(system, 'WindowsPowerShell/v1.0')];
  return { ...Object.fromEntries(kept), Path: path.join(';') };
}

function askPowershell(command, extra = {}) {
  const answer = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', command], { env: { ...studentEnv(), ...extra }, encoding: 'utf8', timeout: 90_000 });
  return { code: answer.status, text: `${answer.stdout ?? ''}${answer.stderr ?? ''}`.trim() };
}

function extract(name) {
  const folder = join(root, name);
  const { code, text } = askPowershell("$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:TEST_ZIP, $env:TEST_FOLDER)", { TEST_ZIP: join(from, 'Celebrity-Bluff.zip'), TEST_FOLDER: folder });
  if (code !== 0) throw new Error(`The zip could not be extracted: ${text}`);
  return folder;
}

function openBat(folder, name, env) {
  runs += 1;
  const log = join(logs, `${String(runs).padStart(2, '0')}-${name.split(' ')[0].toLowerCase()}.txt`);
  const file = openSync(log, 'a');
  const child = spawn(join(system, 'cmd.exe'), ['/d', '/s', '/c', `""${join(folder, name)}""`], { cwd: `${process.env.SystemDrive}\\`, env, stdio: ['ignore', file, file], windowsVerbatimArguments: true });
  closeSync(file);
  running.add(child);
  const ended = new Promise((done) => {
    child.on('error', (error) => {
      appendFileSync(log, `\n${error.stack}\n`);
      running.delete(child);
      done('error');
    });
    child.on('exit', (code) => {
      running.delete(child);
      done(code);
    });
  });
  return { child, ended, text: () => readFileSync(log, 'utf8') };
}

const killTree = ({ pid }) => spawnSync(join(system, 'taskkill.exe'), ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore' });

async function finishBat(folder, name, env, time = 240_000) {
  const bat = openBat(folder, name, env);
  const timer = setTimeout(() => {
    write(`${name} took longer than ${time / 1000} seconds and was stopped`);
    killTree(bat.child);
  }, time);
  const code = await bat.ended;
  clearTimeout(timer);
  return { code, text: bat.text() };
}

const readPage = (address = PAGE) => fetch(address, { signal: AbortSignal.timeout(3_000) }).then((answer) => answer.text()).catch(() => '');

async function until(test, time = 60_000) {
  const end = Date.now() + time;
  while (Date.now() < end) {
    if (await test()) return true;
    await wait(300);
  }
  return false;
}

async function startShow(folder, env) {
  const show = openBat(folder, START, env);
  let hasEnded = false;
  show.ended.then(() => { hasEnded = true; });
  await until(async () => hasEnded || (show.text().includes('Celebrity Bluff is ready.') && await readPage()));
  return { ...show, page: hasEnded ? '' : await readPage() };
}

async function stopShow(show) {
  killTree(show.child);
  await show.ended;
  return until(async () => !await readPage(), 15_000);
}

const processes = () => spawnSync(join(system, 'tasklist.exe'), ['/fo', 'csv', '/nh'], { encoding: 'utf8' }).stdout.split('\n')
  .map((line) => line.match(/^"([^"]+)","(\d+)"/)).filter(Boolean).map(([, name, pid]) => ({ name: name.toLowerCase(), pid: Number(pid) }));
const browsersNow = () => processes().filter(({ name }) => BROWSERS.includes(name));
const before = new Set(browsersNow().map(({ pid }) => pid));
const closeBrowsers = () => browsersNow().filter(({ pid }) => !before.has(pid)).forEach(killTree);

const leftOver = () => askPowershell("Get-CimInstance Win32_Process | Where-Object { ($_.CommandLine -and $_.CommandLine.Contains($env:TEST_ROOT)) -or ($_.ExecutablePath -and $_.ExecutablePath.Contains($env:TEST_ROOT)) } | ForEach-Object { $_.Name + ' ' + $_.ProcessId }", { TEST_ROOT: root });

const shortcutIsRight = (folder) => askPowershell("$file=[IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'Celebrity Bluff.lnk'); $link=(New-Object -ComObject WScript.Shell).CreateShortcut($file); [IO.File]::Exists($file) -and $link.TargetPath -eq ($env:TEST_FOLDER + '\\Start Celebrity Bluff.bat') -and $link.WorkingDirectory.TrimEnd('\\') -eq $env:TEST_FOLDER -and [IO.File]::Exists($env:TEST_FOLDER + '\\launch\\icon.ico') -and $link.IconLocation -eq ($env:TEST_FOLDER + '\\launch\\icon.ico,0')", { TEST_FOLDER: folder });
const removeShortcut = () => askPowershell("$file=[IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'Celebrity Bluff.lnk'); if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }");

function takePicture(name) {
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map((place) => join(place, 'Microsoft/Edge/Application/msedge.exe')).find((file) => existsSync(file));
  if (!edge) return write('note Edge was not found, so there is no picture of the big screen');
  const file = join(logs, name);
  spawnSync(edge, ['--headless=new', '--enable-unsafe-swiftshader', '--window-size=1600,900', '--timeout=8000', `--user-data-dir=${join(root, 'picture-profile')}`, `--screenshot=${file}`, PAGE], { stdio: 'ignore', timeout: 60_000 });
  return write(existsSync(file) ? `note picture of the big screen: ${name}` : 'note Edge could not take a picture of the big screen');
}

const release = await openFakeRelease(from);
const offlineRelease = { FAKE_RELEASE: release.address, NODE_OPTIONS: `--import=${pathToFileURL(join(import.meta.dirname, 'use-fake-release.mjs')).href}` };
const env = { ...studentEnv(), ...offlineRelease };
const versionIn = (folder) => JSON.parse(readFileSync(join(folder, 'version.json'), 'utf8')).version;

try {
  write(`zip sha256 ${sumOf(join(from, 'Celebrity-Bluff.zip'))}, game version ${release.version}`);
  write(askPowershell('[Environment]::OSVersion.VersionString').text);

  const folder = extract('Celebrity Bluff (1) [Class 2A]');
  const getNode = readFileSync(join(folder, 'launch/get-node.cmd'), 'utf8');
  check('the zip has the game and both .bat files at the top', [...BATS, 'START-HERE.txt', 'dist/show.html', 'version.json'].every((name) => existsSync(join(folder, name))));
  check('the Windows files have Windows line ends', [...BATS, 'launch/get-node.cmd'].every((name) => !/(^|[^\r])\n/.test(readFileSync(join(folder, name), 'utf8'))));
  check('Node.js is not on the PATH', spawnSync(join(system, 'where.exe'), ['node'], { env, stdio: 'ignore' }).status === 1);
  check(`port ${PORT} is free before the test`, !await readPage());

  const nodeVersion = getNode.match(/^set "VERSION=(v[\d.]+)"/m)?.[1];
  const pinned = getNode.match(/^set "SUM=([a-f0-9]{64})"/m)?.[1];
  const official = await fetch(`https://nodejs.org/dist/${nodeVersion}/SHASUMS256.txt`, { signal: AbortSignal.timeout(30_000) }).then((answer) => answer.text());
  const officialSum = (name) => official.split('\n').map((line) => line.trim().split(/\s+/)).find(([, file]) => file === name)?.[0];
  const nodeSum = officialSum('win-x64/node.exe');
  check('the checksum in the installer is the one nodejs.org publishes', Boolean(pinned) && officialSum(`node-${nodeVersion}-win-x64.zip`) === pinned, nodeVersion);

  const first = await finishBat(folder, INSTALL, env);
  const nodeFile = join(folder, 'node/node.exe');
  check('Install finishes without an error', first.code === 0 && first.text.includes('Celebrity Bluff is installed.'), `exit ${first.code}`);
  check('the installed Node.js is the official one', existsSync(nodeFile) && Boolean(nodeSum) && sumOf(nodeFile) === nodeSum);
  check('nothing is left of the download', !existsSync(join(folder, '.node-new')));
  const icon = shortcutIsRight(folder);
  check('the desktop icon opens the Start file of this folder and shows the logo', icon.text === 'True', icon.text);
  const again = await finishBat(folder, INSTALL, env);
  check('Install a second time works and does not download Node.js again', again.code === 0 && !again.text.includes('Getting Node.js'), `exit ${again.code}`);

  let show = await startShow(folder, env);
  check('Start opens the big screen page', show.page.includes(TITLE));
  const files = [...show.page.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(([, path]) => path);
  const answers = await Promise.all(files.map((path) => fetch(`http://127.0.0.1:${PORT}${path}`).then(({ status }) => status, () => 0)));
  check('the files of that page load', files.length > 0 && answers.every((status) => status === 200), `${files.length} files`);
  await wait(3_000);
  write(`note browser windows opened by Start: ${browsersNow().some(({ pid }) => !before.has(pid)) ? 'yes' : 'none seen'}`);
  takePicture('big-screen.png');

  const askedBefore = release.asked.length;
  const second = await finishBat(folder, START, env, 60_000);
  check('a second Start says the show is already running and ends well', second.code === 0 && second.text.includes('The show is already running'), `exit ${second.code}`);
  check('a second Start does not update while the show is on', release.asked.length === askedBefore);
  check('the first show still runs', (await readPage()).includes(TITLE));
  check('the show stops', await stopShow(show));

  const other = createServer((request, response) => response.end('another program'));
  await new Promise((done) => other.listen(PORT, '127.0.0.1', done));
  const busy = await finishBat(folder, START, env, 60_000);
  check('Start explains it when another program uses the port', busy.text.includes(`Port ${PORT} is already in use.`));
  await new Promise((done) => {
    other.close(done);
    other.closeAllConnections();
  });

  const setOld = () => writeFileSync(join(folder, 'version.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(folder, 'version.json'), 'utf8')), version: '0.0.1' }));
  const oldFile = join(folder, 'dist/assets/old-file.js');
  const saved = join(folder, 'show-data/windows-test.txt');
  setOld();
  writeFileSync(oldFile, 'old');
  mkdirSync(join(folder, 'show-data'), { recursive: true });
  writeFileSync(saved, 'my questions');

  release.mode = 'damaged';
  show = await startShow(folder, env);
  check('a damaged update is refused and the game still starts', show.text().includes('The update did not work') && versionIn(folder) === '0.0.1' && existsSync(oldFile) && show.page.includes(TITLE));
  await stopShow(show);

  release.mode = 'good';
  show = await startShow(folder, env);
  check('a new version is installed and the game starts', show.text().includes('The update is done.') && versionIn(folder) === release.version && show.page.includes(TITLE), `0.0.1 to ${versionIn(folder)}`);
  check('the update removes old files and keeps the saved questions and Node.js', !existsSync(oldFile) && readFileSync(saved, 'utf8') === 'my questions' && existsSync(nodeFile) && !existsSync(join(folder, '.update')));
  await stopShow(show);
  release.mode = 'none';

  const changed = extract('Changed checksum (2)');
  const changedFile = join(changed, 'launch/get-node.cmd');
  writeFileSync(changedFile, readFileSync(changedFile, 'utf8').replace(pinned, `${pinned[0] === '0' ? '1' : '0'}${pinned.slice(1)}`));
  const refused = await finishBat(changed, INSTALL, env);
  check('a changed checksum is refused', refused.code === 1 && refused.text.includes('The Node.js download was damaged.') && refused.text.includes('Node.js could not be installed.'), `exit ${refused.code}`);
  check('the refused download is removed', !existsSync(join(changed, 'node')) && !existsSync(join(changed, '.node-new')));

  const offline = await finishBat(changed, INSTALL, { ...env, HTTPS_PROXY: 'http://127.0.0.1:9' }, 120_000);
  check('Install without internet explains what to do', offline.code === 1 && offline.text.includes('Connect this computer to the internet') && !existsSync(join(changed, 'node')), `exit ${offline.code}`);

  const gitTools = join(process.env.ProgramFiles, 'Git/usr/bin');
  check('this computer has the Git version of tar for the next test', existsSync(join(gitTools, 'tar.exe')));
  const named = extract("Peña's game");
  mkdirSync(join(named, 'node'));
  copyFileSync(join(system, 'where.exe'), join(named, 'node/node.exe'));
  const repaired = await finishBat(named, INSTALL, { ...studentEnv([gitTools]), ...offlineRelease });
  const repairedNode = join(named, 'node/node.exe');
  check("Install works in a folder with ñ and ', with Git tools first on the PATH, and replaces a broken Node.js", repaired.code === 0 && sumOf(repairedNode) === nodeSum, `exit ${repaired.code}`);
  const namedIcon = shortcutIsRight(named);
  check('the desktop icon is right for that folder too', namedIcon.text === 'True', namedIcon.text);
  show = await startShow(named, env);
  check('Start works in that folder', show.page.includes(TITLE));
  check('that show stops', await stopShow(show));
} catch (error) {
  check('the test ran to the end', false, error.stack);
} finally {
  running.forEach(killTree);
  closeBrowsers();
  removeShortcut();
  await release.close();
  await wait(1_000);
  const left = leftOver();
  check('nothing that the test started is still running', left.code === 0 && left.text === '' && !await readPage(), left.text);
  writeFileSync(join(logs, 'release-requests.txt'), `${release.asked.join('\n')}\n`);
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch (error) {
    write(`note the test folder could not be removed: ${error.message}`);
  }
}
write(failed ? `${failed} checks failed` : 'All checks passed');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
process.exit(failed ? 1 : 0);
