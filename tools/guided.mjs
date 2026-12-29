import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const PHONE = 'Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36';
export const pause = (time) => new Promise((done) => setTimeout(done, time));

export function createReport() {
  let failed = 0;
  let passed = 0;
  return {
    say(name, good, more = '') {
      if (good) passed += 1;
      else failed += 1;
      console.log(good ? 'ok  ' : 'FAIL', name, more);
    },
    end() {
      console.log(`${passed} passed, ${failed} failed`);
      process.exit(failed ? 1 : 0);
    },
  };
}

export function asHost(page, { shots = null } = {}) {
  const act = page.locator('#act:not([inert])');
  const ready = async () => {
    await pause(560);
    await page.locator('#desk:not(.busy)').waitFor({ state: 'attached' });
  };
  const host = {
    page,
    key: () => page.locator('#step').getAttribute('data-step'),
    async at(key, time = 12_000) {
      try {
        await page.locator(`#step[data-step="${key}"]`).waitFor({ state: 'attached', timeout: time });
      } catch {
        throw new Error(`Expected the step ${key}, but the controller is at ${await host.key()}: ${await page.locator('#title').textContent()} / ${JSON.stringify(await page.evaluate(() => window.heard?.slice(-6)))}`);
      }
    },
    async press(name, exact = false) {
      await ready();
      try {
        await act.or(page.locator('#body')).getByRole('button', { name, exact }).locator('visible=true').first().click({ timeout: 8_000 });
      } catch {
        throw new Error(`No button ${name} at the step ${await host.key()}: ${await host.text()}`);
      }
      await pause(120);
    },
    async main() {
      await ready();
      try {
        await act.locator('.go:enabled').click({ timeout: 25_000 });
      } catch {
        throw new Error(`No button to go on at the step ${await host.key()}: ${await host.text()} ${JSON.stringify(await page.evaluate(() => window.heard?.slice(-6)))}`);
      }
    },
    async pick(name) {
      await ready();
      await page.locator('#body .pick').filter({ hasText: name }).first().click({ timeout: 8_000 });
    },
    async undo() {
      await ready();
      await page.locator('#undo:enabled').click({ timeout: 8_000 });
    },
    async sheet(...names) {
      const isScenes = names[0] === 'Scenes';
      await page.locator(isScenes ? '#scenes:enabled' : '#more:enabled').click();
      for (const name of isScenes ? names.slice(1) : names) await page.locator('#sheet-body').getByRole('button', { name }).first().click();
    },
    async close() {
      while (await page.locator('#sheet:not([hidden])').count()) {
        await page.locator('#sheet-back').click({ timeout: 1_500 }).catch(() => {});
        await pause(150);
      }
    },
    async answer(said, told = said) {
      await this.at('question');
      await this.main();
      await this.at('answers');
      await this.press(told, true);
      await this.at('others');
      await this.main();
      await this.at('call');
      await this.press(said, true);
      await this.at('reveal');
      await this.main();
      await this.at('truth');
      await this.main();
      await this.at('judge');
    },
    async jump(name) {
      await ready();
      await host.sheet('Scenes');
      await page.locator('#sheet-body .jump').getByRole('button', { name, exact: true }).click();
      await page.locator('#step:not([hidden]):not([data-step="loading"])').waitFor();
      await pause(300);
    },
    async yes() {
      await page.locator('#ask[open] #ask-yes').click();
    },
    async restartAll() {
      await ready();
      await host.sheet('Restart all games');
      await host.yes();
      await pause(900);
    },
    async restart() {
      await ready();
      await host.sheet(/^Restart (?!all)/);
      await host.yes();
      await pause(700);
    },
    async score(work) {
      await host.sheet('Scores');
      await work(page.locator('#sheet-body'));
      await host.close();
    },
    async undoPoints() {
      await ready();
      await host.score((sheet) => sheet.getByRole('button', { name: 'Undo points' }).click());
      await pause(400);
    },
    async points() {
      await host.sheet('Scores');
      const rows = await page.locator('#sheet-body .score > span b').allInnerTexts();
      await host.close();
      return rows.join(' ');
    },
    labels: async () => (await page.locator('#body, #act').locator('button').locator('visible=true').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim()).join('|'),
    big: async () => (await page.locator('#act .go').innerText()).split('\n')[0].replaceAll('\u00a0', ' '),
    title: () => page.locator('#title').innerText().then((text) => text.replaceAll('\u00a0', ' ')),
    text: () => page.locator('#step').innerText().then((text) => text.replace(/\s+/g, ' ')),
    async shot(name) {
      if (!shots) return;
      await pause(420);
      await page.screenshot({ path: `${shots}/${name}.png` });
    },
  };
  return host;
}

