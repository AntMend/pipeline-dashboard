import { useState, useMemo, useCallback } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, PieChart, Pie, AreaChart, Area } from "recharts";

/* ═══════════════════════════════════════════════════════════
   PIPELINE INTELLIGENCE DASHBOARD
   Real data engine — every input shapes the simulation
   ═══════════════════════════════════════════════════════════ */

const C = {
  bg: "#080b12", card: "#0f1219", cardAlt: "#111827", border: "#1e2533",
  text: "#c8cdd7", muted: "#6b7280", bright: "#f0f2f5",
  green: "#10b981", greenDim: "rgba(16,185,129,0.12)",
  blue: "#3b82f6", blueDim: "rgba(59,130,246,0.12)",
  amber: "#f59e0b", amberDim: "rgba(245,158,11,0.12)",
  red: "#ef4444", redDim: "rgba(239,68,68,0.12)",
  purple: "#8b5cf6", purpleDim: "rgba(139,92,246,0.12)",
  cyan: "#06b6d4", cyanDim: "rgba(6,182,212,0.12)",
};

// ── Industry benchmark profiles (B2B SaaS real-world approximations) ──
const VERTICAL_PROFILES = {
  "SaaS / Tech": { winRate: 27, cycleDays: 35, losses: { Competitor: 30, Price: 22, "No Decision": 20, "Feature Gap": 15, Timing: 13 }},
  "Healthcare": { winRate: 18, cycleDays: 65, losses: { Timing: 28, "No Decision": 30, Compliance: 20, Price: 12, "Champion Left": 10 }},
  "Financial Services": { winRate: 21, cycleDays: 55, losses: { "No Decision": 32, Competitor: 24, Price: 20, Compliance: 14, Timing: 10 }},
  "Manufacturing": { winRate: 19, cycleDays: 50, losses: { Price: 35, Timing: 25, "Feature Gap": 18, "No Decision": 12, Competitor: 10 }},
  "Retail / E-commerce": { winRate: 24, cycleDays: 30, losses: { Price: 28, Competitor: 25, Timing: 20, "Feature Gap": 15, "No Decision": 12 }},
  "Education": { winRate: 22, cycleDays: 45, losses: { Budget: 30, Timing: 25, "No Decision": 20, "Feature Gap": 15, Competitor: 10 }},
};

const PRODUCT_DEFAULTS = [
  { name: "Starter", winRate: 32, cycleDays: 22, dealMin: 5000, dealMax: 25000 },
  { name: "Professional", winRate: 24, cycleDays: 40, dealMin: 25000, dealMax: 75000 },
  { name: "Enterprise", winRate: 15, cycleDays: 65, dealMin: 75000, dealMax: 250000 },
];

const LOSS_COLORS = { Competitor: C.red, Price: C.amber, "No Decision": C.muted, "Feature Gap": C.purple, Timing: C.blue, Compliance: C.cyan, "Champion Left": C.red, Budget: C.amber };

// ── Helpers ──
const fmt = v => v >= 1e6 ? `$${(v/1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v/1e3).toFixed(0)}K` : `$${Math.round(v)}`;
const fmtFull = v => `$${Math.round(v).toLocaleString()}`;
const gauss = (m=0,s=1) => { const u=1-Math.random(), v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)*s+m; };
const pick = (weights) => { const entries=Object.entries(weights); const total=entries.reduce((s,[,w])=>s+w,0); let r=Math.random()*total; for(const [k,w] of entries){r-=w;if(r<=0)return k;} return entries[entries.length-1][0]; };
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));

// ═══ DATA ENGINE ═══
function generateDeals(config) {
  const { company, verticals, products, reps, lossReasons, dealCount=200 } = config;
  const deals = [];
  const today = new Date();
  const vertKeys = Object.keys(verticals);
  const prodKeys = products.map(p=>p.name);
  
  for (let i = 0; i < dealCount; i++) {
    // Pick random vertical, product, rep
    const vertName = vertKeys[Math.floor(Math.random()*vertKeys.length)];
    const vert = verticals[vertName];
    const prod = products[Math.floor(Math.random()*products.length)];
    const rep = reps[Math.floor(Math.random()*reps.length)];
    
    // Rep ramp modifier (months since start)
    const repMonths = Math.max(0, (today - new Date(rep.startDate)) / (30*24*60*60*1000));
    const rampMod = repMonths >= 12 ? 1.0 : repMonths >= 6 ? 0.75 : repMonths >= 3 ? 0.5 : 0.3;
    
    // Effective win rate = vertical × (product / baseline) × ramp
    const baseline = 25; // baseline product WR for normalization
    const effectiveWR = clamp(vert.winRate * (prod.winRate / baseline) * rampMod, 2, 95) / 100;
    
    // Effective cycle = blend of vertical + product with noise
    const baseCycle = (vert.cycleDays + prod.cycleDays) / 2;
    const effectiveCycle = Math.max(5, baseCycle * (1 + gauss(0, 0.2)));
    
    // Deal value from product range with gaussian
    const midVal = (prod.dealMin + prod.dealMax) / 2;
    const spread = (prod.dealMax - prod.dealMin) / 4;
    const dealValue = Math.max(prod.dealMin * 0.5, midVal + gauss(0, spread));
    
    // Deal band
    const band = dealValue < 25000 ? "SMB" : dealValue < 75000 ? "Mid-Market" : "Enterprise";
    
    // Deal lifecycle — ageRatio determines where in the funnel this deal sits
    // 0–0.25 = Discovery, 0.25–0.5 = Qualification, 0.5–0.75 = Proposal, 0.75–1.0 = Negotiation
    // Past 1.0 = deal has had enough time to close (won or lost based on effectiveWR)
    const ageRatio = Math.random() * 1.4;
    const ageDays = Math.round(ageRatio * effectiveCycle);
    
    let stage, won = false, lossReason = null;
    
    if (ageRatio >= 1.0) {
      // Matured — closed one way or another
      won = Math.random() < effectiveWR;
      stage = won ? "Closed Won" : "Closed Lost";
    } else if (ageRatio > 0.75) {
      // Late stage — some stall/ghost out here
      if (Math.random() < 0.15) { stage = "Closed Lost"; }
      else { stage = "Negotiation"; }
    } else if (ageRatio > 0.5) {
      // Mid stage — early disqualifications
      if (Math.random() < 0.10) { stage = "Closed Lost"; }
      else { stage = "Proposal"; }
    } else if (ageRatio > 0.25) {
      stage = "Qualification";
    } else {
      stage = "Discovery";
    }
    
    // Loss reason for all closed-lost deals
    if (stage === "Closed Lost") {
      const bandAdj = { ...vert.losses };
      if (band === "Enterprise") { bandAdj.Price = (bandAdj.Price||0) * 1.4; bandAdj["No Decision"] = (bandAdj["No Decision"]||0) * 1.3; }
      if (band === "SMB") { bandAdj.Competitor = (bandAdj.Competitor||0) * 1.3; }
      lossReason = pick(bandAdj);
    }
    
    // Created date
    const createdDate = new Date(today);
    createdDate.setDate(createdDate.getDate() - ageDays - Math.floor(Math.random()*30));
    
    deals.push({
      id: i+1,
      name: `${vertName.split("/")[0].trim()}-${prod.name.charAt(0)}${String(i+1).padStart(3,"0")}`,
      rep: rep.name,
      vertical: vertName,
      product: prod.name,
      band,
      value: Math.round(dealValue),
      stage,
      won,
      lossReason,
      ageDays,
      cycleDays: Math.round(effectiveCycle),
      effectiveWR: Math.round(effectiveWR * 100),
      created: createdDate.toISOString().split("T")[0],
    });
  }
  return deals;
}

