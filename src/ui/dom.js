// Small DOM helpers.
export { esc } from '../core/text.js';
export const $ = id => document.getElementById(id);

// the computer-help output area
export function out(html) { $('solverOut').innerHTML = html; }

// copies text, showing "Copied ✓" on the button for a moment (field: selected as a fallback)
export async function copyFrom(btn, text, field) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) { if (field) { field.select(); document.execCommand && document.execCommand('copy'); } }
  const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
  btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = label; }, 1500);
}
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const downloadJSON = (obj, name) => download(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }), name);

// a yes/no question in the confirm dialog
export function ask(text) {
  const d = $('dlgConfirm'); $('confirmText').textContent = text; d.returnValue = '';
  return new Promise(res => { d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }); d.showModal(); });
}
