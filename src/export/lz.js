// LZ compression to base64, compatible with lz-string's compressToBase64 (what SudokuPad links use).
const KEY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function lzBase64(input) {
  const dict = new Map(), fresh = new Set(), out = [];
  let w = '', enlargeIn = 2, dictSize = 3, numBits = 2, val = 0, pos = 0;
  const write = (value, bits) => {
    for (let i = 0; i < bits; i++) {
      val = (val << 1) | (value & 1); value >>= 1;
      if (pos === 5) { out.push(KEY[val]); val = 0; pos = 0; } else pos++;
    }
  };
  const grow = () => { if (--enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; } };
  const emit = () => {
    if (fresh.has(w)) {
      const code = w.charCodeAt(0);
      if (code < 256) { write(0, numBits); write(code, 8); } else { write(1, numBits); write(code, 16); }
      grow(); fresh.delete(w);
    } else write(dict.get(w), numBits);
    grow();
  };
  for (let i = 0; i < input.length; i++) {
    const c = input.charAt(i);
    if (!dict.has(c)) { dict.set(c, dictSize++); fresh.add(c); }
    const wc = w + c;
    if (dict.has(wc)) w = wc;
    else { emit(); dict.set(wc, dictSize++); w = c; }
  }
  if (w !== '') emit();
  write(2, numBits);
  for (;;) { val <<= 1; if (pos === 5) { out.push(KEY[val]); break; } pos++; }
  const s = out.join('');
  return s + '==='.slice(0, (4 - s.length % 4) % 4);
}
