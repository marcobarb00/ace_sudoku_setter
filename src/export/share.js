// Share links: the puzzle JSON, deflated, base64url, in the URL hash ('z' + data; 'j' + plain JSON without
// CompressionStream).
const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

export async function encodePuzzle(p) {
  const json = JSON.stringify(p);
  if (globalThis.CompressionStream) {
    try {
      const cs = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return 'z' + b64u(new Uint8Array(await new Response(cs).arrayBuffer()));
    } catch (e) { /* fall through */ }
  }
  return 'j' + b64u(new TextEncoder().encode(json));
}
export async function decodePuzzle(s) {
  const bytes = unb64u(s.slice(1));
  if (s[0] === 'z') {
    const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(ds).text());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
