import React, { useState, useEffect, useMemo } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, ReferenceLine, PieChart, Pie
} from "recharts";

const INSTRUMENTS = {
  ES:  { label: "ES  · E-mini S&P 500", pv: 50 },
  MES: { label: "MES · Micro S&P 500",  pv: 5 },
  NQ:  { label: "NQ  · E-mini Nasdaq",  pv: 20 },
  MNQ: { label: "MNQ · Micro Nasdaq",   pv: 2 },
  CL:  { label: "CL  · Crude Oil",      pv: 1000 },
  GC:  { label: "GC  · Gold",           pv: 100 },
  MGC: { label: "MGC · Micro Gold",     pv: 10 },
  YM:  { label: "YM  · E-mini Dow",     pv: 5 },
  RTY: { label: "RTY · E-mini Russell", pv: 50 },
  MANUAL: { label: "その他 / 手入力",    pv: null },
};

const EMOTIONS = [
  { key: "calm",       ja: "冷静",       tone: "good" },
  { key: "confident",  ja: "自信",       tone: "good" },
  { key: "fomo",       ja: "FOMO",       tone: "bad"  },
  { key: "fear",       ja: "恐怖",       tone: "bad"  },
  { key: "greed",      ja: "欲",         tone: "bad"  },
  { key: "revenge",    ja: "リベンジ",   tone: "bad"  },
  { key: "bored",      ja: "退屈",       tone: "bad"  },
];
const EMO = Object.fromEntries(EMOTIONS.map(e => [e.key, e]));

// Brokers & prop firms. rt = 往復(round-turn)手数料/枚 の目安。micro=マイクロ銘柄用。
// ※手数料は変わるので目安。記録時に上書き可。
const BROKERS = {
  none:        { label: "指定なし",                 type: "-",    rt: 0,    rtMicro: 0 },
  apex:        { label: "Apex Trader Funding",      type: "prop", rt: 4.00, rtMicro: 1.00 },
  topstep:     { label: "Topstep",                  type: "prop", rt: 4.00, rtMicro: 1.00 },
  mff:         { label: "MyFundedFutures",          type: "prop", rt: 4.00, rtMicro: 1.00 },
  bulenox:     { label: "Bulenox",                  type: "prop", rt: 4.00, rtMicro: 1.00 },
  tradeify:    { label: "Tradeify",                 type: "prop", rt: 4.00, rtMicro: 1.00 },
  elite:       { label: "Elite Trader Funding",     type: "prop", rt: 4.00, rtMicro: 1.00 },
  amp:         { label: "AMP Futures",              type: "broker", rt: 3.00, rtMicro: 0.80 },
  ninjatrader: { label: "NinjaTrader Brokerage",    type: "broker", rt: 3.58, rtMicro: 1.02 },
  tradovate:   { label: "Tradovate",                type: "broker", rt: 4.00, rtMicro: 1.00 },
  ibkr:        { label: "Interactive Brokers",      type: "broker", rt: 2.50, rtMicro: 0.85 },
  optimus:     { label: "Optimus Futures",          type: "broker", rt: 3.60, rtMicro: 0.90 },
  custom:      { label: "カスタム / その他",         type: "-",    rt: 0,    rtMicro: 0 },
};
const isMicro = (instKey) => ["MES","MNQ","MGC"].includes(instKey);
const brokerRate = (bk, instKey) => { const b = BROKERS[bk]; if (!b) return 0; return isMicro(instKey) ? b.rtMicro : b.rt; };

// 開発用: 1ヶ月分のリアルっぽいダミートレードを生成（RR付き）
function genDummyTrades(accountId, broker) {
  const insts = ["ES","MES","NQ","MNQ","CL","GC"];
  const out = [];
  const today = new Date();
  const rnd = (a,b) => a + Math.random()*(b-a);
  const pick = (arr) => arr[Math.floor(Math.random()*arr.length)];
  for (let back = 30; back >= 0; back--) {
    const d = new Date(today); d.setDate(today.getDate()-back);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) continue;            // 週末はスキップ
    if (Math.random() < 0.25) continue;              // トレードしない日もある
    const perDay = Math.random() < 0.4 ? 2 : 1;      // 1〜2件/日
    for (let k=0; k<perDay; k++) {
      const inst = pick(insts);
      const micro = isMicro(inst);
      const dir = Math.random() < 0.6 ? "long" : "short";
      const win = Math.random() < 0.54;              // 勝率54%くらい
      const risk = micro ? Math.round(rnd(20,80)) : Math.round(rnd(80,300));
      // R倍率: 勝ちは平均+1.4R、負けは概ね-1R（たまに滑って-1.3R）
      const r = win ? Math.round(rnd(0.4, 3.0)*100)/100 : Math.round(rnd(-1.3, -0.4)*100)/100;
      const pnl = Math.round(risk * r);
      const dd = new Date(d); dd.setHours(9 + Math.floor(rnd(0,6)), Math.floor(rnd(0,59)));
      out.push({
        id: uid(), date: ymd(d), accountId, inst, dir,
        qty: micro ? Math.round(rnd(1,10)) : Math.round(rnd(1,3)),
        gross: pnl, commission: 0, pnl,
        risk, r, broker, emotion:"calm", note:"", ts: dd.toISOString(),
      });
    }
  }
  return out;
}

const money = (n) => {
  const a = Math.abs(n);
  let s;
  if (a >= 1000) { const k = a / 1000; s = "$" + (k >= 100 ? Math.round(k) : k.toFixed(a % 1000 === 0 ? 0 : 1)) + "k"; }
  else s = "$" + a.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return (n < 0 ? "-" : "") + s;
};
const moneyFull = (n) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const moneyShort = (n) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? "$" + (a / 1000).toFixed(a >= 10000 ? 0 : 1) + "k" : "$" + a.toFixed(0);
  return (n < 0 ? "-" : "") + s;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const todayStr = () => ymd(new Date());

const store = {
  async get(key) {
    try { if (typeof window !== "undefined" && window.storage && window.storage.get) { const r = await window.storage.get(key); return r && r.value ? r.value : null; } } catch (e) {}
    try { return localStorage.getItem(key); } catch (e) { return null; }
  },
  async set(key, val) {
    try { if (typeof window !== "undefined" && window.storage && window.storage.set) { await window.storage.set(key, val); return; } } catch (e) {}
    try { localStorage.setItem(key, val); } catch (e) {}
  },
};

const C = { bg:"#0E1417", panel:"#161F24", panel2:"#0F171B", border:"#24313A", text:"#E8EDEF", muted:"#8A9BA5", gold:"#E0A73E", cyan:"#4FC3F7", win:"#4FC3F7", loss:"#E5674E" };
const pnlColor = (v) => (v > 0 ? C.win : v < 0 ? C.loss : C.muted);

