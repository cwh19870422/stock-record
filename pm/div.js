// ETF 股利：下次發放日、預計可領、累積已領（損益 → 持股中）
// 資料 data/etfdiv.json：{u:更新日, d:{代號:[[除息日, 發放日, 每單位金額或 null], …依除息日排序]}}
(function (root) {
  const DAY = 864e5;
  const add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
  const mid = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  // 除息日前一天收盤時的持有股數（除息日當天才買＝沒有；當天才賣＝還是有）
  function sharesAt(code, ex, buys, sells) {
    const sum = a => a.reduce((t, o) => t + (o.code === code && o.date.slice(0, 10) < ex ? +o.shares : 0), 0);
    return Math.max(0, sum(buys) - sum(sells));
  }
  const money = (sh, amt) => Math.floor(sh * amt + 1e-6); // 元以下捨去
  function calc(rows, code, buys, sells, today) {
    rows = (rows || []).filter(r => r[2] > 0 || r[0] >= add(today, -10));
    if (!rows.length) return null;
    const past = rows.filter(r => r[2] > 0), last = past[past.length - 1];
    const lags = past.filter(r => r[1]).slice(-4).map(r => gap(r[0], r[1])), lag = lags.length ? mid(lags) : 28;
    const now = sharesAt(code, '9999-12-31', buys, sells);
    const list = rows.map(([ex, pay, amt]) => {
      const sh = ex > today ? now : sharesAt(code, ex, buys, sells);
      const a = amt > 0 ? amt : (last ? last[2] : null);
      return { ex, pay: pay || add(ex, lag), payEst: !pay, amt: a, amtEst: !(amt > 0), sh, cash: a ? money(sh, a) : null };
    }).filter(x => x.sh > 0);
    const got = list.filter(x => x.pay <= today && !x.amtEst), wait = list.filter(x => x.pay > today || x.amtEst).sort((a, b) => a.pay < b.pay ? -1 : 1);
    // 配息頻率：看最近幾次除息間隔
    const exs = rows.map(r => r[0]), g = exs.slice(1).map((d, i) => gap(exs[i], d)).slice(-4);
    const m = g.length ? [1, 2, 3, 6, 12].reduce((a, b) => Math.abs(b * 30.4 - mid(g)) < Math.abs(a * 30.4 - mid(g)) ? b : a) : 0;
    let next = wait[0] || null;
    // 還沒公告下一次：依過去的間隔推估月份；太久沒配息就不猜
    if (!next && m && last && now > 0 && gap(exs[exs.length - 1], today) < m * 30.4 * 2) {
      let ex = exs[exs.length - 1];
      do ex = add(ex, Math.round(m * 30.4)); while (ex <= today);
      next = { ex, pay: add(ex, lag), guess: true, payEst: true, amt: last[2], amtEst: true, sh: now, cash: money(now, last[2]) };
    }
    return { next, wait, got, total: got.reduce((t, x) => t + x.cash, 0), freq: { 1: '月配', 2: '雙月配', 3: '季配', 6: '半年配', 12: '年配' }[m] || '' };
  }
  root.DIV = { calc, sharesAt };
})(typeof window !== 'undefined' ? window : globalThis);
