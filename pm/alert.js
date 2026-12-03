// 處置股／注意股：讀 k/alert.json，給各頁共用
(function () {
  const md = d => d ? d.slice(5).replace('-', '/') : '';
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  let D = null, P = null, lastN = '';
  const A = {
    load() {
      return P || (P = fetch('k/alert.json?t=' + Math.floor(Date.now() / 6e5)).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
        D = d || { p: {}, n: {} };
        lastN = Object.values(D.n || {}).reduce((m, a) => a.at(-1) > m ? a.at(-1) : m, '');
        return D;
      }));
    },
    get data() { return D; },
    // 目前狀態：{ p: [起,迄,次,說明] 處置中或即將處置, n: 最近一個交易日被列注意 }
    status(code) {
      if (!D) return {};
      const t = today(), p = (D.p[code] || []).filter(x => x[1] >= t).sort((a, b) => a[0].localeCompare(b[0]))[0] || null;
      const nn = D.n[code] || [];
      return { p, soon: p && p[0] > t, n: !!lastN && nn.at(-1) === lastN, nCount: nn.filter(d => d >= lastN.slice(0, 8) + '01').length };
    },
    periods(code) { return D?.p[code] || []; },
    notices(code) { return D?.n[code] || []; },
    // 小標籤 HTML（沒有就回空字串）
    badge(code, attr = '') {
      const s = A.status(code), out = [];
      if (s.p) out.push(`<span class="alb alp" ${attr} data-al="${code}" title="${s.soon ? '即將處置' : '處置中'} ${md(s.p[0])}～${md(s.p[1])}｜${s.p[3]}">${s.p[2] === 2 ? '二次處置' : '處置'}${s.soon ? ' ' + md(s.p[0]) + '起' : ''}</span>`);
      if (s.n) out.push(`<span class="alb aln" ${attr} data-al="${code}" title="今日列為注意股">注意</span>`);
      return out.join('');
    },
    text(code) {
      const s = A.status(code), out = [];
      if (s.p) out.push(`⚠️ <b style="color:#c81e1e">${s.soon ? '即將' : ''}${s.p[2] === 2 ? '第二次處置' : '處置'}</b>：${md(s.p[0])}～${md(s.p[1])}，${s.p[3]}，需預收款券`);
      if (s.n) out.push(`<b style="color:#d9771a">注意股</b>：${md(lastN)} 被列為注意股${s.nCount > 1 ? `（本月第 ${s.nCount} 次）` : ''}，再連續異常可能被處置`);
      return out.join('<br>');
    },
    md,
  };
  window.ALERT = A;
  const css = document.createElement('style');
  css.textContent = '.alb{display:inline-block;font-size:12px;font-weight:700;color:#fff;border-radius:6px;padding:0 6px;margin-left:6px;vertical-align:2px;line-height:19px;white-space:nowrap;cursor:pointer}.alp{background:#c81e1e}.aln{background:#e8891c}';
  document.head.appendChild(css);
})();
