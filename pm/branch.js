// 關鍵分點：資料只存在登入帳號（Firestore users/{uid}/wl/branch），不放公開檔案。
// 名稱顯示在 K線頁「週K」右邊；沒登入或沒資料就不顯示
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let doc = null, D = {}, cur = '', names = null;
  const draw = () => {
    $('#branch').innerHTML = (D[cur] || []).map(([n]) => `<span class="kbn">${esc(n).replace('-', '-<wbr>')}</span>`).join('');
  };
  // 每行：股票代號 股票名稱 分點名稱 券商代號（空白、Tab 或逗號分隔）
  function parse(txt) {
    const out = {}, bad = [];
    txt.split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach(line => {
      const f = line.split(/[\s,，]+/), [c, n, b, k] = f;
      if (f.length !== 4 || !/^\d{4,6}[A-Z]?$/.test(c) || !/^[0-9A-Za-z]{4}$/.test(k)) return bad.push([line, '格式不對']);
      if (names && !names[c]) return bad.push([line, '查無此代號']);
      if (names && names[c] !== n) return bad.push([line, `代號 ${c} 應為${names[c]}`]);
      const L = out[c] = out[c] || [];
      if (!L.some(x => x[1] === k)) L.push([b, k]);
    });
    return { out, bad };
  }
  function open() {
    WL.modal(`<h3>匯入關鍵分點</h3>
      <div class="mut" style="font-size:13px">目前 ${Object.keys(D).length} 檔，只存在你的登入帳號。一行一筆：股票代號、股票名稱、分點、券商代號</div>
      <div class="row"><button id="brF">📄 選擇檔案（.txt）</button><input type="file" id="brI" accept=".txt,text/plain" hidden></div>
      <textarea id="brT" rows="8" placeholder="或把整理好的內容貼在這裡"></textarea>
      <label><input type="checkbox" id="brR">先清空舊資料（換新版名單時勾選）</label>
      <div id="brM"></div>
      <div class="foot"><button id="brC">取消</button><button class="pri" id="brO" disabled>匯入</button></div>`, (m, close) => {
      const q = s => m.querySelector(s); let P = { out: {}, bad: [] };
      q('#brT').oninput = () => {
        P = parse(q('#brT').value); const n = Object.keys(P.out).length;
        q('#brO').disabled = !n; q('#brO').textContent = n ? `匯入 ${n} 檔` : '匯入';
        q('#brM').innerHTML = P.bad.length ? `<b>⚠ ${P.bad.length} 行有問題，不會匯入：</b>` + P.bad.slice(0, 20).map(([l, w]) => `<div>${esc(l)}<small>${esc(w)}</small></div>`).join('') : '';
      };
      q('#brF').onclick = () => q('#brI').click();
      q('#brI').onchange = async () => { const f = q('#brI').files[0]; if (f) { q('#brT').value = await f.text(); q('#brT').oninput(); } };
      q('#brC').onclick = close;
      q('#brO').onclick = async () => {
        const next = q('#brR').checked ? P.out : { ...D, ...P.out };
        q('#brO').disabled = true; q('#brO').textContent = '儲存中…';
        try { await doc.set({ json: JSON.stringify(next), updated: Date.now() }); D = next; draw(); close(); }
        catch (e) { q('#brM').textContent = '儲存失敗，請確認網路後再試一次'; q('#brO').disabled = false; q('#brO').textContent = '再試一次'; }
      };
    });
  }
  (async () => {
    const a = await WL.account(); if (!a) return;
    doc = a.col.doc('branch');
    try { const s = await doc.get(); D = s.exists ? JSON.parse(s.data().json || '{}') : {}; } catch { return; }
    draw();
    const b = $('#brImp'); b.hidden = false;
    b.onclick = async () => {
      if (!names) try { const j = await fetch('k/list.json').then(r => r.json()); names = Object.fromEntries(j); } catch {}
      open();
    };
  })();
  window.BRANCH = { show(code) { cur = code; draw(); } };
  const css = document.createElement('style');
  css.textContent = '#branch{display:flex;flex-wrap:wrap;gap:2px 8px;min-width:0}#branch:empty{display:none}.kbn{font-size:14px;font-weight:700;line-height:1.25;color:#1f6f94;word-break:keep-all}.per:has(.kbn){gap:10px}.per:has(.kbn)>button{flex:none;white-space:nowrap}.per:has(.kbn) .act{flex:none}'
    + '#brImp{margin-top:8px;background:#fdf9f1;border:1px solid #c9b48a;border-radius:10px;padding:9px 14px;font-size:14px;font-weight:600;color:#6b4a2b;cursor:pointer}#brT{width:100%;margin-top:8px;background:#fff;color:#2b2118;border:1px solid #d9c8aa;border-radius:8px;padding:8px;font-size:16px;line-height:1.5;font-family:inherit}#brM{font-size:13px;margin-top:8px}#brM div{border-bottom:1px solid #ece1cd;padding:4px 0}#brM small{color:#c81e1e;margin-left:8px}';
  document.head.appendChild(css);
})();