// ═══ ANALYTICS ENGINE ═══
function analyzeDeals(deals) {
  const closed = deals.filter(d => d.stage === "Closed Won" || d.stage === "Closed Lost");
  const won = deals.filter(d => d.stage === "Closed Won");
  const lost = deals.filter(d => d.stage === "Closed Lost");
  const open = deals.filter(d => !d.stage.startsWith("Closed"));
  
  const totalPipeline = open.reduce((s,d) => s + d.value, 0);
  const avgDealSize = open.length ? totalPipeline / open.length : 0;
  const winRate = closed.length ? (won.length / closed.length * 100) : 0;
  const avgCycle = won.length ? won.reduce((s,d) => s + d.ageDays, 0) / won.length : 0;
  const wonRevenue = won.reduce((s,d) => s + d.value, 0);
  const lostRevenue = lost.reduce((s,d) => s + d.value, 0);
  
  // Pipeline velocity = (# deals × avg value × win rate) / avg cycle
  const velocity = avgCycle > 0 ? (open.length * avgDealSize * (winRate/100)) / avgCycle : 0;
  
  // By stage
  const stages = ["Discovery","Qualification","Proposal","Negotiation","Closed Won","Closed Lost"];
  const byStage = stages.map(s => {
    const ds = deals.filter(d => d.stage === s);
    return { name: s, count: ds.length, value: ds.reduce((sum,d) => sum+d.value, 0) };
  });
  
  // By vertical
  const verticals = [...new Set(deals.map(d=>d.vertical))];
  const byVertical = verticals.map(v => {
    const ds = deals.filter(d => d.vertical === v);
    const vWon = ds.filter(d => d.stage === "Closed Won");
    const vClosed = ds.filter(d => d.stage.startsWith("Closed"));
    return { name: v.split("/")[0].trim(), fullName: v, count: ds.length, value: ds.reduce((s,d)=>s+d.value,0), winRate: vClosed.length ? (vWon.length/vClosed.length*100) : 0, avgCycle: vWon.length ? vWon.reduce((s,d)=>s+d.ageDays,0)/vWon.length : 0 };
  });
  
  // By product  
  const prods = [...new Set(deals.map(d=>d.product))];
  const byProduct = prods.map(p => {
    const ds = deals.filter(d => d.product === p);
    const pWon = ds.filter(d => d.stage === "Closed Won");
    const pClosed = ds.filter(d => d.stage.startsWith("Closed"));
    return { name: p, count: ds.length, value: ds.reduce((s,d)=>s+d.value,0), winRate: pClosed.length ? (pWon.length/pClosed.length*100) : 0 };
  });
  
  // By rep
  const repNames = [...new Set(deals.map(d=>d.rep))];
  const byRep = repNames.map(r => {
    const ds = deals.filter(d => d.rep === r);
    const rWon = ds.filter(d => d.stage === "Closed Won");
    const rClosed = ds.filter(d => d.stage.startsWith("Closed"));
    const rOpen = ds.filter(d => !d.stage.startsWith("Closed"));
    return { name: r, deals: ds.length, pipeline: rOpen.reduce((s,d)=>s+d.value,0), closed: rWon.reduce((s,d)=>s+d.value,0), winRate: rClosed.length ? (rWon.length/rClosed.length*100) : 0 };
  }).sort((a,b) => b.closed - a.closed);
  
  // Loss reasons
  const lossDeals = deals.filter(d => d.lossReason);
  const lossMap = {};
  lossDeals.forEach(d => { lossMap[d.lossReason] = (lossMap[d.lossReason]||0) + 1; });
  const byLoss = Object.entries(lossMap).map(([name, count]) => ({ name, count, pct: Math.round(count/lossDeals.length*100) })).sort((a,b) => b.count - a.count);
  
  // Monthly trend (last 6 months simulated)
  const monthly = Array.from({length:6},(_,i) => {
    const month = new Date(); month.setMonth(month.getMonth()-5+i);
    const mLabel = month.toLocaleString("en",{month:"short"});
    const mWon = won.filter(() => Math.random() < 0.16); // distribute roughly
    const mVal = mWon.reduce((s,d) => s + d.value * (0.5 + Math.random()), 0) / Math.max(1, mWon.length) * (3 + Math.random()*4);
    return { name: mLabel, revenue: Math.round(mVal), pipeline: Math.round(mVal * (2 + Math.random())) };
  });
  
  return { totalPipeline, avgDealSize, winRate, avgCycle, wonRevenue, lostRevenue, velocity, byStage, byVertical, byProduct, byRep, byLoss, monthly, openDeals: open.length, totalDeals: deals.length };
}

// ═══ UI COMPONENTS ═══
const Tip = ({active,payload,label}) => {
  if(!active||!payload?.length) return null;
  return <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 14px",fontSize:12}}>
    <div style={{color:C.muted,marginBottom:6,fontWeight:600}}>{label}</div>
    {payload.map((p,i) => <div key={i} style={{display:"flex",gap:8,alignItems:"center",marginBottom:2}}>
      <span style={{width:8,height:8,borderRadius:"50%",background:p.color||p.fill,display:"inline-block"}}/>
      <span style={{color:C.text}}>{p.name}: <strong style={{color:C.bright}}>{typeof p.value==="number"&&p.value>999?fmt(p.value):p.value}{p.unit||""}</strong></span>
    </div>)}
  </div>;
};

