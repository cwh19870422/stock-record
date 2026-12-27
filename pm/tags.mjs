// 個股標籤：股本（大／中／小型股）、有沒有股票期貨、有沒有權證 → k/tags.json
// { asOf, cap: { 代號: 股本(億) }, f: { 代號: [每口股數, ...] }, w: { 代號: [認購檔數, 認售檔數] }, ok: { cap, f, wL, wO } }
// ok.* = 該份資料最後成功更新的日期；null 代表從沒抓到過，畫面就不顯示「無」，避免把「沒資料」當成「沒有」
import fs from 'node:fs';

const UA = { 'User-Agent': 'Mozilla/5.0 (stock-record tags)' };
const OUT = 'k/tags.json', log = [];
const say = s => { console.log(s); log.push(s); };
const readJSON = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const num = x => { const v = parseFloat(String(x ?? '').replace(/[,\s]/g, '')); return Number.isFinite(v) ? v : null; };
const okCode = c => /^\d{4}$|^00\d{2,4}[A-Z]?$/.test(c);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pick = (o, ...keys) => { for (const w of keys) for (const k of Object.keys(o)) if (k.includes(w)) return o[k]; return null; };
async function get(url) {
  let err;
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
    catch (e) { err = e; await sleep(4000 * (k + 1)); }
  }
  throw err;
}
function csv(t) { // 簡單 CSV（支援雙引號）→ 物件陣列
  const rows = []; let row = [], v = '', q = false;
  t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(v); v = ''; }
    else if (c === '\n') { row.push(v.replace(/\r$/, '')); rows.push(row); row = []; v = ''; }
    else v += c;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  const H = (rows.shift() || []).map(x => x.trim());
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(H.map((h, i) => [h, r[i]])));
}
const parse = t => /^\s*\[/.test(t) ? JSON.parse(t) : csv(t);
function toDate(s) { // 民國或西元 → YYYY-MM-DD
  const m = String(s ?? '').trim().match(/^(\d{3,4})[\/\-.]?(\d{2})[\/\-.]?(\d{2})$/); if (!m) return null;
  return `${+m[1] < 1911 ? +m[1] + 1911 : m[1]}-${m[2]}-${m[3]}`;
}

const old = readJSON(OUT, { cap: {}, f: {}, w: {}, wL: {}, wO: {}, ok: {} });
const list = readJSON('k/list.json', []);
const byName = new Map(list.map(x => [x[1].replace(/\s/g, ''), x[0]]));
const out = { asOf: today, cap: { ...old.cap }, f: old.f || {}, wL: old.wL || {}, wO: old.wO || {}, ok: { cap: null, f: null, wL: null, wO: null, ...old.ok } };

// ---------- 1. 股本 ----------
{
  let good = 0;
  for (const [m, url] of [['上市', 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L'], ['上櫃', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O']]) {
    try {
      let n = 0;
      for (const x of parse(await get(url))) {
        const c = String(pick(x, '公司代號', 'SecuritiesCompanyCode') ?? '').trim(), v = num(pick(x, '實收資本額', 'Paidin.Capital', 'Paidin'));
        if (/^\d{4}$/.test(c) && !/^91/.test(c) && v > 0) { out.cap[c] = Math.round(v / 1e6) / 100; n++; }
      }
      say(`${m}股本：${n} 檔`); if (n > 500) good++;
    } catch (e) { say(`⚠️ ${m}股本：${e.message}`); }
  }
  if (good === 2) out.ok.cap = today;
}
// ---------- 2. 股票期貨（期交所：股票期貨／選擇權交易標的）----------
try {
  const h = await get('https://www.taifex.com.tw/cht/2/stockLists');
  const cell = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const trs = [...h.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(m => [...m[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(x => cell(x[1])));
  const H = trs.find(r => r.some(c => c.replace(/\s/g, '') === '證券代號')) || [];
  const ix = w => H.findIndex(c => c.replace(/\s/g, '').includes(w));
  const iC = ix('證券代號'), iF = ix('是否為股票期貨'), iS = ix('股數');
  say(`期貨欄位：${H.join('｜')}`);
  if (iC < 0 || iF < 0) throw new Error('找不到欄位');
  const F = {};
  trs.forEach(r => {
    const c = r[iC]; if (!okCode(c || '') || !/[●◎○]/.test(r[iF] || '')) return;
    const s = num(r[iS]); (F[c] ||= []); if (s && !F[c].includes(s)) F[c].push(s);
  });
  const n = Object.keys(F).length; say(`股票期貨標的：${n} 檔`);
  if (n < 100) throw new Error('檔數太少，保留舊資料');
  Object.values(F).forEach(a => a.sort((a, b) => b - a)); out.f = F; out.ok.f = today;
} catch (e) { say('⚠️ 股票期貨：' + e.message); }
// ---------- 3. 權證（上市、上櫃權證基本資料彙總表，只算還沒到期的）----------
for (const [key, m, urls] of [
  ['wL', '上市', ['https://openapi.twse.com.tw/v1/opendata/t187ap37_L', 'https://mopsfin.twse.com.tw/opendata/t187ap37_L.csv']],
  ['wO', '上櫃', ['https://mopsfin.twse.com.tw/opendata/t187ap37_O.csv', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap37_O']],
]) {
  for (const url of urls) {
    try {
      const A = parse(await get(url)); if (!A.length) throw new Error('沒有資料');
      say(`${m}權證 ${A.length} 筆｜${JSON.stringify(A[0]).slice(0, 700)}`);
      const W = {}, miss = new Set(); let exp = 0, hit = 0;
      A.forEach(x => {
        const e = toDate(pick(x, '最後交易日', 'LastTradingDate')); if (e && e < today) { exp++; return; }
        const u = String(pick(x, '標的證券', '標的代號', 'Underlying') ?? '').trim();
        const c = u.match(/^(\d{4}|00\d{2,4}[A-Z]?)(?!\d)/)?.[1] || byName.get(u.replace(/\s/g, ''));
        if (!c) { miss.add(u); return; }
        const put = /售|熊|Put/i.test(`${pick(x, '權證類型') ?? ''}${pick(x, '類別') ?? ''}`);
        (W[c] ||= [0, 0])[put ? 1 : 0]++; hit++;
      });
      const n = Object.keys(W).length;
      say(`${m}權證：標的 ${n} 檔、有效 ${hit}、已到期 ${exp}、對不到標的：${[...miss].slice(0, 12).join('、')}（${miss.size}）`);
      if (n < 30) throw new Error('標的太少，保留舊資料');
      out[key] = W; out.ok[key] = today; break;
    } catch (e) { say(`⚠️ ${m}權證 ${url}：${e.message}`); }
  }
}
out.w = {};
for (const W of [out.wL, out.wO]) for (const [c, a] of Object.entries(W)) { const t = (out.w[c] ||= [0, 0]); t[0] += a[0]; t[1] += a[1]; }
fs.writeFileSync(OUT, JSON.stringify(out));
const S = { 大: 0, 中: 0, 小: 0 }; Object.values(out.cap).forEach(v => S[v >= 100 ? '大' : v >= 20 ? '中' : '小']++);
say(`大型 ${S.大}、中型 ${S.中}、小型 ${S.小}｜有期貨 ${Object.keys(out.f).length}｜有權證 ${Object.keys(out.w).length}`);
say('抽查：' + ['2330', '2317', '3131', '6187', '1101', '0050'].map(c => `${c} ${out.cap[c]}億 期${out.f[c] || '無'} 權${out.w[c] || '無'}`).join('｜'));
fs.writeFileSync('k/tags_log.txt', log.join('\n') + '\n');
