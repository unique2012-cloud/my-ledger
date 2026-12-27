// 가계부 자물쇠. PC의 MY LEDGER와 같은 방식
{

// 자료 열쇠 하나를 무작위로 만들고, 그 열쇠를 비밀번호와 복구 번호로 각각 감싸 둔다
const C = globalThis.crypto, S = C.subtle, ROUND = 400000, enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (b) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, un = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)), rnd = (n) => C.getRandomValues(new Uint8Array(n));
const kek = async (t, salt, n) => S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: n }, await S.importKey('raw', enc.encode(t), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const wrap = async (t, raw) => { const salt = rnd(16), iv = rnd(12); return { n: ROUND, salt: b64(salt), iv: b64(iv), k: b64(await S.encrypt({ name: 'AES-GCM', iv }, await kek(t, salt, ROUND), raw)) }; };
const unwrap = async (t, w) => { try { return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: un(w.iv) }, await kek(t, un(w.salt), w.n), un(w.k))); } catch (e) { return null; } };
const key = (raw) => S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const clean = (t) => String(t || '').replace(/\D/g, ''), fresh = () => { let s = ''; while (s.length < 20) { const v = rnd(1)[0]; if (v < 250) s += v % 10; } return s; }, show = (s) => s.match(/.{4}/g).join('-');
async function make(pw) { const raw = rnd(32), code = fresh(); return { box: { raw, key: await key(raw), pw: await wrap(pw, raw), rc: await wrap(code, raw) }, code: show(code) }; }
async function again(box, pw) { const code = fresh(); box.pw = await wrap(pw, box.raw); box.rc = await wrap(code, box.raw); return show(code); }
async function open(v, pw, code) { const raw = code ? await unwrap(clean(code), v.rc) : await unwrap(pw, v.pw); return raw ? { raw, key: await key(raw), pw: v.pw, rc: v.rc } : null; }
async function seal(box, d) { const iv = rnd(12); return { v: 1, pw: box.pw, rc: box.rc, iv: b64(iv), data: b64(await S.encrypt({ name: 'AES-GCM', iv }, box.key, enc.encode(JSON.stringify(d)))) }; }
async function read(box, v) { return JSON.parse(dec.decode(await S.decrypt({ name: 'AES-GCM', iv: un(v.iv) }, box.key, un(v.data)))); }
window.LOCK = { key, make, again, open, seal, read };
}
