// What the custom constraint builder (builder.js) and its AI section (ai.js) share.
import { app } from '../state.js';
import { cleanCustom } from '../../constraints/custom/definitions.js';
import { CUSTOM_SCOPES, SCOPE_NAMES } from '../../constraints/custom/formula.js';

// The builder's state. draft: the definition being made; editing: id of the puzzle's type being edited, null for
// a new one; shapes: 'drawn' or 'global' (the builder makes either drawn constraints or global rules, never
// switching between the two: they live in different places, the Custom tools and the Global rules list);
// note: a message shown at the top.
export const B = { draft: null, editing: null, shapes: 'drawn', note: '' };

export const KIND_LABELS = { line: 'Line', cage: 'Cage', edge: 'Dot between two cells', cell: 'Cell mark', outside: 'Outside clue', global: 'Global rule' };
export const FUNC_HELP = 'abs(x), min(x, …), max(x, …), popcount(x), prime(x), if(cond, x, y)';
export const GROUP_FUNC_HELP = 'count(v), at(k), pos(v), sumrange(i, j)';
export const nameKind = scope => SCOPE_NAMES[scope] || 'group';
export const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const SHAPES = { drawn: k => k !== 'global', global: k => k === 'global' };
export const sideOf = kind => kind === 'global' ? 'global' : 'drawn';
export const kindsFor = side => Object.keys(CUSTOM_SCOPES).filter(SHAPES[side]);
export const usesOf = id => app.P.items.filter(it => it.type === id).length;
export const DEFAULT_COLORS = { line: '#e0802a', cage: '#333333', edge: '#2a6fdb', cell: '#9b59b6', outside: '#222222', global: '#888888' };
export const blankDraft = kind => Object.assign(cleanCustom({ id: newId(), kind, style: { color: DEFAULT_COLORS[kind] } }), { label: '' });