export async function withShow({ folder, port, args = [], size = { width: 1280, height: 720 }, first = null }, work) {
  const data = mkdtempSync(join(tmpdir(), 'guided-'));
  const site = `http://127.0.0.1:${port}`;
  const server = spawn('node', [`${root}/server/show.js`, '--port', String(port), '--no-open', '--questions', data, '--folder', resolve(folder)], { stdio: 'ignore' });
  try {
    await pause(900);
    await withBrowser(async (browser) => {
      const home = await browser.newContext({ viewport: size });
      home.setDefaultTimeout(12_000);
      const screen = await home.newPage();
      const problems = [];
      const watch = (page, name) => {
        page.on('pageerror', (error) => problems.push(`${name}: ${error.message}`));
        return page;
      };
      watch(screen, 'screen');
      let link = null;
      const cdp = await home.newCDPSession(screen);
      await cdp.send('Network.enable');
      cdp.on('Network.eventSourceMessageReceived', ({ data: text }) => { link = JSON.parse(text).connect?.link ?? link; });
      await screen.goto(`${site}/show.html`);
      await first?.(screen);
      await screen.getByRole('button', { name: 'Start the show' }).click();
      await screen.locator('#connect[open] #code').waitFor();
      const listen = (context) => context.addInitScript(() => {
        addEventListener('DOMContentLoaded', () => {
          window.heard = [];
          new MutationObserver(() => {
            const text = ['note', 'net'].map((name) => document.querySelector(`#${name}, #step .${name}`)?.textContent).join('|');
            const all = `${text}|${document.getElementById('step')?.dataset.step}`;
            if (window.heard.at(-1)?.[1] !== all) window.heard.push([Math.round(performance.now()), all]);
          }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        });
      });
      const phone = async ({ width = 390, height = 844, shots = null, name = 'phone', address = null } = {}) => {
        const context = await browser.newContext({ viewport: { width, height }, userAgent: PHONE, hasTouch: true, isMobile: true });
        context.setDefaultTimeout(12_000);
        await listen(context);
        const page = watch(await context.newPage(), name);
        await page.goto(address ?? link);
        if (!address) await page.locator('#desk:not([hidden])').waitFor();
        return asHost(page, { shots });
      };
      const local = async ({ width = 390, height = 844, shots = null } = {}) => {
        const page = watch(await home.newPage(), 'controller');
        await page.setViewportSize({ width, height });
        await page.goto(`${site}/controller.html`);
        await page.locator('#desk:not([hidden])').waitFor();
        return asHost(page, { shots });
      };
      const player = async ({ address, width = 390, height = 700 }) => {
        const context = await browser.newContext({ viewport: { width, height }, userAgent: PHONE, hasTouch: true, isMobile: true });
        context.setDefaultTimeout(12_000);
        const page = watch(await context.newPage(), 'player');
        await page.goto(address);
        return page;
      };
      const state = () => screen.evaluate(() => document.getElementById('frame').contentWindow.game.state);
      await work({ browser, home, screen, site, phone, local, player, problems, state, link: () => link, show: screen.frameLocator('#frame') });
    }, process.env.GPU ? ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : args);
  } finally {
    server.kill();
    rmSync(data, { recursive: true, force: true });
  }
}
