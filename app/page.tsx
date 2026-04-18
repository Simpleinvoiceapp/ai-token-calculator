"use client";

import { useState, useEffect, useCallback, useRef } from "react";

// ─── Data ─────────────────────────────────────────────────────────────────────

type View = "hub" | "tokens" | "reading" | "cost" | "context" | "budget" | "speed" | "convert";

interface Model {
  id: string; name: string; vendor: string;
  inP: number; outP: number; ctx: number;
}

const MODELS: Model[] = [
  { id:"gpt-4o",          name:"GPT-4o",          vendor:"OpenAI",    inP:2.5,  outP:10,   ctx:128000  },
  { id:"gpt-4o-mini",     name:"GPT-4o mini",     vendor:"OpenAI",    inP:0.15, outP:0.60, ctx:128000  },
  { id:"claude-sonnet-4", name:"Claude Sonnet 4", vendor:"Anthropic", inP:3,    outP:15,   ctx:200000  },
  { id:"claude-haiku",    name:"Claude Haiku",    vendor:"Anthropic", inP:0.80, outP:4,    ctx:200000  },
  { id:"gemini-2-pro",    name:"Gemini 2 Pro",    vendor:"Google",    inP:1.25, outP:5,    ctx:1000000 },
  { id:"llama-3-70b",     name:"Llama 3 70B",     vendor:"Meta",      inP:0.60, outP:0.60, ctx:128000  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number) { return n.toLocaleString(); }
function fmt$(n: number) {
  if (n < 0.01) return "$" + n.toFixed(5);
  if (n < 1)    return "$" + n.toFixed(4);
  if (n < 100)  return "$" + n.toFixed(3);
  return "$" + n.toFixed(2);
}
function mmss(sec: number) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
function simpleTokenize(text: string): string[] {
  if (!text) return [];
  const parts: string[] = []; let buf = "";
  const flush = () => {
    if (!buf) return;
    let s = buf;
    while (s.length) {
      const t = s.length <= 5 ? s.length : s.length <= 8 ? Math.ceil(s.length / 2) : 4;
      parts.push(s.slice(0, t)); s = s.slice(t);
    }
    buf = "";
  };
  for (const ch of text) {
    if (/\s/.test(ch)) { flush(); parts.push(ch); }
    else if (/[.,!?;:()\[\]{}"'`\-—/\\|<>@#$%^&*_=+]/.test(ch)) { flush(); parts.push(ch); }
    else buf += ch;
  }
  flush();
  return parts;
}

// ─── Sound & particles ────────────────────────────────────────────────────────

let audioCtx: AudioContext | null = null;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  return audioCtx;
}
function chaChing() {
  try {
    const ctx = ensureAudio(); const now = ctx.currentTime;
    [[1318,0,.55,.16],[1975,0,.55,.09],[1568,.11,.9,.20],[2349,.11,.9,.10],[2637,.14,.75,.07]].forEach(([f,t,d,v]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f, now + t);
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.exponentialRampToValueAtTime(v, now + t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
      o.connect(g); g.connect(ctx.destination);
      o.start(now + t); o.stop(now + t + d + 0.02);
    });
  } catch {}
}
function coinClick() {
  try {
    const ctx = ensureAudio(), now = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "square"; o.frequency.setValueAtTime(2200, now); o.frequency.exponentialRampToValueAtTime(1100, now + 0.04);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.04, now + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.06);
  } catch {}
}
function spawnCoins(target: HTMLElement) {
  const layer = document.getElementById("part-layer");
  if (!layer || !target) return;
  const r = target.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const n = 14;
  for (let i = 0; i < n; i++) {
    const c = document.createElement("div");
    c.style.cssText = `position:absolute;width:22px;height:22px;border-radius:50%;
      background:radial-gradient(circle at 30% 30%,#ffe9a8 0%,#f5c542 45%,#b8860b 100%);
      box-shadow:0 0 0 1px rgba(255,220,120,0.6),0 0 16px rgba(255,200,80,0.55);
      color:#6a4a00;font:800 11px/22px var(--sans);text-align:center;
      transform:translate(-50%,-50%);will-change:transform,opacity;pointer-events:none;`;
    c.textContent = "$";
    c.style.left = cx + "px"; c.style.top = cy + "px";
    layer.appendChild(c);
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.3;
    const dist = 70 + Math.random() * 110;
    const dx = Math.cos(a) * dist, dy = Math.sin(a) * dist - 60;
    const fy = dy + 220 + Math.random() * 40;
    const rot = (Math.random() - 0.5) * 720;
    const delay = i * 12, dur = 800 + Math.random() * 300;
    c.animate([
      { transform: `translate(-50%,-50%) scale(0.3) rotate(0deg)`, opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5}px)) scale(1) rotate(${rot * 0.4}deg)`, opacity: 1, offset: 0.25 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${fy}px)) scale(0.5) rotate(${rot}deg)`, opacity: 0 }
    ], { duration: dur, delay, easing: "cubic-bezier(.3,.9,.4,1)", fill: "forwards" });
    setTimeout(() => c.remove(), dur + delay + 30);
    if (i < 3) setTimeout(coinClick, delay + 240);
  }
  target.style.transition = "transform .45s cubic-bezier(.2,.9,.2,1)";
  target.style.transform = "scale(1.15)";
  setTimeout(() => { target.style.transform = "scale(1)"; }, 250);
}

// ─── Arrow SVG ────────────────────────────────────────────────────────────────

const ArrowRight = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 5l7 7-7 7"/>
  </svg>
);

// ─── Nav ──────────────────────────────────────────────────────────────────────

