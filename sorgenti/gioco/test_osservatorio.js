// Room 2, the observatory, played from start to finish on a phone, in the built app (the app/ folder).
// Room 1 is saved as complete before the page loads. Run: node sorgenti/gioco/test_osservatorio.js [folder for screenshots] [it|en]
// Set ORBIS_EDWARD_PREVIEW=1 for the separate preview, ORBIS_TEST_URL to test a live copy.
// It needs Playwright for Node. It prints PASS or FAIL for each check and ends with an error if one fails.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', 'app'), OUT = process.argv[2] || '', LANG = process.argv[3] || 'it';
const preview = process.env.ORBIS_EDWARD_PREVIEW === '1';
const progressKey = preview ? 'orbis-game-edward-preview-v2' : 'orbis-game';
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', ico: 'image/x-icon', woff2: 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
server.listen(0, '127.0.0.1', async () => {
  const entry = preview ? 'anteprima-edward/index.html' : 'index.html';
  const BASE = process.env.ORBIS_TEST_URL || `http://localhost:${server.address().port}/${entry}`;
  const launch = process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {};
  if (process.env.ORBIS_CHROME_CHANNEL) launch.channel = process.env.ORBIS_CHROME_CHANNEL;
  const browser = await chromium.launch(launch);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: preview ? 'block' : 'allow' });
  // skip the curiosity of the day, which would open over the page
  await ctx.addInitScript((l) => { try { localStorage.setItem('orbis-lang', l); localStorage.setItem('orbis-cur-day', String(Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000))); } catch (e) {} }, LANG);
  const pg = await ctx.newPage(), errs = [], fails = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  let n = 0; const shot = async (name) => { if (OUT) await pg.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}_${name}.png`) }); };
  const w = (ms) => pg.waitForTimeout(ms);
  const check = async (name, js, arg) => { const ok = await pg.evaluate(js, arg); if (!ok) fails.push(name); console.log((ok ? 'PASS ' : 'FAIL ') + name); };
  const stars = async (id, want) => { const got = await pg.evaluate(([x, key]) => (JSON.parse(localStorage.getItem(key) || '{}').done || {})[x], [id, progressKey]); if (got !== want) fails.push(`${id}: ${got} stars, wanted ${want}`); console.log((got === want ? 'PASS ' : 'FAIL ') + `${id}: ${got} stars`); };
  const settle = async (name) => {
    await pg.waitForFunction(() => { const s = document.getElementById('g-stage'); return s && !s.classList.contains('cine') && !s.classList.contains('g-intro'); }, null, { timeout: 15000 });
    await w(300);
    if (await pg.evaluate(() => { const t = document.getElementById('g-talk'); return !!t && !t.hidden; })) {
      await w(900); if (name) await shot(name);
      for (let i = 0; i < 4 && await pg.evaluate(() => !document.getElementById('g-talk').hidden); i++) { await pg.click('#g-talk', { position: { x: 200, y: 60 } }); await w(250); }
    }
    await w(700);
  };
  const slide = (sel, v) => pg.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  // room 1 already complete, as an old save would be: the professor has said all his lines there
  await ctx.addInitScript((key) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ done: { vulcano: 2, lucchetto: 3, cavolo: 2, chisono: 3, torre: 2 }, said: 5 })); }, progressKey);
  await pg.goto(BASE + '#gioco', { waitUntil: 'networkidle' });
  await pg.waitForSelector('.g-room.s5', { timeout: 30000 }); await settle();
  await check('room 1 complete offers the observatory', () => !!document.getElementById('g-nextroom') && document.querySelector('#g-stage').dataset.room === 'ampolle');
  await pg.click('#g-rooms'); await w(400); await shot('rooms');
  await check('rooms: two open, two coming', () => document.querySelectorAll('.g-rooms li').length === 4 && document.querySelectorAll('.g-rooms li.lock').length === 2 && !!document.querySelector('[data-enter="osservatorio"]'));
  await pg.click('#g-modal-x'); await w(200);
  await pg.click('#g-nextroom'); await w(800); await shot('title');
  await settle('professor_0'); await shot('room_0');
  await check('the observatory is open', () => document.querySelector('#g-stage').dataset.room === 'osservatorio' && !!document.querySelector('.g-room.s0') && document.querySelector('#g-count b').textContent === '0' && document.querySelectorAll('.g-step.lock').length === 4);
  await check('the professor greeted us once, the old key untouched', key => { const s = JSON.parse(localStorage.getItem(key)); return s.said === 5 && s.said_osservatorio === 0 && s.room === 'osservatorio'; }, progressKey);
  // 1 Newton's cannon
  await pg.click('#g-play'); await w(400); await shot('bet');
  await pg.click('.g-opt[data-i="1"]'); await pg.click('#g-go'); await w(500);
  await slide('#g-v', 4); await pg.click('#g-throw'); await w(2500); await shot('orbit_fall');
  await check('too slow: it falls', () => document.getElementById('g-doneline').hidden);
  await slide('#g-v', 11.5); await pg.click('#g-throw'); await w(3500); await shot('orbit_escape');
  await check('too fast: it escapes', () => document.getElementById('g-doneline').hidden);
  await slide('#g-v', 8); await pg.click('#g-throw');
  await pg.waitForSelector('#g-doneline:visible', { timeout: 30000 }); await w(400); await shot('orbit_ok');
  await pg.click('#g-learn'); await w(900); await shot('orbit_learn'); await stars('orbita', 2);
  await pg.click('#g-next'); await w(2300); await shot('cutscene_map'); await settle('professor_1'); await shot('room_1');
  // 2 the code of the dome
  await pg.click('#g-play'); await w(400); await shot('lock');
  for (const [i, v] of [[0, 6], [1, 1], [2, 3]]) for (let k = 0; k < (v > 5 ? 10 - v : v); k++) await pg.click(`.g-dial button[data-i="${i}"][data-d="${v > 5 ? -1 : 1}"]`);
  await pg.click('#g-open'); await w(1300); await shot('lock_open'); await stars('cupola', 3);
  await check('the dome code is shown', () => /6 · 1 · 3/.test(document.querySelector('.g-bet').textContent));
  await pg.click('#g-next'); await w(2300); await shot('cutscene_dome'); await settle(); await shot('room_2');
  // 3 the phases of the Moon
  await pg.click('#g-play'); await w(400); await pg.click('.g-opt[data-i="1"]'); await pg.click('#g-go'); await w(500); await shot('phases_start');
  for (const a of [0, 90, 180]) { await slide('#g-m', a); await w(500); }
  await shot('phases_full'); await slide('#g-m', 270); await w(300);
  await check('four phases found', () => document.querySelectorAll('#g-found li.ok').length === 4);
  await pg.waitForSelector('#g-doneline:visible', { timeout: 10000 });
  await pg.click('#g-learn'); await w(600); await stars('fasi', 2);
  await pg.click('#g-next'); await w(2300); await shot('cutscene_orrery'); await settle(); await shot('room_3');
  // 4 two strange worlds (one wrong tile: two stars), with a trip to the exoplanets
  await pg.click('#g-play'); await w(1200); await shot('who_planet');
  await pg.click('.g-tile[data-id="neptune"]'); await w(400);
  await pg.click('.g-tile[data-id="uranus"]'); await w(1600); await shot('who_exo');
  await pg.click('#g-where'); await w(200); await pg.click('#g-go'); await w(1500);
  await check('trip to the exoplanets', () => document.getElementById('game').hidden && !document.getElementById('game-return').hidden); await shot('trip');
  await pg.click('#g-ret-go'); await w(600);
  await check('back at the riddle', () => !!document.querySelector('.g-tile[data-id="kepler16b"]'));
  await pg.click('.g-tile[data-id="kepler16b"]'); await w(1700); await shot('who_done'); await stars('mondi', 2);
  await pg.click('#g-next'); await w(2300); await shot('cutscene_telescope'); await settle(); await shot('room_4');
  // 5 planet hunting
  await pg.click('#g-play'); await w(400); await pg.click('.g-opt[data-i="1"]'); await pg.click('#g-go'); await w(500);
  await pg.click('.g-planets .g-in[data-i="0"]'); await w(4500); await shot('transit_earth');
  await check('an Earth does not match', () => document.getElementById('g-doneline').hidden);
  await pg.click('.g-planets .g-in[data-i="2"]'); await pg.waitForSelector('#g-doneline:visible', { timeout: 15000 }); await w(300); await shot('transit_ok');
  await pg.click('#g-learn'); await w(600); await stars('transito', 2);
  await pg.click('#g-next'); await w(2500); await shot('cutscene_badge'); await settle('professor_5'); await shot('room_5');
  await check('observatory complete: 11 stars, badge', () => document.querySelector('#g-count b').textContent === '11' && !document.getElementById('g-play') && !document.getElementById('g-nextroom') && document.querySelector('.g-room').classList.contains('s5'));
  // leave and come back: we are still in the observatory, and the banner counts both rooms
  await pg.click('#g-back'); await w(700);
  await check('banner: 23 of 23 stars', () => /23/.test(document.getElementById('g-banner').textContent));
  await pg.click('#g-banner'); await settle(); await check('second visit: the observatory, silent', () => document.querySelector('#g-stage').dataset.room === 'osservatorio' && document.getElementById('g-talk').hidden);
  await pg.click('#g-rooms'); await w(300); await pg.click('[data-enter="ampolle"]'); await settle();
  await check('back to the flasks, the painting is there', () => document.querySelector('#g-stage').dataset.room === 'ampolle' && !!document.querySelector('.g-room.s5'));
  console.log(`${fails.length ? 'FAILED: ' + fails.join('; ') : 'ALL PASSED'} | page errors: ${errs.length ? errs.join('\n') : 'none'}`);
  await browser.close(); server.close(); process.exit(fails.length || errs.length ? 1 : 0);
});
