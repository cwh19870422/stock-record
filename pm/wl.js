// 自選股：資料存在 Cloudflare（以同步碼區分），手機電腦共用；本機也留一份備份
// 結構：{ updated, cats: [{ id, name, groups: [{ id, name, codes: [] }] }] }
window.WL = (() => {
  const API = 'https://tw-rt.cwh19870422.workers.dev/wl/';
  const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'[b % 56]).join('');
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  // 同步碼：網址帶 ?sync= 就採用（用來把另一台裝置連上同一份清單）
  const fromUrl = new URLSearchParams(location.search).get('sync');
  if (fromUrl && /^[A-Za-z0-9_-]{24,64}$/.test(fromUrl)) { ls.set('wl-id', fromUrl); history.replaceState(null, '', location.pathname + location.search.replace(/[?&]sync=[^&]+/, '').replace(/^&/, '?')); }
  let id = ls.get('wl-id'); if (!id) { id = rid(32); ls.set('wl-id', id); }
  const fresh = () => ({ updated: 0, cats: [{ id: rid(8), name: '預設', groups: [{ id: rid(8), name: '我的', codes: [] }] }] });
  let data = (() => { try { return JSON.parse(ls.get('wl-data')) || fresh(); } catch { return fresh(); } })();
  const subs = [];
  let status = '同步中…';
  const emit = () => subs.forEach(f => f(data, status));
  // ---- 跟著登入帳號同步（Firebase：users/{uid}/wl/main）；沒登入時才用舊的同步碼 ----
  let fbDoc = null, fbUid = null, fbReady = null, unsub = null;
  const addScript = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = no; document.head.appendChild(e); });
  function initFB() {
    if (fbReady) return fbReady;
    fbReady = (async () => {
      try {
        const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
        if (!window.firebase) await addScript(V + 'firebase-app-compat.js');
        if (!firebase.auth) await addScript(V + 'firebase-auth-compat.js');
        if (!firebase.firestore) await addScript(V + 'firebase-firestore-compat.js');
        const cfg = await fetch('config.json', { cache: 'no-store' }).then(r => r.json());
        if (!cfg.firebase?.apiKey) return null;
        const app = firebase.apps.find(a => a.name === 'wl') || firebase.initializeApp(cfg.firebase, 'wl');
        const auth = app.auth();
        const user = await new Promise(res => { const u = auth.onAuthStateChanged(x => { u(); res(x); }); setTimeout(() => res(auth.currentUser), 6000); });
        if (!user) return null;
        fbUid = user.uid; fbDoc = app.firestore().doc(`users/${user.uid}/wl/main`);
        return fbDoc;
      } catch { return null; }
    })();
    return fbReady;
  }
  // App 的登入狀態記在預設的 Firebase app（[DEFAULT]）底下，要用同一個名稱才讀得到
  async function account() {
    await initFB();
    if (!window.firebase?.firestore) return null;
    const cfg = await fetch('config.json', { cache: 'no-store' }).then(r => r.json());
    const app = firebase.apps.find(a => a.name === '[DEFAULT]') || firebase.initializeApp(cfg.firebase), auth = app.auth();
    const user = await new Promise(res => { const u = auth.onAuthStateChanged(x => { u(); res(x); }); setTimeout(() => res(auth.currentUser), 8000); });
    return user && { uid: user.uid, col: app.firestore().collection(`users/${user.uid}/wl`) };
  }
  const codesOf = d => (d?.cats || []).reduce((n, c) => n + c.groups.reduce((m, g) => m + g.codes.length, 0), 0);
  // 合併：同名大分類／分類合在一起，股票聯集
  function merge(a, b) {
    const out = JSON.parse(JSON.stringify(a));
    (b?.cats || []).forEach(cb => {
      let ca = out.cats.find(x => x.name === cb.name);
      if (!ca) { out.cats.push(JSON.parse(JSON.stringify(cb))); return; }
      cb.groups.forEach(gb => {
        const ga = ca.groups.find(x => x.name === gb.name);
        if (!ga) ca.groups.push(JSON.parse(JSON.stringify(gb)));
        else gb.codes.forEach(c => { if (!ga.codes.includes(c)) ga.codes.push(c); });
      });
    });
    out.updated = Math.max(a.updated || 0, b?.updated || 0, 1);
    return out;
  }
  async function workerGet() { try { const r = await fetch(API + id, { cache: 'no-store' }); const d = await r.json(); return d?.cats?.length ? d : null; } catch { return null; } }
  async function load() {
    const doc = await initFB();
    if (doc) {
      try {
        const snap = await doc.get(), remote = snap.exists ? JSON.parse(snap.data().json || 'null') : null;
        const linked = ls.get('wl-fb') === fbUid;
        if (!remote) {
          // 雲端還沒有：把這台（含舊同步碼上的）清單搬上去
          const w = await workerGet();
          if (w && (w.updated || 0) > (data.updated || 0)) data = w;
          if (codesOf(data) || data.updated) { data.updated = data.updated || Date.now(); await fbPut(); }
        } else if (!linked) {
          data = codesOf(data) ? merge(remote, data) : remote;
          if (codesOf(data) !== codesOf(remote)) await fbPut();
        } else if ((remote.updated || 0) >= (data.updated || 0)) data = remote;
        else await fbPut();
        ls.set('wl-fb', fbUid); ls.set('wl-data', JSON.stringify(data)); status = '已同步（帳號）';
        if (!unsub) unsub = doc.onSnapshot(sn => {
          if (!sn.exists || sn.metadata.hasPendingWrites) return;
          const r = JSON.parse(sn.data().json || 'null');
          if (r && (r.updated || 0) > (data.updated || 0)) { data = r; ls.set('wl-data', JSON.stringify(data)); status = '已同步（帳號）'; emit(); }
        });
      } catch (e) { status = '同步失敗（暫存在本機）'; }
      emit(); return data;
    }
    try {
      const r = await fetch(API + id, { cache: 'no-store' }), remote = await r.json();
      if (remote?.cats?.length && (remote.updated || 0) >= (data.updated || 0)) data = remote;
      else if (data.updated) await push();
      ls.set('wl-data', JSON.stringify(data)); status = '已同步';
    } catch { status = '離線（暫存在本機）'; }
    emit(); return data;
  }
  async function fbPut() { await fbDoc.set({ json: JSON.stringify(data), updated: data.updated || Date.now() }); }
  let timer;
  async function push() {
    if (fbDoc) {
      try { await fbPut(); status = '已同步（帳號）'; } catch { status = '同步失敗（暫存在本機）'; }
      fetch(API + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => {});
      emit(); return;
    }
    try { const r = await fetch(API + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); status = r.ok ? '已同步' : '同步失敗'; }
    catch { status = '離線（暫存在本機）'; }
    emit();
  }
  function save() { data.updated = Date.now(); ls.set('wl-data', JSON.stringify(data)); status = '同步中…'; emit(); clearTimeout(timer); timer = setTimeout(push, 400); }
  const groups = () => data.cats.flatMap(c => c.groups.map(g => ({ ...g, cat: c })));
  const groupsOf = code => groups().filter(g => g.codes.includes(code)).map(g => g.id);
  const findG = gid => { for (const c of data.cats) for (const g of c.groups) if (g.id === gid) return g; return null; };
  function setMembership(code, gids) { data.cats.forEach(c => c.groups.forEach(g => { const has = g.codes.includes(code), want = gids.includes(g.id); if (want && !has) g.codes.unshift(code); if (!want && has) g.codes = g.codes.filter(x => x !== code); })); save(); }
  const addCat = name => { const c = { id: rid(8), name, groups: [{ id: rid(8), name: '清單', codes: [] }] }; data.cats.push(c); save(); return c; };
  const addGroup = (cid, name) => { const c = data.cats.find(x => x.id === cid); const g = { id: rid(8), name, codes: [] }; c.groups.push(g); save(); return g; };
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // ---- 共用彈出視窗（不使用瀏覽器 alert／prompt）----
  const css = `.wlm{position:fixed;inset:0;background:rgba(43,33,24,.5);z-index:50;display:flex;align-items:flex-end;justify-content:center}
.wlm .bx{background:#fdf9f1;border:1px solid #e2d4bc;border-radius:16px 16px 0 0;width:100%;max-width:520px;max-height:80vh;overflow:auto;padding:16px 16px calc(16px + env(safe-area-inset-bottom));color:#2b2118}
.wlm h3{margin:0 0 10px;font-size:17px;color:#2b2118}.wlm .cat{color:#5c4a36;font-size:14px;font-weight:700;margin:14px 0 4px;padding:6px 8px;background:#efe5d3;border-radius:8px}
.wlm label{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #ece1cd;font-size:15px;color:#2b2118}
.wlm .mut{color:#8a7862}
.wlm input[type=checkbox]{width:20px;height:20px;accent-color:#8b6a42}
.wlm input[type=text]{flex:1;background:#fff;color:#2b2118;border:1px solid #d9c8aa;border-radius:8px;padding:8px;font-size:16px;min-width:0}
.wlm .row{display:flex;gap:8px;margin-top:8px}.wlm button{background:#efe5d3;color:#2b2118;border:1px solid #e2d4bc;border-radius:10px;padding:9px 14px;font-size:14px;cursor:pointer}
.wlm button.pri{background:#8b6a42;color:#fff;border-color:#8b6a42;font-weight:700}.wlm button:disabled{opacity:.5}
.wlm button.del{background:transparent;border:0;color:#c81e1e;padding:6px 8px}
.wlm .foot{display:flex;gap:8px;margin-top:14px}.wlm .foot button{flex:1}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function modal(html, onMount) {
    const m = document.createElement('div'); m.className = 'wlm'; m.innerHTML = `<div class="bx">${html}</div>`;
    m.addEventListener('click', e => { if (e.target === m) m.remove(); });
    document.body.appendChild(m); onMount?.(m, () => m.remove()); return m;
  }
  // 加入／移出分類（可多選，也可直接新增分類）
  function pick(code, name, done) {
    let sel = new Set(groupsOf(code));
    const body = () => data.cats.map(c => `<div class="cat">📁 ${esc(c.name)}</div>${c.groups.map(g => `<label><input type="checkbox" data-g="${g.id}"${sel.has(g.id) ? ' checked' : ''}>${esc(g.name)}<span style="margin-left:auto;color:#8a7862;font-size:12px">${g.codes.length} 檔</span></label>`).join('')}
      <div class="row"><input type="text" placeholder="在「${esc(c.name)}」新增分類" data-new="${c.id}"><button data-add="${c.id}">新增</button></div>`).join('');
    modal(`<h3>☆ ${esc(name)} 加入自選</h3><div id="wlb">${body()}</div>
      <div class="foot"><button id="wlc">取消</button><button class="pri" id="wlo">完成</button></div>`, (m, close) => {
      const rebind = () => {
        m.querySelectorAll('[data-g]').forEach(i => i.onchange = () => i.checked ? sel.add(i.dataset.g) : sel.delete(i.dataset.g));
        m.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const inp = m.querySelector(`[data-new="${b.dataset.add}"]`), v = inp.value.trim(); if (!v) return; const g = addGroup(b.dataset.add, v); sel.add(g.id); m.querySelector('#wlb').innerHTML = body(); rebind(); });
      };
      rebind();
      m.querySelector('#wlc').onclick = close;
      m.querySelector('#wlo').onclick = () => { setMembership(code, [...sel]); close(); done?.(); };
    });
  }
  return { account, get data() { return data; }, get id() { return id; }, get status() { return status; }, load, save, groups, groupsOf, findG, setMembership, addCat, addGroup, pick, modal, esc, on: f => subs.push(f), syncUrl: () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}watch.html?sync=${id}` };
})();
