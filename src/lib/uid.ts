/** crypto.randomUUID needs HTTPS; fall back so testing over a LAN address works. */
export const uid = (): string =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
