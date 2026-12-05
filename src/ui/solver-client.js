// Talks to the solver: in a module worker (src/worker.js), or on the page if workers are unavailable.
// One channel runs one job at a time; starting a job cancels the channel's previous one.
import { app } from './state.js';
import { run } from '../solver/ops.js';

export class Channel {
  constructor() { this.w = null; this.cb = null; this.sync = false; this.id = 0; }
  start() {
    try {
      this.w = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = e => { if (e.data.id !== this.id) return; const cb = this.cb; this.cb = null; if (cb) cb(e.data); };
      this.w.onerror = ev => {
        if (ev && ev.preventDefault) ev.preventDefault();
        this.w = null; this.sync = true;
        const cb = this.cb; this.cb = null; if (cb) cb(this.runSync(this.last));
      };
    } catch (e) { this.w = null; this.sync = true; }
  }
  runSync(msg) {
    try { return run(msg.op, msg.puzzle, msg.values, Object.assign({}, msg.opts, { timeLimit: Math.min(4000, (msg.opts || {}).timeLimit || 4000) })); }
    catch (e) { return { error: String(e) }; }
  }
  // op: see solver/ops.js. values: the player's digits (null: the givens only)
  run(op, opts, values) {
    this.cancel();
    const msg = { id: ++this.id, op, puzzle: JSON.parse(JSON.stringify(app.P)), values: values || null, opts: opts || {} };
    this.last = msg;
    return new Promise(res => {
      if (!this.sync && !this.w) this.start();
      if (this.sync) { this.cb = res; setTimeout(() => { if (this.cb === res && this.id === msg.id) { this.cb = null; res(this.runSync(msg)); } }, 30); return; }
      this.cb = res;
      this.w.postMessage(msg);
    });
  }
  cancel() {
    if (this.cb) { const cb = this.cb; this.cb = null; cb({ cancelled: true }); if (this.w) { this.w.terminate(); this.w = null; } }
  }
}
// live true candidates; buttons (count, solve, path, hint, check); the fog's solution; the export's solution; the
// export's difficulty rating
export const tcCh = new Channel(), jobCh = new Channel(), fogCh = new Channel(), exCh = new Channel(), rateCh = new Channel();
// the digits the solver starts from: the player's while solving
export const solverValues = () => app.st.mode === 'solve' ? app.st.sol.values.slice() : null;
