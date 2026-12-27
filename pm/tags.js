// 個股標籤：大／中／小型股（依股本）、期貨、權證。讀 k/tags.json，K線頁和自選列表共用
(function () {
  let D = null, P = null;
  const etf = c => /^00/.test(c), n0 = v => Math.round(v).toLocaleString('zh-TW');
  const T = {
    load() {
      return P || (P = fetch('k/tags.json?t=' + Math.floor(Date.now() / 6e5)).then(r => r.ok ? r.json() : null).catch(() => null).then(d => D = d));
    },
    // 大型 100 億以上、中型 20～100 億、小型 20 億以下
    size(code) { const v = D?.cap?.[code]; return v == null ? null : v >= 100 ? '大型股' : v >= 20 ? '中型股' : '小型股'; },
    // full＝K線頁（多顯示股本億數、權證檔數）
    html(code, full = false) {
      if (!D || !/^\d{4}$|^00\d{2,4}[A-Z]?$/.test(code || '')) return '';
      const out = [], tag = (c, t) => out.push(`<span class="tgb ${c}">${t}</span>`), z = T.size(code), cap = D.cap[code];
      if (etf(code)) tag('sz', 'ETF');
      else if (z) tag('sz', z + (full ? `<small>股本 ${cap >= 10 ? n0(cap) : cap.toFixed(1)} 億</small>` : ''));
      if (D.ok?.f) D.f[code] ? tag('ft', '✓ 期貨') : tag('no', '無期貨');
      const w = D.w[code];
      if (w) tag('wr', '✓ 權證' + (full ? `<small>認購 ${n0(w[0])}・認售 ${n0(w[1])}</small>` : ''));
      else if (D.ok?.wL && D.ok?.wO) tag('no', '無權證');
      return `<div class="tgs">${out.join('')}</div>`;
    },
  };
  window.TAGS = T;
  const css = document.createElement('style');
  css.textContent = '.tgs{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 2px}.tgs:empty{display:none}.tgb{font-size:12px;font-weight:700;line-height:20px;border-radius:6px;padding:0 7px;border:1px solid transparent;white-space:nowrap}.tgb small{font-size:11px;font-weight:500;margin-left:5px}.tgb.sz{background:#6b4a2b;color:#fff}.tgb.ft{background:#1f6f94;color:#fff}.tgb.wr{background:#f3d58a;color:#4a3410;border-color:#c9a24a}.tgb.no{color:#8a7862;border:1px dashed #c9b99c;font-weight:500}';
  document.head.appendChild(css);
})();
