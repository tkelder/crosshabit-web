// Audit sectie 3a (prestaties): duur van PBKDF2-HMAC-SHA256 met 600.000 iteraties via Web Crypto in Node (geen telefoon).
const enc = new TextEncoder(); const salt = crypto.getRandomValues(new Uint8Array(16))
const key = await crypto.subtle.importKey('raw', enc.encode('correct horse battery'.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
for (const it of [600000]) { const t = performance.now(); await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, key, 256); console.log(`AUDIT PBKDF2 ${it} iteraties: ${(performance.now() - t).toFixed(0)} ms (Node ${process.version}, deze container)`) }
