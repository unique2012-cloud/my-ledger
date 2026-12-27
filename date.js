'use strict';
// 날짜 문자열은 모두 'YYYY-MM-DD'
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((Date.UTC(...ymd(a)) - Date.UTC(...ymd(b))) / 864e5);
const ymd = (s) => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };
const dow = (s) => parse(s).getDay();
const lastDay = (y, m) => new Date(y, m, 0).getDate();
const valid = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(parse(s)) === s;
const W = ['일', '월', '화', '수', '목', '금', '토'];
const md = (s) => s.slice(5, 7) + '.' + s.slice(8);
const kor = (s) => Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8)) + '일';
// 여러 표기(2026.12.21, 12/21, 12월 21일)를 읽는다. 연도가 없으면 기준일에 가장 가까운 해
function read(v, base) {
  if (v instanceof Date && !isNaN(v)) { const d = new Date(v.getTime() + 12 * 36e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.floor(v) * 864e5 + Date.UTC(1899, 11, 30)).toISOString().slice(0, 10);
  const s = String(v == null ? '' : v).trim(); let m = s.match(/(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/); let r = '';
  if (m) r = m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  else if ((m = s.match(/^(20\d{2})(\d{2})(\d{2})$/))) r = m[1] + '-' + m[2] + '-' + m[3];
  else if ((m = s.match(/(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/)) && base) {
    const y = Number(base.slice(0, 4)); r = [y - 1, y, y + 1].map((k) => k + '-' + pad(m[1]) + '-' + pad(m[2])).filter(valid).sort((a, b) => Math.abs(diff(a, base)) - Math.abs(diff(b, base)))[0] || '';
  }
  return valid(r) ? r : '';
}
let lunarFmt;
function lunar(s) {
  lunarFmt = lunarFmt || new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  const p = {}; lunarFmt.formatToParts(new Date(Date.UTC(...ymd(s), 3))).forEach((x) => { p[x.type] = x.value; });
  return p.month + '/' + p.day;
}
const cache = {};
function holidays(y) {
  if (cache[y]) return cache[y];
  const H = {}, put = (d, n) => { H[d] = H[d] ? H[d] + ', ' + n : n; }, sub = [];
  const fix = [['01-01', '신정', 0], ['03-01', '삼일절', 1], ['05-05', '어린이날', 1], ['06-06', '현충일', 0], ['08-15', '광복절', 1], ['10-03', '개천절', 1], ['10-09', '한글날', 1], ['12-25', '성탄절', 1]];
  if (y >= 2026) fix.push(['05-01', '노동절', y >= 2027 ? 1 : 0], ['07-17', '제헌절', y >= 2027 ? 1 : 0]);
  fix.forEach(([d, n, s]) => { put(y + '-' + d, n); if (s) sub.push([[y + '-' + d], n, false]); });
  for (let d = y + '-01-15'; d < y + '-10-15'; d = add(d, 1)) {
    const l = lunar(d);
    if (l === '1/1' && d < y + '-03-01') { const a = [add(d, -1), d, add(d, 1)]; put(a[0], '설날 연휴'); put(a[1], '설날'); put(a[2], '설날 연휴'); sub.push([a, '설날', true]); }
    if (l === '4/8' && d < y + '-06-15') { if (!sub.some((x) => x[1] === '부처님오신날')) { put(d, '부처님오신날'); sub.push([[d], '부처님오신날', false]); } }
    if (l === '8/15' && d > y + '-09-01') { const a = [add(d, -1), d, add(d, 1)]; put(a[0], '추석 연휴'); put(a[1], '추석'); put(a[2], '추석 연휴'); sub.push([a, '추석', true]); }
  }
  // 대체공휴일: 설날과 추석은 일요일, 나머지는 토·일요일과 겹칠 때. 다른 공휴일과 겹쳐도 대체
  sub.sort((a, b) => a[0][0] < b[0][0] ? -1 : 1);
  const made = new Set();
  sub.forEach(([ds, n, sunOnly]) => {
    const key = ds.find((d) => { const w = dow(d); return w === 0 || (!sunOnly && w === 6) || H[d].includes(', '); }); if (!key) return;
    const over = H[key].includes(', ') && dow(key) !== 0 && !(dow(key) === 6 && !sunOnly); if (over && made.has(key)) return; made.add(key);
    let d = add(ds[ds.length - 1], 1); while (H[d] || dow(d) === 0 || dow(d) === 6) d = add(d, 1); H[d] = n + ' 대체공휴일';
  });
  return (cache[y] = H);
}
const holiday = (s) => holidays(Number(s.slice(0, 4)))[s] || '';
// 일정이 해당 날짜에 있는지
function occurs(e, day) {
  if (day < e.date || (e.skip && e.skip[day]) || (e.until && day > e.until)) return false;
  if (e.rep === 'day') return true;
  if (e.rep === 'week') return (e.days || []).includes(dow(day));
  if (e.rep === 'month') { const [y, m, d] = day.split('-').map(Number), last = lastDay(y, m); return d === (e.md === 'last' ? last : Math.min(Number(e.md), last)); }
  return e.date === day;
}
const api = { pad, iso, parse, add, diff, dow, lastDay, valid, W, md, kor, read, holidays, holiday, occurs };
if (typeof module !== 'undefined') module.exports = api; else window.D8 = api;
