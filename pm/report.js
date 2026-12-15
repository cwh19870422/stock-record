// 盤前總結分析（老朱心法：趨勢、月線、第二隻腳、籌碼、美股）
// 輸入：data.json（J）、kline.json（KL）；輸出：{ head, tags, secs:[{t, items:[[level, text]]}] }
(function (g) {
  const ma = (C, n, i) => { if (i < n - 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += C[k]; return s / n; };
  const f0 = v => Math.round(v).toLocaleString('en-US');
  const sg = (v, d = 0) => (v > 0 ? '+' : '') + Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  // 轉折波：收盤跌破 5MA 往左取最高點為頭；收盤突破 5MA 往左取最低點為底（含影線）
  function waves(B) {
    const C = B.map(b => b[4]), out = []; let st = null, seg = 4;
    for (let i = 4; i < B.length; i++) {
      const up = C[i] >= ma(C, 5, i);
      if (st === null) { st = up; seg = i; continue; }
      if (st && !up) { let k = seg; for (let j = seg; j <= i; j++) if (B[j][2] >= B[k][2]) k = j; out.push({ t: 'H', i: k, v: B[k][2] }); st = false; seg = i; }
      else if (!st && up) { let k = seg; for (let j = seg; j <= i; j++) if (B[j][3] <= B[k][3]) k = j; out.push({ t: 'L', i: k, v: B[k][3] }); st = true; seg = i; }
    }
    return out;
  }
  function trend(B) {
    const W = waves(B), Hs = W.filter(w => w.t === 'H'), Ls = W.filter(w => w.t === 'L');
    const h1 = Hs.at(-1), h0 = Hs.at(-2), l1 = Ls.at(-1), l0 = Ls.at(-2), L = B.length - 1;
    const lowSince = l1 ? Math.min(...B.slice(l1.i + 1).map(b => b[3])) : null;
    const brokeLow = l1 && lowSince != null && lowSince <= l1.v;
    const highSince = h1 ? Math.max(...B.slice(h1.i + 1).map(b => b[2])) : null;
    const brokeHigh = h1 && highSince != null && highSince > h1.v;
    let t = '盤整';
    if (h1 && h0 && l1 && l0) {
      const hh = h1.v > h0.v || brokeHigh, ll = l1.v > l0.v && !brokeLow;
      if (hh && ll) t = '多頭'; else if (!hh && !(l1.v > l0.v)) t = '空頭';
    }
    return { t, h1, h0, l1, l0, brokeLow, brokeHigh, L };
  }
  function idxInfo(B) {
    const C = B.map(b => b[4]), L = C.length - 1, m20 = ma(C, 20, L), m20p = ma(C, 20, L - 1), m5 = ma(C, 5, L);
    let above = 0; for (let i = L; i > L - 30; i--) { if (C[i] >= ma(C, 20, i)) above++; else break; }
    let below = 0; for (let i = L; i > L - 30; i--) { if (C[i] < ma(C, 20, i)) below++; else break; }
    let low = 0; for (let k = 1; k <= 5; k++) { if (C[L - 20 + k] < C[L]) low++; else break; } // 接下來幾天要扣掉的價比現在低 → 持平即翻揚
    const ded = []; for (let k = 0; k < 5; k++) if (C[L - 19 + k] != null) ded.push(C[L - 19 + k]); // 接下來每天要扣掉的收盤價
    let blk = 0; for (let i = L; i > L - 10; i--) { if (B[i][4] < B[i][1]) blk++; else break; }      // 連續黑 K
    const topBlack = L > 0 && B[L][1] > C[L - 1] && C[L] < C[L - 1] && C[L] < B[L][1];          // 開高走低收黑（止漲黑 K）
    const m10 = ma(C, 10, L), m60 = ma(C, 60, L);
    const four = m5 > m10 && m10 > m20 && m20 > m60 ? 'bull' : m5 < m10 && m10 < m20 && m20 < m60 ? 'bear' : 'mix';
    const c3 = C.slice(L - 2), boxHi = Math.max(...B.slice(L - 2).map(b => b[2])), boxLo = Math.min(...B.slice(L - 2).map(b => b[3]));
    const flat3 = (Math.max(...c3) / Math.min(...c3) - 1) < 0.015;                         // 連三根收盤差不到 1.5%＝橫盤
    const body = i => Math.abs(B[i][4] - B[i][1]), rng = i => (B[i][2] - B[i][3]) || 1, blackK = i => B[i][4] < B[i][1];
    const pct = i => C[i - 1] ? (C[i] / C[i - 1] - 1) * 100 : 0;
    const star = i => body(i) / rng(i) < 0.35 || body(i) / C[i] < 0.004;                       // 十字／小實體變盤線
    const longBlack = i => blackK(i) && (pct(i) <= -1.5 || body(i) / C[i] >= 0.012);
    const oneStarTwoYin = L >= 2 && longBlack(L - 2) && star(L - 1) && blackK(L) && C[L] < C[L - 1];   // 一星二陰：止跌失敗
    const harami = L >= 1 && longBlack(L - 1) && B[L][2] <= B[L - 1][2] && B[L][3] >= B[L - 1][3];      // 母子懷抱
    const morningStar = L >= 2 && longBlack(L - 2) && star(L - 1) && !blackK(L) && C[L] >= (B[L - 2][1] + B[L - 2][4]) / 2;
    const p = C[L - 1] ? (C[L] / C[L - 1] - 1) * 100 : 0;
    return { C, L, c: C[L], p, m5, m20, up20: m20 > m20p, above, below, dedLow: low, ded, blk, oneStarTwoYin, harami, harBlack: harami && blackK(L), morningStar, m10, m60, four, flat3, boxHi, boxLo, topBlack, hi: B[L][2], tr: trend(B) };
  }
  function streak(arr) { // 由最後一天往前，連續同號天數
    let n = 0, s = 0;
    for (let i = arr.length - 1; i >= 0; i--) { const v = arr[i]; if (v == null) continue; const sv = Math.sign(v); if (!s) s = sv; if (sv === s && sv) n++; else break; }
    return { n, s };
  }

  function settleInfo() { // 台指期結算（每月第三個週三）、美股四巫日（3/6/9/12 月第三個週五）
    const now = new Date(Date.now() + 8 * 3600e3), y = now.getUTCFullYear(), m = now.getUTCMonth();
    const nth = (wd, n) => { const d = new Date(Date.UTC(y, m, 1)); const off = (wd - d.getUTCDay() + 7) % 7; return new Date(Date.UTC(y, m, 1 + off + 7 * (n - 1))); };
    const wed = nth(3, 3), fri = nth(5, 3), today = new Date(Date.UTC(y, m, now.getUTCDate()));
    const days = (d) => Math.round((d - today) / 864e5), md = d => `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
    const out = [];
    const dw = days(wed); if (dw >= 0 && dw <= 6) out.push(dw === 0 ? `今天（${md(wed)}）台指期結算` : `週三（${md(wed)}）台指期結算`);
    const df = days(fri); if ([2, 5, 8, 11].includes(m) && df >= 0 && df <= 6) out.push(`週五（${md(fri)}）美股四巫日`);
    return out;
  }
  function report(J, KL) {
    const item = id => KL?.items?.find(x => x.id === id);
    const tw = item('TWII'); if (!tw?.bars?.length) return null;
    const X = idxInfo(tw.bars), T = X.tr;
    const days = J.days;
    const F = days.map(d => J.inst[d]).filter(Boolean), Fut = days.map(d => J.fut[d]).filter(x => x?.net != null), M = days.map(d => J.margin[d]).filter(x => x?.finChg != null);
    const fi = streak(F.map(x => x.fi)), it = F.at(-1)?.it, tot = F.at(-1)?.tot;
    const fu = Fut.at(-1), fuMaxShort = fu && fu.net <= Math.min(...Fut.slice(-10).map(x => x.net));
    const mg = M.at(-1);
    const nks = Object.keys(J.night || {}).sort(), nk = nks.at(-1), nt = nk ? J.night[nk] : null, nPrev = nks.length > 1 ? J.night[nks.at(-2)] : null;

    // ---- 定調 ----
    let head, tags, tone;
    const ST = settleInfo(), lowLine = T.l1 && X.c > T.l1.v ? T.l1.v : null;
    if (X.c < X.m20 && X.oneStarTwoYin) {
      head = `一星二陰，止跌失敗${lowLine ? `：防再測前低 ${f0(lowLine)}，收盤跌破即空頭續勢` : '：空方力道仍在'}`; tone = 'dn';
      tags = ['空手為王、現金為王', lowLine ? `死守 ${f0(lowLine)} 防線` : '不搶反彈', ST.length ? '等結算後表態' : '等紅 K 止跌再說'];
    } else if (X.c < X.m20) {
      head = `跌破月線（第 ${X.below} 天），保守觀望，不搶空頭 V 轉${lowLine ? `；前低 ${f0(lowLine)} 是最後防線` : ''}`; tone = 'dn';
      tags = ['不追 V 轉', lowLine ? `守 ${f0(lowLine)} 前低` : '等站回月線', ST.length ? '等結算後表態' : '多留現金'];
    } else if (T.t === '多頭') {
      head = '多頭格局（頭頭高、底底高），順勢做多，拉回不破前底續抱'; tone = 'up';
      tags = ['順勢做多', '拉回找買點', `跌破底 ${f0(T.l1.v)} 減碼`];
    } else if (X.up20 && (X.p <= -1.5 || X.topBlack)) {
      head = `月線已翻揚，但昨天${X.p <= -1.5 ? `長黑 ${X.p.toFixed(2)}%` : '止漲黑 K'}：先看能否守住月線 ${f0(X.m20)}，守住等第二隻腳，跌破轉保守`; tone = 'mid';
      tags = [`守月線 ${f0(X.m20)}`, '等第二隻腳再進場', (J.margin[days.at(-1)]?.sht || 0) >= 150000 ? '嚴禁放空防軋空' : '不追高不搶反彈'];
    } else if (X.up20) {
      head = `站上月線 ${X.above} 天、月線翻揚：準備做多，鎖定底部多頭股／回後買`; tone = 'up';
      tags = ['準備做多微幅加碼', '鎖定底部多頭／回後買', '守月線等二腳'];
    } else {
      head = `站上月線第 ${X.above} 天，仍屬「空頭強彈」：開始找股，等月線翻揚＋第二隻腳`; tone = 'mid';
      tags = ['開始找股不追高', '盯外資連 3 日買超', '守月線等二腳'];
    }

    // ---- 趨勢與月線 ----
    const s1 = [];
    s1.push([X.c >= X.m20 ? 'up' : 'dn', `加權 ${f0(X.c)}（${sg(X.p, 2)}%）${X.c >= X.m20 ? `站上月線 ${f0(X.m20)}，連 ${X.above} 天` : `跌破月線 ${f0(X.m20)}，連 ${X.below} 天`}`]);
    s1.push([X.up20 ? 'up' : 'mid', `${X.up20 ? '月線已翻揚向上，20MA 轉為支撐' : '月線仍下彎'}；接下來扣抵：${X.ded.map(f0).join(' → ')}（收盤高於當天扣抵值，月線才會往上）`]);
    if (X.flat3 && X.c >= X.m20) s1.push(['mid', `連三根 K 線橫盤（以盤代跌）：突破橫盤高點 ${f0(X.boxHi)} 即短多確認；跌破 5 日線 ${f0(X.m5)} 則等第二隻腳`]);
    s1.push([X.four === 'bull' ? 'up' : X.four === 'bear' ? 'dn' : 'mid', `均線：${X.four === 'bull' ? '5／10／20／60 四線多排，可做長多' : X.four === 'bear' ? '四線空排，反彈都算空頭反彈' : '尚未四線多排，總資金勿放太大'}${X.c < X.m60 ? `；上方季線 ${f0(X.m60)} 是壓力` : `；站上季線 ${f0(X.m60)}`}`]);
    if (X.up20 && X.ded.length >= 3 && X.ded.slice(0, 3).some(v => v > X.c)) s1.push(['mid', '未來幾天扣抵值往上，股價必須同步上漲、拉開與扣抵區的距離，月線才不會再下彎']);
    if (X.oneStarTwoYin) s1.push(['dn', '一星二陰：長黑後的變盤線之後又收黑，止跌失敗，恐再測前低']);
    else if (X.morningStar) s1.push(['up', '晨星：長黑、變盤線後收紅站回長黑一半以上，止跌訊號']);
    else if (X.harami) s1.push([X.harBlack ? 'dn' : 'mid', `母子懷抱${X.harBlack ? '（黑 K）：只代表空方力道減弱，不是止跌；變盤線的子線要收紅 K 才算止跌' : '：長黑後縮在母線內，等隔天方向'}`]);
    if (lowLine) s1.push(['mid', `前低防線 ${f0(lowLine)}（距離 ${((X.c / lowLine - 1) * 100).toFixed(1)}%）：任何一天收盤跌破就是空頭續勢`]);
    if (ST.length) s1.push(['mid', `${ST.join('、')}：結算週盤中震盪大，做多勝率低、做空有限空令與護盤夾擊，空手為王`]);
    if (X.topBlack) s1.push(['dn', `開高走低收黑（止漲黑 K），盤中高點 ${f0(X.hi)}；漲多回檔屬正常，看能否守住月線`]);
    if (X.blk >= 2) s1.push(['dn', `已連續 ${X.blk} 根黑 K，空方力道仍在，要修正規劃`]);
    const trTxt = { 多頭: '頭頭高、底底高 → 多頭', 空頭: X.c >= X.m20 ? '頭頭低、底底低 → 空頭強彈（站上月線不等於多頭）' : '頭頭低、底底低 → 空頭', 盤整: T.brokeHigh ? '已突破前高，等拉回底底高才確認多頭' : '頭底高低不一致 → 盤整' }[T.t];
    s1.push([T.t === '多頭' ? 'up' : T.t === '空頭' ? 'dn' : 'mid', `趨勢：${trTxt}${T.h1 ? `；前高 ${f0(T.brokeHigh ? Math.max(T.h1.v, T.h0?.v || 0) : T.h1.v)}` : ''}${T.l1 ? `、最近底 ${f0(T.l1.v)}${T.brokeLow ? '（已跌破）' : ''}` : ''}`]);
    if (nt) { const vn = nPrev ? nt.c - nPrev.c : null;
      const stale = nk <= days.at(-1);
      if (stale) s1.push(['mid', `今晚夜盤進行中，明早 07:20 後更新（上一場 ${nk.slice(5).replace('-', '/')} 清晨收 ${f0(nt.c)}，${sg(nt.ch)} 點）`]); else s1.push([nt.ch > 0 ? 'up' : nt.ch < 0 ? 'dn' : 'mid', `夜盤 ${f0(nt.c)}：比昨天日盤 ${sg(nt.ch)} 點${vn != null ? `、比前一晚夜盤 ${sg(vn)} 點` : ''}${Math.abs(nt.ch) < 50 ? '，開盤在平盤附近' : nt.ch > 0 ? '，開盤偏高' : '，開盤偏低'}；開高不一定漲、開低不一定跌，重點看收盤` ]); }

    // ---- 籌碼 ----
    const s2 = [];
    if (F.length) s2.push([fi.s > 0 ? 'up' : 'dn', `外資${fi.s > 0 ? '連買' : '連賣'} ${fi.n} 天（${sg(F.at(-1).fi, 0)} 億）${fi.s > 0 ? (fi.n >= 3 ? '，已達「連 3 買」真歸隊' : `，再 ${3 - fi.n} 天才算真歸隊`) : ''}；投信 ${sg(it, 0)} 億、三大法人合計 ${sg(tot, 0)} 億`]);
    const f1 = F.at(-1); if (f1 && f1.fi > 0 && f1.it > 0 && f1.dl > 0) s2.push(['up', '三大法人齊買（外資、投信、自營都買超）']);
    if (fu) s2.push([fu.chg > 0 ? 'up' : 'dn', `外資期貨淨${fu.net < 0 ? '空單' : '多單'} ${(Math.abs(fu.net) / 1e4).toFixed(2)} 萬口（${fu.chg > 0 ? '減少' : '增加'} ${f0(Math.abs(fu.chg))} 口）${fu.net < 0 && fuMaxShort ? '，空單刷近 10 日新高，短線防震盪' : ''}`]);
    if (mg?.sht >= 150000) s2.push(['up', `融券餘額 ${(mg.sht / 1e4).toFixed(2)} 萬張偏高：嚴禁放空，股價橫盤後翻頭向上易引爆軋空`]);
    if (mg) s2.push([mg.finChg < 0 ? 'up' : 'mid', `融資 ${sg(mg.finChg, 1)} 億${mg.ratio ? `、維持率 ${mg.ratio.toFixed(0)}%` : ''}；${mg.finChg < 0 ? '散戶退場、籌碼乾淨' : '散戶開始進場，留意追價'}`]);

    // ---- 美股 ----
    const s3 = [];
    for (const [id, nm] of [['SOX', '費半'], ['IXIC', '那斯達克'], ['GSPC', 'S&P 500'], ['DJI', '道瓊']]) {
      const it2 = item(id); if (!it2?.bars?.length) continue;
      const Y = idxInfo(it2.bars);
      s3.push([Y.p >= 0 && Y.c >= Y.m20 ? 'up' : Y.c < Y.m20 ? 'dn' : 'mid', `${nm} ${sg(Y.p, 2)}%，${Y.c >= Y.m20 ? '站上' : '跌破'}月線，${Y.tr.t === '多頭' ? '多頭' : Y.tr.brokeHigh ? '過前高、等底底高' : Y.tr.t === '空頭' ? (Y.c >= Y.m20 ? '空頭反彈' : '空頭') : '盤整'}`]);
    }
    const pos = X.c < X.m20 ? '資金 3 成以下，以觀望為主' : T.t === '多頭' && X.four === 'bull' ? '資金可到 6～8 成，順勢操作' : '資金 4～5 成，大盤未四線多排前總資金勿放太大；短多股守 5 日線、長多股要四線多排；波段單等收盤確認再進場';
    s1.push(['mid', `部位控管：${pos}`]);
    return { head, tone, tags, secs: [{ t: '📈 趨勢與月線', items: s1 }, { t: '🔍 籌碼驗證', items: s2 }, { t: '🌏 美股四大指數', items: s3 }] };
  }
  g.pmReport = report;
})(typeof window !== 'undefined' ? window : globalThis);