function Nav({ view, model, onGoto }: { view: View; model: Model; onGoto: (v: View) => void }) {
  return (
    <nav style={{
      display:"flex", alignItems:"center", justifyContent:"space-between",
      padding:"18px 32px", borderBottom:"1px solid var(--line)",
      position:"sticky", top:0, zIndex:50,
      background:"rgba(9,9,11,0.85)", backdropFilter:"blur(14px)",
    }}>
      <button
        onClick={() => onGoto("hub")}
        style={{
          display:"inline-flex", alignItems:"center", gap:10,
          fontWeight:600, letterSpacing:"-0.01em", cursor:"pointer",
          background:"none", border:0, color:"var(--fg)", fontSize:15,
          fontFamily:"var(--sans)",
        }}
      >
        <span style={{
          width:22, height:22, borderRadius:6,
          background:"conic-gradient(from 120deg, var(--accent), #fff, var(--accent))",
          boxShadow:"0 0 0 1px rgba(255,255,255,0.1)",
          position:"relative", overflow:"hidden", display:"inline-block", flexShrink:0,
        }}>
          <span style={{
            position:"absolute", inset:3, borderRadius:4,
            background:"radial-gradient(circle at 30% 30%, rgba(255,255,255,0.9), transparent 60%), var(--bg)",
          }}/>
        </span>
        Lumen
        <small style={{ color:"var(--fg-3)", fontFamily:"var(--mono)", fontSize:12, marginLeft:6, fontWeight:400 }}>
          / calculators
        </small>
      </button>
      <div style={{ display:"flex", gap:4, alignItems:"center" }}>
        <span style={{
          fontFamily:"var(--mono)", fontSize:12, color:"var(--fg-3)",
          padding:"6px 12px", border:"1px solid var(--line)", borderRadius:999,
          marginRight:6, fontWeight:500,
        }}>
          {model.name}
        </span>
        {(["tokens","reading","cost","context","budget","speed","convert"] as View[]).slice(0,3).map(v => (
          <a
            key={v}
            onClick={(e) => { e.preventDefault(); onGoto(v); }}
            href="#"
            style={{
              color: view === v ? "var(--fg)" : "var(--fg-2)",
              font:"500 13px/1 var(--sans)", textDecoration:"none",
              padding:"8px 12px", borderRadius:8,
              background: view === v ? "rgba(255,255,255,0.04)" : "none",
            }}
          >
            {v === "tokens" ? "Tokens" : v === "reading" ? "Reading" : "Cost"}
          </a>
        ))}
      </div>
    </nav>
  );
}

// ─── Hub ──────────────────────────────────────────────────────────────────────