// ═══ WIZARD ═══
function Wizard({ onComplete }) {
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState({ name: "", target: 1000000 });
  const [selectedVerts, setSelectedVerts] = useState(["SaaS / Tech"]);
  const [vertOverrides, setVertOverrides] = useState({});
  const [expandedVert, setExpandedVert] = useState(null);
  const [products, setProducts] = useState(PRODUCT_DEFAULTS.map(p=>({...p})));
  const [expandedProd, setExpandedProd] = useState(null);
  const [reps, setReps] = useState([
    { name: "Sarah Chen", startDate: "2024-01-15" },
    { name: "Mike Rodriguez", startDate: "2025-06-01" },
    { name: "Lisa Park", startDate: "2024-08-20" },
    { name: "James Wilson", startDate: "2025-11-01" },
  ]);
  const [dealCount, setDealCount] = useState(200);
  
  const getVertProfile = (name) => {
    const base = VERTICAL_PROFILES[name];
    const over = vertOverrides[name] || {};
    return { ...base, ...over, losses: { ...base.losses, ...(over.losses||{}) }};
  };
  
  const steps = ["Company", "Verticals", "Products", "Reps", "Launch"];
  
  const canNext = step === 0 ? company.name.length > 0 
    : step === 1 ? selectedVerts.length > 0
    : step === 2 ? products.length > 0 && products.every(p=>p.name)
    : step === 3 ? reps.length > 0 && reps.every(r=>r.name&&r.startDate)
    : true;
  
  const handleLaunch = () => {
    const verts = {};
    selectedVerts.forEach(v => { verts[v] = getVertProfile(v); });
    onComplete({ company, verticals: verts, products, reps, dealCount });
  };
  
  const inp = { background:"rgba(255,255,255,0.04)", border:`1px solid ${C.border}`, borderRadius:8, color:C.bright, padding:"10px 14px", fontSize:14, width:"100%", outline:"none", fontFamily:"'DM Sans',sans-serif" };
  const lbl = { fontSize:11, color:C.muted, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.06em", marginBottom:6 };
  
  return <div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Sans',-apple-system,sans-serif",padding:24}}>
    <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&display=swap');*{box-sizing:border-box;}input:focus,select:focus{border-color:${C.blue}!important;outline:none;}::-webkit-scrollbar{width:6px}::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}`}</style>
    <div style={{width:"100%",maxWidth:640}}>
      {/* Progress */}
      <div style={{display:"flex",gap:4,marginBottom:32}}>
        {steps.map((s,i) => <div key={i} style={{flex:1,display:"flex",flexDirection:"column",gap:6,alignItems:"center"}}>
          <div style={{height:3,width:"100%",borderRadius:2,background:i<=step?C.green:"rgba(255,255,255,0.06)",transition:"all 0.3s"}}/>
          <span style={{fontSize:11,color:i<=step?C.green:C.muted,fontWeight:500}}>{s}</span>
        </div>)}
      </div>
      
      {/* Step 0: Company */}
      {step===0 && <div>
        <h2 style={{color:C.bright,fontSize:24,fontWeight:700,margin:"0 0 6px"}}>Company Setup</h2>
        <p style={{color:C.muted,fontSize:14,margin:"0 0 28px"}}>Basic info to contextualize your pipeline</p>
        <div style={{display:"flex",flexDirection:"column",gap:20}}>
          <div><div style={lbl}>Company Name</div><input style={inp} value={company.name} onChange={e=>setCompany(p=>({...p,name:e.target.value}))} placeholder="Acme Corp"/></div>
          <div><div style={lbl}>Quarterly Revenue Target ($)</div><input style={{...inp,fontFamily:"'DM Mono',monospace"}} type="number" value={company.target} onChange={e=>setCompany(p=>({...p,target:Number(e.target.value)||0}))}/></div>
          <div><div style={lbl}>Number of Deals to Simulate</div><input style={{...inp,fontFamily:"'DM Mono',monospace"}} type="number" value={dealCount} onChange={e=>setDealCount(clamp(Number(e.target.value)||50,50,500))}/><p style={{fontSize:11,color:C.muted,marginTop:4}}>50–500. More deals = richer patterns, slower generation.</p></div>
        </div>
      </div>}
      
      {/* Step 1: Verticals */}
      {step===1 && <div>
        <h2 style={{color:C.bright,fontSize:24,fontWeight:700,margin:"0 0 6px"}}>Industry Verticals</h2>
        <p style={{color:C.muted,fontSize:14,margin:"0 0 28px"}}>Select markets you sell into. Each has real B2B benchmarks — override with your data if you have it.</p>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {Object.entries(VERTICAL_PROFILES).map(([name, prof]) => {
            const sel = selectedVerts.includes(name);
            const expanded = expandedVert === name;
            const profile = getVertProfile(name);
            return <div key={name} style={{background:sel?C.card:"transparent",border:`1px solid ${sel?C.border:"rgba(255,255,255,0.06)"}`,borderRadius:10,overflow:"hidden",transition:"all 0.2s"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,padding:"12px 16px",cursor:"pointer"}} onClick={()=>setSelectedVerts(p=>p.includes(name)?p.filter(v=>v!==name):[...p,name])}>
                <div style={{width:20,height:20,borderRadius:6,border:`2px solid ${sel?C.green:C.border}`,background:sel?C.green:"transparent",display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s",flexShrink:0}}>
                  {sel && <span style={{color:"#fff",fontSize:13,fontWeight:700}}>✓</span>}
                </div>
                <div style={{flex:1}}>
                  <div style={{color:C.bright,fontWeight:600,fontSize:14}}>{name}</div>
                  <div style={{color:C.muted,fontSize:12}}>WR {profile.winRate}% · {profile.cycleDays}d cycle</div>
                </div>
                {sel && <button onClick={e=>{e.stopPropagation();setExpandedVert(expanded?null:name)}} style={{background:"rgba(255,255,255,0.04)",border:`1px solid ${C.border}`,borderRadius:6,color:C.muted,fontSize:11,padding:"4px 10px",cursor:"pointer",fontWeight:500}}>{expanded?"Close":"Adjust"}</button>}
              </div>
              {sel && expanded && <div style={{padding:"0 16px 16px",borderTop:`1px solid ${C.border}`}}>
                <p style={{fontSize:11,color:C.amber,margin:"12px 0 14px",lineHeight:1.5}}>⚠ These are industry benchmarks. Override with your own data if you have it.</p>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:14}}>
                  <div><div style={lbl}>Win Rate %</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={profile.winRate} onChange={e=>{const v=Number(e.target.value);setVertOverrides(p=>({...p,[name]:{...(p[name]||{}),winRate:clamp(v,1,99)}}));}}/></div>
                  <div><div style={lbl}>Avg Cycle (days)</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={profile.cycleDays} onChange={e=>{const v=Number(e.target.value);setVertOverrides(p=>({...p,[name]:{...(p[name]||{}),cycleDays:clamp(v,5,365)}}));}}/></div>
                </div>
                <div style={lbl}>Loss Distribution</div>
                <div style={{display:"flex",flexDirection:"column",gap:6}}>
                  {Object.entries(profile.losses).map(([reason, weight]) => <div key={reason} style={{display:"flex",alignItems:"center",gap:10}}>
                    <span style={{width:110,fontSize:12,color:C.text}}>{reason}</span>
                    <div style={{flex:1,height:6,background:"rgba(255,255,255,0.06)",borderRadius:3}}><div style={{width:`${weight}%`,height:"100%",background:LOSS_COLORS[reason]||C.muted,borderRadius:3,opacity:0.7}}/></div>
                    <input style={{...inp,width:50,padding:"4px 6px",fontSize:12,fontFamily:"'DM Mono',monospace",textAlign:"right"}} type="number" value={weight} onChange={e=>{const v=Number(e.target.value);setVertOverrides(p=>{const cur=p[name]||{};const curL={...profile.losses};curL[reason]=clamp(v,0,100);return{...p,[name]:{...cur,losses:curL}};});}}/>
                  </div>)}
                </div>
              </div>}
            </div>;
          })}
        </div>
      </div>}
      
      {/* Step 2: Products */}
      {step===2 && <div>
        <h2 style={{color:C.bright,fontSize:24,fontWeight:700,margin:"0 0 6px"}}>Products / Tiers</h2>
        <p style={{color:C.muted,fontSize:14,margin:"0 0 28px"}}>Each product has its own win rate and cycle. Defaults based on deal size band.</p>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {products.map((p,i) => <div key={i} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:10,overflow:"hidden"}}>
            <div style={{display:"flex",alignItems:"center",gap:12,padding:"12px 16px"}}>
              <input style={{...inp,border:"none",background:"transparent",padding:0,fontWeight:600,fontSize:15}} value={p.name} onChange={e=>{const v=e.target.value;setProducts(pr=>pr.map((x,j)=>j===i?{...x,name:v}:x));}}/>
              <span style={{fontSize:12,color:C.muted,whiteSpace:"nowrap"}}>WR {p.winRate}% · {p.cycleDays}d</span>
              <button onClick={()=>setExpandedProd(expandedProd===i?null:i)} style={{background:"rgba(255,255,255,0.04)",border:`1px solid ${C.border}`,borderRadius:6,color:C.muted,fontSize:11,padding:"4px 10px",cursor:"pointer",fontWeight:500,whiteSpace:"nowrap"}}>{expandedProd===i?"Close":"Adjust"}</button>
              {products.length>1 && <button onClick={()=>setProducts(pr=>pr.filter((_,j)=>j!==i))} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:16,padding:"0 4px"}}>×</button>}
            </div>
            {expandedProd===i && <div style={{padding:"0 16px 16px",borderTop:`1px solid ${C.border}`}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginTop:14}}>
                <div><div style={lbl}>Win Rate %</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={p.winRate} onChange={e=>setProducts(pr=>pr.map((x,j)=>j===i?{...x,winRate:clamp(Number(e.target.value),1,99)}:x))}/></div>
                <div><div style={lbl}>Cycle Days</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={p.cycleDays} onChange={e=>setProducts(pr=>pr.map((x,j)=>j===i?{...x,cycleDays:clamp(Number(e.target.value),5,365)}:x))}/></div>
                <div><div style={lbl}>Deal Min ($)</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={p.dealMin} onChange={e=>setProducts(pr=>pr.map((x,j)=>j===i?{...x,dealMin:Number(e.target.value)||0}:x))}/></div>
                <div><div style={lbl}>Deal Max ($)</div><input style={{...inp,fontFamily:"'DM Mono',monospace",padding:"8px 10px",fontSize:13}} type="number" value={p.dealMax} onChange={e=>setProducts(pr=>pr.map((x,j)=>j===i?{...x,dealMax:Number(e.target.value)||0}:x))}/></div>
              </div>
            </div>}
          </div>)}
        </div>
        <button onClick={()=>setProducts(p=>[...p,{name:"New Tier",winRate:20,cycleDays:35,dealMin:10000,dealMax:50000}])} style={{marginTop:12,background:C.greenDim,border:"none",borderRadius:8,color:C.green,fontSize:13,padding:"10px 18px",cursor:"pointer",fontWeight:600,width:"100%"}}>+ Add Product</button>
      </div>}
      
      {/* Step 3: Reps */}
      {step===3 && <div>
        <h2 style={{color:C.bright,fontSize:24,fontWeight:700,margin:"0 0 6px"}}>Sales Reps</h2>
        <p style={{color:C.muted,fontSize:14,margin:"0 0 28px"}}>Start date determines ramp. Under 3 months = 30% capacity. 3–6 = 50%. 6–12 = 75%. 12+ = full.</p>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {reps.map((r,i) => {
            const months = Math.max(0, (new Date() - new Date(r.startDate)) / (30*24*60*60*1000));
            const ramp = months >= 12 ? "Full" : months >= 6 ? "75%" : months >= 3 ? "50%" : "Ramping";
            const rampColor = months >= 12 ? C.green : months >= 6 ? C.blue : months >= 3 ? C.amber : C.red;
            return <div key={i} style={{display:"flex",gap:10,alignItems:"center",background:C.card,border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px"}}>
              <input style={{...inp,border:"none",background:"transparent",padding:0,fontWeight:600,flex:1}} value={r.name} onChange={e=>{const v=e.target.value;setReps(rs=>rs.map((x,j)=>j===i?{...x,name:v}:x));}} placeholder="Rep name"/>
              <input style={{...inp,width:140,padding:"8px 10px",fontSize:13,fontFamily:"'DM Mono',monospace"}} type="date" value={r.startDate} onChange={e=>{const v=e.target.value;setReps(rs=>rs.map((x,j)=>j===i?{...x,startDate:v}:x));}}/>
              <span style={{fontSize:11,fontWeight:600,color:rampColor,whiteSpace:"nowrap",minWidth:50,textAlign:"right"}}>{ramp}</span>
              {reps.length>1 && <button onClick={()=>setReps(rs=>rs.filter((_,j)=>j!==i))} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:16}}>×</button>}
            </div>;
          })}
        </div>
        <button onClick={()=>setReps(p=>[...p,{name:"",startDate:new Date().toISOString().split("T")[0]}])} style={{marginTop:12,background:C.greenDim,border:"none",borderRadius:8,color:C.green,fontSize:13,padding:"10px 18px",cursor:"pointer",fontWeight:600,width:"100%"}}>+ Add Rep</button>
      </div>}
      
      {/* Step 4: Launch */}
      {step===4 && <div>
        <h2 style={{color:C.bright,fontSize:24,fontWeight:700,margin:"0 0 6px"}}>Ready to Launch</h2>
        <p style={{color:C.muted,fontSize:14,margin:"0 0 28px"}}>Review your configuration before generating the pipeline.</p>
        <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:20,display:"flex",flexDirection:"column",gap:14}}>
          {[
            {l:"Company",v:company.name},
            {l:"Target",v:fmtFull(company.target)},
            {l:"Verticals",v:selectedVerts.length + " selected"},
            {l:"Products",v:products.map(p=>p.name).join(", ")},
            {l:"Reps",v:reps.map(r=>r.name).join(", ")},
            {l:"Deals",v:dealCount},
          ].map((r,i)=><div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:13,padding:"6px 0",borderBottom:i<5?`1px solid ${C.border}`:"none"}}>
            <span style={{color:C.muted}}>{r.l}</span>
            <span style={{color:C.bright,fontWeight:500,textAlign:"right",maxWidth:300}}>{r.v}</span>
          </div>)}
        </div>
      </div>}
      
      {/* Nav */}
      <div style={{display:"flex",gap:12,marginTop:32}}>
        {step>0 && <button onClick={()=>setStep(s=>s-1)} style={{flex:1,padding:"14px",borderRadius:10,border:`1px solid ${C.border}`,background:"transparent",color:C.text,fontSize:14,fontWeight:600,cursor:"pointer"}}>Back</button>}
        {step<4 ? <button disabled={!canNext} onClick={()=>setStep(s=>s+1)} style={{flex:2,padding:"14px",borderRadius:10,border:"none",background:canNext?C.green:"rgba(255,255,255,0.06)",color:canNext?"#fff":C.muted,fontSize:14,fontWeight:600,cursor:canNext?"pointer":"not-allowed",transition:"all 0.2s"}}>Continue</button>
          : <button onClick={handleLaunch} style={{flex:2,padding:"14px",borderRadius:10,border:"none",background:C.green,color:"#fff",fontSize:14,fontWeight:700,cursor:"pointer",letterSpacing:"0.02em"}}>Generate Pipeline →</button>}
      </div>
    </div>
  </div>;
}

