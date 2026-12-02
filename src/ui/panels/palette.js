// The tool palette and the list of global rules.
import { app, tdef } from '../state.js';
import { $, esc } from '../dom.js';
import { PALETTE } from '../../constraints/index.js';
import { builtins } from '../../constraints/registry.js';
import { toolIcon } from '../../render/icons.js';
import { commit } from '../history.js';
import { puzzleChanged, selectTool } from '../actions.js';
import { openBuilder, deleteCustomType } from '../dialogs/builder.js';
import { blankDraft } from '../dialogs/custom-common.js';
import { openLibrary } from '../dialogs/library.js';

// The palette's groups: the basic tools, the puzzle's custom constraints, then the built-in ones (PALETTE,
// plus any built-in type not listed there, at the end of its group).
function paletteGroups() {
  const groups = PALETTE.map(([name, ids]) => [name, ids.slice()]);
  for (const t of builtins()) {
    if (t.kind === 'global' || groups.some(g => g[1].includes(t.id))) continue;
    let g = groups.find(x => x[0] === t.group);
    if (!g) groups.push(g = [t.group, []]);
    g[1].push(t.id);
  }
  return [['Basics', ['pick', 'given', 'region']], ['Custom', (app.P.custom || []).filter(d => d.kind !== 'global').map(d => d.id), true]].concat(groups);
}

export function buildTools() {
  const { P, st, reg } = app, box = $('tools'); box.innerHTML = '';
  for (const [name, ids, custom] of paletteGroups()) {
    const g = document.createElement('div'); g.className = 'tgroup';
    g.innerHTML = `<h4>${name}</h4><div class="tgrid"></div>`;
    const grid = g.querySelector('.tgrid');
    for (const id of ids) {
      const t = reg.get(id), d = tdef(id);
      if (!d) continue;
      const b = document.createElement('button');
      b.className = 'tool' + (id === st.tool ? ' on' : '') + (t && t.error ? ' broken' : ''); b.dataset.tool = id;
      b.innerHTML = toolIcon(id, t) + `<span>${esc(d.label)}</span>`;
      b.title = t ? (t.error ? 'Formula error: ' + t.error : reg.ruleOf(id, P) || t.label) : d.label;
      b.onclick = () => selectTool(id);
      grid.appendChild(b);
    }
    if (custom) {
      const mk = (label, title, fn) => { const b = document.createElement('button'); b.className = 'tool ctool'; b.textContent = label; b.title = title; b.onclick = fn; grid.appendChild(b); };
      mk('+ New…', 'Create your own line, cage, dot, cell mark or outside clue with a formula, or let an AI write it (global rules are under Global rules)', () => openBuilder());
      mk('Library…', 'Add a constraint from your library or the examples; import or export your library', openLibrary);
    }
    box.appendChild(g);
  }
}

export function buildGlobals() {
  const { P, reg } = app, box = $('globals'); box.innerHTML = '';
  const toggle = (l, key) => {
    const inp = l.querySelector('input');
    inp.onchange = () => { commit(); if (inp.checked) app.P.global[key] = true; else delete app.P.global[key]; puzzleChanged(); };
  };
  for (const t of reg.types()) {
    if (t.kind !== 'global' || t.custom) continue;
    const l = document.createElement('label'); l.className = 'chk'; l.title = reg.ruleOf(t.id, P);
    l.innerHTML = `<input type="checkbox" data-g="${t.id}"> ${t.label}`;
    toggle(l, t.id); box.appendChild(l);
  }
  // the puzzle's custom global rules, each with edit and delete
  for (const d of (P.custom || []).filter(x => x.kind === 'global')) {
    const row = document.createElement('div'); row.className = 'cglobal';
    const t = reg.get(d.id), tip = t && t.error ? 'Formula error: ' + t.error : t ? t.rule : '';
    row.innerHTML = `<label class="chk${t && t.error ? ' broken' : ''}" title="${esc(tip)}"><input type="checkbox" data-g="${esc(d.id)}"> <span>${esc(d.label)}</span></label>` +
      '<button type="button" class="mini" title="Edit this rule">✎</button><button type="button" class="mini" title="Delete this rule">✕</button>';
    toggle(row.querySelector('label'), d.id);
    const [be, bd] = row.querySelectorAll('button');
    be.onclick = () => openBuilder(d, true);
    bd.onclick = () => deleteCustomType(d.id);
    box.appendChild(row);
  }
  const add = document.createElement('button'); add.type = 'button'; add.className = 'mini addrule'; add.textContent = '+ Custom rule…';
  add.title = 'Make your own global rule with a formula, or let an AI write it (lines, cages and other drawn constraints are under Custom)';
  add.onclick = () => openBuilder(blankDraft('global'));
  box.appendChild(add);
  // settings of the global rules that are on (filled in by updatePanels)
  const gp = document.createElement('div'); gp.id = 'globalParams'; gp.className = 'gparams'; box.appendChild(gp);
}
