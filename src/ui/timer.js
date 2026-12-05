// The solving timer, pausing, and noticing when the grid is solved.
import { app, NC, digitAt, getModel } from './state.js';
import { $, out } from './dom.js';
import { findConflicts } from '../solver/basic.js';
import { lineHtml } from '../core/richtext.js';

export const elapsed = () => { const t = app.st.timer; return t.acc + (t.running ? Date.now() - t.since : 0); };
export const fmtTime = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
export function timerRun(on) {
  const t = app.st.timer;
  if (on && !t.running) { t.since = Date.now(); t.running = true; }
  if (!on && t.running) { t.acc += Date.now() - t.since; t.running = false; }
}
// pausing hides the grid until the solver resumes
export function setPaused(p) {
  const st = app.st;
  if (p && (st.solved || st.mode !== 'solve')) return;
  st.paused = p;
  if (st.mode === 'solve' && !st.solved) timerRun(!p);
  $('btnPause').textContent = p ? 'Resume' : 'Pause';
  document.querySelector('.board').classList.toggle('paused', p);
  $('pauseCover').hidden = !p;
  if (p) st.drag = null;
}
// the setter's message for a full grid (right or wrong), as HTML
const setterMsg = m => m && m.trim() ? `<div class="setmsg">${m.trim().split('\n').map(l => lineHtml(l)).join('<br>')}</div>` : '';
export function checkSolved() {
  const st = app.st, vals = [];
  for (let i = 0; i < NC(); i++) vals.push(digitAt(i));
  const was = st.solved;
  st.solved = vals.every(v => v) && findConflicts(getModel(), vals).size === 0;
  if (st.solved && !was) { timerRun(false); out('🎉 Solved in ' + fmtTime(elapsed()) + '.' + setterMsg(app.P.msgCorrect)); }
  else if (!st.solved && vals.every(v => v) && app.P.msgIncorrect) out(setterMsg(app.P.msgIncorrect));
}
export function initTimer() {
  setInterval(() => { $('timer').textContent = fmtTime(elapsed()); }, 500);
}
