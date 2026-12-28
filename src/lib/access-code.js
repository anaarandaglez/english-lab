// The shared access code is never sent or stored as typed: the browser sends its SHA-256,
// the server compares it with the stored hash (Before User Created hook).
export const normaliseCode = (code) => String(code ?? '').trim().toLowerCase();

export async function hashAccessCode(code) {
  const bytes = new TextEncoder().encode(normaliseCode(code));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
