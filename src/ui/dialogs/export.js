// The export dialog: the .json file, a SudokuPad link (and its short link), a Logic Masters entry and a Discord post.
import { app, n } from '../state.js';
import { $, esc, copyFrom, download, downloadJSON } from '../dom.js';
import { fogIsStandard } from '../../constraints/cosmetics.js';
import { sudokuPadUrl, isSudokuPadUrl, puzzleSig, shortLinkState } from '../../export/sudokupad.js';
import { lmdHtml, lmdTitle, solutionCode } from '../../export/logicmasters.js';
import { puzzlePng } from '../../export/png.js';
import { discordText, DISCORD_LIMIT } from '../../export/discord.js';
import { exCh, rateCh } from '../solver-client.js';
import { save } from '../persist.js';
import { fogOn } from '../board.js';

const ex = { tab: 'json', solKey: '', sol: null, png: null, pngUrl: '', pngSize: 0, dcPng: null, dcPngUrl: '', dcEdited: null, rateKey: '', rate: null };   // dcEdited: the puzzle the Discord text was edited for
// the puzzle as the solver sees it: the difficulty doesn't change the solution
const solKey = P => JSON.stringify(Object.assign({}, P, { difficulty: undefined }));
export const fileBase = () => (app.P.title || 'puzzle').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'puzzle';

