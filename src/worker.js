// Background solver: keeps the page responsive while searching.
import { run } from './solver/ops.js';

self.onmessage = e => {
  const { id, op, puzzle, values, opts } = e.data;
  try {
    self.postMessage(Object.assign({ id }, run(op, puzzle, values, opts)));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
