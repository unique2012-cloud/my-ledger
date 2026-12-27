'use strict';
// MY LEDGER 계산과 엑셀 읽기. 달은 'YYYY-MM' 글자, 금액은 원
(() => {
const D = typeof module !== 'undefined' ? require('./date') : window.D8;
const CARDS = ['현대', '삼성', '현금', '이체'], sum = (L) => L.reduce((a, b) => a + (b || 0), 0), pad = (n) => String(n).padStart(2, '0');
const idx = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1, ym = (i) => Math.floor(i / 12) + '-' + pad(i % 12 + 1);
const CATS = ['관리비', '통신', '보험·세금', '마트', '배달', '외식·간식', '술·담배', '차·교통', '쇼핑', '병원·약국', '구독·렌탈', '교육', '기타'];
const RULE = [['관리비', /관리비/], ['통신', /LGU|전화|통신|인터넷/i], ['보험·세금', /보험|재산세|주민세|자동차세|세금/], ['배달', /이츠|배민|배달|요기요/], ['구독·렌탈', /구독|SK매직|정수기|멤버|뮤직|GPT|애플TV|MS$|플레이|넷플/i], ['술·담배', /술|담배|담대/], ['차·교통', /주유|티머니|T머니|톨비|세차|고속도로|타이어|자동차|대리|코레일|와이퍼|주차/i], ['병원·약국', /병원|약국|내과|이빈후과|의료|정형외과|오렌즈|한림대|치과/], ['교육', /학원|교육/], ['마트', /마트|홈플러스|트레이더스|정육점|반찬|365/], ['쇼핑', /쿠팡|마켓|11번가|네이버|다이소|올리브|올영|아울렛|토스쇼핑|옥션/i], ['외식·간식', /커피|다방|등대|떡볶이|GS25|CU$|씨유|편의점|세븐일레븐|분식|치킨|파리바게|뚜레|배스킨|베스킨|던킨|빽|도미노|막창|삼겹|샤브|쿠우|스테이크/i]];
const catOf = (n, own) => (own && own[n]) || (RULE.find((r) => r[1].test(n)) || ['기타'])[0];
// 카드 소득공제가 안 되는 지출
const NOCARD = ['관리비', '통신', '보험·세금'];
const EMPTY = () => ({ v: 1, E: [], I: [], M: {}, G: [], mall: ['쿠팡', 'G마켓', '네이버', '11번가'], cat: {}, T: {} });
// 달마다 이어지는 값: 그 달에 적은 것이 없으면 가장 가까운 앞 달 것을 쓴다
function carry(S, m, k) { const r = S.M[m]; if (r && r[k]) return { v: r[k], from: m }; const L = Object.keys(S.M).filter((x) => x < m && S.M[x][k]).sort(); const f = L[L.length - 1]; return f ? { v: S.M[f][k], from: f } : { v: null, from: '' }; }
// 할부 회차표. 적힌 달은 확정, 남은 달은 마지막으로 확인된 수수료 비율로 예상한다
function plan(x) { const p = Math.floor(x.t / x.m), L = []; let b = x.t, r = x.fee ? 0.015 : 0; for (let i = 0; i < x.m; i++) { const q = i === x.m - 1 ? b : p, a = x.A[i], f = a ? a - q : Math.round(b * r); if (a) { if (f <= b * 0.003) r = 0; else if (i) r = Math.min(0.03, f / b); else r = r || 0.015; } L.push({ q, f, a: a || q + f, ok: !!a }); b -= q; } return L; }
const insAt = (x, m) => { const q = plan(x)[idx(m) - idx(x.s)]; return q ? q.a : 0; };
// 한 달 정리. ot: 잔업시간
function month(S, m, ot) {
  const E = S.E.filter((e) => e.d.slice(0, 7) === m), use = {}, ins = {}; CARDS.forEach((k) => { use[k] = sum(E.filter((e) => e.k === k).map((e) => e.a)); ins[k] = sum(S.I.filter((x) => x.k === k).map((x) => insAt(x, m))); });
  const bo = carry(S, m, 'bo').v || [], fx = carry(S, m, 'fx').v || [], pay = carry(S, m, 'pay').v || [0, 0, 0, 1.5], r = S.M[m] || {}, i4 = carry(S, m, 'ins').v || [0, 0, 0, 0], tax = r.tax || [0, 0];
  const h = r.ot != null ? r.ot : ot || 0, extra = Math.round(pay[2] * h * pay[3]), gross = pay[0] + pay[1] + extra + (r.bonus || 0), day = sum(CARDS.map((k) => use[k])), half = sum(CARDS.map((k) => ins[k])), boS = sum(bo.map((x) => x.v)), fxS = sum(fx.map((x) => x.v)), out = day + half + boS + fxS, net = gross - sum(i4) - sum(tax);
  return { E, use, ins, bo, fx, pay, i4, tax, h, extra, bonus: r.bonus || 0, gross, day, half, boS, fxS, out, net, left: net + (r.rest || 0) - out, rest: r.rest || 0 };
}
// 2026년 귀속 연말정산 예상(국세청 안내 기준, 참고용)
function settle(x) {
  const Y = x.pay, dep = x.kids, ded = Math.min(2e7, Y <= 5e6 ? Y * 0.7 : Y <= 15e6 ? 35e5 + (Y - 5e6) * 0.4 : Y <= 45e6 ? 75e5 + (Y - 15e6) * 0.15 : Y <= 1e8 ? 12e6 + (Y - 45e6) * 0.05 : 1475e4 + (Y - 1e8) * 0.02), th = Y * 0.25, over = Math.max(0, x.card - th), low = Y <= 7e7, card = Math.min(over * 0.15 + Math.max(0, x.check - Math.max(0, th - x.card)) * 0.3, (low ? 3e6 : 25e5) + Math.min(2, dep) * (low ? 5e5 : 25e4));
  const fam = (1 + (x.spouse ? 1 : 0) + dep) * 15e5, base = Math.max(0, Y - ded - fam - x.np - x.hp - card - x.etc), R = [[14e6, 0.06, 0], [5e7, 0.15, 126e4], [88e6, 0.24, 576e4], [15e7, 0.35, 1544e4], [3e8, 0.38, 1994e4], [Infinity, 0.4, 2594e4]].find((r) => base <= r[0]), t0 = base * R[1] - R[2];
  const lim = Y <= 33e6 ? 74e4 : Y <= 7e7 ? Math.max(66e4, 74e4 - (Y - 33e6) * 0.008) : Y <= 12e7 ? Math.max(5e5, 66e4 - (Y - 7e7) / 2) : Math.max(2e5, 5e5 - (Y - 12e7) / 2), c1 = Math.min(lim, t0 <= 13e5 ? t0 * 0.55 : 715e3 + (t0 - 13e5) * 0.3), n = Math.min(dep, x.kid9), c2 = n > 2 ? 55e4 + (n - 2) * 4e5 : [0, 25e4, 55e4][n];
  const c3 = Math.min(1e6, x.boh) * 0.12 + Math.max(0, x.med - Y * 0.03) * 0.15 + x.edu * 0.15 + Math.min(9e6, x.pen) * (Y <= 55e6 ? 0.15 : 0.12) + (Y <= 8e7 ? Math.min(1e7, x.rent) * (Y <= 55e6 ? 0.17 : 0.15) : 0) + Math.min(1e7, x.don) * 0.15, tax = Math.max(0, Math.round(t0 - c1 - c2 - c3));
  return { ded, fam, card, base, rate: R[1], t0, c1, c2, c3, tax, back: Math.round((x.paid - tax) * 1.1) };
}
// 자주 사는 것의 기록 요약
function goods(H) { const L = H.slice().sort((a, b) => a.d.localeCompare(b.d)), P = L.map((x) => x.p), n = L.length, z = L[n - 1]; return { L, lo: n ? Math.min(...P) : 0, hi: n ? Math.max(...P) : 0, av: n ? Math.round(sum(P) / n) : 0, last: z || null, next: n > 1 ? D.add(z.d, Math.max(1, Math.round(D.diff(z.d, L[0].d) / (n - 1)))) : '' }; }

// 대표님 가계부 엑셀 읽기. sheets: [{name, rows, f(r,c): 수식}]
const col = (t) => t.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
function parse(sheets, uid) {
  const S = EMPTY(), ys = sheets.map((s) => /^(20\d{2})$/.exec(String(s.name).trim())).find(Boolean), base = ys ? Number(ys[1]) : 0, T = (v) => String(v == null ? '' : v).trim(), note = [], W = [], chk = {}; if (!base) return null;
  sheets.forEach((s) => { const m = /^(\d{1,2})월$/.exec(T(s.name)); if (!m) return; const n = Number(m[1]), R = s.rows, at = (r, c) => (R[r] || [])[c]; let first = ''; for (let r = 2; r < 8; r++) if (T(at(r, 0)) === '1일') { first = T(at(r - 1, 0)); break; } if (!first) return; const w = (y) => D.W[D.dow(y + '-' + pad(n) + '-01')] + '요일'; W.push({ s, R, at, n, y: w(base) !== first && w(base - 1) === first ? base - 1 : base }); });
  if (!W.length) return null; W.forEach((w) => { w.m = w.y + '-' + pad(w.n); }); W.sort((a, b) => a.m.localeCompare(b.m)); const seen = new Map();
  W.forEach(({ s, R, at, m }) => {
    // 날짜마다 두 줄: 품목 줄과 금액 줄
    for (let r = 3; r < R.length - 1; r++) { const q = /^(\d{1,2})일$/.exec(T(at(r + 1, 0))); if (!q) continue; const d = m + '-' + pad(q[1]); if (!D.valid(d)) continue; const L = []; for (let c = 1; c <= 8; c++) { const t = T(at(r, c)), a = at(r + 1, c); if (!t && a == null) continue; if (!t || typeof a !== 'number') { if (t || a) note.push(D.md(d) + ' ' + (t || '이름 없음') + ' 금액을 읽지 못했습니다.'); continue; } const k = /^([현삼])\)\s*/.exec(t); L.push({ id: uid(), d, k: k ? (k[1] === '현' ? '현대' : '삼성') : '현금', n: t.replace(/^[현삼]\)\s*/, ''), a: Math.round(a), m: '' }); } const memo = T(at(r, 10)); if (memo && L.length) (L.find((e) => /쿠팡|마켓/.test(e.n) && !/구독|이츠|멤버/.test(e.n)) || L[0]).m = memo; S.E.push(...L); }
    // 이름표 바로 아래 칸의 숫자
    const under = (t, r0, r1) => { for (let r = r0; r < r1; r++) for (let c = 12; c < 30; c++) if (T(at(r, c)) === t && typeof at(r + 1, c) === 'number') return at(r + 1, c); return null; }, M = (S.M[m] = {}), G = (L) => L.map((t) => Math.round(under(t, 2, 12) || 0));
    M.pay = [Math.round(under('기본급', 2, 12) || 0), Math.round(under('직무수당', 2, 12) || 0), Math.round((under('시급', 2, 6) || 0) * 1000) / 1000, 1.5]; M.ins = G(['국민연금', '건강보험', '장기요양보험', '고용보험']); M.tax = G(['근로소득세', '지방소득세']); const bn = under('성과금', 2, 6); if (bn) M.bonus = Math.round(bn);
    const rest = under('계좌 잔여', 10, 20); if (rest) M.rest = Math.round(rest); for (let r = 10; r < 20; r++) { const c = (R[r] || []).findIndex((x) => T(x) === '계좌출금합계'); if (c < 0) continue; M.bo = []; M.fx = []; for (let k = c - 1; k > 11 && T(at(r, k)); k--) if (typeof at(r + 1, k) === 'number') (/교보|해상|생명|화재|손보|보험/.test(T(at(r, k))) ? M.bo : M.fx).unshift({ id: uid(), n: T(at(r, k)), v: Math.round(at(r + 1, k)) }); }
    let gross = null; for (let c = 12; c < 20; c++) if (/월급여$/.test(T(at(2, c)))) gross = at(3, c); const hrs = under('잔업', 2, 4); chk[m] = { gross, hrs };
    // 할부: 그 달 할부 합계 수식이 가리키는 칸으로 몇 회차인지 안다
    const refs = new Set(); for (let r = 18; r < 40; r++) for (let c = 13; c < 24; c++) { const f = s.f ? s.f(r, c) : ''; if (f && !/SUM|IF|LOOKUP/.test(f)) (f.match(/[A-Z]{1,2}\d+/g) || []).forEach((x) => { const z = /([A-Z]+)(\d+)/.exec(x), rr = Number(z[2]) - 1, cc = col(z[1]); if (rr > 22 && typeof at(rr, cc) === 'number') refs.add(rr + '|' + cc); }); }
    refs.forEach((k) => { const [r, c] = k.split('|').map(Number); let h = r; while (h > 20 && typeof at(h, c) === 'number') h--; const n = T(at(h, c)); if (!n || /합계|금액/.test(n)) return; const no = r - h - 1; if (no < 1) return; let q = h; const card = () => { for (q = h; q > 18; q--) for (let z = 12; z < 24; z++) { if (T(at(q, z)) === '현대카드') return '현대'; if (T(at(q, z)) === '삼성카드') return '삼성'; } return '현대'; }; const t = at(h + 1, c), A = []; for (let i = h + 2; typeof at(i, c) === 'number' && i <= r; i++) A.push(at(i, c)); const st = ym(idx(m) - no + 1), kk = card(), key = kk + '|' + t + '|' + st, old = seen.get(key); if (old && old.end !== m) { old.n = n; if (A.length > old.A.length) old.A = A; old.end = m; } else { const o = { id: uid(), k: kk, n, t, s: st, A, end: m }; seen.set(key, o); S.I.push(o); } });
  });
  const lastM = W[W.length - 1].m;
  S.I.forEach((x) => {
    const p = x.A[x.A.length - 1], nm = Number((/(\d+)(?:개월)?$/.exec(x.n) || [])[1] || 0), ok = nm > 1 && nm <= 36 && x.t / nm <= p * 1.02 && x.t / nm >= p * 0.85, z = x.t / Math.min(...x.A); let m = ok ? nm : Math.abs(z - Math.round(z)) < 0.05 ? Math.round(z) : Math.ceil(z); if (x.end < lastM) m = x.A.length; m = Math.max(m, x.A.length, 1); x.m = m; x.fee = x.A[0] > x.t / m * 1.006; if (!ok && x.end === lastM && Math.abs(z - m) > 0.006) x.chk = 1; x.n = ok ? x.n.replace(/\s*(\d+)(개월)?$/, '') || x.n : x.n; delete x.end;
  });
  // 오른쪽 끝에 적어 둔 구매 가격
  for (let i = W.length - 1; i >= 0; i--) { const R = W[i].R, r = R.findIndex((q, k) => k < 14 && q && q.slice(30).some((v) => T(v) === '날짜')); if (r < 0) continue; const c0 = R[r].findIndex((v, k) => k >= 30 && T(v) === '날짜'), H = []; for (let c = c0 + 1; c < R[r].length; c++) { const d = D.read(R[r][c]), p = (R[r + 1] || [])[c]; if (d && typeof p === 'number') H.push({ d, s: '', p }); } H.forEach((h, k) => { const a = H[k - 1], b = H[k + 1], y = (Number(h.d.slice(0, 4)) + 1) + h.d.slice(4); if (a && h.d < a.d && y > a.d && (!b || y <= b.d)) { note.push('가격 기록 ' + h.d + '은 순서상 ' + y + '로 고쳐 넣었습니다.'); h.d = y; } }); if (H.length) { S.G.push({ id: uid(), n: '칸타타 500ml 24개', H }); break; } }
  // 바뀌지 않은 달은 앞 달 것을 이어 쓰게 비운다
  const last = {}; W.forEach(({ m }) => ['pay', 'ins', 'bo', 'fx'].forEach((k) => { const v = S.M[m][k]; if (!v) return; const j = JSON.stringify(k === 'bo' || k === 'fx' ? v.map((x) => [x.n, x.v]) : v); if (j === last[k]) delete S.M[m][k]; else last[k] = j; }));
  return { S, months: W.map((w) => w.m), chk, note };
}
// 폰에서 적은 일을 하나씩 얹는다. 이미 얹은 번호는 P에 적어 두고 다시 얹지 않는다
const okE = (e) => !!e && typeof e.id === 'string' && e.id.length > 0 && e.id.length < 40 && D.valid(String(e.d)) && CARDS.includes(e.k) && typeof e.n === 'string' && e.n.trim() !== '' && e.n.length <= 100 && Number.isInteger(e.a) && e.a > 0 && e.a < 1e11 && typeof e.m === 'string' && e.m.length <= 200;
const join = (S, ops) => {
  const did = new Set(S.P || []), P = []; let E = S.E, n = 0;
  (Array.isArray(ops) ? ops : []).slice().sort((a, b) => a.t - b.t).forEach((o) => {
    if (!o || typeof o.u !== 'string' || did.has(o.u)) return;
    if (o.op === 'del') E = E.filter((x) => x.id !== o.id);
    else if (o.op === 'put' && okE(o.e)) { const e = { id: o.e.id, d: o.e.d, k: o.e.k, n: o.e.n, a: o.e.a, m: o.e.m }; E = E.some((x) => x.id === e.id) ? E.map((x) => x.id === e.id ? e : x) : E.concat(e); }
    else return;
    did.add(o.u); P.push(o.u); n++;
  });
  return { S: n ? { ...S, E, P: (S.P || []).concat(P).slice(-5000) } : S, n };
};
const api = { join, CARDS, CATS, NOCARD, EMPTY, sum, idx, ym, catOf, carry, plan, insAt, month, settle, goods, parse };
if (typeof module !== 'undefined') module.exports = api; else window.LDC = api;
})();