function Hub({ onGoto }: { onGoto: (v: View) => void }) {
  return (
    <div style={{ maxWidth:1280, margin:"0 auto", padding:"72px 40px 64px" }}>
      <header style={{ marginBottom:48, maxWidth:760 }}>
        <div style={{
          display:"inline-flex", alignItems:"center", gap:10,
          font:"500 11px/1 var(--mono)", color:"var(--fg-3)",
          letterSpacing:"0.16em", textTransform:"uppercase", marginBottom:18,
        }}>
          <span style={{
            width:8, height:8, borderRadius:"50%", background:"var(--accent)",
            boxShadow:"0 0 0 4px color-mix(in oklab, var(--accent) 22%, transparent)",
            animation:"pulse 2.4s ease-in-out infinite", display:"inline-block",
          }}/>
          AI calculators &amp; converters
        </div>
        <h1 style={{ margin:0, font:"500 clamp(44px,5.6vw,76px)/0.98 var(--sans)", letterSpacing:"-0.045em" }}>
          Every number<br/>behind your{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>
            prompt.
          </em>
        </h1>
        <p style={{ margin:"20px 0 0", color:"var(--fg-3)", fontSize:16, maxWidth:"58ch", lineHeight:1.55 }}>
          A tiny suite of calculators for anyone working with language models. Count tokens, estimate cost, measure reading time, plan budgets — all offline, no API key, no upload.
        </p>
      </header>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(12,1fr)", gridAutoRows:"minmax(180px,auto)", gap:14 }}>

        {/* Token counter — hero */}
        <ToolCard col={7} row={2} num="01 · Featured" badge="Live" badgeNew onClick={() => onGoto("tokens")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Token counter</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            Paste anything. See how GPT, Claude, Gemini and Llama would split it into tokens, in real time.
          </p>
          <div style={{ display:"flex", flexWrap:"wrap", gap:4, maxHeight:100, overflow:"hidden", marginTop:8 }}>
            {["Count","every","tok","en","·","Be","fore","you","spend","."].map((t, i) => (
              <span key={i} style={{
                font:"500 12px/1 var(--mono)", padding:"5px 8px", borderRadius:6,
                background: i % 2 === 0 ? "color-mix(in oklab, var(--accent) 14%, transparent)" : "rgba(255,255,255,0.04)",
                border: i % 2 === 0 ? "1px solid color-mix(in oklab, var(--accent) 35%, transparent)" : "1px solid var(--line)",
                color: i % 2 === 0 ? "color-mix(in oklab, var(--accent) 80%, #fff)" : "var(--fg)",
              }}>
                {t}
              </span>
            ))}
          </div>
        </ToolCard>

        {/* Reading time */}
        <ToolCard col={5} num="02 · Converter" badge="New" onClick={() => onGoto("reading")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Words → minutes</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            Reading time, speaking time, and presentation length from any text.
          </p>
          <div style={{ display:"flex", alignItems:"center", gap:14, marginTop:6 }}>
            <span style={{ font:"300 56px/1 var(--sans)", letterSpacing:"-0.04em", fontVariantNumeric:"tabular-nums" }}>4:32</span>
            <div style={{ flex:1 }}>
              <div style={{ font:"500 11px/1 var(--mono)", color:"var(--fg-3)", letterSpacing:"0.12em", textTransform:"uppercase" }}>Min · read</div>
              <div style={{ height:4, background:"var(--line)", borderRadius:999, overflow:"hidden", marginTop:12 }}>
                <span style={{ display:"block", height:"100%", background:"linear-gradient(90deg, var(--accent), var(--gold))", width:"62%" }}/>
              </div>
            </div>
          </div>
        </ToolCard>

        {/* Cost calculator */}
        <ToolCard col={4} num="03 · Calculator" onClick={() => onGoto("cost")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Cost calculator</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            Tokens × model price = USD. Across every major provider.
          </p>
          <div style={{ marginTop:14 }}>
            {[["1,000 tok","$0.0030"],["10K tok","$0.0300"],["100K tok","$0.3000"]].map(([l,v]) => (
              <div key={l} style={{ display:"flex", justifyContent:"space-between", font:"500 12px/1.6 var(--mono)", color:"var(--fg-2)" }}>
                <span>{l}</span><b style={{ color:"var(--gold)", fontWeight:500 }}>{v}</b>
              </div>
            ))}
          </div>
        </ToolCard>

        {/* Context window */}
        <ToolCard col={4} num="04 · Analyzer" onClick={() => onGoto("context")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Context window</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            How much of the model's memory your prompt fills.
          </p>
          <div style={{ display:"flex", alignItems:"flex-end", gap:3, height:48, marginTop:"auto" }}>
            {Array.from({length:16}, (_,i) => (
              <i key={i} style={{
                flex:1, height: 10 + Math.sin(i*0.7)*16 + (i * 1.5),
                background:"linear-gradient(180deg, var(--accent), color-mix(in oklab, var(--accent) 20%, transparent))",
                borderRadius:2, display:"block",
                opacity: 0.3 + i/18,
              }}/>
            ))}
          </div>
        </ToolCard>

        {/* Monthly budget */}
        <ToolCard col={4} num="05 · Estimator" onClick={() => onGoto("budget")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Monthly budget</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            Requests / day × tokens × model = monthly API spend.
          </p>
          <div style={{ font:"300 38px/1 var(--sans)", letterSpacing:"-0.03em", color:"var(--gold)", marginTop:6 }}>
            $124<small style={{ font:"500 11px/1 var(--mono)", color:"var(--fg-3)", letterSpacing:"0.12em", textTransform:"uppercase", marginLeft:10, display:"inline-block" }}>/ month</small>
          </div>
        </ToolCard>

        {/* Throughput timer */}
        <ToolCard col={4} num="06 · Utility" onClick={() => onGoto("speed")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Throughput timer</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            How long will a response take at N tokens/sec?
          </p>
          <div style={{ display:"flex", alignItems:"baseline", gap:6, marginTop:16 }}>
            <b style={{ font:"300 38px/1 var(--sans)", letterSpacing:"-0.03em", fontWeight:300 }}>12.4s</b>
            <span style={{ font:"500 11px/1 var(--mono)", color:"var(--fg-3)", letterSpacing:"0.12em", textTransform:"uppercase" }}>@ 85 tok/sec</span>
          </div>
        </ToolCard>

        {/* Tokens ↔ words */}
        <ToolCard col={4} num="07 · Converter" onClick={() => onGoto("convert")}>
          <h3 style={{ margin:0, font:"500 24px/1.15 var(--sans)", letterSpacing:"-0.025em" }}>Tokens ↔ words</h3>
          <p style={{ margin:"8px 0 0", color:"var(--fg-3)", fontSize:13, lineHeight:1.5 }}>
            Quick two-way conversion between tokens, words, and characters.
          </p>
          <div style={{ display:"flex", gap:18, font:"500 14px/1 var(--mono)", color:"var(--fg-2)", marginTop:14 }}>
            <span>
              <b style={{ color:"var(--fg)", fontSize:22, fontWeight:400 }}>750</b><br/>
              <small style={{ color:"var(--fg-4)", fontSize:10, letterSpacing:"0.1em", textTransform:"uppercase" }}>tokens</small>
            </span>
            <span style={{ color:"var(--fg-4)", alignSelf:"center" }}>≈</span>
            <span>
              <b style={{ color:"var(--fg)", fontSize:22, fontWeight:400 }}>562</b><br/>
              <small style={{ color:"var(--fg-4)", fontSize:10, letterSpacing:"0.1em", textTransform:"uppercase" }}>words</small>
            </span>
          </div>
        </ToolCard>
      </div>
    </div>
  );
}

function ToolCard({
  col, row, num, badge, badgeNew, onClick, children,
}: {
  col?: number; row?: number; num: string; badge?: string; badgeNew?: boolean;
  onClick: () => void; children: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        gridColumn: `span ${col || 4}`,
        gridRow: row ? `span ${row}` : undefined,
        position:"relative", overflow:"hidden", cursor:"pointer",
        background: hovered ? "linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.012))" : "linear-gradient(180deg,rgba(255,255,255,0.028),rgba(255,255,255,0.008))",
        border: `1px solid ${hovered ? "var(--line-2)" : "var(--line)"}`,
        borderRadius:20, padding:"22px 22px 20px",
        display:"flex", flexDirection:"column", justifyContent:"space-between", gap:16,
        transform: hovered ? "translateY(-2px)" : "none",
        transition:"transform .3s cubic-bezier(.2,.7,.2,1), border-color .2s ease, background .2s ease",
        textAlign:"left", color:"var(--fg)", fontFamily:"var(--sans)",
      }}
    >
      <div style={{ font:"500 10px/1 var(--mono)", color:"var(--fg-3)", letterSpacing:"0.16em", textTransform:"uppercase", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <span>{num}</span>
        {badge && (
          <span style={{
            fontSize:10, color: badgeNew ? "var(--accent)" : "var(--fg-4)",
            border: `1px solid ${badgeNew ? "color-mix(in oklab, var(--accent) 40%, transparent)" : "var(--line)"}`,
            background: badgeNew ? "color-mix(in oklab, var(--accent) 10%, transparent)" : "none",
            padding:"3px 7px", borderRadius:999, letterSpacing:"0.1em",
          }}>
            {badge}
          </span>
        )}
      </div>
      <div style={{ flex:1 }}>{children}</div>
      <div style={{
        display:"inline-flex", alignItems:"center", gap:6,
        font:"500 12px/1 var(--mono)", color: hovered ? "var(--accent)" : "var(--fg-2)",
        letterSpacing:"0.04em", textTransform:"uppercase", paddingTop:8,
        transition:"color .2s ease",
      }}>
        Open tool <ArrowRight />
      </div>
    </button>
  );
}

// ─── Token Counter ────────────────────────────────────────────────────────────

function TokenView({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState("");
  const [modelId, setModelId] = useState("claude-sonnet-4");
  const [tiktokenReady, setTiktokenReady] = useState(false);
  const [tokenCount, setTokenCount] = useState(0);
  const [prevCount, setPrevCount] = useState(0);
  const [breakdown, setBreakdown] = useState<string[]>([]);
  const encRef = useRef<any>(null);
  const debRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const costRef = useRef<HTMLDivElement>(null);

  const model = MODELS.find(m => m.id === modelId) || MODELS[2];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tk = await import("js-tiktoken") as any;
        const enc = (tk.get_encoding || tk.default?.get_encoding)("cl100k_base");
        if (!cancelled) { encRef.current = enc; setTiktokenReady(true); }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const tokenize = useCallback((input: string) => {
    if (!input) { setTokenCount(0); setBreakdown([]); return; }
    if (encRef.current) {
      const ids: Uint32Array = encRef.current.encode(input);
      setTokenCount(ids.length);
      const decoder = new TextDecoder();
      const parts: string[] = [];
      for (let i = 0; i < Math.min(ids.length, 250); i++) {
        const bytes: Uint8Array = encRef.current.decode(new Uint32Array([ids[i]]));
        parts.push(decoder.decode(bytes).replace(/\s/g, "·") || "␣");
      }
      setBreakdown(parts);
    } else {
      const toks = simpleTokenize(input).filter(t => !/^\s+$/.test(t));
      setTokenCount(toks.length);
      setBreakdown(toks.slice(0, 250).map(t => t.replace(/\s/g, "·") || "␣"));
    }
  }, []);

  useEffect(() => {
    if (debRef.current) clearTimeout(debRef.current);
    debRef.current = setTimeout(() => tokenize(text), 80);
    return () => { if (debRef.current) clearTimeout(debRef.current); };
  }, [text, tokenize, tiktokenReady]);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const costIn = (tokenCount / 1_000_000) * model.inP;
  const ctxPct = Math.min(100, (tokenCount / model.ctx) * 100);
  const delta = tokenCount - prevCount;

  function runAnalyzeEffects() {
    if (!text.trim()) return;
    if (costRef.current) spawnCoins(costRef.current);
    setTimeout(chaChing, 300);
    setPrevCount(tokenCount);
  }

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end", marginBottom:32, gap:32, flexWrap:"wrap" }}>
        <div>
          <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
            Count every token.<br/>Before you{" "}
            <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>spend.</em>
          </h1>
          <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
            Paste anything. We tokenize it in real time across every major model, with exact cost and context usage.
          </p>
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn" onClick={() => {
            setText(`The world is not made of atoms. It is made of stories — and now, of tokens.\n\nEvery phrase you send to a language model is first broken into small fragments the model can read. A word like "tokenization" might become three tokens: "token", "iz", "ation".`);
          }}>
            Load sample
          </button>
          <button className="btn primary" onClick={runAnalyzeEffects}>
            Analyze <span className="kbd">⌘↵</span>
          </button>
        </div>
      </div>

      <div className="bento">
        {/* Editor */}
        <div className="card sp7 rsp4">
          <div className="card-head">
            <div className="card-label live">Input · live</div>
            <div className="card-label">{fmt(charCount)} chars · {fmt(wordCount)} words</div>
          </div>
          <textarea
            className="editor"
            placeholder="Paste or type text here…"
            spellCheck={false}
            value={text}
            onChange={e => setText(e.target.value)}
          />
          <div className="ef">
            <div style={{ display:"flex", gap:6 }}>
              <button className="btn" onClick={() => setText("")}>Clear</button>
              <button className="btn" onClick={() => {
                navigator.clipboard?.writeText(`Model: ${model.name}\nTokens: ${tokenCount}\nCost: ${fmt$(costIn)}`);
              }}>Copy report</button>
            </div>
            <div style={{ font:"500 11px/1 var(--mono)", color:"var(--fg-3)" }}>⌘↵ Analyze</div>
          </div>
        </div>

        {/* Token count */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Tokens</div>
            <div className="card-label">{delta !== 0 ? (delta > 0 ? `+${delta} since last` : `${delta} since last`) : ""}</div>
          </div>
          <div className="big">{fmt(tokenCount)}</div>
          <div className="sub">input · {model.name}</div>
        </div>

        {/* Cost */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Cost · USD</div>
            <div className="card-label">per request</div>
          </div>
          <div className="big sm gold" ref={costRef}>{fmt$(costIn)}</div>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:12, font:"500 11px/1 var(--mono)", color:"var(--fg-3)" }}>
            <span>{ctxPct < 0.01 && tokenCount ? "<0.01%" : ctxPct.toFixed(2) + "%"}</span>
            <div className="bar" style={{ flex:1 }}><span style={{ width: ctxPct + "%" }}/></div>
            <span style={{ color:"var(--fg-4)" }}>context</span>
          </div>
        </div>

        {/* Model selector */}
        <div className="card sp5 rsp3">
          <div className="card-head">
            <div className="card-label">Model</div>
            <div className="card-label">IN / OUT · 1M</div>
          </div>
          <div className="mlist">
            {MODELS.map(m => (
              <div
                key={m.id}
                className={`mrow${m.id === modelId ? " active" : ""}`}
                onClick={() => setModelId(m.id)}
              >
                <span className="mk"/>
                <span>
                  {m.name}
                  <div className="vnd">{m.vendor}</div>
                </span>
                <div className="pr">${m.inP.toFixed(2)} / ${m.outP.toFixed(2)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Breakdown */}
        <div className="card sp7 rsp3">
          <div className="card-head">
            <div className="card-label">Breakdown</div>
            <div className="card-label">{fmt(tokenCount)} tokens {tiktokenReady ? "" : "· approx"}</div>
          </div>
          <div className="bd-wrap">
            {breakdown.length === 0
              ? <div className="bd-empty">Token chunks will appear here.</div>
              : breakdown.map((t, i) => (
                  <span key={i} className="bd">{t}</span>
                ))}
            {tokenCount > 250 && (
              <span className="bd" style={{ color:"var(--fg-4)" }}>+{tokenCount - 250}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Reading Time ─────────────────────────────────────────────────────────────

function ReadingView({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState("");
  const [wpm, setWpm] = useState(238);
  const [spm, setSpm] = useState(150);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = text.length;
  const sents = text.trim() ? ((text.match(/[^.!?]+[.!?]+/g) || []).length || 1) : 0;
  const paras = text.trim() ? text.split(/\n\s*\n/).filter(Boolean).length : 0;
  const pages = (words / 275).toFixed(1);

  const SAMPLE = `A good product is a story told through pixels. Every click, every transition, every delay is a sentence. The best designers edit their work the way great writers edit prose — cutting anything that isn't earning its place. Begin with the reader, not the writer. Begin with the user, not the feature. Build outward from attention. A token is a quantum of meaning. A minute is a quantum of life. Respect both.`;

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          From words to{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>minutes.</em>
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          Paste text to estimate reading time, speaking time, and presentation length — with adjustable pace.
        </p>
      </div>

      <div className="bento">
        {/* Editor */}
        <div className="card sp7 rsp4">
          <div className="card-head">
            <div className="card-label live">Input · text</div>
            <div className="card-label">{fmt(words)} words</div>
          </div>
          <textarea className="editor" placeholder="Paste your text, article, or script…" spellCheck={false}
            value={text} onChange={e => setText(e.target.value)} />
          <div className="ef">
            <button className="btn" onClick={() => setText(SAMPLE)}>Load sample</button>
            <button className="btn" onClick={() => setText("")}>Clear</button>
          </div>
        </div>

        {/* Reading time */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Reading time</div>
            <div className="card-label">{wpm} wpm</div>
          </div>
          <div className="rt-big">
            <span>{mmss((words / wpm) * 60)}</span>
            <span className="u">min</span>
          </div>
        </div>

        {/* Speaking time */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Speaking time</div>
            <div className="card-label">{spm} wpm</div>
          </div>
          <div className="rt-big">
            <span>{mmss((words / spm) * 60)}</span>
            <span className="u">min</span>
          </div>
        </div>

        {/* Reading speed */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Reading speed</div>
            <div className="card-label">{wpm} wpm</div>
          </div>
          <div className="seg" style={{ marginTop:6 }}>
            {[{l:"Slow",v:180},{l:"Avg",v:238},{l:"Fast",v:300},{l:"Skim",v:450}].map(b => (
              <button key={b.v} className={wpm === b.v ? "active" : ""} onClick={() => setWpm(b.v)}>{b.l}</button>
            ))}
          </div>
          <div className="fld-row">
            <input type="range" min="100" max="600" step="5" value={wpm} onChange={e => setWpm(+e.target.value)} />
            <span className="val">{wpm}</span>
          </div>
        </div>

        {/* Speaking speed */}
        <div className="card sp5 rsp2">
          <div className="card-head">
            <div className="card-label">Speaking speed</div>
            <div className="card-label">{spm} wpm</div>
          </div>
          <div className="seg" style={{ marginTop:6 }}>
            {[{l:"Keynote",v:110},{l:"Normal",v:150},{l:"Fast",v:185}].map(b => (
              <button key={b.v} className={spm === b.v ? "active" : ""} onClick={() => setSpm(b.v)}>{b.l}</button>
            ))}
          </div>
          <div className="fld-row">
            <input type="range" min="80" max="250" step="5" value={spm} onChange={e => setSpm(+e.target.value)} />
            <span className="val">{spm}</span>
          </div>
        </div>

        {/* Length at a glance */}
        <div className="card sp12">
          <div className="card-head"><div className="card-label">Length at a glance</div></div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:1, background:"var(--line)", border:"1px solid var(--line)", borderRadius:10, overflow:"hidden", marginTop:4 }}>
            {[["Words",fmt(words)],["Chars",fmt(chars)],["Sentences",fmt(sents)],["Paragraphs",fmt(paras)],["Pages",pages]].map(([l,v]) => (
              <div key={l} style={{ background:"var(--bg-2)", padding:"14px 16px" }}>
                <div style={{ font:"500 10px/1 var(--mono)", color:"var(--fg-3)", letterSpacing:"0.14em", textTransform:"uppercase" }}>{l}</div>
                <div style={{ font:"400 22px/1.2 var(--sans)", marginTop:8, letterSpacing:"-0.02em", fontVariantNumeric:"tabular-nums" }}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Cost Calculator ──────────────────────────────────────────────────────────

function CostView({ onBack, activeModelId }: { onBack: () => void; activeModelId: string }) {
  const [inT, setInT] = useState(1000);
  const [outT, setOutT] = useState(500);
  const [req, setReq] = useState(1);

  const rows = MODELS.map(m => {
    const cost = (inT / 1e6) * m.inP + (outT / 1e6) * m.outP;
    return { m, cost, total: cost * req };
  });
  const maxTotal = Math.max(...rows.map(r => r.total), 0.0000001);
  const activeRow = rows.find(r => r.m.id === activeModelId) || rows[2];

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          What will it{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>cost?</em>
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          Pick token counts and model — see the price across every provider side-by-side.
        </p>
      </div>

      <div className="bento">
        {/* Configure */}
        <div className="card sp5 rsp3">
          <div className="card-head"><div className="card-label">Configure</div></div>
          <div style={{ marginTop:6 }}>
            <label className="fld">Input tokens</label>
            <input type="number" className="input-num" value={inT} min="0" onChange={e => setInT(+e.target.value)} />
            <input type="range" min="0" max="200000" step="100" value={Math.min(200000, inT)} onChange={e => setInT(+e.target.value)} />
          </div>
          <div style={{ marginTop:14 }}>
            <label className="fld">Output tokens</label>
            <input type="number" className="input-num" value={outT} min="0" onChange={e => setOutT(+e.target.value)} />
            <input type="range" min="0" max="50000" step="100" value={Math.min(50000, outT)} onChange={e => setOutT(+e.target.value)} />
          </div>
          <div style={{ marginTop:14 }}>
            <label className="fld">Requests</label>
            <input type="number" className="input-num" value={req} min="1" onChange={e => setReq(+e.target.value)} />
          </div>
        </div>

        {/* Price table */}
        <div className="card sp7 rsp3">
          <div className="card-head">
            <div className="card-label">Price across models</div>
            <div className="card-label">{fmt$(activeRow.cost)} · per request (active)</div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:1, background:"var(--line)", border:"1px solid var(--line)", borderRadius:10, overflow:"hidden", marginTop:4 }}>
            {rows.map(r => (
              <div key={r.m.id} style={{ background:"var(--bg-2)", padding:"12px 16px", display:"grid", gridTemplateColumns:"auto 1fr auto", gap:14, alignItems:"center" }}>
                <span style={{ font:"500 13px/1 var(--sans)", letterSpacing:"-0.01em", minWidth:130 }}>{r.m.name}</span>
                <div className="bar"><span style={{ width: maxTotal ? (r.total / maxTotal * 100) + "%" : "0%" }}/></div>
                <span style={{ font:"500 13px/1 var(--mono)", color:"var(--gold)", minWidth:100, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{fmt$(r.total)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly extrapolation */}
        <div className="card sp12">
          <div className="card-head">
            <div className="card-label">Monthly extrapolation</div>
            <div className="card-label">at current rate</div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14, marginTop:4 }}>
            {[["per day", activeRow.total, false],["per week", activeRow.total*7, false],["per month", activeRow.total*30, true],["per year", activeRow.total*365, false]].map(([l,v,gold]) => (
              <div key={String(l)}>
                <div className="sub" style={{ margin:0 }}>{l}</div>
                <div className={`big sm${gold ? " gold" : ""}`} style={{ marginTop:6 }}>{fmt$(v as number)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Context Window ───────────────────────────────────────────────────────────

function ContextView({ onBack }: { onBack: () => void }) {
  const [tokens, setTokens] = useState(8000);

  const avg = MODELS.reduce((s, m) => s + Math.min(100, (tokens / m.ctx) * 100), 0) / MODELS.length;

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          How much{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>memory</em>
          {" "}am I using?
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          See how many of the model's context-window tokens your prompt consumes.
        </p>
      </div>

      <div className="bento">
        <div className="card sp5 rsp2">
          <div className="card-head"><div className="card-label">Your prompt size</div></div>
          <label className="fld" style={{ marginTop:6 }}>Tokens</label>
          <input type="number" className="input-num" value={tokens} min="0" onChange={e => setTokens(+e.target.value)} />
          <input type="range" min="0" max="500000" step="100" value={Math.min(500000, tokens)} onChange={e => setTokens(+e.target.value)} style={{ marginTop:8 }} />
        </div>

        <div className="card sp7 rsp2">
          <div className="card-head">
            <div className="card-label">Context usage</div>
            <div className="card-label">{avg.toFixed(1)}% avg across models</div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:4 }}>
            {MODELS.map(m => {
              const pct = Math.min(100, (tokens / m.ctx) * 100);
              const color = pct > 80 ? "var(--gold)" : pct > 50 ? "var(--accent)" : "var(--fg-2)";
              return (
                <div key={m.id} style={{ display:"grid", gridTemplateColumns:"160px 1fr 90px", gap:14, alignItems:"center", padding:"10px 14px", border:"1px solid var(--line)", borderRadius:10, background:"rgba(255,255,255,0.015)" }}>
                  <div>
                    <div style={{ font:"500 13px/1 var(--sans)", letterSpacing:"-0.01em" }}>{m.name}</div>
                    <div style={{ font:"400 10px/1 var(--mono)", color:"var(--fg-4)", marginTop:4 }}>{fmt(m.ctx)} ctx</div>
                  </div>
                  <div className="bar"><span style={{ width: pct + "%", background: color }}/></div>
                  <div style={{ font:"500 13px/1 var(--mono)", color, textAlign:"right", fontVariantNumeric:"tabular-nums" }}>
                    {pct < 0.01 && tokens ? "<0.01%" : pct.toFixed(2) + "%"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Budget ───────────────────────────────────────────────────────────────────

function BudgetView({ onBack }: { onBack: () => void }) {
  const [reqPerDay, setReqPerDay] = useState(100);
  const [inTok, setInTok] = useState(800);
  const [outTok, setOutTok] = useState(300);

  const rows = MODELS.map(m => {
    const per = (inTok / 1e6) * m.inP + (outTok / 1e6) * m.outP;
    return { m, monthly: per * reqPerDay * 30 };
  }).sort((a, b) => b.monthly - a.monthly);
  const maxM = Math.max(...rows.map(r => r.monthly), 0.0000001);

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          Plan your{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>API budget.</em>
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          Estimate monthly spend from usage volume. Tune numbers until it fits your plan.
        </p>
      </div>

      <div className="bento">
        <div className="card sp5 rsp3">
          <div className="card-head"><div className="card-label">Volume</div></div>
          <div style={{ marginTop:6 }}>
            <label className="fld">Requests / day</label>
            <input type="number" className="input-num" value={reqPerDay} min="0" onChange={e => setReqPerDay(+e.target.value)} />
          </div>
          <div style={{ marginTop:14 }}>
            <label className="fld">Input tok / request (avg)</label>
            <input type="number" className="input-num" value={inTok} onChange={e => setInTok(+e.target.value)} />
          </div>
          <div style={{ marginTop:14 }}>
            <label className="fld">Output tok / request (avg)</label>
            <input type="number" className="input-num" value={outTok} onChange={e => setOutTok(+e.target.value)} />
          </div>
        </div>

        <div className="card sp7 rsp3">
          <div className="card-head">
            <div className="card-label">Spend by model</div>
            <div className="card-label">per month</div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:10, marginTop:4 }}>
            {rows.map(r => (
              <div key={r.m.id} style={{ display:"grid", gridTemplateColumns:"160px 1fr 110px", gap:14, alignItems:"center", padding:"10px 14px", border:"1px solid var(--line)", borderRadius:10, background:"rgba(255,255,255,0.015)" }}>
                <div>
                  <div style={{ font:"500 13px/1 var(--sans)", letterSpacing:"-0.01em" }}>{r.m.name}</div>
                  <div style={{ font:"400 10px/1 var(--mono)", color:"var(--fg-4)", marginTop:4 }}>{r.m.vendor}</div>
                </div>
                <div className="bar"><span style={{ width: maxM ? (r.monthly / maxM * 100) + "%" : "0%" }}/></div>
                <div style={{ font:"500 13px/1 var(--mono)", color:"var(--gold)", textAlign:"right", fontVariantNumeric:"tabular-nums" }}>{fmt$(r.monthly)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Speed ────────────────────────────────────────────────────────────────────

function SpeedView({ onBack }: { onBack: () => void }) {
  const [tokensToGen, setTokensToGen] = useState(1000);
  const [rate, setRate] = useState(85);

  const secs = tokensToGen / rate;

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          Throughput{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>timer.</em>
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          Estimate how long a response will take at a given tokens/sec throughput.
        </p>
      </div>

      <div className="bento">
        <div className="card sp5 rsp2">
          <div className="card-head"><div className="card-label">Parameters</div></div>
          <div style={{ marginTop:6 }}>
            <label className="fld">Tokens to generate</label>
            <input type="number" className="input-num" value={tokensToGen} onChange={e => setTokensToGen(+e.target.value)} />
          </div>
          <div style={{ marginTop:14 }}>
            <label className="fld">Throughput · tokens / sec</label>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <input type="range" id="sp-rate" min="5" max="300" step="5" value={rate} onChange={e => setRate(+e.target.value)} />
              <span className="val">{rate}</span>
            </div>
          </div>
        </div>

        <div className="card sp7 rsp2">
          <div className="card-head"><div className="card-label">Estimated time</div></div>
          <div className="rt-big">
            <span>{mmss(secs)}</span>
            <span className="u">min : sec</span>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginTop:18, font:"500 11px/1 var(--mono)", color:"var(--fg-3)" }}>
            <div>
              <span style={{ color:"var(--fg)", font:"400 18px/1 var(--sans)" }}>{secs.toFixed(1)}</span>
              <div style={{ marginTop:4 }}>seconds</div>
            </div>
            <div>
              <span style={{ color:"var(--fg)", font:"400 18px/1 var(--sans)" }}>{rate}</span>
              <div style={{ marginTop:4 }}>tok / sec</div>
            </div>
            <div>
              <span style={{ color:"var(--fg)", font:"400 18px/1 var(--sans)" }}>{Math.round(rate * 0.75)}</span>
              <div style={{ marginTop:4 }}>words / sec</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Convert ──────────────────────────────────────────────────────────────────

function ConvertView({ onBack }: { onBack: () => void }) {
  const [ratio, setRatio] = useState(1.33);
  const [tok, setTok] = useState(1000);
  const [word, setWord] = useState(750);
  const [ch, setCh] = useState(3900);
  const [page, setPage] = useState(3.0);
  const CPW = 5.2;

  function update(src: "tok"|"word"|"char"|"page"|"ratio", r: number, t: number, w: number, c: number, p: number) {
    let nt = t, nw = w, nc = c, np = p;
    if (src === "tok")   { nw = nt / r; nc = nw * CPW; np = nw / 250; }
    if (src === "word")  { nt = nw * r; nc = nw * CPW; np = nw / 250; }
    if (src === "char")  { nw = nc / CPW; nt = nw * r; np = nw / 250; }
    if (src === "page")  { nw = np * 250; nt = nw * r; nc = nw * CPW; }
    if (src === "ratio") { nw = word; nt = nw * r; nc = nw * CPW; np = nw / 250; }
    setTok(Math.round(nt)); setWord(Math.round(nw)); setCh(Math.round(nc)); setPage(parseFloat(np.toFixed(1)));
  }

  return (
    <div style={{ padding:"56px 40px 60px", maxWidth:1400, margin:"0 auto" }}>
      <Back onBack={onBack} />
      <div style={{ marginBottom:32 }}>
        <h1 style={{ margin:0, font:"500 clamp(36px,4.6vw,60px)/0.98 var(--sans)", letterSpacing:"-0.04em" }}>
          Tokens ↔{" "}
          <em style={{ fontStyle:"italic", color:"var(--accent)", fontFamily:"var(--serif)", fontWeight:400 }}>words.</em>
        </h1>
        <p style={{ margin:"14px 0 0", color:"var(--fg-3)", fontSize:15, maxWidth:"60ch", lineHeight:1.55 }}>
          Quick two-way conversion between tokens, words, characters, and pages — using a configurable ratio.
        </p>
      </div>

      <div className="bento">
        <div className="card sp12" style={{ gridRow:"span 3" }}>
          <div className="card-head">
            <div className="card-label">Linked values · edit any field</div>
            <div className="card-label">{ratio.toFixed(2)} tok per word</div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:16, marginTop:6 }}>
            {[
              { l:"Tokens",      val:tok,  set:(v:number)=>{ setTok(v); update("tok",ratio,v,word,ch,page); } },
              { l:"Words",       val:word, set:(v:number)=>{ setWord(v); update("word",ratio,tok,v,ch,page); } },
              { l:"Characters",  val:ch,   set:(v:number)=>{ setCh(v); update("char",ratio,tok,word,v,page); } },
              { l:"Pages (A4)",  val:page, set:(v:number)=>{ setPage(v); update("page",ratio,tok,word,ch,v); } },
            ].map(f => (
              <div key={f.l}>
                <label className="fld">{f.l}</label>
                <input type="number" className="input-num" value={f.val} step={f.l.startsWith("Page") ? 0.1 : 1}
                  onChange={e => f.set(+e.target.value)} />
              </div>
            ))}
          </div>
          <div style={{ marginTop:22, display:"flex", alignItems:"center", gap:14 }}>
            <label className="fld" style={{ margin:0 }}>Ratio · tokens per word</label>
            <input type="range" min="0.8" max="2" step="0.01" value={ratio} style={{ flex:1 }}
              onChange={e => { const r = +e.target.value; setRatio(r); update("ratio",r,tok,word,ch,page); }} />
            <span className="val">{ratio.toFixed(2)}</span>
          </div>
          <div style={{ marginTop:14, font:"500 11px/1.5 var(--mono)", color:"var(--fg-4)", letterSpacing:"0.04em" }}>
            English avg ≈ 1.33 tok/word · Code ≈ 1.8 · CJK can be 2–3
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Back button ──────────────────────────────────────────────────────────────

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button
      onClick={onBack}
      style={{
        display:"inline-flex", alignItems:"center", gap:8,
        background:0 as any, border:0, color:"var(--fg-3)",
        font:"500 12px/1 var(--mono)", letterSpacing:"0.08em", textTransform:"uppercase",
        cursor:"pointer", padding:"6px 0", marginBottom:22,
      }}
      onMouseEnter={e => (e.currentTarget.style.color = "var(--fg)")}
      onMouseLeave={e => (e.currentTarget.style.color = "var(--fg-3)")}
    >
      ← All tools
    </button>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [view, setView] = useState<View>("hub");
  const [modelId, setModelId] = useState("claude-sonnet-4");
  const model = MODELS.find(m => m.id === modelId) || MODELS[2];

  function goto(v: View) {
    setView(v);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // Inject bento + utility CSS into <head>
  useEffect(() => {
    const id = "lumen-util-css";
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
      .bento{display:grid;grid-template-columns:repeat(12,1fr);grid-auto-rows:140px;gap:14px}
      .card{position:relative;overflow:hidden;background:linear-gradient(180deg,rgba(255,255,255,0.025),rgba(255,255,255,0.008));border:1px solid var(--line);border-radius:18px;padding:20px;display:flex;flex-direction:column}
      .card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
      .card-label{font:500 10px/1 var(--mono);color:var(--fg-3);letter-spacing:0.16em;text-transform:uppercase;display:inline-flex;align-items:center;gap:8px}
      .card-label::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--fg-4)}
      .card-label.live::before{background:var(--accent);box-shadow:0 0 0 3px color-mix(in oklab,var(--accent) 18%,transparent)}
      .big{font:300 64px/1 var(--sans);letter-spacing:-0.045em;font-variant-numeric:tabular-nums}
      .big.sm{font-size:48px;letter-spacing:-0.035em}
      .big.gold{color:var(--gold)}
      .sub{font:500 11px/1 var(--mono);color:var(--fg-3);margin-top:8px;letter-spacing:0.06em}
      .editor{flex:1;border:0;outline:0;background:transparent;color:var(--fg);resize:none;font:400 14px/1.6 var(--sans);padding:0}
      .editor::placeholder{color:var(--fg-4)}
      .ef{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
      .bar{height:4px;background:var(--line);border-radius:4px;overflow:hidden}
      .bar span{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--gold));border-radius:4px;transition:width .6s cubic-bezier(.2,.7,.2,1)}
      .sp7{grid-column:span 7}.sp5{grid-column:span 5}
      .sp6{grid-column:span 6}.sp4{grid-column:span 4}
      .sp3{grid-column:span 3}.sp8{grid-column:span 8}
      .sp12{grid-column:span 12}
      .rsp2{grid-row:span 2}.rsp3{grid-row:span 3}.rsp4{grid-row:span 4}
      .btn{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,0.02);color:var(--fg-2);font:500 12px/1 var(--mono);cursor:pointer;transition:all .15s ease}
      .btn:hover{color:var(--fg);border-color:var(--line-2)}
      .btn.primary{background:var(--fg);color:var(--bg);border-color:var(--fg);font-weight:600}
      .kbd{font-size:10px;padding:3px 5px;border-radius:4px;background:rgba(0,0,0,0.15);color:rgba(0,0,0,0.6)}
      .seg{display:flex;gap:4px;background:rgba(255,255,255,0.04);padding:3px;border-radius:10px}
      .seg button{flex:1;background:0;border:0;color:var(--fg-2);font:500 12px/1 var(--sans);padding:8px;border-radius:8px;cursor:pointer}
      .seg button.active{background:var(--fg);color:var(--bg);font-weight:600}
      .mlist{display:flex;flex-direction:column;gap:2px;margin-top:4px;overflow-y:auto}
      .mrow{display:grid;grid-template-columns:12px 1fr auto;gap:12px;align-items:center;padding:8px 10px;border-radius:8px;font-size:13px;cursor:pointer}
      .mrow:hover{background:rgba(255,255,255,0.03)}
      .mrow.active{background:color-mix(in oklab,var(--accent) 10%,transparent)}
      .mk{width:8px;height:8px;border-radius:50%;border:1.5px solid var(--line-3)}
      .mrow.active .mk{background:var(--accent);border-color:var(--accent)}
      .vnd{font:400 10px/1 var(--mono);color:var(--fg-4);margin-top:3px}
      .pr{font:500 11px/1 var(--mono);color:var(--fg-3);text-align:right}
      .bd-wrap{flex:1;display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;overflow-y:auto;align-content:flex-start}
      .bd{font:500 12px/1 var(--mono);color:var(--fg);padding:5px 9px;border-radius:6px;background:rgba(255,255,255,0.04);border:1px solid transparent}
      .bd:nth-child(2n){color:var(--accent);background:color-mix(in oklab,var(--accent) 10%,transparent)}
      .bd-empty{color:var(--fg-4);font-size:13px;margin:auto}
      .rt-big{font:300 clamp(80px,12vw,160px)/0.9 var(--sans);letter-spacing:-0.055em;font-variant-numeric:tabular-nums;display:flex;align-items:baseline;gap:18px}
      .rt-big .u{font:500 16px/1 var(--mono);color:var(--fg-3);letter-spacing:0.1em;text-transform:uppercase}
      .fld-row{display:flex;align-items:center;gap:10px;margin-top:10px}
      .fld-row .val{font:500 12px/1 var(--mono);color:var(--fg-2);min-width:56px;text-align:right;font-variant-numeric:tabular-nums}
      .val{font:500 12px/1 var(--mono);color:var(--fg-2);min-width:40px;text-align:right}
      .input-num{background:transparent;border:1px solid var(--line);border-radius:10px;color:var(--fg);font:500 14px/1 var(--mono);padding:10px 12px;width:100%;outline:0}
      .input-num:focus{border-color:var(--line-3)}
      label.fld{display:block;font:500 10px/1 var(--mono);color:var(--fg-3);letter-spacing:0.14em;text-transform:uppercase;margin-bottom:8px}
      @media(max-width:980px){.sp7,.sp5,.sp6,.sp4,.sp3,.sp8,.sp12{grid-column:span 12}}
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <>
      <Nav view={view} model={model} onGoto={goto} />

      {view === "hub"     && <Hub onGoto={goto} />}
      {view === "tokens"  && <TokenView onBack={() => goto("hub")} />}
      {view === "reading" && <ReadingView onBack={() => goto("hub")} />}
      {view === "cost"    && <CostView onBack={() => goto("hub")} activeModelId={modelId} />}
      {view === "context" && <ContextView onBack={() => goto("hub")} />}
      {view === "budget"  && <BudgetView onBack={() => goto("hub")} />}
      {view === "speed"   && <SpeedView onBack={() => goto("hub")} />}
      {view === "convert" && <ConvertView onBack={() => goto("hub")} />}

      <footer style={{ padding:"40px 40px 60px", color:"var(--fg-4)", font:"500 11px/1 var(--mono)", letterSpacing:"0.1em", textTransform:"uppercase", textAlign:"center" }}>
        Lumen · AI calculator suite · No API key · Runs in your browser
      </footer>

      {/* Particle layer */}
      <div id="part-layer" style={{ position:"fixed", inset:0, pointerEvents:"none", zIndex:80, overflow:"hidden" }} />
    </>
  );
}