// ═══ PIPELINE HEALTH & DIAGNOSTICS ═══
function PipelineHealth({ deals }) {
  const diagnostics = useMemo(() => {
    const open = deals.filter(d => !d.stage.startsWith("Closed"));
    const won = deals.filter(d => d.stage === "Closed Won");
    const lost = deals.filter(d => d.stage === "Closed Lost");
    const closed = [...won, ...lost];
    
    // Stage funnel — conversion between stages
    const stageOrder = ["Discovery","Qualification","Proposal","Negotiation"];
    const stageCounts = {};
    stageOrder.forEach(s => { stageCounts[s] = deals.filter(d => d.stage === s || stageOrder.indexOf(d.stage) > stageOrder.indexOf(s) || d.stage.startsWith("Closed")).length; });
    // Deals that made it to or past each stage
    const funnel = stageOrder.map((s, i) => {
      const atOrPast = deals.filter(d => {
        const dIdx = stageOrder.indexOf(d.stage);
        const sIdx = stageOrder.indexOf(s);
        return dIdx >= sIdx || d.stage === "Closed Won" || d.stage === "Closed Lost";
      }).length;
      const nextStage = stageOrder[i + 1];
      const atOrPastNext = nextStage ? deals.filter(d => {
        const dIdx = stageOrder.indexOf(d.stage);
        const nIdx = stageOrder.indexOf(nextStage);
        return dIdx >= nIdx || d.stage === "Closed Won" || d.stage === "Closed Lost";
      }).length : won.length;
      const convRate = atOrPast > 0 ? (atOrPastNext / atOrPast * 100) : 0;
      return { stage: s, count: atOrPast, nextCount: atOrPastNext, convRate, nextStage: nextStage || "Closed Won" };
    });
    
    // Overall win conversion
    const overallConv = deals.length > 0 ? (won.length / deals.length * 100) : 0;
    
    // Stage velocity — avg days deals spend at each open stage
    const stageVelocity = stageOrder.map(s => {
      const ds = open.filter(d => d.stage === s);
      const avgAge = ds.length ? ds.reduce((sum, d) => sum + d.ageDays, 0) / ds.length : 0;
      const avgExpected = ds.length ? ds.reduce((sum, d) => sum + d.cycleDays, 0) / ds.length : 0;
      // Stage-appropriate portion of cycle
      const idx = stageOrder.indexOf(s);
      const stageWindow = avgExpected * 0.25; // each stage ~25% of cycle
      const healthPct = stageWindow > 0 ? (avgAge / avgExpected) * 100 : 0;
      return { stage: s, count: ds.length, avgAge: Math.round(avgAge), totalValue: ds.reduce((sum, d) => sum + d.value, 0), healthPct };
    });
    
    // Risk analysis
    const stuck = open.filter(d => d.ageDays > d.cycleDays * 0.8);
    const aging = open.filter(d => d.ageDays > d.cycleDays * 0.6 && d.ageDays <= d.cycleDays * 0.8);
    const healthy = open.filter(d => d.ageDays <= d.cycleDays * 0.6);
    const stuckValue = stuck.reduce((s, d) => s + d.value, 0);
    const agingValue = aging.reduce((s, d) => s + d.value, 0);
    
    // Health score (0-100): weighted by pipeline at risk
    const totalOpenValue = open.reduce((s, d) => s + d.value, 0);
    const healthyPct = totalOpenValue > 0 ? (healthy.reduce((s, d) => s + d.value, 0) / totalOpenValue) : 1;
    const agingPct = totalOpenValue > 0 ? (agingValue / totalOpenValue) : 0;
    const stuckPct = totalOpenValue > 0 ? (stuckValue / totalOpenValue) : 0;
    const healthScore = Math.round(healthyPct * 100 - agingPct * 20 - stuckPct * 50);
    
    // Diagnostic alerts
    const alerts = [];
    if (stuck.length > 0) alerts.push({ type: "critical", msg: `${stuck.length} deals (${fmt(stuckValue)}) stuck past 80% of cycle`, color: C.red });
    
    // Stage bottleneck: find stage with most value relative to others
    const maxStageVal = Math.max(...stageVelocity.map(s => s.totalValue));
    const bottleneck = stageVelocity.find(s => s.totalValue === maxStageVal && s.count > 2);
    if (bottleneck) alerts.push({ type: "warning", msg: `${bottleneck.stage} is a bottleneck: ${bottleneck.count} deals, ${fmt(bottleneck.totalValue)} stuck`, color: C.amber });
    
    // Low conversion warning
    const worstConv = funnel.filter(f => f.convRate > 0).sort((a, b) => a.convRate - b.convRate)[0];
    if (worstConv && worstConv.convRate < 60) alerts.push({ type: "warning", msg: `Weak conversion ${worstConv.stage} → ${worstConv.nextStage}: only ${worstConv.convRate.toFixed(0)}%`, color: C.amber });
    
    // Win rate by deal age: are older deals winning less?
    const oldWon = won.filter(d => d.ageDays > 45);
    const youngWon = won.filter(d => d.ageDays <= 45);
    const oldClosed = closed.filter(d => d.ageDays > 45);
    const youngClosed = closed.filter(d => d.ageDays <= 45);
    const oldWR = oldClosed.length > 3 ? (oldWon.length / oldClosed.length * 100) : null;
    const youngWR = youngClosed.length > 3 ? (youngWon.length / youngClosed.length * 100) : null;
    if (oldWR !== null && youngWR !== null && youngWR > oldWR * 1.5) alerts.push({ type: "info", msg: `Deals closed in <45d win at ${youngWR.toFixed(0)}% vs ${oldWR.toFixed(0)}% for longer deals — speed matters`, color: C.blue });
    
    if (alerts.length === 0) alerts.push({ type: "info", msg: "Pipeline looks healthy — no major red flags detected", color: C.green });
    
    return { funnel, overallConv, stageVelocity, healthScore, alerts, stuckCount: stuck.length, stuckValue, agingCount: aging.length, agingValue, healthyCount: healthy.length };
  }, [deals]);
  
  const d = diagnostics;
  const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 };
  const scoreColor = d.healthScore >= 70 ? C.green : d.healthScore >= 45 ? C.amber : C.red;
  const STAGE_COLORS_F = [C.blue, C.cyan, C.amber, C.purple];
  
  return <>
    {/* Section Header */}
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "24px 0 14px" }}>
      <div style={{ height: 1, flex: 1, background: C.border }} />
      <span style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em" }}>Pipeline Health & Diagnostics</span>
      <div style={{ height: 1, flex: 1, background: C.border }} />
    </div>
    
    {/* Health Score + Alerts + Risk Breakdown */}
    <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 14, marginBottom: 14 }}>
      {/* Health Score */}
      <div style={{ ...card, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: scoreColor, opacity: 0.6 }} />
        <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Pipeline Health</div>
        <div style={{ position: "relative", width: 100, height: 100 }}>
          <svg viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
            <circle cx="50" cy="50" r="42" fill="none" stroke={scoreColor} strokeWidth="8" strokeDasharray={`${d.healthScore * 2.64} 264`} strokeLinecap="round" style={{ transition: "stroke-dasharray 0.6s ease" }} />
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: 28, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: scoreColor }}>{d.healthScore}</span>
            <span style={{ fontSize: 10, color: C.muted }}>/100</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 12, fontSize: 11 }}>
          <span style={{ color: C.green }}>● {d.healthyCount}</span>
          <span style={{ color: C.amber }}>● {d.agingCount}</span>
          <span style={{ color: C.red }}>● {d.stuckCount}</span>
        </div>
      </div>
      
      {/* Diagnostic Alerts */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: 0 }}>Diagnostics</h3>
        {d.alerts.map((a, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 14px", background: `${a.color}08`, border: `1px solid ${a.color}20`, borderRadius: 8 }}>
            <span style={{ fontSize: 14, lineHeight: 1.4 }}>{a.type === "critical" ? "🔴" : a.type === "warning" ? "🟡" : "🔵"}</span>
            <span style={{ fontSize: 12, color: C.text, lineHeight: 1.5 }}>{a.msg}</span>
          </div>
        ))}
        {d.stuckValue > 0 && (
          <div style={{ display: "flex", gap: 16, paddingTop: 6, borderTop: `1px solid ${C.border}`, marginTop: 2 }}>
            <div style={{ fontSize: 11 }}><span style={{ color: C.muted }}>At-risk value: </span><span style={{ color: C.red, fontFamily: "'DM Mono',monospace", fontWeight: 600 }}>{fmt(d.stuckValue + d.agingValue)}</span></div>
            <div style={{ fontSize: 11 }}><span style={{ color: C.muted }}>Stuck: </span><span style={{ color: C.red, fontFamily: "'DM Mono',monospace" }}>{fmt(d.stuckValue)}</span></div>
            <div style={{ fontSize: 11 }}><span style={{ color: C.muted }}>Aging: </span><span style={{ color: C.amber, fontFamily: "'DM Mono',monospace" }}>{fmt(d.agingValue)}</span></div>
          </div>
        )}
      </div>
    </div>
    
    {/* Conversion Funnel + Stage Velocity */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
      {/* Conversion Funnel */}
      <div style={card}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: "0 0 16px" }}>Stage Conversion Funnel</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {d.funnel.map((f, i) => {
            const maxCount = d.funnel[0]?.count || 1;
            const barW = maxCount > 0 ? (f.count / maxCount * 100) : 0;
            return (
              <div key={i}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <span style={{ width: 90, fontSize: 11, color: C.text, fontWeight: 500, textAlign: "right" }}>{f.stage}</span>
                  <div style={{ flex: 1, height: 28, background: "rgba(255,255,255,0.03)", borderRadius: 4, position: "relative", overflow: "hidden" }}>
                    <div style={{ width: `${barW}%`, height: "100%", background: STAGE_COLORS_F[i], opacity: 0.5, borderRadius: 4, transition: "width 0.4s ease" }} />
                    <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", fontSize: 11, fontFamily: "'DM Mono',monospace", color: C.bright, fontWeight: 500 }}>{f.count}</span>
                  </div>
                </div>
                {i < d.funnel.length - 1 && (
                  <div style={{ display: "flex", alignItems: "center", marginLeft: 100, marginBottom: 4, gap: 6 }}>
                    <span style={{ fontSize: 10, color: C.muted }}>↓</span>
                    <span style={{ fontSize: 10, fontFamily: "'DM Mono',monospace", color: f.convRate >= 70 ? C.green : f.convRate >= 50 ? C.amber : C.red, fontWeight: 600 }}>{f.convRate.toFixed(0)}%</span>
                    <span style={{ fontSize: 10, color: C.muted }}>pass to {f.nextStage}</span>
                  </div>
                )}
              </div>
            );
          })}
          {/* Final: to Closed Won */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 2 }}>
            <span style={{ width: 90, fontSize: 11, color: C.green, fontWeight: 600, textAlign: "right" }}>Won</span>
            <div style={{ flex: 1, height: 28, background: "rgba(255,255,255,0.03)", borderRadius: 4, position: "relative", overflow: "hidden" }}>
              <div style={{ width: `${d.funnel[0]?.count > 0 ? (d.overallConv / 100 * d.funnel[0].count / d.funnel[0].count * 100) : 0}%`, height: "100%", background: C.green, opacity: 0.5, borderRadius: 4 }} />
              <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", fontSize: 11, fontFamily: "'DM Mono',monospace", color: C.green, fontWeight: 600 }}>{d.overallConv.toFixed(1)}% overall</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Stage Velocity */}
      <div style={card}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: "0 0 16px" }}>Stage Velocity</h3>
        <p style={{ fontSize: 11, color: C.muted, margin: "0 0 14px" }}>Average deal age and pipeline value per open stage</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {d.stageVelocity.map((s, i) => (
            <div key={i}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: STAGE_COLORS_F[i], opacity: 0.7 }} />
                  <span style={{ fontSize: 12, color: C.text, fontWeight: 500 }}>{s.stage}</span>
                  <span style={{ fontSize: 11, color: C.muted }}>({s.count} deals)</span>
                </div>
                <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontFamily: "'DM Mono',monospace", color: s.healthPct > 70 ? C.red : s.healthPct > 50 ? C.amber : C.bright }}>{s.avgAge}d avg</span>
                  <span style={{ fontSize: 12, fontFamily: "'DM Mono',monospace", color: C.muted }}>{fmt(s.totalValue)}</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 4, height: 6 }}>
                {/* Health bar: green portion = healthy, amber = aging, red = over */}
                <div style={{ flex: Math.max(1, 60 - s.healthPct), height: "100%", background: C.green, opacity: 0.5, borderRadius: "3px 0 0 3px" }} />
                {s.healthPct > 40 && <div style={{ flex: Math.min(30, s.healthPct - 30), height: "100%", background: C.amber, opacity: 0.5 }} />}
                {s.healthPct > 70 && <div style={{ flex: Math.min(30, s.healthPct - 60), height: "100%", background: C.red, opacity: 0.5, borderRadius: "0 3px 3px 0" }} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </>;
}

