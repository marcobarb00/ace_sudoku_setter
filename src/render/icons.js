// Tool palette icons, drawn on a 24×24 box. A type's icon is its descriptor's `icon` (markup, or a function of
// the type); a custom type draws its own from its definition.
const BASIC = {
  pick: '<path d="M6 3l12 9.5-5.6.9 3.4 6.4-2.4 1.3-3.4-6.5L6 18.5z" fill="#fff" stroke="#222" stroke-width="1.6" stroke-linejoin="round"/>',
  given: '<text x="12" y="17" font-size="15" text-anchor="middle" font-weight="700" fill="#222">5</text>',
  region: '<path d="M3 3h18v18H3zM3 12h9V3M12 21v-6h9" fill="none" stroke="#222" stroke-width="2"/>'
};
export function toolIcon(id, t) {
  if (t && t.iconSvg) return t.iconSvg();
  const b = BASIC[id] != null ? BASIC[id] : t ? (typeof t.icon === 'function' ? t.icon(t) : t.icon || '') : '';
  return `<svg viewBox="0 0 24 24">${b}</svg>`;
}
