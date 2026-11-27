/* Background solver: keeps the page responsive while searching. */
importScripts('constraints.js');
self.onmessage = e => {
  const { id, op, puzzle, values, opts } = e.data;
  try {
    const res = SV.run(op, puzzle, values, opts);
    self.postMessage(Object.assign({ id }, res));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