// ═══ FORECAST vs. TARGET ═══
function ForecastTarget({ deals, config }) {
  const forecast = useMemo(() => {
    const target = config.company.target;
    const open = deals.filter(d => !d.stage.startsWith("Closed"));
    const won = deals.filter(d => d.stage === "Closed Won");
    const wonRev = won.reduce((s, d) => s + d.value, 0);
    
    // Weighted pipeline: each open deal × its effective win probability
    const weighted = open.reduce((s, d) => s + d.value * (d.effectiveWR / 100), 0);
    
    // Best case: all open deals close
    const bestCase = open.reduce((s, d) => s + d.value, 0) + wonRev;
    
    // Expected: won + weighted
    const expected = wonRev + weighted;
    
    // Worst case: won + only Negotiation deals weighted
    const negDeals = open.filter(d => d.stage === "Negotiation");
    const worstWeighted = negDeals.reduce((s, d) => s + d.value * (d.effectiveWR / 100), 0);
    const worstCase = wonRev + worstWeighted;
    
    // Gap analysis
    const gapExpected = target - expected;
    const gapBest = target - bestCase;
    const gapWorst = target - worstCase;
    
    // Probability of hitting target (rough: where does target fall in worst-expected-best range)
    let hitProb = 0;
    if (bestCase <= target) hitProb = 5;
    else if (expected >= target) hitProb = 70 + Math.min(25, (expected - target) / target * 100);
    else if (worstCase >= target) hitProb = 85;
    else hitProb = Math.max(5, Math.round((1 - (target - expected) / (bestCase - worstCase || 1)) * 70));
    hitProb = Math.min(95, Math.max(5, hitProb));
    
    // Deals needed to close gap (at avg deal value × avg win rate)
    const avgOpenVal = open.length ? open.reduce((s, d) => s + d.value, 0) / open.length : 30000;
    const avgWR = open.length ? open.reduce((s, d) => s + d.effectiveWR, 0) / open.length / 100 : 0.2;
    const dealsNeeded = gapExpected > 0 ? Math.ceil(gapExpected / (avgOpenVal * avgWR)) : 0;
    
    // By stage breakdown for waterfall
    const stageOrder = ["Discovery", "Qualification", "Proposal", "Negotiation"];
    const byStage = stageOrder.map(s => {
      const ds = open.filter(d => d.stage === s);
      const total = ds.reduce((sum, d) => sum + d.value, 0);
      const wtd = ds.reduce((sum, d) => sum + d.value * (d.effectiveWR / 100), 0);
      return { stage: s, deals: ds.length, total, weighted: wtd };
    });
    
    // Timeline: when are deals expected to close?
    const buckets = [
      { label: "0–30d", min: 0, max: 30 },
      { label: "30–60d", min: 30, max: 60 },
      { label: "60–90d", min: 60, max: 90 },
      { label: "90d+", min: 90, max: 9999 },
    ];
    const timeline = buckets.map(b => {
      const ds = open.filter(d => {
        const remaining = Math.max(0, d.cycleDays - d.ageDays);
        return remaining >= b.min && remaining < b.max;
      });
      return { label: b.label, deals: ds.length, value: ds.reduce((s, d) => s + d.value, 0), weighted: ds.reduce((s, d) => s + d.value * (d.effectiveWR / 100), 0) };
    });
    
    return { target, wonRev, weighted, bestCase, expected, worstCase, gapExpected, gapBest, hitProb, dealsNeeded, byStage, timeline };
  }, [deals, config]);
  
  const f = forecast;
  const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 };
  const pctOf = (v) => f.target > 0 ? Math.min(100, (v / f.target) * 100) : 0;
  const STAGE_COLORS_W = [C.blue, C.cyan, C.amber, C.purple];
  
  return <>
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "24px 0 14px" }}>
      <div style={{ height: 1, flex: 1, background: C.border }} />
      <span style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em" }}>Forecast vs. Target</span>
      <div style={{ height: 1, flex: 1, background: C.border }} />
    </div>
    
    {/* Target Progress + Probability */}
    <div style={{ ...card, marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
        <div>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: "0 0 4px" }}>Quota Attainment Forecast</h3>
          <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>Target: <span style={{ fontFamily: "'DM Mono',monospace", color: C.bright }}>{fmtFull(f.target)}</span></p>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 2 }}>Hit Probability</div>
          <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: f.hitProb >= 65 ? C.green : f.hitProb >= 40 ? C.amber : C.red }}>{f.hitProb}%</div>
        </div>
      </div>
      
      {/* Stacked progress bar */}
      <div style={{ position: "relative", marginBottom: 8 }}>
        <div style={{ height: 32, background: "rgba(255,255,255,0.03)", borderRadius: 6, overflow: "hidden", display: "flex" }}>
          {/* Won portion */}
          <div style={{ width: `${pctOf(f.wonRev)}%`, height: "100%", background: C.green, opacity: 0.7, transition: "width 0.4s" }} />
          {/* Weighted pipeline portion */}
          <div style={{ width: `${pctOf(f.weighted)}%`, height: "100%", background: C.blue, opacity: 0.5, transition: "width 0.4s" }} />
        </div>
        {/* Target line */}
        <div style={{ position: "absolute", top: -4, bottom: -4, left: `${Math.min(98, pctOf(f.target))}%`, width: 2, background: C.bright, borderRadius: 1 }}>
          <div style={{ position: "absolute", top: -14, left: "50%", transform: "translateX(-50%)", fontSize: 9, color: C.bright, fontWeight: 600, whiteSpace: "nowrap" }}>TARGET</div>
        </div>
      </div>
      
      {/* Legend */}
      <div style={{ display: "flex", gap: 20, fontSize: 11, marginBottom: 16 }}>
        <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: C.green, opacity: 0.7, marginRight: 5, verticalAlign: "middle" }} />Closed Won: <strong style={{ fontFamily: "'DM Mono',monospace", color: C.green }}>{fmt(f.wonRev)}</strong></span>
        <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: C.blue, opacity: 0.5, marginRight: 5, verticalAlign: "middle" }} />Weighted Pipeline: <strong style={{ fontFamily: "'DM Mono',monospace", color: C.blue }}>{fmt(f.weighted)}</strong></span>
        <span style={{ color: C.muted }}>Expected: <strong style={{ fontFamily: "'DM Mono',monospace", color: C.bright }}>{fmt(f.expected)}</strong></span>
      </div>
      
      {/* Scenario Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
        {[
          { label: "Worst Case", value: f.worstCase, gap: f.target - f.worstCase, color: C.red, desc: "Only Negotiation deals close" },
          { label: "Expected", value: f.expected, gap: f.gapExpected, color: f.gapExpected <= 0 ? C.green : C.amber, desc: "Weighted by win probability" },
          { label: "Best Case", value: f.bestCase, gap: f.target - f.bestCase, color: C.green, desc: "All open deals close" },
        ].map((s, i) => (
          <div key={i} style={{ background: "rgba(255,255,255,0.02)", borderRadius: 8, padding: "12px 14px", border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: s.color, marginBottom: 4 }}>{fmt(s.value)}</div>
            <div style={{ fontSize: 11, color: s.gap > 0 ? C.red : C.green, fontFamily: "'DM Mono',monospace" }}>
              {s.gap > 0 ? `−${fmt(s.gap)} gap` : `+${fmt(Math.abs(s.gap))} over`}
            </div>
            <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>{s.desc}</div>
          </div>
        ))}
      </div>
      
      {/* Gap callout */}
      {f.gapExpected > 0 && (
        <div style={{ background: "rgba(245,158,11,0.06)", border: `1px solid rgba(245,158,11,0.15)`, borderRadius: 8, padding: "10px 14px", marginTop: 12, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 14 }}>⚠</span>
          <span style={{ fontSize: 12, color: C.text }}>
            Gap to target: <strong style={{ color: C.amber, fontFamily: "'DM Mono',monospace" }}>{fmt(f.gapExpected)}</strong>.
            At current avg deal size and win rate, you need <strong style={{ color: C.amber }}>{f.dealsNeeded} additional deals</strong> to close the gap.
          </span>
        </div>
      )}
    </div>
    
    {/* Waterfall by Stage + Close Timeline */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
      {/* Weighted Pipeline by Stage */}
      <div style={card}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: "0 0 4px" }}>Weighted Forecast by Stage</h3>
        <p style={{ fontSize: 11, color: C.muted, margin: "0 0 16px" }}>Deal value × win probability per stage</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {f.byStage.map((s, i) => (
            <div key={i}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: STAGE_COLORS_W[i], opacity: 0.7 }} />
                  <span style={{ color: C.text, fontWeight: 500 }}>{s.stage}</span>
                  <span style={{ color: C.muted, fontSize: 11 }}>({s.deals})</span>
                </div>
                <div style={{ display: "flex", gap: 12 }}>
                  <span style={{ fontFamily: "'DM Mono',monospace", color: C.muted, fontSize: 11 }}>raw {fmt(s.total)}</span>
                  <span style={{ fontFamily: "'DM Mono',monospace", color: STAGE_COLORS_W[i], fontWeight: 600 }}>{fmt(s.weighted)}</span>
                </div>
              </div>
              <div style={{ display: "flex", height: 8, gap: 1 }}>
                <div style={{ width: `${f.weighted > 0 ? (s.weighted / f.weighted * 100) : 0}%`, height: "100%", background: STAGE_COLORS_W[i], opacity: 0.6, borderRadius: 4, transition: "width 0.4s" }} />
                <div style={{ flex: 1, height: "100%", background: "rgba(255,255,255,0.03)", borderRadius: 4 }} />
              </div>
            </div>
          ))}
        </div>
        <div style={{ borderTop: `1px solid ${C.border}`, marginTop: 14, paddingTop: 10, display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ color: C.muted, fontWeight: 500 }}>Total Weighted</span>
          <span style={{ fontFamily: "'DM Mono',monospace", color: C.bright, fontWeight: 700 }}>{fmt(f.weighted)}</span>
        </div>
      </div>
      
      {/* Close Timeline */}
      <div style={card}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: "0 0 4px" }}>Expected Close Timeline</h3>
        <p style={{ fontSize: 11, color: C.muted, margin: "0 0 16px" }}>When open deals are likely to close based on remaining cycle</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {f.timeline.map((t, i) => {
            const maxVal = Math.max(...f.timeline.map(x => x.value)) || 1;
            const colors = [C.green, C.blue, C.amber, C.red];
            return (
              <div key={i}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                  <span style={{ color: C.text, fontWeight: 500 }}>{t.label}</span>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <span style={{ color: C.muted, fontSize: 11 }}>{t.deals} deals</span>
                    <span style={{ fontFamily: "'DM Mono',monospace", color: colors[i], fontWeight: 600 }}>{fmt(t.value)}</span>
                  </div>
                </div>
                <div style={{ display: "flex", height: 8, gap: 1 }}>
                  <div style={{ width: `${(t.value / maxVal * 100)}%`, height: "100%", background: colors[i], opacity: 0.6, borderRadius: 4, transition: "width 0.4s" }} />
                  <div style={{ flex: 1, height: "100%", background: "rgba(255,255,255,0.03)", borderRadius: 4 }} />
                </div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>
                  Weighted: <span style={{ fontFamily: "'DM Mono',monospace", color: colors[i] }}>{fmt(t.weighted)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  </>;
}

// ═══ DEAL TABLE ═══
function DealTable({ deals }) {
  const [sort, setSort] = useState({ col: "value", dir: "desc" });
  const [page, setPage] = useState(0);
  const [showFilter, setShowFilter] = useState("all"); // all, open, won, lost, at-risk
  const [expanded, setExpanded] = useState(null);
  const perPage = 15;
  
  // Risk detection: deal is "at risk" if it's open and age > expected cycle * 0.8
  const withRisk = useMemo(() => deals.map(d => {
    const isOpen = !d.stage.startsWith("Closed");
    const stuckThreshold = d.cycleDays * 0.8;
    const isStuck = isOpen && d.ageDays > stuckThreshold;
    const isAging = isOpen && d.ageDays > d.cycleDays * 0.6 && !isStuck;
    const riskLevel = isStuck ? "stuck" : isAging ? "aging" : "healthy";
    return { ...d, isOpen, riskLevel };
  }), [deals]);
  
  // Filter
  const filtered = useMemo(() => {
    if (showFilter === "all") return withRisk;
    if (showFilter === "open") return withRisk.filter(d => d.isOpen);
    if (showFilter === "won") return withRisk.filter(d => d.stage === "Closed Won");
    if (showFilter === "lost") return withRisk.filter(d => d.stage === "Closed Lost");
    if (showFilter === "at-risk") return withRisk.filter(d => d.riskLevel === "stuck" || d.riskLevel === "aging");
    return withRisk;
  }, [withRisk, showFilter]);
  
  // Sort
  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let va = a[sort.col], vb = b[sort.col];
      if (typeof va === "string") { va = va.toLowerCase(); vb = vb.toLowerCase(); }
      if (va < vb) return sort.dir === "asc" ? -1 : 1;
      if (va > vb) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
    return arr;
  }, [filtered, sort]);
  
  const totalPages = Math.ceil(sorted.length / perPage);
  const pageDeals = sorted.slice(page * perPage, (page + 1) * perPage);
  
  const toggleSort = (col) => {
    setSort(s => s.col === col ? { col, dir: s.dir === "asc" ? "desc" : "asc" } : { col, dir: "desc" });
    setPage(0);
  };
  
  // Risk summary
  const riskCounts = useMemo(() => ({
    total: withRisk.length,
    open: withRisk.filter(d => d.isOpen).length,
    stuck: withRisk.filter(d => d.riskLevel === "stuck").length,
    aging: withRisk.filter(d => d.riskLevel === "aging").length,
    won: withRisk.filter(d => d.stage === "Closed Won").length,
    lost: withRisk.filter(d => d.stage === "Closed Lost").length,
  }), [withRisk]);
  
  const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 18 };
  const stageColor = (s) => s === "Closed Won" ? C.green : s === "Closed Lost" ? C.red : s === "Negotiation" ? C.purple : s === "Proposal" ? C.amber : s === "Qualification" ? C.cyan : C.blue;
  const riskColor = (r) => r === "stuck" ? C.red : r === "aging" ? C.amber : C.green;
  const riskLabel = (r) => r === "stuck" ? "Stuck" : r === "aging" ? "Aging" : "On Track";
  
  const filterBtn = (key, label, count, color) => (
    <button key={key} onClick={() => { setShowFilter(key); setPage(0); }} style={{
      background: showFilter === key ? (color ? `${color}15` : "rgba(255,255,255,0.08)") : "transparent",
      border: `1px solid ${showFilter === key ? (color || C.border) : "rgba(255,255,255,0.06)"}`,
      borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 500,
      color: showFilter === key ? (color || C.bright) : C.muted, transition: "all 0.15s",
      display: "flex", alignItems: "center", gap: 6,
    }}>
      {label}
      <span style={{ fontFamily: "'DM Mono',monospace", fontSize: 11, opacity: 0.8 }}>{count}</span>
    </button>
  );
  
  return <div style={{ ...card, marginBottom: 14 }}>
    {/* Header + Filters */}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
      <h3 style={{ fontSize: 13, fontWeight: 600, color: C.bright, margin: 0 }}>Deal Table</h3>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {filterBtn("all", "All", riskCounts.total, null)}
        {filterBtn("open", "Open", riskCounts.open, C.blue)}
        {filterBtn("at-risk", "At Risk", riskCounts.stuck + riskCounts.aging, C.red)}
        {filterBtn("won", "Won", riskCounts.won, C.green)}
        {filterBtn("lost", "Lost", riskCounts.lost, C.red)}
      </div>
    </div>
    
    {/* Risk Alert Banner */}
    {riskCounts.stuck > 0 && showFilter !== "won" && showFilter !== "lost" && (
      <div style={{ background: "rgba(239,68,68,0.06)", border: `1px solid rgba(239,68,68,0.15)`, borderRadius: 8, padding: "10px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 16 }}>⚠</span>
        <div>
          <span style={{ fontSize: 12, color: C.red, fontWeight: 600 }}>{riskCounts.stuck} stuck deal{riskCounts.stuck !== 1 ? "s" : ""}</span>
          <span style={{ fontSize: 12, color: C.muted }}> — past 80% of expected cycle with no close. </span>
          {riskCounts.aging > 0 && <span style={{ fontSize: 12, color: C.amber }}>{riskCounts.aging} more aging.</span>}
        </div>
        <button onClick={() => { setShowFilter("at-risk"); setPage(0); }} style={{ marginLeft: "auto", background: C.redDim, border: "none", borderRadius: 6, color: C.red, fontSize: 11, padding: "4px 10px", cursor: "pointer", fontWeight: 600, whiteSpace: "nowrap" }}>View At Risk →</button>
      </div>
    )}
    
    {/* Table */}
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr>
            {[
              { key: "name", label: "Deal", w: 140 },
              { key: "rep", label: "Rep", w: 110 },
              { key: "value", label: "Value", w: 90 },
              { key: "stage", label: "Stage", w: 100 },
              { key: "product", label: "Product", w: 90 },
              { key: "vertical", label: "Vertical", w: 90 },
              { key: "ageDays", label: "Age", w: 60 },
              { key: "riskLevel", label: "Health", w: 80 },
            ].map(h => (
              <th key={h.key} onClick={() => toggleSort(h.key)} style={{
                textAlign: "left", padding: "8px 10px", fontSize: 10, color: sort.col === h.key ? C.bright : C.muted,
                fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em",
                borderBottom: `1px solid ${C.border}`, cursor: "pointer", userSelect: "none",
                minWidth: h.w, whiteSpace: "nowrap",
              }}>
                {h.label} {sort.col === h.key ? (sort.dir === "asc" ? "↑" : "↓") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageDeals.map((d) => (
            <>
              <tr key={d.id} onClick={() => setExpanded(expanded === d.id ? null : d.id)} style={{
                borderBottom: `1px solid rgba(255,255,255,0.03)`, cursor: "pointer",
                background: expanded === d.id ? "rgba(255,255,255,0.02)" : d.riskLevel === "stuck" ? "rgba(239,68,68,0.03)" : "transparent",
                transition: "background 0.15s",
              }}>
                <td style={{ padding: "9px 10px", fontWeight: 500, color: C.bright, fontFamily: "'DM Mono',monospace", fontSize: 11 }}>{d.name}</td>
                <td style={{ padding: "9px 10px", color: C.text }}>{d.rep}</td>
                <td style={{ padding: "9px 10px", fontFamily: "'DM Mono',monospace", fontWeight: 600, color: C.bright }}>{fmt(d.value)}</td>
                <td style={{ padding: "9px 10px" }}>
                  <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 500, color: stageColor(d.stage), background: `${stageColor(d.stage)}15`, border: `1px solid ${stageColor(d.stage)}25` }}>{d.stage}</span>
                </td>
                <td style={{ padding: "9px 10px", color: C.text }}>{d.product}</td>
                <td style={{ padding: "9px 10px", color: C.muted, fontSize: 11 }}>{d.vertical.split("/")[0].trim()}</td>
                <td style={{ padding: "9px 10px", fontFamily: "'DM Mono',monospace" }}>
                  <span style={{ color: d.ageDays > d.cycleDays ? C.red : d.ageDays > d.cycleDays * 0.6 ? C.amber : C.text }}>{d.ageDays}d</span>
                </td>
                <td style={{ padding: "9px 10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: riskColor(d.riskLevel), boxShadow: d.riskLevel === "stuck" ? `0 0 6px ${C.red}` : "none" }} />
                    <span style={{ fontSize: 11, color: riskColor(d.riskLevel), fontWeight: 500 }}>{riskLabel(d.riskLevel)}</span>
                  </div>
                </td>
              </tr>
              {expanded === d.id && (
                <tr key={`${d.id}-exp`}>
                  <td colSpan={8} style={{ padding: 0 }}>
                    <div style={{ padding: "12px 16px 16px", background: "rgba(255,255,255,0.015)", borderBottom: `1px solid ${C.border}` }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
                        <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Deal Band</div>
                          <div style={{ fontSize: 13, color: C.bright, fontWeight: 500 }}>{d.band}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Expected Cycle</div>
                          <div style={{ fontSize: 13, fontFamily: "'DM Mono',monospace", color: C.bright }}>{d.cycleDays}d</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Win Probability</div>
                          <div style={{ fontSize: 13, fontFamily: "'DM Mono',monospace", color: d.effectiveWR >= 25 ? C.green : d.effectiveWR >= 15 ? C.amber : C.red }}>{d.effectiveWR}%</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Created</div>
                          <div style={{ fontSize: 13, color: C.bright }}>{d.created}</div>
                        </div>
                        {d.lossReason && <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Loss Reason</div>
                          <div style={{ fontSize: 13, color: C.red, fontWeight: 500 }}>{d.lossReason}</div>
                        </div>}
                        <div>
                          <div style={{ fontSize: 10, color: C.muted, fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Cycle Progress</div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                            <div style={{ flex: 1, height: 5, background: "rgba(255,255,255,0.06)", borderRadius: 3, maxWidth: 120 }}>
                              <div style={{ width: `${Math.min(100, (d.ageDays / d.cycleDays) * 100)}%`, height: "100%", borderRadius: 3, background: d.ageDays > d.cycleDays ? C.red : d.ageDays > d.cycleDays * 0.6 ? C.amber : C.green, opacity: 0.7, transition: "width 0.3s" }} />
                            </div>
                            <span style={{ fontSize: 11, fontFamily: "'DM Mono',monospace", color: C.muted }}>{Math.round((d.ageDays / d.cycleDays) * 100)}%</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </>
          ))}
        </tbody>
      </table>
    </div>
    
    {/* Pagination */}
    {totalPages > 1 && (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
        <span style={{ fontSize: 12, color: C.muted }}>{sorted.length} deals · Page {page + 1} of {totalPages}</span>
        <div style={{ display: "flex", gap: 4 }}>
          <button disabled={page === 0} onClick={() => setPage(p => p - 1)} style={{
            background: page === 0 ? "transparent" : "rgba(255,255,255,0.04)", border: `1px solid ${C.border}`, borderRadius: 6,
            color: page === 0 ? C.muted : C.text, padding: "5px 12px", fontSize: 12, cursor: page === 0 ? "not-allowed" : "pointer",
          }}>← Prev</button>
          <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)} style={{
            background: page >= totalPages - 1 ? "transparent" : "rgba(255,255,255,0.04)", border: `1px solid ${C.border}`, borderRadius: 6,
            color: page >= totalPages - 1 ? C.muted : C.text, padding: "5px 12px", fontSize: 12, cursor: page >= totalPages - 1 ? "not-allowed" : "pointer",
          }}>Next →</button>
        </div>
      </div>
    )}
  </div>;
}

// ═══ DASHBOARD ═══
function Dashboard({ deals, analytics: a, config, onReset }) {
  const [filter, setFilter] = useState({ vertical:"All", product:"All", rep:"All" });
  
  const filtered = useMemo(() => {
    let d = deals;
    if(filter.vertical!=="All") d = d.filter(x=>x.vertical===filter.vertical);
    if(filter.product!=="All") d = d.filter(x=>x.product===filter.product);
    if(filter.rep!=="All") d = d.filter(x=>x.rep===filter.rep);
    return d;
  },[deals,filter]);
  
  const fa = useMemo(() => analyzeDeals(filtered), [filtered]);
  const isFiltered = filter.vertical!=="All"||filter.product!=="All"||filter.rep!=="All";
  
  const verticals = [...new Set(deals.map(d=>d.vertical))];
  const products = [...new Set(deals.map(d=>d.product))];
  const repNames = [...new Set(deals.map(d=>d.rep))];
  const openStages = fa.byStage.filter(s=>!s.name.startsWith("Closed"));
  const STAGE_COLORS = [C.blue, C.cyan, C.amber, C.purple];
  
  const sel = {background:"rgba(255,255,255,0.04)",border:`1px solid ${C.border}`,borderRadius:6,color:C.bright,padding:"6px 10px",fontSize:12,outline:"none",fontFamily:"'DM Sans',sans-serif",cursor:"pointer"};
  const card = {background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18};
  
  // Attainment
  const attPct = config.company.target > 0 ? (fa.wonRevenue / config.company.target * 100) : 0;

  return <div style={{minHeight:"100vh",background:C.bg,color:C.text,fontFamily:"'DM Sans',-apple-system,sans-serif",padding:"20px 24px"}}>
    <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&display=swap');*{box-sizing:border-box}::-webkit-scrollbar{width:6px}::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}select{appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 8px center;padding-right:28px;}`}</style>
    
    {/* Header */}
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20}}>
      <div>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
          <div style={{width:8,height:8,borderRadius:"50%",background:C.green,boxShadow:`0 0 8px ${C.green}`}}/>
          <span style={{fontSize:11,color:C.green,fontWeight:600,letterSpacing:"0.08em",textTransform:"uppercase"}}>{config.company.name}</span>
        </div>
        <h1 style={{fontSize:22,fontWeight:700,color:C.bright,margin:0}}>Pipeline Intelligence</h1>
        <p style={{fontSize:12,color:C.muted,margin:"4px 0 0"}}>{fa.totalDeals} deals · {verticals.length} verticals · {repNames.length} reps</p>
      </div>
      <div style={{display:"flex",gap:8,alignItems:"center"}}>
        <select style={sel} value={filter.vertical} onChange={e=>setFilter(f=>({...f,vertical:e.target.value}))}>
          <option value="All">All Verticals</option>
          {verticals.map(v=><option key={v} value={v}>{v}</option>)}
        </select>
        <select style={sel} value={filter.product} onChange={e=>setFilter(f=>({...f,product:e.target.value}))}>
          <option value="All">All Products</option>
          {products.map(p=><option key={p} value={p}>{p}</option>)}
        </select>
        <select style={sel} value={filter.rep} onChange={e=>setFilter(f=>({...f,rep:e.target.value}))}>
          <option value="All">All Reps</option>
          {repNames.map(r=><option key={r} value={r}>{r}</option>)}
        </select>
        {isFiltered && <button onClick={()=>setFilter({vertical:"All",product:"All",rep:"All"})} style={{...sel,background:C.redDim,borderColor:"transparent",color:C.red,fontWeight:600}}>Clear</button>}
        <button onClick={onReset} style={{...sel,background:"rgba(255,255,255,0.02)"}}>← New Config</button>
      </div>
    </div>
    
    {/* Metric Cards */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:10,marginBottom:18}}>
      {[
        {l:"Open Pipeline",v:fmt(fa.totalPipeline),sub:`${fa.openDeals} deals`,c:C.blue,bg:C.blueDim},
        {l:"Won Revenue",v:fmt(fa.wonRevenue),sub:`${fa.byStage.find(s=>s.name==="Closed Won")?.count||0} closed`,c:C.green,bg:C.greenDim},
        {l:"Win Rate",v:`${fa.winRate.toFixed(1)}%`,sub:"closed deals",c:fa.winRate>=25?C.green:fa.winRate>=18?C.amber:C.red,bg:fa.winRate>=25?C.greenDim:fa.winRate>=18?C.amberDim:C.redDim},
        {l:"Avg Cycle",v:`${Math.round(fa.avgCycle)}d`,sub:"won deals",c:C.cyan,bg:C.cyanDim},
        {l:"Velocity",v:fmt(fa.velocity),sub:"$/day",c:C.purple,bg:C.purpleDim},
        {l:"Attainment",v:`${Math.round(attPct)}%`,sub:`of ${fmt(config.company.target)}`,c:attPct>=80?C.green:attPct>=50?C.amber:C.red,bg:attPct>=80?C.greenDim:attPct>=50?C.amberDim:C.redDim},
      ].map((m,i) => <div key={i} style={{...card,padding:14,position:"relative",overflow:"hidden"}}>
        <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:m.c,opacity:0.6}}/>
        <div style={{fontSize:10,color:C.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.06em"}}>{m.l}</div>
        <div style={{fontSize:20,fontWeight:700,color:m.c,fontFamily:"'DM Mono',monospace",margin:"4px 0 2px"}}>{m.v}</div>
        <div style={{fontSize:11,color:C.muted}}>{m.sub}</div>
      </div>)}
    </div>
    
    {/* Main Grid */}
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14}}>
      {/* Pipeline by Stage */}
      <div style={card}>
        <h3 style={{fontSize:13,fontWeight:600,color:C.bright,margin:"0 0 14px"}}>Pipeline by Stage</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={openStages} layout="vertical" margin={{left:10,right:10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false}/>
            <XAxis type="number" tick={{fill:C.muted,fontSize:10}} axisLine={false} tickLine={false} tickFormatter={fmt}/>
            <YAxis type="category" dataKey="name" tick={{fill:C.text,fontSize:11}} axisLine={false} tickLine={false} width={90}/>
            <Tooltip content={<Tip/>}/>
            <Bar dataKey="value" name="Pipeline" radius={[0,4,4,0]}>
              {openStages.map((_,i) => <Cell key={i} fill={STAGE_COLORS[i%STAGE_COLORS.length]} fillOpacity={0.7}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div style={{display:"flex",gap:12,marginTop:8,flexWrap:"wrap"}}>
          {openStages.map((s,i) => <div key={i} style={{fontSize:11,color:C.muted}}>
            <span style={{display:"inline-block",width:8,height:8,borderRadius:2,background:STAGE_COLORS[i%STAGE_COLORS.length],opacity:0.7,marginRight:4,verticalAlign:"middle"}}/>
            {s.name}: {s.count} ({fmt(s.value)})
          </div>)}
        </div>
      </div>
      
      {/* Loss Reasons */}
      <div style={card}>
        <h3 style={{fontSize:13,fontWeight:600,color:C.bright,margin:"0 0 14px"}}>Why Deals Are Lost</h3>
        {fa.byLoss.length > 0 ? <>
          <div style={{display:"flex",gap:20}}>
            <div style={{width:150,height:150}}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={fa.byLoss} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={35} outerRadius={65} paddingAngle={2}>
                    {fa.byLoss.map((l,i) => <Cell key={i} fill={LOSS_COLORS[l.name]||[C.red,C.amber,C.blue,C.purple,C.cyan][i%5]} fillOpacity={0.8}/>)}
                  </Pie>
                  <Tooltip content={<Tip/>}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{flex:1,display:"flex",flexDirection:"column",gap:6,justifyContent:"center"}}>
              {fa.byLoss.slice(0,6).map((l,i) => <div key={i} style={{display:"flex",alignItems:"center",gap:8}}>
                <span style={{width:8,height:8,borderRadius:2,background:LOSS_COLORS[l.name]||[C.red,C.amber,C.blue,C.purple,C.cyan][i%5],opacity:0.8,flexShrink:0}}/>
                <span style={{fontSize:12,color:C.text,flex:1}}>{l.name}</span>
                <span style={{fontSize:12,fontFamily:"'DM Mono',monospace",color:C.bright,fontWeight:500}}>{l.pct}%</span>
              </div>)}
            </div>
          </div>
        </> : <p style={{color:C.muted,fontSize:13}}>No loss data with current filters</p>}
      </div>
    </div>
    
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14}}>
      {/* Win Rate by Vertical */}
      <div style={card}>
        <h3 style={{fontSize:13,fontWeight:600,color:C.bright,margin:"0 0 14px"}}>Win Rate by Vertical</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={fa.byVertical} margin={{left:0,right:10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
            <XAxis dataKey="name" tick={{fill:C.muted,fontSize:10}} axisLine={false} tickLine={false}/>
            <YAxis tick={{fill:C.muted,fontSize:10}} axisLine={false} tickLine={false} tickFormatter={v=>`${v}%`}/>
            <Tooltip content={<Tip/>}/>
            <Bar dataKey="winRate" name="Win Rate" unit="%" radius={[4,4,0,0]}>
              {fa.byVertical.map((v,i) => <Cell key={i} fill={v.winRate>=25?C.green:v.winRate>=18?C.amber:C.red} fillOpacity={0.7}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      
      {/* Performance by Product */}
      <div style={card}>
        <h3 style={{fontSize:13,fontWeight:600,color:C.bright,margin:"0 0 14px"}}>Revenue by Product</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={fa.byProduct} margin={{left:0,right:10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
            <XAxis dataKey="name" tick={{fill:C.muted,fontSize:10}} axisLine={false} tickLine={false}/>
            <YAxis tick={{fill:C.muted,fontSize:10}} axisLine={false} tickLine={false} tickFormatter={fmt}/>
            <Tooltip content={<Tip/>}/>
            <Bar dataKey="value" name="Total Value" radius={[4,4,0,0]}>
              {fa.byProduct.map((_,i) => <Cell key={i} fill={[C.green,C.blue,C.purple,C.amber][i%4]} fillOpacity={0.7}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
    
    {/* Rep Leaderboard */}
    <div style={{...card,marginBottom:14}}>
      <h3 style={{fontSize:13,fontWeight:600,color:C.bright,margin:"0 0 14px"}}>Rep Performance</h3>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
          <thead><tr>
            {["Rep","Deals","Pipeline","Closed Won","Win Rate"].map(h => <th key={h} style={{textAlign:"left",padding:"8px 12px",fontSize:10,color:C.muted,fontWeight:600,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:`1px solid ${C.border}`}}>{h}</th>)}
          </tr></thead>
          <tbody>
            {fa.byRep.map((r,i) => <tr key={i} style={{borderBottom:`1px solid rgba(255,255,255,0.03)`}}>
              <td style={{padding:"10px 12px",fontWeight:600,color:C.bright}}>{r.name}</td>
              <td style={{padding:"10px 12px",fontFamily:"'DM Mono',monospace"}}>{r.deals}</td>
              <td style={{padding:"10px 12px",fontFamily:"'DM Mono',monospace"}}>{fmt(r.pipeline)}</td>
              <td style={{padding:"10px 12px",fontFamily:"'DM Mono',monospace",color:C.green}}>{fmt(r.closed)}</td>
              <td style={{padding:"10px 12px"}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:60,height:5,background:"rgba(255,255,255,0.06)",borderRadius:3}}>
                    <div style={{width:`${Math.min(100,r.winRate)}%`,height:"100%",borderRadius:3,background:r.winRate>=25?C.green:r.winRate>=18?C.amber:C.red,opacity:0.7}}/>
                  </div>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:r.winRate>=25?C.green:r.winRate>=18?C.amber:C.red}}>{r.winRate.toFixed(1)}%</span>
                </div>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>
    
    {/* Pipeline Health & Diagnostics */}
    <PipelineHealth deals={filtered} />
    
    {/* Forecast vs Target */}
    <ForecastTarget deals={filtered} config={config} />
    
    {/* Deal Table */}
    <DealTable deals={filtered} />
    
    {/* Footer */}
    <div style={{textAlign:"center",padding:"24px 0 12px",borderTop:`1px solid ${C.border}`,marginTop:20}}>
      <div style={{fontSize:12,color:C.muted,marginBottom:4}}>Pipeline Intelligence Dashboard · {filtered.length} deals{isFiltered?" (filtered)":""}</div>
      <div style={{fontSize:11,color:C.muted,opacity:0.6}}>Built by <span style={{color:C.text,fontWeight:500}}>Antonio Mendoza</span> · RevOps Portfolio</div>
    </div>
  </div>;
}

// ═══ ROOT ═══
export default function PipelineDashboard() {
  const [view, setView] = useState("wizard");
  const [deals, setDeals] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [config, setConfig] = useState(null);
  
  const handleComplete = useCallback((cfg) => {
    const d = generateDeals(cfg);
    setDeals(d);
    setAnalytics(analyzeDeals(d));
    setConfig(cfg);
    setView("dashboard");
  }, []);
  
  const handleReset = useCallback(() => {
    setView("wizard");
    setDeals([]);
    setAnalytics(null);
    setConfig(null);
  }, []);
  
  if (view === "wizard") return <Wizard onComplete={handleComplete} />;
  return <Dashboard deals={deals} analytics={analytics} config={config} onReset={handleReset} />;
}
