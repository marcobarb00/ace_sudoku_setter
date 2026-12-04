// Golden test for the page: drives the app in Chromium (Playwright) through every fixture and a scripted
// setting and solving session, recording the grid SVG and the panels after each step. Compared with
// test/golden/ui.json; `node test/golden-ui.mjs --update` rewrites it. `--only=<scenario>` runs one scenario.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fixtures } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..');
const file = path.join(here, 'golden', 'ui.json');
const update = process.argv.includes('--update');
const onlyArg = process.argv.find(a => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7) : null;

// ---------- static server ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}/`;

// ---------- helpers ----------
// runs of spaces and tabs count as one: indentation inside HTML templates is not significant
const norm = s => String(s == null ? '' : s)
  .replace(/[ \t]+/g, ' ')
  .replace(/\bc[0-9a-z]{12}\b/g, 'cID')                    // ids of constraints made in the builder
  .replace(/\d+ ms\b/g, 'N ms')
  .replace(/\b\d\d:\d\d\b/g, 'MM:SS')
  .replace(/http:\/\/localhost:\d+\//g, 'BASE/')
  .replace(/blob:[^"']+/g, 'blob:X');

async function idle(page) {
  // the live solver, the fog's solution and the export's solution run in workers: wait until they're done
  for (let k = 0, quiet = 0; k < 600 && quiet < 2; k++) {
    const busy = await page.evaluate(() => {
      const st = document.getElementById('status').textContent;
      const sp = document.getElementById('spMsg'), lm = document.getElementById('lmMsg');
      return /Checking solutions|Fog: checking|Checking the solution/.test(st + (sp ? sp.textContent : '') + (lm ? lm.textContent : '')) ||
        /…$/.test(document.getElementById('solverOut').textContent.trim());
    });
    quiet = busy ? 0 : quiet + 1;
    await page.waitForTimeout(busy ? 60 : 40);
  }
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function snap(page, extra = []) {
  const s = await page.evaluate(ids => {
    const o = {};
    const get = id => { const el = document.getElementById(id); return el ? (el.hidden ? '[hidden]' : el.innerHTML) : null; };
    o.svg = get('grid');
    for (const id of ['status', 'itemPanel', 'toolHelp', 'solverOut', 'pTitle', 'pAuthor', 'rulesText']) o[id] = get(id);
    o.body = document.body.className;
    o.btns = ['btnUndo', 'btnRedo', 'btnHint', 'btnDel', 'btnPause'].map(id => { const b = document.getElementById(id); return b.textContent + (b.disabled ? '(off)' : ''); }).join('|');
    o.inputs = ['inTitle', 'inAuthor', 'inRules', 'chkTC', 'chkConf', 'chkAuto'].map(id => { const e = document.getElementById(id); return e.type === 'checkbox' ? String(e.checked) : e.value; }).join('|');
    o.entry = document.getElementById('entryModes').innerHTML + document.getElementById('numpad').outerHTML;
    for (const id of ids) o[id] = get(id);
    return o;
  }, extra);
  for (const k of Object.keys(s)) s[k] = norm(s[k]);
  return s;
}

// grid geometry: page coordinates of a point given in cells (r, c may be fractional; -1 / N are outside)
async function geo(page) {
  return page.evaluate(() => {
    const svg = document.getElementById('grid'), b = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    return { x: b.x, y: b.y, w: b.width, h: b.height, vw: vb.width, vh: vb.height };
  });
}
function at(g, r, c) {   // r, c in cell units from the grid's top-left corner
  const S = 64, k = Math.min(g.w / g.vw, g.h / g.vh), ox = g.x + (g.w - g.vw * k) / 2, oy = g.y + (g.h - g.vh * k) / 2;
  return [ox + (S + c * S) * k, oy + (S + r * S) * k];
}
const cell = (g, r, c) => at(g, r - .5, c - .5);   // 1-based cell centre

async function click(page, rc, opts) { const g = await geo(page); const [x, y] = at(g, rc[0], rc[1]); await page.mouse.click(x, y, opts); }
async function clickCell(page, r, c, opts) { const g = await geo(page); const [x, y] = cell(g, r, c); await page.mouse.click(x, y, opts); }
async function drag(page, pts, button = 'left') {   // pts: 1-based cells
  const g = await geo(page);
  const xy = pts.map(([r, c]) => cell(g, r, c));
  await page.mouse.move(...xy[0]); await page.mouse.down({ button });
  for (const p of xy.slice(1)) await page.mouse.move(...p, { steps: 4 });
  await page.mouse.up({ button });
}
async function dragRaw(page, pts, button = 'left') {   // pts in grid units (0 = top/left edge)
  const g = await geo(page), xy = pts.map(([r, c]) => at(g, r, c));
  await page.mouse.move(...xy[0]); await page.mouse.down({ button });
  for (const p of xy.slice(1)) await page.mouse.move(...p, { steps: 4 });
  await page.mouse.up({ button });
}
const tool = (page, id) => page.click(`#tools .tool[data-tool="${id}"]`);
async function importPuzzle(page, p) {
  await page.setInputFiles('#fileImport', { name: 'fx.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
}
async function setVal(page, sel, v) {
  await page.evaluate(([sel, v]) => { const e = document.querySelector(sel); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
}
async function pngHash(page) {
  return page.evaluate(async () => {
    const img = document.getElementById('lmImg');
    if (!img.src) return '';
    const buf = await (await fetch(img.src)).arrayBuffer();
    const d = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(d)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  });
}

// ---------- scenarios ----------
const results = {};
let browser, rec, page;
async function scenario(name, fn) {
  if (only && name !== only) return;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  rec = [];
  results[name] = rec;
  const t0 = Date.now();
  await page.goto(BASE);
  await idle(page);
  try { await fn(); }
  catch (e) { rec.push({ label: 'EXCEPTION', error: String(e.stack || e) }); }
  if (errors.length) rec.push({ label: 'page errors', errors: errors.map(norm) });
  await ctx.close();
  console.log(name, rec.length, 'snapshots', Date.now() - t0, 'ms');
}
const S = async (label, extra) => { await idle(page); rec.push({ label, snap: await snap(page, extra) }); };
const V = async (label, fn) => { await idle(page); rec.push({ label, value: norm(await page.evaluate(fn)) }); };

browser = await chromium.launch();

// Every fixture: set mode, solve mode, export dialog.
for (const fx of fixtures) {
  await scenario('fx:' + fx.name, async () => {
    if (fx.defsOnly) await page.click('#chkTC');
    await importPuzzle(page, fx.puzzle);
    await S('set', ['tools', 'globals']);
    await V('export json', () => { document.getElementById('btnExport').click(); return document.getElementById('exportText').value; });
    await page.click('#expTabs [data-t="spad"]');
    await V('spad', () => document.getElementById('spUrl').value + '\n' + document.getElementById('spMsg').innerHTML + '\n' + document.getElementById('spShortMsg').innerHTML);
    await page.click('#expTabs [data-t="lmd"]');
    await page.waitForFunction(() => /px/.test(document.getElementById('lmImgInfo').textContent));
    await V('lmd', () => ['lmTitle', 'lmHtml', 'lmCode', 'lmCodeEn', 'lmCodeDe', 'lmCodeA', 'lmCodeB'].map(id => document.getElementById(id).value).join('\n') +
      document.getElementById('lmMsg').innerHTML + document.getElementById('lmLinkNote').innerHTML + document.getElementById('lmImgInfo').textContent);
    rec.push({ label: 'png', value: await pngHash(page) });
    await page.click('#dlgExport button[value="close"]');
    await page.click('#modeSolve');
    await S('solve');
    if (['params', 'custom', 'cosmetic-fog', 'classic-easy', 'squish', 'size5-regions'].includes(fx.name)) {
      await page.click('#modeSet');
      const ids = await page.$$eval('#tools .tool[data-tool]', bs => bs.map(b => b.dataset.tool));
      for (const id of ids) {
        await tool(page, id);
        await S('tool ' + id, []);
        if (id === 'foglight') rec[rec.length - 1].snap.svgFog = rec[rec.length - 1].snap.svg;
        else delete rec[rec.length - 1].snap.svg;
      }
    }
  });
}

// Setting: draw, edit and delete objects of every kind on a new puzzle.
await scenario('setting', async () => {
  await page.click('#btnNew'); await page.selectOption('#newSize', '9'); await page.click('#dlgNew button[value="ok"]');
  await S('new');
  await tool(page, 'given');
  await clickCell(page, 1, 1); await page.keyboard.press('5');
  await drag(page, [[2, 1], [2, 2], [2, 3]]); await page.keyboard.press('7');
  await clickCell(page, 3, 3, { modifiers: ['Control'] }); await page.keyboard.press('7');
  await S('givens');
  await clickCell(page, 2, 2); await page.keyboard.press('Delete');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown'); await page.keyboard.press('4');
  await clickCell(page, 1, 1, { button: 'right' });
  await S('givens edited');
  await tool(page, 'region');
  await drag(page, [[1, 1], [1, 2]]); await page.keyboard.press('2');
  await S('region painted');
  await page.keyboard.press('Control+z');
  await S('region undone');
  await tool(page, 'thermo');
  await drag(page, [[5, 1], [5, 2], [5, 3], [4, 4]]);
  await S('thermo');
  await drag(page, [[6, 1], [5, 1], [5, 2]]);   // overlapping a segment: refused
  await S('thermo overlap');
  await tool(page, 'arrow'); await drag(page, [[7, 7], [8, 8], [9, 9], [9, 8]]);
  await tool(page, 'between'); await drag(page, [[1, 7], [1, 8], [1, 9]]);
  await tool(page, 'doublearrow'); await drag(page, [[3, 5], [3, 6], [3, 7]]);
  await tool(page, 'lockout'); await drag(page, [[4, 6], [4, 7], [4, 8], [4, 9]]);
  await tool(page, 'slowthermo'); await drag(page, [[6, 6], [6, 7], [7, 6]]);
  await S('lines');
  await tool(page, 'thermo'); await clickCell(page, 5, 2);
  await S('thermo selected');
  await page.keyboard.press('Delete');
  await S('thermo deleted');
  await page.keyboard.press('Control+z');
  await S('thermo back');
  await tool(page, 'killer');
  await drag(page, [[7, 1], [7, 2], [8, 2]]); await page.keyboard.press('1'); await page.keyboard.press('5');
  await S('killer 15');
  await page.keyboard.press('Backspace');
  await S('killer 1');
  await drag(page, [[8, 2], [8, 3]]);
  await S('killer overlap');
  await tool(page, 'lookandsay'); await drag(page, [[9, 4], [9, 5]]); for (const k of '1522') await page.keyboard.press(k);
  await tool(page, 'extraregion'); await drag(page, [[2, 5], [2, 6], [3, 6]]);
  await S('cages');
  await tool(page, 'kropkiW'); await click(page, [0.5, 5]);
  await tool(page, 'kropkiB'); await click(page, [1, 2.5]);
  await tool(page, 'kropkiW'); await click(page, [1, 2.5]);   // turns the black dot white
  await tool(page, 'xvX'); await click(page, [3.5, 1]); await tool(page, 'xvV'); await click(page, [3.5, 1]);
  await S('dots');
  await tool(page, 'kropkiW'); await click(page, [0.5, 5]);   // toggles off
  await click(page, [1, 2.5], { button: 'right' });
  await S('dots removed');
  await tool(page, 'quad'); await click(page, [3, 3]); await page.keyboard.press('1'); await page.keyboard.press('2'); await page.keyboard.press('2');
  await S('quad');
  await page.keyboard.press('Backspace');
  await tool(page, 'sandwich'); await click(page, [-0.5, 3.5]); await page.keyboard.press('1'); await page.keyboard.press('2');
  await tool(page, 'skyscraper'); await click(page, [4.5, 9.5]); await page.keyboard.press('3');
  await tool(page, 'littlekiller'); await click(page, [-0.5, -0.5]); await click(page, [9.5, 2.5]); await click(page, [9.5, 2.5]);
  await page.keyboard.press('2'); await page.keyboard.press('0');
  await tool(page, 'numroom'); await click(page, [6.5, -0.5]); await page.keyboard.press('0');
  await S('outside');
  await tool(page, 'odd'); await drag(page, [[9, 1], [9, 2], [9, 3]]);
  await tool(page, 'even'); await clickCell(page, 9, 2);
  await tool(page, 'max'); await clickCell(page, 6, 4); await tool(page, 'min'); await clickCell(page, 6, 4);
  await tool(page, 'circle'); await drag(page, [[1, 4], [2, 4]]);
  await tool(page, 'rowindex'); await clickCell(page, 4, 1); await tool(page, 'colindex'); await clickCell(page, 4, 2);
  await S('cell marks');
  await tool(page, 'odd'); await drag(page, [[9, 1], [9, 3]]);   // toggles off
  await S('odd removed');
  await tool(page, 'clone'); await drag(page, [[1, 8], [1, 9]]); await clickCell(page, 5, 8); await clickCell(page, 9, 9);
  await S('clone');
  await clickCell(page, 5, 8, { button: 'right' });
  await S('clone copy removed');
  await tool(page, 'costext'); await clickCell(page, 6, 6); await page.keyboard.type('Hi!');
  await S('text');
  await page.keyboard.press('Backspace');
  await tool(page, 'cossymbol'); await clickCell(page, 7, 5);
  await page.selectOption('#itemPanel select[data-cs="shape"]', 'star');
  await setVal(page, '#itemPanel input[data-cs="color"]', '#ff0000');
  await S('symbol styled');
  await tool(page, 'cosbg'); await drag(page, [[8, 5], [8, 6]]);
  await setVal(page, '#toolHelp input[data-cs="color"]', '#00ff00'); await clickCell(page, 8, 5);
  await tool(page, 'cosline'); await drag(page, [[2, 7], [3, 8], [3, 9]]);
  await page.selectOption('#itemPanel select[data-cs="ends"]', 'arrow');
  await tool(page, 'coscage'); await drag(page, [[5, 5], [5, 6]]); await page.keyboard.type('ab');
  await S('cosmetics');
  await tool(page, 'foglight'); await clickCell(page, 1, 1);
  await tool(page, 'fogtrigger'); await drag(page, [[2, 2], [2, 3], [3, 3]]);
  await S('fog');
  await setVal(page, '#toolHelp input[data-pkey="knight"]', true);
  await S('fog param');
  await tool(page, 'whisper'); await drag(page, [[7, 3], [7, 4], [7, 5]]);
  await setVal(page, '#toolHelp input[data-pkey="diff"]', '4');
  await S('whisper diff 4');
  await setVal(page, '#toolHelp input[data-pkey="diff"]', '99');
  await S('whisper bad diff');
  await setVal(page, '#globals input[data-g="antiknight"]', true);
  await setVal(page, '#globals input[data-g="negW"]', true);
  await setVal(page, '#globals input[data-g="gentropy"]', true);
  await S('globals', ['globals']);
  await setVal(page, '#globalParams input[data-pkey="groups"]', '12/345/6789');
  await setVal(page, '#globalParams input[data-pkey="diffs"]', '1, 2');
  await S('global params', ['globals']);
  await tool(page, 'pick');
  await clickCell(page, 9, 4); await S('pick 1'); await clickCell(page, 9, 4); await S('pick 2');
  await page.keyboard.press('3');
  await click(page, [3, 3]); await S('pick quad');
  await click(page, [-0.5, 3.5]); await page.keyboard.press('Backspace'); await S('pick sandwich');
  await clickCell(page, 7, 2, { button: 'right' });
  await S('pick right-click');
  await page.keyboard.press('Escape');
  for (let k = 0; k < 3; k++) await page.keyboard.press('Control+z');
  await S('undo x3');
  await page.keyboard.press('Control+y'); await page.keyboard.press('Control+Shift+z');
  await S('redo x2');
  await page.click('#btnInfo');
  await page.fill('#inTitle', 'My puzzle'); await page.fill('#inAuthor', 'Me'); await page.click('#btnAutoRules');
  await S('meta', ['metaSum', 'pvRules']);
  await page.fill('#inRules', 'Own rules\n\n• with a list');
  await page.click('#dlgInfo button[value="close"]');
  await page.reload(); await S('after reload', ['tools', 'globals']);
});

// Custom constraints: the builder, the library, global rules and the AI section.
await scenario('custom', async () => {
  await page.click('#btnNew'); await page.selectOption('#newSize', '6'); await page.click('#dlgNew button[value="ok"]');
  await page.click('#tools .ctool >> text=+ New…');
  await V('builder blank', () => document.getElementById('cfHead').innerHTML + document.getElementById('customForm').innerHTML);
  await page.fill('#cfLabel', 'Fives'); await page.fill('#cfFormula', 'abs(a - b) >= ');
  await V('builder error', () => document.getElementById('cfCheck').innerHTML);
  await page.fill('#cfFormula', 'abs(a - b) >= 3');
  await V('builder ok', () => document.getElementById('cfCheck').innerHTML + document.getElementById('cfNames').innerHTML + document.getElementById('cfIcon').innerHTML);
  await page.selectOption('#customForm select[data-s="ends"]', 'circles');
  await page.selectOption('#customForm select[data-f="scope"]', 'group');
  await page.fill('#cfFormula', 'sum % 5 == 0');
  await V('builder group', () => document.getElementById('cfCheck').innerHTML);
  await page.check('#customForm input[data-f="valued"]');
  await page.fill('#cfFormula', 'sum == N');
  await page.fill('#customForm input[data-f="dflt"]', '10');
  await V('builder valued', () => document.getElementById('customForm').innerHTML);
  await page.click('#cfOk');
  await S('custom added', ['tools']);
  await drag(page, [[1, 1], [1, 2], [1, 3]]); await page.keyboard.press('9');
  await S('custom drawn');
  await page.click('#thEdit');
  await page.fill('#cfFormula', 'sum == N + 1');
  await page.click('#cfOk');
  await S('custom edited');
  await page.click('#tools .ctool >> text=Library…');
  await V('library', () => document.getElementById('libList').innerHTML);
  await page.click('#libList [data-add="hamming"]');
  await page.click('#dlgLib button[value="close"]');
  await S('hamming added', ['tools']);
  await drag(page, [[3, 1], [3, 2], [4, 3]]);
  await page.click('#globals .addrule');
  await page.fill('#cfLabel', 'No 1 diagonal');
  await page.selectOption('#customForm select[data-f="scope"]', 'every-cell');
  await page.fill('#cfFormula', 'not (r == c and d == 1)');
  await V('global builder', () => document.getElementById('cfCheck').innerHTML);
  await page.selectOption('#customForm select[data-f="scope"]', 'rows-columns');
  await page.fill('#cfFormula', 'first + last != 7');
  await V('rows-columns check', () => document.getElementById('cfCheck').innerHTML);
  await page.click('#cfOk');
  await S('global added', ['globals']);
  // AI section
  await page.click('#tools .ctool >> text=+ New…');
  await page.click('#cfAI summary');
  await page.click('#aiExample');
  await V('ai prompt', () => document.getElementById('aiPrompt').value);
  await V('ai ref', () => document.getElementById('aiRef').innerHTML);
  await page.click('#cfAI .airef summary'); await page.click('#aiTryRef');
  await page.click('#aiReview');
  await V('ai filled', () => document.getElementById('cfHead').innerHTML + document.getElementById('customForm').innerHTML);
  await page.evaluate(() => { document.getElementById('cfAI').open = true; });
  await page.fill('#aiAnswer', '{"label":"G","kind":"global","scope":"king","formula":"a != b"}');
  await page.click('#aiReview');
  await V('ai wrong side', () => document.getElementById('aiMsg').innerHTML);
  await page.evaluate(() => { document.getElementById('cfAI').open = true; });
  await page.fill('#aiAnswer', '[{"label":"A","kind":"line","scope":"adjacent","formula":"a<b"},{"label":"B","kind":"cell","scope":"cell","formula":"d >"}]');
  await page.click('#aiReview');
  await V('ai many', () => document.getElementById('libMsg').innerHTML + document.getElementById('libList').innerHTML);
  await page.click('#dlgLib button[value="close"]');
  // delete the custom line (confirm dialog)
  await tool(page, (await page.$$eval('#tools .tool[data-tool]', bs => bs.map(b => b.dataset.tool))).find(id => /^c[0-9a-z]{12}$/.test(id)));
  await page.click('#thDel');
  await V('confirm', () => document.getElementById('confirmText').textContent);
  await page.click('#dlgConfirm button[value="yes"]');
  await S('custom deleted', ['tools']);
  await page.keyboard.press('Control+z');
  await S('custom restored', ['tools']);
});

// Solving: entry modes, marks, colours, pen, hints, checks, timer, share link.
await scenario('solving', async () => {
  const fx = fixtures.find(f => f.name === 'classic-pairs');
  await importPuzzle(page, fx.puzzle);
  await page.click('#btnPath');
  await S('path');
  await page.click('#solverOut ol.path > li:nth-child(3)');
  await S('path step 3');
  await page.click('#btnSolve');
  await S('show solution');
  await page.click('#modeSolve');
  await clickCell(page, 1, 2); await page.keyboard.press('1');
  await S('digit');
  await clickCell(page, 1, 3); await page.keyboard.press('Shift+1'); await page.keyboard.press('Shift+6');
  await clickCell(page, 1, 4); await page.keyboard.press('Control+1'); await page.keyboard.press('Control+5'); await page.keyboard.press('Control+6');
  await clickCell(page, 1, 5); await page.keyboard.press('Control+Shift+2'); await page.keyboard.press('Control+Shift+4');
  await S('marks and colours');
  await page.keyboard.press('x'); await clickCell(page, 2, 1); await page.keyboard.press('8');
  await page.keyboard.press('c'); await page.keyboard.press('8');
  await page.keyboard.press('v'); await page.keyboard.press('3');
  await page.keyboard.press(' '); await S('entry pen');
  await page.keyboard.press('z');
  await page.click('#numpad button[data-d="6"]', { modifiers: ['Shift'] });
  await page.click('#entryModes [data-m="center"]');
  await S('entry centre');
  await page.keyboard.press('z');
  await clickCell(page, 2, 1); await page.keyboard.press('Delete'); await S('delete 1'); await page.keyboard.press('Delete'); await S('delete 2');
  await clickCell(page, 1, 4); await page.keyboard.press('7');
  await S('digit over marks');
  await page.keyboard.press('Backspace');
  await S('marks back');
  { const g = await geo(page); const [x, y] = cell(g, 1, 1); await page.mouse.dblclick(x, y); }
  await S('double-click same digit');
  await page.keyboard.press('Control+a'); await S('select all');
  await page.keyboard.press('Escape');
  await page.keyboard.press('b');
  await drag(page, [[5, 5], [5, 6], [6, 7]]);
  await dragRaw(page, [[4, 4], [4, 5], [5, 5]]);
  await S('pen');
  await drag(page, [[5, 5], [5, 6]]);   // over a line: erases
  await dragRaw(page, [[4, 4], [4, 5]], 'right');
  await page.keyboard.press('4');
  await S('pen erased + colour');
  await page.click('#btnDel'); await S('pen cleared');
  await page.keyboard.press('z');
  await page.click('#btnRestart'); await page.click('#dlgConfirm button[value="yes"]');
  await page.click('#btnFill');
  await S('fill candidates');
  await page.click('#btnHint'); await S('hint 1');
  await page.click('#btnHint'); await S('hint 2');
  await page.click('#btnHint'); await S('hint 3 applied');
  await page.click('#btnHint'); await page.click('#btnHint'); await page.click('#btnHint'); await S('hint again');
  await clickCell(page, 9, 8); await page.keyboard.press('1');
  await page.click('#btnHint'); await S('hint with mistake');
  await page.click('#btnCheck'); await S('check');
  await page.click('#btnCount'); await S('count');
  await page.click('#chkAuto'); await clickCell(page, 9, 7); await page.keyboard.press('2'); await S('no auto-remove');
  await page.click('#btnPause'); await S('paused');
  await page.click('#btnResume'); await S('resumed');
  await page.click('#chkConf'); await S('no conflicts');
  await page.click('#chkTC'); await S('true candidates on');
  await page.click('#btnShare');
  await page.waitForFunction(() => document.getElementById('shareUrl').value);
  const url = await page.inputValue('#shareUrl');
  rec.push({ label: 'share url', value: norm(url) });
  await page.click('#dlgShare button[value="close"]');
  await page.click('#btnSolve'); await page.click('#dlgConfirm button[value="yes"]');
  await S('filled solution');
  await page.click('#btnRestart'); await page.click('#dlgConfirm button[value="yes"]');
  await S('restarted');
  const p2 = await page.context().newPage();
  await p2.goto(url); page = p2; await S('opened share link');
  await page.reload(); await S('reloaded');
});

// Fog while solving.
await scenario('fog', async () => {
  await importPuzzle(page, fixtures.find(f => f.name === 'cosmetic-fog').puzzle);
  await page.click('#modeSolve');
  await S('fogged');
  const sol = JSON.parse((await page.evaluate(() => { document.getElementById('btnExport').click(); return document.getElementById('exportText').value; })));
  await page.click('#dlgExport button[value="close"]');
  await clickCell(page, 1, 1); await page.keyboard.press('4');
  await S('correct digit clears');
  await clickCell(page, 5, 5); await page.keyboard.press('5');
  await S('trigger');
  await page.click('#modeSet'); await tool(page, 'foglight'); await S('fog preview');
  void sol;
});

await browser.close();
server.close();

// ---------- compare ----------
if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(results));
if (update) {
  if (only) { const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; Object.assign(old, results); fs.writeFileSync(file, JSON.stringify(old)); }
  else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(results)); }
  console.log('wrote', file);
} else {
  const want = JSON.parse(fs.readFileSync(file, 'utf8'));
  let bad = 0;
  const show = (label, a, b) => {
    a = String(a); b = String(b);
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    console.log(`MISMATCH ${label}\n  want: …${b.slice(Math.max(0, i - 120), i + 200)}\n  got:  …${a.slice(Math.max(0, i - 120), i + 200)}`);
  };
  for (const [name, got] of Object.entries(results)) {
    const exp = want[name] || [];
    if (got.length !== exp.length) { bad++; console.log(`MISMATCH ${name}: ${got.length} steps, want ${exp.length}`); }
    for (let k = 0; k < Math.min(got.length, exp.length); k++) {
      const a = got[k], b = exp[k];
      if (a.label !== b.label) { bad++; console.log(`MISMATCH ${name}[${k}] label ${a.label} vs ${b.label}`); break; }
      const ka = a.snap || { value: a.value, error: a.error, errors: a.errors }, kb = b.snap || { value: b.value, error: b.error, errors: b.errors };
      for (const key of new Set([...Object.keys(ka), ...Object.keys(kb)])) {
        if (JSON.stringify(ka[key]) !== JSON.stringify(kb[key])) { bad++; if (bad < 40) show(`${name} / ${a.label} / ${key}`, JSON.stringify(ka[key]), JSON.stringify(kb[key])); }
      }
    }
  }
  if (bad) { console.log(bad + ' mismatches'); process.exit(1); }
  console.log('ui golden: all match');
}