function openExport() {
  $('exportText').value = JSON.stringify(app.P);
  ex.png = null; ex.dcPng = null;
  $('dcDiff').value = app.P.difficulty || '';
  const N = n(), opts = ['<option value="">nothing more</option>'];
  const lines = [];
  for (let k = 1; k <= N; k++) lines.push(`<option value="r${k}">row ${k}</option>`);
  for (let k = 1; k <= N; k++) lines.push(`<option value="c${k}">column ${k}</option>`);
  $('lmCodeA').innerHTML = lines.join(''); $('lmCodeB').innerHTML = opts.concat(lines).join('');
  $('lmCodeA').value = 'r' + Math.ceil(N / 2); $('lmCodeB').value = '';
  $('dlgExport').showModal();
  exportTab(ex.tab);
}
function exportTab(t) {
  ex.tab = t;
  document.querySelectorAll('#expTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  document.querySelectorAll('#dlgExport [data-pane]').forEach(el => { el.hidden = el.dataset.pane !== t; });
  if (t === 'spad') refreshSpad();
  if (t === 'lmd') { refreshLmdImage(); refreshLmd(); }
  if (t === 'discord') { refreshDcImage(); refreshDiscord(); refreshRating(); }
  if (t !== 'json') showShort();
}
// The solution is worked out once per version of the puzzle: SudokuPad checks it, Logic Masters needs a code from it.
async function exportSolution() {
  const key = solKey(app.P);
  if (ex.solKey === key && ex.sol) return ex.sol;
  ex.solKey = key; ex.sol = null;
  const r = await exCh.run('solve', { timeLimit: 20000 }, null);
  if (r.cancelled) return null;
  const sol = r.error ? { error: r.error } : { solution: r.solution, unique: r.count === 1 && !r.timedOut, count: r.count, timedOut: r.timedOut };
  if (ex.solKey === key) ex.sol = sol;
  return sol;
}
const solNote = (s, ok) => !s ? 'Checking the solution…'
  : s.error ? `<span class="bad">Solver error: ${esc(s.error)}</span>`
  : s.unique ? `<span class="ok">✓</span> ${ok}`
  : s.timedOut ? '<span class="bad">The solver timed out, so uniqueness is unknown.</span>'
  : s.count === 0 ? '<span class="bad">The puzzle has no solution.</span>'
  : '<span class="bad">The puzzle has more than one solution.</span>';
const spadUrl = s => sudokuPadUrl(app.P, app.reg, { solution: s && s.unique ? s.solution : null });

// SudokuPad clears fog in the 3×3 area around a correct digit, and only knows which digits are correct from the solution
function spadFogNote(s) {
  if (!fogOn()) return '';
  return (s && !s.unique ? ' <span class="bad">Fog needs a unique solution, so SudokuPad won\'t clear it.</span>' : '') +
    (fogIsStandard(app.P) ? '' : ' <span class="bad">SudokuPad always clears the 3×3 area around a correct digit, so its fog clears differently from your setting.</span>');
}
async function refreshSpad() {
  $('spUrl').value = spadUrl(null); $('spMsg').innerHTML = solNote(null);
  const s = await exportSolution();
  if (!s || ex.tab !== 'spad') return;
  $('spUrl').value = spadUrl(s);
  $('spMsg').innerHTML = solNote(s, 'Unique solution: SudokuPad will tell solvers when they have solved it.') +
    (s.unique ? '' : ' The link works, but SudokuPad won\'t check the answer.') + spadFogNote(s);
}
// A short link is kept with the puzzle along with the fingerprint of the puzzle it was made for:
// after an edit it would open the old version, so it is flagged and the Logic Masters text uses the long link.
function showShort(msg) {
  const P = app.P, stt = shortLinkState(P);
  if (document.activeElement !== $('spShort')) $('spShort').value = P.spLink ? P.spLink.url : '';
  $('spShortMsg').innerHTML = msg || (stt === 'ok' ? '<span class="ok">✓</span> Short link for the puzzle as it is now.'
    : stt === 'stale' ? '<span class="bad">You have changed the puzzle since this short link was made, so it opens the old version. Make a new one in SudokuPad and paste it here.</span>' : '');
  $('lmLinkNote').innerHTML = msg || (stt === 'ok' ? '<span class="ok">✓</span> The text links to the short link.'
    : stt === 'stale' ? '<span class="bad">The short link is out of date (the puzzle has changed), so the text uses the long link.</span>'
    : 'The text uses the long link. To use a short one, paste it in the SudokuPad tab.');
}

async function refreshLmdImage() {
  const size = +$('lmSize').value;
  if (ex.png && ex.pngSize === size) return;
  ex.pngSize = size;
  const blob = await puzzlePng(app.P, app.reg, size);
  if (ex.pngSize !== size) return;
  if (ex.pngUrl) URL.revokeObjectURL(ex.pngUrl);
  ex.png = blob; ex.pngUrl = URL.createObjectURL(blob);
  $('lmImg').src = ex.pngUrl;
  const im = new Image(); im.onload = () => { $('lmImgInfo').textContent = `${im.width} × ${im.height} px, PNG`; }; im.src = ex.pngUrl;
}
async function refreshLmd() {
  const P = app.P, s = ex.solKey === solKey(P) ? ex.sol : null;
  $('lmTitle').value = lmdTitle(P);
  const link = shortLinkState(P) === 'ok' ? P.spLink.url : spadUrl(s);
  $('lmHtml').value = lmdHtml(P, app.reg, { imageId: $('lmImgId').value, link: $('lmLink').checked ? link : '' });
  const lostTitle = /[\u{10000}-\u{10FFFF}]/u.test(P.title || '') && lmdTitle(P) !== (P.title || '').trim().replace(/\s{2,}/g, ' ');
  $('lmMsg').innerHTML = (lostTitle ? 'The title\'s emoji are left out: Logic Masters can\'t store them. ' : '') +
    solNote(s, 'Unique solution.') + (s && !s.unique ? ' Logic Masters expects exactly one solution.' : '') +
    (s && s.timedOut && s.solution ? ' The code below is from the solution it found.' : '');
  const parts = [$('lmCodeA').value, $('lmCodeB').value].filter(Boolean);
  // no code for a puzzle with several solutions: it would only match one of them
  const code = s && s.solution && (s.unique || s.timedOut) ? solutionCode(s.solution, n(), parts) : null;
  $('lmCode').value = code ? code.code : ''; $('lmCodeEn').value = code ? code.en : ''; $('lmCodeDe').value = code ? code.de : '';
  if (!s) { const r = await exportSolution(); if (r && ex.tab === 'lmd') refreshLmd(); }
}

// The Discord post: the short link when there is an up-to-date one, else the long link (with the solution once known).
// One message holds 2000 characters, and long links make that easy to pass. The text can be edited before copying;
// the edits stay until the puzzle or the options change.
async function refreshDiscord() {
  const P = app.P, key = JSON.stringify(P), s = ex.solKey === solKey(P) ? ex.sol : null, stt = shortLinkState(P);
  const link = !$('dcLink').checked ? '' : stt === 'ok' ? P.spLink.url : spadUrl(s);
  if (ex.dcEdited !== key) { ex.dcEdited = null; $('dcText').value = discordText(P, app.reg, { link, heading: $('dcHeading').checked }); }
  discordCount(link, stt);
  if (!s && link && !ex.dcEdited) { const r = await exportSolution(); if (r && ex.tab === 'discord' && !ex.dcEdited) refreshDiscord(); }
}
function discordCount(link = $('dcLink').checked, stt = shortLinkState(app.P)) {
  const len = [...$('dcText').value].length, long = len > DISCORD_LIMIT, long1 = link && stt !== 'ok' && /sudokupad\.app\/\?puzzleid=/.test($('dcText').value);
  $('dcMsg').innerHTML = (long ? `<span class="bad">${len} characters: too long for one Discord message (${DISCORD_LIMIT}, or 4000 with Nitro).` +
      (long1 ? ' Most of it is the SudokuPad link: make a short link in the SudokuPad tab.' : '') + '</span>'
    : `${len} of ${DISCORD_LIMIT} characters.`) +
    (ex.dcEdited ? ' Edited: changing the options writes the text again.' : !link ? '' : stt === 'ok' ? ' <span class="ok">✓</span> Uses the short link.'
      : stt === 'stale' ? ' <span class="bad">The short link is out of date (the puzzle has changed), so the text uses the long link.</span>'
      : long ? '' : ' Uses the long link; a short one from the SudokuPad tab is neater.');
}
// the solver's difficulty suggestion, from its solve path (logic/rating.js), worked out once per puzzle
async function refreshRating() {
  const key = solKey(app.P);
  if (ex.rateKey !== key) {
    ex.rateKey = key; ex.rate = null;
    showRating();
    const r = await rateCh.run('rating', { timeLimit: 30000 }, null);
    if (r.cancelled || ex.rateKey !== key) return;
    ex.rate = r.error ? { stars: 0, why: 'Solver error: ' + r.error } : r;
  }
  showRating();
}
function showRating() {
  const r = ex.rate, use = $('dcRateUse');
  $('dcRate').innerHTML = !r ? 'Working out a rating from the solver…'
    : (r.stars ? `Solver's suggestion: <b>${esc(r.text)}</b>. ` : 'No suggestion from the solver: ') + esc(r.why);
  use.hidden = !(r && r.stars) || $('dcDiff').value.trim() === r.text;
  if (r && r.stars) use.textContent = 'Use ' + r.text;
}
async function refreshDcImage() {
  if (ex.dcPng) return;
  const blob = await puzzlePng(app.P, app.reg, 600);
  if (ex.dcPngUrl) URL.revokeObjectURL(ex.dcPngUrl);
  ex.dcPng = blob; ex.dcPngUrl = URL.createObjectURL(blob);
  $('dcImg').src = ex.dcPngUrl; $('dcImgMsg').textContent = '';
}
// copies the picture, to paste straight into Discord (not every browser can put images on the clipboard)
async function copyDcImage() {
  await refreshDcImage();
  const btn = $('dcPngCopy'), label = btn.dataset.label || (btn.dataset.label = btn.textContent);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': ex.dcPng })]);
    btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = label; }, 1500);
  } catch (e) { $('dcImgMsg').innerHTML = '<span class="bad">This browser can\'t copy pictures: download it and drag it into Discord.</span>'; }
}

