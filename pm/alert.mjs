// 處置股、注意股（上市＋上櫃）→ k/alert.json
// { asOf, p: { 代號: [[起, 迄, 第幾次, 撮合說明], ...] }, n: { 代號: [公告日, ...] } }   日期一律 YYYY-MM-DD
import fs from 'node:fs';

const UA = { 'User-Agent': 'Mozilla/5.0 (stock-record alert)' };
const DAYS = +(process.env.ALERT_DAYS || 420);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const say = s => { console.log(s); log.push(s); };
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const ymd = d => d.toISOString().slice(0, 10);
const now = new Date(Date.now() + 8 * 3600e3);
const clean = x => String(x ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// 民國或西元日期 → YYYY-MM-DD
function toDate(s) {
  s = clean(s);
  let m = s.match(/(\d{2,4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/);
  if (!m) { m = s.match(/^(\d{3,4})(\d{2})(\d{2})$/); if (!m) return null; }
  let y = +m[1]; if (y < 1911) y += 1911;
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}
function range(s) { // "115/12/04～115/12/17" → [起, 迄]
  const all = [...clean(s).matchAll(/(\d{2,4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/g)].map(m => toDate(m[0]));
  return all.length >= 2 ? [all[0], all[1]] : null;
}
async function getJSON(url) {
  const r = await fetch(url, { headers: UA });
  const t = await r.text();
  try { return JSON.parse(t); } catch { throw new Error(`非 JSON（HTTP ${r.status}）`); }
}
// 回傳 { fields, rows }：相容 TWSE（fields/data）、TPEx 新版（tables[]）、舊版（aaData）
function table(j) {
  if (j?.fields && j?.data) return { fields: j.fields.map(clean), rows: j.data };
  const t = (j?.tables || []).find(t => t.fields && t.data);
  if (t) return { fields: t.fields.map(clean), rows: t.data };
  if (j?.aaData) return { fields: [], rows: j.aaData };
  return { fields: [], rows: [] };
}
const idx = (F, ...ws) => F.findIndex(f => ws.every(w => f.includes(w)));
const said = {};
function show(tag, F, row) { if (said[tag]) return; said[tag] = 1; say(`${tag} 欄位：${F.join('｜')}`); if (row) say(`${tag} 範例：${row.map(clean).join('｜').slice(0, 300)}`); }

const P = new Map(), N = new Map();
const addP = (c, a) => { if (!P.has(c)) P.set(c, new Map()); P.get(c).set(a[0], a); };
const addN = (c, d) => { if (!N.has(c)) N.set(c, new Set()); N.get(c).add(d); };

function parsePunish(tag, j) {
  const { fields: F, rows } = table(j);
  show(tag, F, rows[0]);
  const ic = Math.max(idx(F, '代號'), idx(F, '代碼'));
  const ip = idx(F, '處置', '期間') >= 0 ? idx(F, '處置', '期間') : idx(F, '起迄');
  const ic2 = idx(F, '處置', '措施') >= 0 ? idx(F, '處置', '措施') : idx(F, '次');
  const ik = idx(F, '處置', '內容');
  let n = 0;
  rows.forEach(r => {
    const code = clean(r[ic >= 0 ? ic : 2]);
    if (!/^\d{4}$|^91\d{4}$|^00\d{2,4}[A-Z]?$/.test(code)) return;
    let rg = ip >= 0 ? range(r[ip]) : null;
    if (!rg) for (const x of r) { rg = range(x); if (rg) break; }
    if (!rg) return;
    const t = ic2 >= 0 ? clean(r[ic2]) : '';
    const lv = /二|2/.test(t) ? 2 : 1;
    const txt = ik >= 0 ? clean(r[ik]) : '';
    const m = txt.match(/(\d+)\s*分鐘/);
    addP(code, [rg[0], rg[1], lv, m ? `每 ${m[1]} 分鐘撮合` : lv === 2 ? '每 20 分鐘撮合' : '每 5 分鐘撮合']); n++;
  });
  return n;
}
function parseNotice(tag, j) {
  const { fields: F, rows } = table(j);
  show(tag, F, rows[0]);
  const ic = Math.max(idx(F, '代號'), idx(F, '代碼'));
  const id = idx(F, '日期') >= 0 ? idx(F, '日期') : idx(F, '公告');
  let n = 0;
  rows.forEach(r => {
    const code = clean(r[ic >= 0 ? ic : 1]);
    if (!/^\d{4}$|^91\d{4}$|^00\d{2,4}[A-Z]?$/.test(code)) return;
    const d = id >= 0 ? toDate(r[id]) : null;
    if (d) { addN(code, d); n++; }
  });
  return n;
}

// 依月份切段查詢
const segs = [];
for (let e = new Date(now); ; ) {
  const s = new Date(e); s.setUTCDate(s.getUTCDate() - 29);
  segs.push([ymd(s), ymd(e)]);
  e = new Date(s); e.setUTCDate(e.getUTCDate() - 1);
  if ((now - e) / 864e5 > DAYS) break;
}
const tw = d => d.replace(/-/g, ''), tp = d => d.replace(/-/g, '/');
const SRC = [
  ['上市處置', (a, b) => `https://www.twse.com.tw/rwd/zh/announcement/punish?startDate=${tw(a)}&endDate=${tw(b)}&response=json`, parsePunish, 3500],
  ['上市注意', (a, b) => `https://www.twse.com.tw/rwd/zh/announcement/notice?startDate=${tw(a)}&endDate=${tw(b)}&response=json`, parseNotice, 3500],
  ['上櫃處置', (a, b) => `https://www.tpex.org.tw/www/zh-tw/bulletin/disposal?startDate=${tp(a)}&endDate=${tp(b)}&response=json`, parsePunish, 1500],
  ['上櫃注意', (a, b) => `https://www.tpex.org.tw/www/zh-tw/bulletin/attention?startDate=${tp(a)}&endDate=${tp(b)}&response=json`, parseNotice, 1500],
];
for (const [tag, url, parse, gap] of SRC) {
  let tot = 0, fail = 0;
  for (const [a, b] of segs) {
    let ok = false;
    for (let k = 0; k < 3 && !ok; k++) {
      try { tot += parse(tag, await getJSON(url(a, b))); ok = true; }
      catch (e) { if (k === 2) say(`⚠️ ${tag} ${a}～${b}：${e.message}`); await sleep(5000 * (k + 1)); }
    }
    if (!ok && ++fail >= 4) { say(`⚠️ ${tag} 失敗太多，先停`); break; }
    await sleep(gap);
  }
  say(`${tag}：${tot} 筆`);
}

// 跟舊資料合併（來源偶爾失敗時不會把舊紀錄弄丟）
const old = readJSON('k/alert.json', { p: {}, n: {} });
Object.entries(old.p || {}).forEach(([c, a]) => a.forEach(x => { if (!P.get(c)?.has(x[0])) addP(c, x); }));
Object.entries(old.n || {}).forEach(([c, a]) => a.forEach(d => addN(c, d)));
const cut = ymd(new Date(now - DAYS * 864e5));
const out = { asOf: ymd(now), p: {}, n: {} };
P.forEach((m, c) => { const a = [...m.values()].filter(x => x[1] >= cut).sort((x, y) => x[0].localeCompare(y[0])); if (a.length) out.p[c] = a; });
N.forEach((s, c) => { const a = [...s].filter(d => d >= cut).sort(); if (a.length) out.n[c] = a; });
fs.writeFileSync('k/alert.json', JSON.stringify(out));
const today = out.asOf;
const act = Object.entries(out.p).filter(([, a]) => a.some(x => x[0] <= today && today <= x[1])).map(([c]) => c);
say(`寫入：處置 ${Object.keys(out.p).length} 檔（目前處置中 ${act.length}：${act.slice(0, 15).join(',')}）、注意 ${Object.keys(out.n).length} 檔`);
fs.writeFileSync('k/alert_log.txt', log.join('\n') + '\n');
