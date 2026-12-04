// Header actions that replace or share the puzzle: New, Examples, Import, Share link, and opening a share link.
import { app } from '../state.js';
import { $, esc, out, copyFrom } from '../dom.js';
import { newPuzzle } from '../../core/puzzle.js';
import { encodePuzzle, decodePuzzle } from '../../export/share.js';
import { loadPuzzle, setMode } from '../actions.js';
import { EXAMPLES } from '../examples.js';

// opens the puzzle in the URL's #p=… (a share link), in solving mode
export async function loadFromHash() {
  const m = /#p=([\w-]+)/.exec(location.hash);
  if (!m) return false;
  try { loadPuzzle(await decodePuzzle(m[1]), 'solve'); return true; }
  catch (e) { out('That share link looks damaged.'); return false; }
}

export function initPuzzleDialogs() {
  const dlgNew = $('dlgNew');
  $('btnNew').onclick = () => dlgNew.showModal();
  dlgNew.addEventListener('close', () => {
    if (dlgNew.returnValue !== 'ok') return;
    const v = $('newSize').value;
    if (app.st.mode !== 'set') setMode('set');
    loadPuzzle(v === 'sq' ? newPuzzle(7, true) : newPuzzle(+v), 'set');
  });
  $('examples').onchange = e => {
    const v = e.target.value; e.target.value = '';
    if (!v) return;
    if (app.st.mode !== 'set') setMode('set');
    loadPuzzle(EXAMPLES[v](), 'set');
  };
  $('btnShare').onclick = async () => {
    const code = await encodePuzzle(app.P);
    const url = location.href.split('#')[0] + '#p=' + code;
    $('shareUrl').value = url; $('dlgShare').showModal(); $('shareUrl').select();
  };
  $('btnCopy').onclick = () => copyFrom($('btnCopy'), $('shareUrl').value, $('shareUrl'));
  $('fileImport').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { loadPuzzle(JSON.parse(await file.text()), 'set'); out('Imported ' + esc(file.name) + '.'); }
    catch (err) { out('Could not read that file: ' + esc(err.message)); }
  };
  window.addEventListener('hashchange', loadFromHash);
}