export function initExport() {
  $('btnExport').onclick = openExport;
  document.querySelectorAll('#expTabs button').forEach(b => { b.onclick = () => exportTab(b.dataset.t); });
  $('spShort').addEventListener('input', () => {
    const P = app.P, v = $('spShort').value.trim();
    if (v && !isSudokuPadUrl(v)) return showShort('<span class="bad">That isn\'t a SudokuPad link: it should start with https://sudokupad.app/</span>');
    if (v) P.spLink = { url: v, sig: puzzleSig(P) }; else delete P.spLink;
    save(); showShort();
  });
  $('spCopy').onclick = () => copyFrom($('spCopy'), $('spUrl').value, $('spUrl'));
  $('spOpen').onclick = () => window.open($('spUrl').value, '_blank', 'noopener');
  $('lmSize').onchange = refreshLmdImage;
  $('lmPng').onclick = async () => { await refreshLmdImage(); download(ex.png, fileBase() + '.png'); };
  for (const id of ['lmImgId', 'lmLink', 'lmCodeA', 'lmCodeB']) $(id).addEventListener(id === 'lmImgId' ? 'input' : 'change', refreshLmd);
  document.querySelectorAll('#dlgExport [data-copy]').forEach(b => { b.onclick = () => copyFrom(b, $(b.dataset.copy).value, $(b.dataset.copy)); });
  $('dcHeading').onchange = $('dcLink').onchange = () => { ex.dcEdited = null; refreshDiscord(); };
  $('dcDiff').oninput = () => {
    const v = $('dcDiff').value.trim();
    if (v) app.P.difficulty = v.slice(0, 100); else delete app.P.difficulty;
    save(); refreshDiscord(); showRating();
  };
  $('dcRateUse').onclick = () => {
    if (!ex.rate || !ex.rate.stars) return;
    $('dcDiff').value = ex.rate.text; $('dcDiff').oninput();
  };
  $('dcText').oninput = () => { ex.dcEdited = JSON.stringify(app.P); discordCount(); };
  $('dcPngCopy').onclick = copyDcImage;
  $('dcPngDl').onclick = async () => { await refreshDcImage(); download(ex.dcPng, fileBase() + '.png'); };
  $('btnExpCopy').onclick = () => copyFrom($('btnExpCopy'), $('exportText').value, $('exportText'));
  $('btnExpDl').onclick = () => downloadJSON(app.P, fileBase() + '.acesudoku.json');
}