export default function FuturesJournal() {
  const [trades, setTrades] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("calendar");
  const [activeAcct, setActiveAcct] = useState(null); // 選択中の口座id（常に1つ）
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [recordDate, setRecordDate] = useState(todayStr());

  useEffect(() => { (async () => {
    const raw = await store.get("ftj_trades"); if (raw) { try { setTrades(JSON.parse(raw)); } catch (e) {} }
    const ra = await store.get("ftj_accounts");
    let accs = [];
    if (ra) { try { accs = JSON.parse(ra); } catch (e) {} }
    if (!accs || accs.length === 0) { accs = [{ id: uid(), name: "メイン口座", broker: "none", feeMode: "included", commRate: 0 }]; await store.set("ftj_accounts", JSON.stringify(accs)); }
    setAccounts(accs);
    setActiveAcct(accs[0].id);
    setLoading(false);
  })(); }, []);

  const persist = async (next) => { setTrades(next); await store.set("ftj_trades", JSON.stringify(next)); };
  const addTrade = (t) => persist([{ ...t, id: uid() }, ...trades]);
  const removeTrade = (id) => persist(trades.filter(t => t.id !== id));

  // 開発用
  const seedDummy = (accountId, broker) => persist([...genDummyTrades(accountId, broker), ...trades]);
  const clearAccountTrades = (accountId) => persist(trades.filter(t => t.accountId !== accountId));
  const clearAllTrades = () => persist([]);

  const persistAccounts = async (next) => {
    setAccounts(next);
    await store.set("ftj_accounts", JSON.stringify(next));
    if (next.length && !next.some(a => a.id === activeAcct)) setActiveAcct(next[0].id);
  };

  // 選択中の口座で絞り込み（常に1口座）
  const filteredTrades = useMemo(() => activeAcct ? trades.filter(t => t.accountId === activeAcct) : [], [trades, activeAcct]);
  const byDate = useMemo(() => { const m = {}; for (const t of filteredTrades) { (m[t.date] ||= []).push(t); } return m; }, [filteredTrades]);
  const goRecordForDay = (dateStr) => { setRecordDate(dateStr); setTab("record"); };
  const activeAccount = accounts.find(a => a.id === activeAcct) || null;

  return (
    <div style={{ background: C.bg, color: C.text, minHeight: "100vh", fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        .mono { font-family: 'IBM Plex Mono', ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
        .siro-logo {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 30px; font-weight: 700; letter-spacing: 3px; line-height: 1;
          background: linear-gradient(180deg, #E4F7FF 0%, #5EC9F5 45%, #1A74B0 100%);
          -webkit-background-clip: text; background-clip: text;
          -webkit-text-fill-color: transparent; color: transparent;
          text-shadow: 0 2px 0 rgba(10,40,58,0.55), 0 3px 6px rgba(0,0,0,0.4);
          padding-right: 2px;
        }
        .fj-input { background:${C.panel2}; border:1px solid ${C.border}; color:${C.text}; border-radius:8px; padding:10px 12px; font-size:14px; width:100%; outline:none; transition:border-color .15s; font-family:inherit; }
        .fj-input:focus { border-color:${C.gold}; }
        .fj-label { font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:${C.muted}; margin-bottom:6px; display:block; }
        .seg { border:1px solid ${C.border}; border-radius:8px; overflow:hidden; display:flex; }
        .seg button { flex:1; padding:10px; background:transparent; color:${C.muted}; border:none; cursor:pointer; font-size:14px; font-weight:600; font-family:inherit; }
        button:focus-visible, .fj-input:focus-visible { outline:2px solid ${C.gold}; outline-offset:2px; }
        @media (prefers-reduced-motion: reduce){ * { transition:none !important; } }
        @keyframes siroFade { from { opacity:0; transform:translateY(8px);} to { opacity:1; transform:translateY(0);} }
        @keyframes siroSlip { from { opacity:0; transform:translateY(40px);} to { opacity:1; transform:translateY(0);} }
        @keyframes siroGlow { 0%,100% { text-shadow:0 0 10px rgba(79,195,247,.35);} 50% { text-shadow:0 0 34px rgba(79,195,247,.85);} }
        .m-fade { animation: siroFade .7s ease-out both; }
        .m-slip { animation: siroSlip .8s cubic-bezier(.16,1,.3,1) both; }
        .m-glow { animation: siroGlow 1.8s ease-in-out infinite; }
      `}</style>
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "24px 18px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span className="siro-logo">SIRO</span>
            <span style={{ fontSize: 12, color: C.muted, letterSpacing: ".14em", fontWeight: 500 }}>FUTURES JOURNAL</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {accounts.length > 0 && tab !== "accounts" && (
              <select className="fj-input" value={activeAcct || ""} onChange={e=>setActiveAcct(e.target.value)} style={{ width: "auto", padding: "7px 12px", fontSize: 13, fontWeight: 600, borderColor: C.cyan }}>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
            <div className="seg" style={{ width: "auto" }}>
              {[["calendar","カレンダー"],["stats","分析"],["share","シェア"],["accounts","口座"]].map(([k,label]) => (
                <button key={k} onClick={() => setTab(k)} style={{ padding: "8px 14px", background: tab === k ? C.cyan : "transparent", color: tab === k ? "#04121C" : C.muted }}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        {loading ? <div style={{ color: C.muted, padding: 40, textAlign: "center" }}>読み込み中…</div>
          : tab === "calendar" ? <CalendarView cursor={cursor} setCursor={setCursor} byDate={byDate} onDayClick={goRecordForDay} />
          : tab === "record" ? <RecordView date={recordDate} setDate={setRecordDate} trades={byDate[recordDate] || []} onAdd={addTrade} onRemove={removeTrade} account={activeAccount} onManageAccounts={()=>setTab("accounts")} onBack={()=>setTab("calendar")} />
          : tab === "stats" ? <StatsView trades={filteredTrades} />
          : tab === "share" ? <ShareView trades={filteredTrades} account={activeAccount} />
          : <AccountsView accounts={accounts} persistAccounts={persistAccounts} trades={trades} seedDummy={seedDummy} clearAccountTrades={clearAccountTrades} clearAllTrades={clearAllTrades} />}
      </div>
    </div>
  );
}

function CalendarView({ cursor, setCursor, byDate, onDayClick }) {
  const { y, m } = cursor;
  const monthName = new Date(y, m, 1).toLocaleDateString("ja-JP", { year: "numeric", month: "long" });
  const startDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = []; for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const dayData = (d) => { if (!d) return null; const key = `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`; const ts = byDate[key]; if (!ts || !ts.length) return { key, net: 0, count: 0 }; return { key, net: ts.reduce((s,t)=>s+t.pnl,0), count: ts.length }; };

  const monthTrades = Object.entries(byDate).filter(([k]) => k.startsWith(`${y}-${String(m+1).padStart(2,"0")}`)).flatMap(([,v]) => v);
  const monthNet = monthTrades.reduce((s,t)=>s+t.pnl,0);
  const winRate = monthTrades.length ? Math.round(monthTrades.filter(t=>t.pnl>0).length / monthTrades.length * 100) : 0;

  const prev = () => setCursor(m === 0 ? { y: y-1, m: 11 } : { y, m: m-1 });
  const next = () => setCursor(m === 11 ? { y: y+1, m: 0 } : { y, m: m+1 });

  const maxAbs = Math.max(1, ...weeks.flat().map(d => { const dd = dayData(d); return dd ? Math.abs(dd.net) : 0; }));
  const tint = (net) => { if (net === 0) return "transparent"; const a = 0.12 + 0.33 * Math.min(1, Math.abs(net)/maxAbs); return net > 0 ? `rgba(63,182,139,${a})` : `rgba(229,103,78,${a})`; };
  const weekNet = (w) => w.reduce((s,d)=>{const dd=dayData(d);return s+(dd?dd.net:0);},0);
  const weekDays = (w) => w.reduce((s,d)=>{const dd=dayData(d);return s+(dd&&dd.count?1:0);},0);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <NavBtn onClick={prev}>‹</NavBtn>
          <div style={{ fontSize: 18, fontWeight: 600, minWidth: 130 }}>{monthName}</div>
          <NavBtn onClick={next}>›</NavBtn>
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          <MiniStat label="月間損益" value={money(monthNet)} color={pnlColor(monthNet)} />
          <MiniStat label="勝率" value={monthTrades.length ? winRate+"%" : "—"} color={C.text} />
          <MiniStat label="トレード" value={monthTrades.length} color={C.text} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 96px", gap: 8 }}>
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginBottom: 6 }}>
            {["日","月","火","水","木","金","土"].map((w,i)=>(<div key={w} style={{ textAlign:"center", fontSize:11, color: i===0?C.loss:i===6?"#6FA8DC":C.muted, letterSpacing:".05em" }}>{w}</div>))}
          </div>
          {weeks.map((week,wi)=>(
            <div key={wi} style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:6, marginBottom:6 }}>
              {week.map((d,di)=>{ const dd = dayData(d); const isToday = dd && dd.key === todayStr(); return (
                <button key={di} disabled={!d} onClick={()=>d&&onDayClick(dd.key)}
                  style={{ aspectRatio:"1 / 0.86", minHeight:60, borderRadius:10, textAlign:"left", padding:"6px 8px",
                    border:`1px solid ${isToday?C.cyan:C.border}`, cursor:d?"pointer":"default", background:d?tint(dd.net):"transparent",
                    color:C.text, fontFamily:"inherit", display:"flex", flexDirection:"column", justifyContent:"space-between", opacity:d?1:0.25 }}>
                  <span style={{ fontSize:12, color:C.muted }}>{d||""}</span>
                  {dd && dd.count>0 && (<span><span className="mono" style={{ display:"block", fontSize:13, fontWeight:600, color:pnlColor(dd.net) }}>{moneyShort(dd.net)}</span><span style={{ fontSize:10, color:C.muted }}>{dd.count}件</span></span>)}
                </button>); })}
            </div>
          ))}
        </div>
        <div>
          <div style={{ textAlign:"center", fontSize:11, color:C.muted, marginBottom:6, letterSpacing:".05em" }}>週合計</div>
          {weeks.map((week,wi)=>{ const net=weekNet(week); const days=weekDays(week); return (
            <div key={wi} style={{ minHeight:60, marginBottom:6, borderRadius:10, border:`1px solid ${C.border}`, background:C.panel, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:4 }}>
              <span className="mono" style={{ fontSize:13, fontWeight:600, color: days?pnlColor(net):C.muted }}>{days?moneyShort(net):"—"}</span>
              <span style={{ fontSize:10, color:C.muted }}>{days?`${days}日`:""}</span>
            </div>); })}
        </div>
      </div>
      <div style={{ fontSize:12, color:C.muted, marginTop:12 }}>日付をタップ → その日のトレードを記録・確認。緑=勝ち / 赤=負け、色の濃さは損益の大きさ。</div>
    </div>
  );
}

function RecordView({ date, setDate, trades, onAdd, onRemove, account, onManageAccounts, onBack }) {
  const [inst, setInst] = useState("ES");
  const [dir, setDir] = useState("long");
  const [qty, setQty] = useState("1");
  const [profit, setProfit] = useState(""); // 利益（正の数で入れる）
  const [loss, setLoss] = useState("");     // 損失（正の数で入れる → 自動で−）
  const [note, setNote] = useState("");
  const [manualComm, setManualComm] = useState("");
  const [risk, setRisk] = useState("");
  const [rr, setRR] = useState("");

  const feeMode = account ? account.feeMode : "included";

  // 利益 or 損失のどちらか入っている方を採用。±は自動。
  const baseP = useMemo(() => {
    const p = parseFloat(profit), l = parseFloat(loss);
    if (!isNaN(p) && profit !== "") return Math.abs(p);
    if (!isNaN(l) && loss !== "") return -Math.abs(l);
    return null;
  }, [profit, loss]);

  const commission = useMemo(() => {
    if (feeMode === "included") return 0;
    if (feeMode === "manual") return parseFloat(manualComm) || 0;
    const q = parseFloat(qty) || 0;
    return q * brokerRate(account ? account.broker : "none", inst);
  }, [feeMode, manualComm, qty, inst, account]);

  const previewPnl = useMemo(() => baseP === null ? null : baseP - commission, [baseP, commission]);

  const rMultiple = useMemo(() => {
    if (rr !== "") { const v = Number(rr); return isNaN(v) ? null : v; }
    const rk = parseFloat(risk);
    if (!rk || rk <= 0 || previewPnl === null) return null;
    return previewPnl / rk;
  }, [rr, risk, previewPnl]);

  const canAdd = previewPnl !== null && !isNaN(previewPnl) && !!account;

  const submit = () => { if (!canAdd) return; onAdd({ date, accountId: account.id, inst, dir, qty:Number(qty)||1, gross:baseP===null?null:Math.round(baseP), commission:Math.round(commission), pnl:Math.round(previewPnl), risk:risk===""?null:Number(risk), r:rMultiple===null?null:Math.round(rMultiple*100)/100, broker: account.broker, emotion:"calm", note:note.trim(), ts:new Date().toISOString() }); setProfit(""); setLoss(""); setManualComm(""); setNote(""); setRisk(""); setRR(""); };
  const dayNet = trades.reduce((s,t)=>s+t.pnl,0);

  if (!account) return (
    <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:"40px 20px", textAlign:"center" }}>
      <div style={{ fontSize:15, marginBottom:10 }}>まず口座を作ってください</div>
      <button onClick={onManageAccounts} style={{ padding:"10px 18px", borderRadius:10, border:"none", background:C.cyan, color:"#04121C", fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>口座を作る</button>
    </div>
  );

  return (
    <div style={{ display:"grid", gridTemplateColumns:"minmax(300px,380px) 1fr", gap:20, alignItems:"start" }}>
      <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:20 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <button onClick={onBack} style={{ background:"transparent", border:"none", color:C.muted, cursor:"pointer", fontSize:13, fontFamily:"inherit", padding:0 }}>‹ カレンダー</button>
          <div style={{ fontSize:12, color:C.muted }}>{account.name}</div>
        </div>

        <label className="fj-label">日付</label>
        <input className="fj-input mono" type="date" value={date} onChange={e=>setDate(e.target.value)} style={{ marginBottom:14 }} />

        <label className="fj-label">銘柄</label>
        <select className="fj-input mono" value={inst} onChange={e=>setInst(e.target.value)} style={{ marginBottom:14 }}>{Object.entries(INSTRUMENTS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:14 }}>
          <div>
            <label className="fj-label">方向</label>
            <div className="seg">
              <button onClick={()=>setDir("long")} style={{ background:dir==="long"?C.cyan:"transparent", color:dir==="long"?"#04121C":C.muted, fontSize:13 }}>ロング</button>
              <button onClick={()=>setDir("short")} style={{ background:dir==="short"?C.loss:"transparent", color:dir==="short"?"#140503":C.muted, fontSize:13 }}>ショート</button>
            </div>
          </div>
          <div><label className="fj-label">枚数</label><input className="fj-input mono" value={qty} onChange={e=>setQty(e.target.value)} inputMode="decimal" /></div>
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:14 }}>
          <div>
            <label className="fj-label" style={{ color:C.win }}>利益（$）</label>
            <input className="fj-input mono" value={profit} onChange={e=>{ setProfit(e.target.value); if(e.target.value!=="") setLoss(""); }} inputMode="decimal" placeholder="120" style={{ borderColor: profit!==""?C.win:C.border }} />
          </div>
          <div>
            <label className="fj-label" style={{ color:C.loss }}>損失（$）</label>
            <input className="fj-input mono" value={loss} onChange={e=>{ setLoss(e.target.value); if(e.target.value!=="") setProfit(""); }} inputMode="decimal" placeholder="45" style={{ borderColor: loss!==""?C.loss:C.border }} />
          </div>
        </div>

        {feeMode==="manual" && (
          <div style={{ marginBottom:14 }}><label className="fj-label">手数料（$・この取引）</label><input className="fj-input mono" value={manualComm} onChange={e=>setManualComm(e.target.value)} inputMode="decimal" placeholder="8" /></div>
        )}

        {feeMode!=="included" && (
          <div style={{ background:C.panel2, border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 12px", marginBottom:14 }}>
            <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:C.muted, marginBottom:6 }}>
              <span>手数料</span><span className="mono">{commission?("-"+money(commission)):"—"}</span>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <span style={{ fontSize:12, color:C.text }}>純損益</span>
              <span className="mono" style={{ fontSize:18, fontWeight:600, color:previewPnl===null?C.muted:pnlColor(previewPnl) }}>{previewPnl===null?"—":money(previewPnl)}</span>
            </div>
          </div>
        )}

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:6 }}>
          <div><label className="fj-label">想定損失額（$・任意）</label><input className="fj-input mono" value={risk} onChange={e=>setRisk(e.target.value)} inputMode="decimal" placeholder="100" /></div>
          <div><label className="fj-label">RR を直接入力（任意）</label><input className="fj-input mono" value={rr} onChange={e=>setRR(e.target.value)} inputMode="decimal" placeholder="自動計算を上書き" /></div>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", background:C.panel2, border:`1px solid ${C.border}`, borderRadius:8, padding:"8px 12px", marginBottom:16 }}>
          <span style={{ fontSize:12, color:C.muted }}>RR（リスクリワード）</span>
          <span className="mono" style={{ fontSize:16, fontWeight:600, color: rMultiple===null?C.muted:pnlColor(rMultiple) }}>{rMultiple===null?"—":(rMultiple>=0?"+":"")+rMultiple.toFixed(2)+"R"}</span>
        </div>

        <label className="fj-label">メモ（任意）</label>
        <textarea className="fj-input" value={note} onChange={e=>setNote(e.target.value)} rows={2} placeholder="なぜ入った? 何を感じた?" style={{ resize:"vertical", marginBottom:16 }} />

        <button onClick={submit} disabled={!canAdd} style={{ width:"100%", padding:13, borderRadius:10, border:"none", cursor:canAdd?"pointer":"not-allowed", background:canAdd?C.cyan:C.border, color:canAdd?"#04121C":C.muted, fontWeight:700, fontSize:15, fontFamily:"inherit" }}>記録する</button>
      </div>
      <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:18 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:14 }}>
          <div style={{ fontSize:14, fontWeight:600 }}>{date} のトレード</div>
          <div className="mono" style={{ fontWeight:600, color:pnlColor(dayNet) }}>{trades.length?money(dayNet):""}</div>
        </div>
        {trades.length===0 ? <div style={{ color:C.muted, fontSize:13, padding:"24px 0", textAlign:"center" }}>この日はまだ記録がありません。</div>
          : trades.map(t=>(
            <div key={t.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderTop:`1px solid ${C.border}` }}>
              <span className="mono" style={{ fontWeight:600, width:44, fontSize:13 }}>{t.inst}</span>
              <span style={{ fontSize:11, color:t.dir==="long"?C.win:C.muted, width:42 }}>{t.dir==="long"?"LONG":"SHORT"}</span>
              {t.broker && t.broker!=="none" && <span style={{ fontSize:11, color:C.muted, maxWidth:96, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{BROKERS[t.broker]?.label||t.broker}</span>}
              <span style={{ flex:1, fontSize:12, color:C.muted, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.note}</span>
              {t.r!=null && <span className="mono" style={{ fontSize:11, color:t.r>=0?C.win:C.loss, minWidth:44, textAlign:"right" }}>{(t.r>=0?"+":"")+t.r.toFixed(2)+"R"}</span>}
              <span className="mono" style={{ fontWeight:600, color:pnlColor(t.pnl), minWidth:70, textAlign:"right" }}>{money(t.pnl)}</span>
              <button onClick={()=>onRemove(t.id)} style={{ background:"transparent", border:"none", color:C.muted, cursor:"pointer", fontSize:16 }}>×</button>
            </div>))}
      </div>
    </div>
  );
}

function StatsView({ trades: allTrades }) {
  const [period, setPeriod] = useState("all"); // all | month | lastMonth | 3m | custom
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const range = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const iso = (d) => ymd(d);
    if (period === "month") return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m+1, 0)) };
    if (period === "lastMonth") return { from: iso(new Date(y, m-1, 1)), to: iso(new Date(y, m, 0)) };
    if (period === "3m") return { from: iso(new Date(y, m-2, 1)), to: iso(new Date(y, m+1, 0)) };
    if (period === "custom") return { from: customFrom || "0000-00-00", to: customTo || "9999-99-99" };
    return null; // all
  }, [period, customFrom, customTo]);

  const trades = useMemo(() => {
    if (!range) return allTrades;
    return allTrades.filter(t => t.date >= range.from && t.date <= range.to);
  }, [allTrades, range]);

  const s = useMemo(() => {
    const n = trades.length;
    const wins = trades.filter(t=>t.pnl>0), losses = trades.filter(t=>t.pnl<0), evens = trades.filter(t=>t.pnl===0);
    const net = trades.reduce((a,t)=>a+t.pnl,0);
    const gw = wins.reduce((a,t)=>a+t.pnl,0), gl = Math.abs(losses.reduce((a,t)=>a+t.pnl,0));
    const avgWin = wins.length?gw/wins.length:0, avgLoss = losses.length?gl/losses.length:0;
    const withR = trades.filter(t=>t.r!=null); const avgR = withR.length ? withR.reduce((a,t)=>a+t.r,0)/withR.length : null;
    const expectancy = n ? net/n : 0; // 1トレードあたりの期待値($)

    // 最大ドローダウン（累積損益のピークからの最大下落）
    const ordered = [...trades].sort((a,b)=>(a.ts||a.date).localeCompare(b.ts||b.date));
    let cum=0, peak=0, maxDD=0;
    for (const t of ordered) { cum+=t.pnl; peak=Math.max(peak,cum); maxDD=Math.min(maxDD, cum-peak); }

    // 銘柄別
    const instMap = {};
    for (const t of trades) { (instMap[t.inst] ||= {net:0,n:0}); instMap[t.inst].net+=t.pnl; instMap[t.inst].n++; }
    const byInst = Object.entries(instMap).map(([k,v])=>({inst:k, ...v})).sort((a,b)=>b.net-a.net);

    // 曜日別（0=日）
    const dowNames = ["日","月","火","水","木","金","土"];
    const dowArr = dowNames.map((ja,i)=>({ja, i, net:0, n:0}));
    for (const t of trades) { const d=new Date(t.date+"T00:00:00").getDay(); dowArr[d].net+=t.pnl; dowArr[d].n++; }
    const byDow = dowArr.filter(d=>d.n>0);

    return { n, winCount:wins.length, lossCount:losses.length, evenCount:evens.length,
      winRate:n?Math.round(wins.length/n*100):0, net, avgWin, avgLoss,
      pf:gl?gw/gl:(gw?Infinity:0), avgR, expectancy, maxDD, byInst, byDow };
  }, [trades]);

  const equity = useMemo(() => { const o=[...trades].sort((a,b)=>(a.ts||a.date).localeCompare(b.ts||b.date)); let c=0; return o.map((t,i)=>{c+=t.pnl;return{i:i+1,cum:c};}); }, [trades]);

  const periodBar = (
    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
      <div className="seg" style={{ width:"auto" }}>
        {[["all","全期間"],["month","今月"],["lastMonth","先月"],["3m","直近3ヶ月"],["custom","カスタム"]].map(([k,label])=>(
          <button key={k} onClick={()=>setPeriod(k)} style={{ padding:"7px 13px", fontSize:13, background:period===k?C.cyan:"transparent", color:period===k?"#04121C":C.muted }}>{label}</button>
        ))}
      </div>
      {period==="custom" && (
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <input className="fj-input mono" type="date" value={customFrom} onChange={e=>setCustomFrom(e.target.value)} style={{ width:"auto", padding:"6px 8px", fontSize:12 }} />
          <span style={{ color:C.muted, fontSize:12 }}>〜</span>
          <input className="fj-input mono" type="date" value={customTo} onChange={e=>setCustomTo(e.target.value)} style={{ width:"auto", padding:"6px 8px", fontSize:12 }} />
        </div>
      )}
    </div>
  );

  if (allTrades.length === 0) return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      {periodBar}
      <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:"48px 20px", textAlign:"center" }}>
        <div style={{ fontSize:15, marginBottom:6 }}>まだ記録がありません</div>
        <div style={{ color:C.muted, fontSize:13 }}>カレンダーの日付から入力すると、ここに分析が出ます。</div>
      </div>
    </div>
  );

  const donut = [
    { name:"勝ち", value:s.winCount, fill:C.win },
    { name:"負け", value:s.lossCount, fill:C.loss },
    ...(s.evenCount?[{ name:"±0", value:s.evenCount, fill:C.muted }]:[]),
  ];

  if (trades.length === 0) return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      {periodBar}
      <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:"40px 20px", textAlign:"center", color:C.muted, fontSize:13 }}>
        この期間のトレードはありません。期間を変えてみてください。
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      {periodBar}
      {/* KPI cards */}
      <div>
        <Eyebrow>サマリー</Eyebrow>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
          <MiniCard label="純損益" value={money(s.net)} color={pnlColor(s.net)} big />
          <MiniCard label="期待値 / トレード" value={money(s.expectancy)} color={pnlColor(s.expectancy)} hint="1トレードあたり平均" />
          <MiniCard label="最大ドローダウン" value={money(s.maxDD)} color={s.maxDD<0?C.loss:C.muted} hint="ピークからの最大下落" />
          <MiniCard label="勝率" value={s.winRate+"%"} color={C.text} />
          <MiniCard label="プロフィットファクター" value={s.pf===Infinity?"∞":s.pf.toFixed(2)} color={s.pf>=1?C.win:C.loss} />
          <MiniCard label="平均R" value={s.avgR==null?"—":(s.avgR>=0?"+":"")+s.avgR.toFixed(2)+"R"} color={s.avgR==null?C.muted:pnlColor(s.avgR)} />
        </div>
      </div>

      {/* Equity + win/loss donut */}
      <div style={{ display:"grid", gridTemplateColumns:"1.7fr 1fr", gap:16 }}>
        <Panel title="資産推移（累積損益）">
          <div style={{ height:220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equity} margin={{ top:8, right:8, left:-12, bottom:0 }}>
                <defs>
                  <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C.cyan} stopOpacity={0.35}/>
                    <stop offset="100%" stopColor={C.cyan} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={C.border} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="i" stroke={C.muted} fontSize={11} tickLine={false} />
                <YAxis stroke={C.muted} fontSize={11} tickLine={false} tickFormatter={v=>money(v)} width={54} />
                <ReferenceLine y={0} stroke={C.muted} />
                <Tooltip contentStyle={{ background:C.panel2, border:`1px solid ${C.border}`, borderRadius:8, color:C.text }} formatter={v=>[money(v),"累積"]} labelFormatter={l=>`${l}件目`} />
                <Line type="monotone" dataKey="cum" stroke={C.cyan} strokeWidth={2.5} dot={false} fill="url(#eq)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="勝ち / 負けの内訳">
          <div style={{ display:"flex", alignItems:"center", gap:12 }}>
            <div style={{ width:150, height:150, position:"relative" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donut} dataKey="value" innerRadius={46} outerRadius={68} paddingAngle={2} stroke="none">
                    {donut.map((d,i)=><Cell key={i} fill={d.fill} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background:C.panel2, border:`1px solid ${C.border}`, borderRadius:8, color:C.text }} formatter={(v,n)=>[v+"件",n]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", pointerEvents:"none" }}>
                <span className="mono" style={{ fontSize:22, fontWeight:600 }}>{s.winRate}%</span>
                <span style={{ fontSize:10, color:C.muted }}>勝率</span>
              </div>
            </div>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:8 }}>
              <LegendRow color={C.win} label="勝ち" value={`${s.winCount}件`} />
              <LegendRow color={C.loss} label="負け" value={`${s.lossCount}件`} />
              {s.evenCount>0 && <LegendRow color={C.muted} label="±0" value={`${s.evenCount}件`} />}
              <div style={{ height:1, background:C.border, margin:"4px 0" }} />
              <LegendRow color={C.win} label="平均利益" value={money(s.avgWin)} mono />
              <LegendRow color={C.loss} label="平均損失" value={money(-s.avgLoss)} mono />
            </div>
          </div>
        </Panel>
      </div>

      {/* Instrument + weekday */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
        <Panel title="銘柄別の損益">
          <BreakdownBars data={s.byInst.map(x=>({label:x.inst, net:x.net, n:x.n}))} />
        </Panel>
        <Panel title="曜日別の損益">
          <BreakdownBars data={s.byDow.map(x=>({label:x.ja, net:x.net, n:x.n}))} />
        </Panel>
      </div>
    </div>
  );
}

function Eyebrow({ children }) {
  return <div style={{ fontSize:11, letterSpacing:".12em", textTransform:"uppercase", color:C.muted, marginBottom:10 }}>{children}</div>;
}
function LegendRow({ color, label, value, mono }) {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
      <div style={{ display:"flex", alignItems:"center", gap:7 }}>
        <span style={{ width:8, height:8, borderRadius:2, background:color }} />
        <span style={{ fontSize:12, color:C.muted }}>{label}</span>
      </div>
      <span className={mono?"mono":""} style={{ fontSize:12, fontWeight:600, color: mono?color:C.text }}>{value}</span>
    </div>
  );
}
function BreakdownBars({ data }) {
  if (!data.length) return <div style={{ color:C.muted, fontSize:13, padding:"20px 0", textAlign:"center" }}>データがありません</div>;
  const max = Math.max(1, ...data.map(d=>Math.abs(d.net)));
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
      {data.map((d,i)=>{
        const pct = Math.abs(d.net)/max*100; const pos = d.net>=0;
        return (
          <div key={i} style={{ display:"flex", alignItems:"center", gap:10 }}>
            <span className="mono" style={{ width:44, fontSize:12, color:C.text }}>{d.label}</span>
            <div style={{ flex:1, height:22, position:"relative", display:"flex", justifyContent:"center" }}>
              <div style={{ position:"absolute", top:0, bottom:0, left:"50%", width:1, background:C.border }} />
              <div style={{ position:"absolute", top:3, bottom:3, [pos?"left":"right"]:"50%", width:`${pct/2}%`,
                background: pos?C.win:C.loss, opacity:0.85, borderRadius:3 }} />
            </div>
            <span className="mono" style={{ width:64, textAlign:"right", fontSize:12, fontWeight:600, color:pnlColor(d.net) }}>{money(d.net)}</span>
          </div>
        );
      })}
    </div>
  );
}

function NavBtn({ children, onClick }) { return <button onClick={onClick} style={{ width:32, height:32, borderRadius:8, border:`1px solid ${C.border}`, background:C.panel, color:C.text, cursor:"pointer", fontSize:18, lineHeight:1, fontFamily:"inherit" }}>{children}</button>; }
function MiniStat({ label, value, color }) { return <div style={{ textAlign:"right" }}><div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:".06em" }}>{label}</div><div className="mono" style={{ fontSize:16, fontWeight:600, color }}>{value}</div></div>; }
function MiniCard({ label, value, color, big, hint }) { return <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:12, padding:"14px 16px" }}><div style={{ fontSize:11, letterSpacing:".06em", textTransform:"uppercase", color:C.muted, marginBottom:6 }}>{label}</div><div className="mono" style={{ fontSize:big?24:20, fontWeight:600, color }}>{value}</div>{hint && <div style={{ fontSize:10, color:C.muted, marginTop:4 }}>{hint}</div>}</div>; }
function Panel({ title, children }) { return <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:18 }}><div style={{ fontSize:13, fontWeight:600, marginBottom:14 }}>{title}</div>{children}</div>; }

function AccountsView({ accounts, persistAccounts, trades, seedDummy, clearAccountTrades, clearAllTrades }) {
  const [editing, setEditing] = useState(null);
  const [devAcct, setDevAcct] = useState(accounts[0]?.id || "");
  const blank = () => ({ id: uid(), name: "", broker: "none", feeMode: "included", commRate: 0, _new: true });
  const startNew = () => setEditing(blank());
  const save = () => {
    if (!editing.name.trim()) return;
    const clean = { id: editing.id, name: editing.name.trim(), broker: editing.broker, feeMode: editing.feeMode, commRate: Number(editing.commRate) || 0 };
    const exists = accounts.some(a => a.id === clean.id);
    persistAccounts(exists ? accounts.map(a => a.id === clean.id ? clean : a) : [...accounts, clean]);
    setEditing(null);
  };
  const remove = (id) => { persistAccounts(accounts.filter(a => a.id !== id)); if (editing && editing.id === id) setEditing(null); };
  const acctStats = (id) => { const ts = trades.filter(t => t.accountId === id); return { n: ts.length, net: ts.reduce((s,t)=>s+t.pnl,0) }; };

  return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr minmax(300px,360px)", gap:20, alignItems:"start" }}>
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div style={{ fontSize:14, fontWeight:600 }}>口座一覧</div>
          <button onClick={startNew} style={{ padding:"8px 14px", borderRadius:8, border:"none", background:C.cyan, color:"#04121C", fontWeight:700, cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>＋ 新しい口座</button>
        </div>
        {accounts.length === 0 ? (
          <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:12, padding:"32px 16px", textAlign:"center", color:C.muted, fontSize:13 }}>まだ口座がありません。「＋ 新しい口座」から作成してください。</div>
        ) : accounts.map(a => {
          const st = acctStats(a.id);
          const modeLabel = a.feeMode==="included" ? "手数料込みで入力" : a.feeMode==="manual" ? "手数料を手入力" : `自動（${BROKERS[a.broker]?.label||a.broker}）`;
          return (
            <div key={a.id} style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:12, padding:16, display:"flex", justifyContent:"space-between", alignItems:"center", gap:12 }}>
              <div style={{ minWidth:0 }}>
                <div style={{ fontSize:15, fontWeight:600, marginBottom:4 }}>{a.name}</div>
                <div style={{ fontSize:12, color:C.muted }}>{BROKERS[a.broker]?.label || a.broker} · {modeLabel}</div>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                <div style={{ textAlign:"right" }}>
                  <div className="mono" style={{ fontSize:15, fontWeight:600, color:pnlColor(st.net) }}>{st.n?money(st.net):"—"}</div>
                  <div style={{ fontSize:11, color:C.muted }}>{st.n}件</div>
                </div>
                <button onClick={()=>setEditing({ ...a })} style={{ background:"transparent", border:`1px solid ${C.border}`, color:C.text, borderRadius:8, padding:"6px 10px", cursor:"pointer", fontSize:12, fontFamily:"inherit" }}>編集</button>
              </div>
            </div>
          );
        })}
        <div style={{ fontSize:12, color:C.muted, lineHeight:1.6, marginTop:4 }}>
          Topstepのように同じ業者で複数口座を持てます。口座ごとに手数料の扱いを決めておけば、記録時は選ぶだけでシンプルに保てます。
        </div>

        {/* 開発用: 本番リリース時は削除 */}
        <div style={{ marginTop:8, border:`1px dashed ${C.border}`, borderRadius:12, padding:16, background:"rgba(224,167,62,.04)" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
            <span style={{ fontSize:11, fontWeight:700, letterSpacing:".1em", color:C.gold, textTransform:"uppercase" }}>開発用</span>
            <span style={{ fontSize:11, color:C.muted }}>リリース時に削除するダミーデータ生成</span>
          </div>
          <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
            <select className="fj-input" value={devAcct} onChange={e=>setDevAcct(e.target.value)} style={{ width:"auto", padding:"7px 10px", fontSize:13 }}>
              {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button onClick={()=>{ const a=accounts.find(x=>x.id===devAcct); if(a) seedDummy(a.id, a.broker); }}
              style={{ padding:"8px 14px", borderRadius:8, border:"none", background:C.gold, color:"#1a1200", fontWeight:700, cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>
              1ヶ月分を生成
            </button>
            <button onClick={()=>{ if(devAcct) clearAccountTrades(devAcct); }}
              style={{ padding:"8px 12px", borderRadius:8, border:`1px solid ${C.border}`, background:"transparent", color:C.muted, cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>
              この口座を消去
            </button>
            <button onClick={()=>clearAllTrades()}
              style={{ padding:"8px 12px", borderRadius:8, border:`1px solid ${C.loss}`, background:"transparent", color:C.loss, cursor:"pointer", fontSize:13, fontFamily:"inherit" }}>
              全消去
            </button>
          </div>
          <div style={{ fontSize:11, color:C.muted, marginTop:8, lineHeight:1.5 }}>
            RR付きのリアルなトレードを約1ヶ月分、選んだ口座に生成します（勝率54%前後・連勝連敗あり）。
          </div>
        </div>
      </div>

      {editing && (
        <div style={{ background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:20 }}>
          <div style={{ fontSize:13, fontWeight:600, color:C.cyan, marginBottom:16 }}>{editing._new ? "新しい口座" : "口座を編集"}</div>
          <label className="fj-label">口座名</label>
          <input className="fj-input" value={editing.name} onChange={e=>setEditing({ ...editing, name:e.target.value })} placeholder="例：Topstep 50K ①" style={{ marginBottom:14 }} />
          <label className="fj-label">ブローカー / プロップ</label>
          <select className="fj-input" value={editing.broker} onChange={e=>setEditing({ ...editing, broker:e.target.value })} style={{ marginBottom:14 }}>
            <optgroup label="プロップ">{Object.entries(BROKERS).filter(([,b])=>b.type==="prop").map(([k,b])=><option key={k} value={k}>{b.label}</option>)}</optgroup>
            <optgroup label="証券会社">{Object.entries(BROKERS).filter(([,b])=>b.type==="broker").map(([k,b])=><option key={k} value={k}>{b.label}</option>)}</optgroup>
            <optgroup label="その他">{Object.entries(BROKERS).filter(([,b])=>b.type==="-").map(([k,b])=><option key={k} value={k}>{b.label}</option>)}</optgroup>
          </select>
          <label className="fj-label">手数料の扱い</label>
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:14 }}>
            {[["included","手数料込みで記録","損益をそのまま入力（計算しない）"],["broker","ブローカーのデフォルト","銘柄×枚数で自動計算"],["manual","手入力","毎回この取引の手数料を入力"]].map(([v,t,d])=>(
              <button key={v} onClick={()=>setEditing({ ...editing, feeMode:v })} style={{ textAlign:"left", padding:"10px 12px", borderRadius:8, cursor:"pointer", fontFamily:"inherit",
                border:`1px solid ${editing.feeMode===v?C.cyan:C.border}`, background:editing.feeMode===v?"rgba(79,195,247,.1)":"transparent", color:C.text }}>
                <div style={{ fontSize:13, fontWeight:600 }}>{t}</div>
                <div style={{ fontSize:11, color:C.muted }}>{d}</div>
              </button>
            ))}
          </div>
          {editing.feeMode==="broker" && (
            <div style={{ fontSize:12, color:C.muted, marginBottom:14, lineHeight:1.5 }}>
              目安：ミニ ${BROKERS[editing.broker]?.rt}/枚、マイクロ ${BROKERS[editing.broker]?.rtMicro}/枚（往復）。実際の値は各社で確認を。
            </div>
          )}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={save} disabled={!editing.name.trim()} style={{ flex:1, padding:12, borderRadius:10, border:"none", cursor:editing.name.trim()?"pointer":"not-allowed", background:editing.name.trim()?C.cyan:C.border, color:editing.name.trim()?"#04121C":C.muted, fontWeight:700, fontFamily:"inherit" }}>保存</button>
            {!editing._new && <button onClick={()=>remove(editing.id)} style={{ padding:"12px 14px", borderRadius:10, border:`1px solid ${C.loss}`, background:"transparent", color:C.loss, cursor:"pointer", fontFamily:"inherit" }}>削除</button>}
            <button onClick={()=>setEditing(null)} style={{ padding:"12px 14px", borderRadius:10, border:`1px solid ${C.border}`, background:"transparent", color:C.muted, cursor:"pointer", fontFamily:"inherit" }}>閉じる</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- シェア用の成績カード ----
const SHARE_BG = {
  ink:    { label: "インク", css: "radial-gradient(120% 120% at 20% 0%, #16323f 0%, #0E1417 55%, #080d10 100%)" },
  castle: { label: "城シルエット", css: "linear-gradient(180deg, #0d2530 0%, #0E1417 70%)" },
  cyan:   { label: "シアン グロウ", css: "radial-gradient(90% 90% at 80% 10%, #1d5f86 0%, #0f2734 45%, #0a1418 100%)" },
  aurora: { label: "オーロラ", css: "linear-gradient(135deg, #0a1418 0%, #10303a 40%, #1a4a5e 70%, #0a1418 100%)" },
  mono:   { label: "モノクロ", css: "linear-gradient(180deg, #1a1f22 0%, #0c0f11 100%)" },
};

function ShareView({ trades, account }) {
  const [scope, setScope] = useState("day");   // day | week | month | account
  const [bg, setBg] = useState("cyan");
  const [anchor, setAnchor] = useState(todayStr());
  const cardRef = React.useRef(null);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const [motion, setMotion] = useState("countup"); // countup | fade | glow | slip | none
  const [showSettings, setShowSettings] = useState(false);
  const [playKey, setPlayKey] = useState(0); // モーション再生のトリガー
  const [customBg, setCustomBg] = useState(null); // { type:'image'|'video', url }
  const fileRef = React.useRef(null);

  const onPickFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const type = f.type.startsWith("video") ? "video" : "image";
    setCustomBg({ type, url });
  };

  const range = useMemo(() => {
    const d = new Date(anchor + "T00:00:00");
    if (scope === "day") return { from: anchor, to: anchor, label: anchor };
    if (scope === "week") { const dow = d.getDay(); const s = new Date(d); s.setDate(d.getDate()-dow); const e = new Date(s); e.setDate(s.getDate()+6); return { from: ymd(s), to: ymd(e), label: `${ymd(s)} 〜 ${ymd(e)}` }; }
    if (scope === "month") { const s = new Date(d.getFullYear(), d.getMonth(), 1); const e = new Date(d.getFullYear(), d.getMonth()+1, 0); return { from: ymd(s), to: ymd(e), label: d.toLocaleDateString("ja-JP",{year:"numeric",month:"long"}) }; }
    return { from: "0000", to: "9999", label: "口座合計" };
  }, [scope, anchor]);

  const sel = useMemo(() => trades.filter(t => t.date >= range.from && t.date <= range.to), [trades, range]);
  const stat = useMemo(() => {
    const n = sel.length; const wins = sel.filter(t=>t.pnl>0);
    const net = sel.reduce((a,t)=>a+t.pnl,0);
    const withR = sel.filter(t=>t.r!=null); const totR = withR.reduce((a,t)=>a+t.r,0);
    return { n, net, winRate: n?Math.round(wins.length/n*100):0, totR: withR.length?totR:null };
  }, [sel]);

  const scopeLabel = { day:"DAILY", week:"WEEKLY", month:"MONTHLY", account:"ACCOUNT" }[scope];

  const download = async () => {
    setBusy(true);
    try {
      let mod = window.htmlToImage;
      if (!mod) { mod = await import("https://esm.sh/html-to-image@1.11.11"); }
      const node = cardRef.current;
      const dataUrl = await mod.toPng(node, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement("a");
      a.download = `SIRO_${scope}_${range.from}.png`; a.href = dataUrl; a.click();
    } catch (e) { console.error(e); alert("画像の書き出しに失敗しました。実機（公開後）でお試しください。"); }
    setBusy(false);
  };

  const renderCard = (innerRef, live) => {
    const motionClass = live && motion==="fade" ? "m-fade" : live && motion==="slip" ? "m-slip" : live && motion==="glow" ? "m-glow" : "";
    const useCount = live && motion==="countup";
    const pnlNode = useCount
      ? <CountUpNum value={stat.net} playKey={playKey} active={true} format={(v)=>(v>=0?"+":"")+money(v)} />
      : <>{stat.net>=0?"+":""}{money(stat.net)}</>;
    return (
    <div ref={innerRef} style={{ width:"100%", aspectRatio:"16 / 10", borderRadius:20, overflow:"hidden", position:"relative", background: SHARE_BG[bg].css, border:`1px solid ${C.border}` }}>
      {customBg && customBg.type==="image" && (
        <img src={customBg.url} alt="" style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"cover" }} />
      )}
      {customBg && customBg.type==="video" && (
        <video src={customBg.url} autoPlay loop muted playsInline style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"cover" }} />
      )}
      {customBg && <div style={{ position:"absolute", inset:0, background:"linear-gradient(180deg, rgba(6,10,12,.35) 0%, rgba(6,10,12,.55) 100%)" }} />}
      <div style={{ position:"absolute", right:-30, bottom:-40, width:280, height:280, opacity:0.06, background:`radial-gradient(circle at center, ${C.cyan} 0%, transparent 60%)` }} />
      <div style={{ position:"absolute", inset:0, padding:"28px 30px", display:"flex", flexDirection:"column", justifyContent:"space-between" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
          <div>
            <div className="siro-logo" style={{ fontSize:26 }}>SIRO</div>
            <div style={{ fontSize:10, letterSpacing:".2em", color:"rgba(232,237,239,.5)", marginTop:2 }}>{scopeLabel} REPORT</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontSize:12, color:"rgba(232,237,239,.75)" }}>{account?account.name:""}</div>
            <div style={{ fontSize:11, color:"rgba(232,237,239,.4)" }}>{range.label}</div>
          </div>
        </div>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:11, letterSpacing:".18em", color:"rgba(232,237,239,.5)", marginBottom:6 }}>NET P&L</div>
          <div key={playKey} className={"mono "+motionClass} style={{ fontSize:"clamp(40px, 9vw, 68px)", fontWeight:700, lineHeight:1, color: stat.net>0?C.cyan:stat.net<0?C.loss:C.text, textShadow: stat.net>0 && motion!=="glow" ?`0 0 24px rgba(79,195,247,.45)`:"none" }}>
            {pnlNode}
          </div>
        </div>
        <div style={{ display:"flex", justifyContent:"space-around", borderTop:`1px solid rgba(255,255,255,.08)`, paddingTop:14 }}>
          <ShareStat label="トレード" value={stat.n} />
          <ShareStat label="勝率" value={stat.n?stat.winRate+"%":"—"} />
          <ShareStat label="合計R" value={stat.totR==null?"—":(stat.totR>=0?"+":"")+stat.totR.toFixed(1)+"R"} accent={stat.totR!=null && stat.totR>=0} />
        </div>
      </div>
    </div>
    );
  };

  return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr minmax(280px,320px)", gap:20, alignItems:"start" }}>
      {/* カード本体（クリックで拡大） */}
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:8 }}>
        <div onClick={()=>{ setFull(true); setPlayKey(k=>k+1); }} style={{ width:"100%", maxWidth:520, cursor:"zoom-in" }}>
          {renderCard(cardRef, false)}
        </div>
        <div style={{ fontSize:11, color:C.muted }}>カードをタップで拡大</div>
      </div>

      {/* コントロール */}
      <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
        <div>
          <Eyebrow>期間</Eyebrow>
          <div className="seg" style={{ width:"100%" }}>
            {[["day","1日"],["week","1週間"],["month","1ヶ月"],["account","口座合計"]].map(([k,l])=>(
              <button key={k} onClick={()=>setScope(k)} style={{ padding:"9px 6px", fontSize:13, background:scope===k?C.cyan:"transparent", color:scope===k?"#04121C":C.muted }}>{l}</button>
            ))}
          </div>
          {scope!=="account" && (
            <input className="fj-input mono" type="date" value={anchor} onChange={e=>setAnchor(e.target.value)} style={{ marginTop:10 }} />
          )}
        </div>

        <div style={{ fontSize:12, color:C.muted, lineHeight:1.6 }}>
          カードをタップ → 拡大画面の <span style={{ color:C.cyan }}>⚙</span> から、背景や登場モーションを変更できます。
        </div>

        <button onClick={download} disabled={busy} style={{ padding:13, borderRadius:10, border:"none", cursor:busy?"wait":"pointer", background:C.cyan, color:"#04121C", fontWeight:700, fontSize:15, fontFamily:"inherit" }}>
          {busy ? "書き出し中…" : "画像をダウンロード"}
        </button>
      </div>

      {/* フルスクリーン表示 */}
      {full && (
        <div onClick={()=>{ setFull(false); setShowSettings(false); }} style={{ position:"fixed", inset:0, zIndex:50, background:"rgba(6,10,12,.92)", backdropFilter:"blur(6px)", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:18, padding:24 }}>
          {/* 上部バー: 設定(歯車) と 閉じる */}
          <div style={{ position:"absolute", top:18, right:22, display:"flex", gap:14, alignItems:"center" }}>
            <button title="設定" onClick={(e)=>{ e.stopPropagation(); setShowSettings(s=>!s); }} style={{ background:"transparent", border:"none", color: showSettings?C.cyan:"rgba(232,237,239,.7)", fontSize:22, cursor:"pointer", lineHeight:1 }}>⚙</button>
            <button title="閉じる" onClick={()=>{ setFull(false); setShowSettings(false); }} style={{ background:"transparent", border:"none", color:"#E8EDEF", fontSize:26, cursor:"pointer", lineHeight:1 }}>×</button>
          </div>

          <div onClick={e=>e.stopPropagation()} style={{ width:"min(92vw, 860px)" }}>
            {renderCard(null, true)}
          </div>

          {/* 設定パネル（歯車で開閉・普段は隠れてる） */}
          {showSettings && (
            <div onClick={e=>e.stopPropagation()} style={{ width:"min(92vw, 860px)", background:C.panel, border:`1px solid ${C.border}`, borderRadius:14, padding:16 }}>
              <Eyebrow>背景</Eyebrow>
              <input ref={fileRef} type="file" accept="image/*,video/*" onChange={onPickFile} style={{ display:"none" }} />
              <div style={{ display:"flex", gap:8, marginBottom:12 }}>
                <button onClick={()=>fileRef.current && fileRef.current.click()} style={{ flex:1, padding:"12px", borderRadius:10, border:`1px dashed ${C.cyan}`, background:"rgba(79,195,247,.08)", color:C.cyan, cursor:"pointer", fontFamily:"inherit", fontWeight:600, fontSize:14 }}>
                  ＋ 画像・動画を選ぶ
                </button>
                {customBg && (
                  <button onClick={()=>setCustomBg(null)} style={{ padding:"12px 14px", borderRadius:10, border:`1px solid ${C.border}`, background:"transparent", color:C.muted, cursor:"pointer", fontFamily:"inherit", fontSize:13 }}>
                    外す
                  </button>
                )}
              </div>
              {customBg && <div style={{ fontSize:11, color:C.cyan, marginBottom:12 }}>✓ {customBg.type==="video"?"動画":"画像"}を背景に設定中（下のプリセットを押すと戻ります）</div>}
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(120px, 1fr))", gap:8, marginBottom:16 }}>
                {Object.entries(SHARE_BG).map(([k,v])=>(
                  <button key={k} onClick={()=>{ setBg(k); setCustomBg(null); }} style={{ height:48, borderRadius:10, cursor:"pointer", position:"relative", overflow:"hidden",
                    border:`2px solid ${(!customBg && bg===k)?C.cyan:C.border}`, background:v.css, color:"#E8EDEF", fontFamily:"inherit", fontSize:11, fontWeight:600,
                    display:"flex", alignItems:"flex-end", padding:"6px 8px" }}>{v.label}</button>
                ))}
              </div>
              <Eyebrow>数字の登場モーション</Eyebrow>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {[["countup","カウントアップ"],["fade","フェードイン"],["glow","グロー"],["slip","スリップイン"],["none","なし"]].map(([k,l])=>(
                  <button key={k} onClick={()=>{ setMotion(k); setPlayKey(p=>p+1); }} style={{ padding:"8px 14px", borderRadius:20, cursor:"pointer", fontFamily:"inherit", fontSize:13, fontWeight:500,
                    border:`1px solid ${motion===k?C.cyan:C.border}`, background:motion===k?"rgba(79,195,247,.12)":"transparent", color:motion===k?C.cyan:C.muted }}>{l}</button>
                ))}
              </div>
              <button onClick={()=>setPlayKey(p=>p+1)} style={{ marginTop:12, padding:"7px 14px", borderRadius:8, border:`1px solid ${C.border}`, background:"transparent", color:C.text, cursor:"pointer", fontFamily:"inherit", fontSize:13 }}>▷ もう一度再生</button>
            </div>
          )}

          <div style={{ display:"flex", gap:10 }}>
            <button onClick={(e)=>{ e.stopPropagation(); download(); }} disabled={busy} style={{ padding:"11px 20px", borderRadius:10, border:"none", cursor:busy?"wait":"pointer", background:C.cyan, color:"#04121C", fontWeight:700, fontFamily:"inherit" }}>{busy?"書き出し中…":"画像をダウンロード"}</button>
            <button onClick={()=>{ setFull(false); setShowSettings(false); }} style={{ padding:"11px 20px", borderRadius:10, border:`1px solid ${C.border}`, background:"transparent", color:C.muted, cursor:"pointer", fontFamily:"inherit" }}>閉じる</button>
          </div>
          <div style={{ fontSize:12, color:"rgba(232,237,239,.4)" }}>⚙ で登場モーションを変更・背景の外側タップで閉じる</div>
        </div>
      )}
    </div>
  );
}
function ShareStat({ label, value, accent }) {
  return (
    <div style={{ textAlign:"center" }}>
      <div className="mono" style={{ fontSize:18, fontWeight:600, color: accent?C.cyan:"#E8EDEF" }}>{value}</div>
      <div style={{ fontSize:10, letterSpacing:".1em", color:"rgba(232,237,239,.45)", marginTop:2 }}>{label}</div>
    </div>
  );
}

// カウントアップする数字（playKeyが変わると再生）
function CountUpNum({ value, playKey, active, format }) {
  const [disp, setDisp] = useState(active ? 0 : value);
  useEffect(() => {
    if (!active) { setDisp(value); return; }
    let raf; const dur = 1100; const start = performance.now(); const from = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisp(from + (value - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, playKey, active]);
  return <>{format(Math.round(disp))}</>;
}
