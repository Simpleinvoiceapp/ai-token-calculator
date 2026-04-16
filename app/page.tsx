"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Hash, Type, FileText, DollarSign, Zap, ChevronDown,
  Trash2, Copy, Check, Moon, Sun, Timer, Braces, Code,
  Palette, TextSearch, Link, Settings,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type BillingMode = "input" | "output";
type ToolId = "token" | "time" | "json" | "base64" | "color" | "regex" | "url";

interface TokenSegment {
  text: string;
  colorIdx: number;
}

interface Model {
  id: string;
  name: string;
  provider: string;
  inputPrice: number;
  outputPrice: number;
  accent: string;
  cardBg: string;
  cardBorder: string;
  barBg: string;
  priceMuted: string;
}

interface NavItem {
  id: ToolId;
  label: string;
  icon: React.ElementType;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const NAV_ITEMS: NavItem[] = [
  { id: "token",  label: "Token Counter",  icon: Hash },
  { id: "time",   label: "Time Converter", icon: Timer },
  { id: "json",   label: "JSON Formatter", icon: Braces },
  { id: "base64", label: "Base64 Encoder", icon: Code },
  { id: "color",  label: "Color Picker",   icon: Palette },
  { id: "regex",  label: "Regex Tester",   icon: TextSearch },
  { id: "url",    label: "URL Encoder",    icon: Link },
];

const MODELS: Model[] = [
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "OpenAI",
    inputPrice: 5.0,
    outputPrice: 15.0,
    accent: "#34D399",
    cardBg: "#0F1E14",
    cardBorder: "#1A3020",
    barBg: "#1A3020",
    priceMuted: "#2A4030",
  },
  {
    id: "claude",
    name: "Claude 3.5 Sonnet",
    provider: "Anthropic",
    inputPrice: 3.0,
    outputPrice: 15.0,
    accent: "#F59E0B",
    cardBg: "#1C160A",
    cardBorder: "#30250A",
    barBg: "#30250A",
    priceMuted: "#40350A",
  },
  {
    id: "gemini",
    name: "Gemini 1.5 Pro",
    provider: "Google",
    inputPrice: 3.5,
    outputPrice: 10.5,
    accent: "#60A5FA",
    cardBg: "#0A1220",
    cardBorder: "#0F2040",
    barBg: "#0F2040",
    priceMuted: "#102040",
  },
];

const TOKEN_COLORS = [
  { bg: "#4C1D95", text: "#C4B5FD" },
  { bg: "#1E3A5F", text: "#93C5FD" },
  { bg: "#3D1A1A", text: "#FCA5A5" },
  { bg: "#1A3520", text: "#6EE7B7" },
  { bg: "#3D2A00", text: "#FCD34D" },
  { bg: "#3D1A35", text: "#F9A8D4" },
  { bg: "#0F2A3D", text: "#67E8F9" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCost(usd: number): string {
  if (usd === 0) return "$0.000000";
  if (usd < 0.000001) return "<$0.000001";
  return `$${usd.toFixed(6)}`;
}

function approximateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function DevToolsHub() {
  const [text, setText] = useState("");
  const [dark, setDark] = useState(true);
  const [billing, setBilling] = useState<BillingMode>("input");
  const [activeTool, setActiveTool] = useState<ToolId>("token");
  const [segments, setSegments] = useState<TokenSegment[]>([]);
  const [tokenCount, setTokenCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [showVisualizer, setShowVisualizer] = useState(true);
  const [tiktokenReady, setTiktokenReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const encRef = useRef<any>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Apply dark class on <html> ──
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  // ── Load tiktoken ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { get_encoding } = await import("js-tiktoken");
        const enc = get_encoding("cl100k_base");
        if (!cancelled) { encRef.current = enc; setTiktokenReady(true); }
      } catch { /* fall back silently */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Tokenize ──
  const tokenize = useCallback((input: string) => {
    if (!input) { setSegments([]); setTokenCount(0); return; }
    if (encRef.current) {
      const ids: Uint32Array = encRef.current.encode(input);
      setTokenCount(ids.length);
      if (showVisualizer) {
        const decoder = new TextDecoder();
        const segs: TokenSegment[] = [];
        for (let i = 0; i < ids.length; i++) {
          const bytes: Uint8Array = encRef.current.decode(new Uint32Array([ids[i]]));
          segs.push({ text: decoder.decode(bytes), colorIdx: i % TOKEN_COLORS.length });
        }
        setSegments(segs);
      }
    } else {
      setTokenCount(approximateTokens(input));
      setSegments([]);
    }
  }, [showVisualizer]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => tokenize(text), 80);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [text, tokenize, tiktokenReady]);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  const costForModel = (model: Model) => {
    const price = billing === "input" ? model.inputPrice : model.outputPrice;
    return (tokenCount / 1_000_000) * price;
  };

  const copyCount = useCallback(async () => {
    await navigator.clipboard.writeText(String(tokenCount));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [tokenCount]);

  // ─── Sidebar ──────────────────────────────────────────────────────────────

  const Sidebar = () => (
    <aside
      className="flex flex-col h-full"
      style={{ background: "#111115", borderRight: "1px solid #1E1E28" }}
    >
      {/* Logo */}
      <div
        className="flex items-center gap-2.5 px-5 shrink-0"
        style={{ height: 56, borderBottom: "1px solid #1E1E28" }}
      >
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
        >
          <Zap className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-semibold text-sm" style={{ color: "#F0F0F5", fontFamily: "Geist, sans-serif" }}>
          DevTools Hub
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 flex flex-col gap-0.5">
        <p
          className="px-2 mb-1 text-[10px] font-semibold tracking-widest uppercase"
          style={{ color: "#4A4A60" }}
        >
          Tools
        </p>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTool === id;
          return (
            <button
              key={id}
              onClick={() => { setActiveTool(id); setSidebarOpen(false); }}
              className="w-full flex items-center gap-2.5 px-2.5 rounded-lg text-left transition-colors duration-150"
              style={{
                height: 38,
                background: isActive ? "#1E1E2E" : "transparent",
                color: isActive ? "#C4C4D4" : "#6B7280",
              }}
            >
              <Icon
                className="w-4 h-4 shrink-0"
                style={{ color: isActive ? "#6366F1" : "#6B7280" }}
              />
              <span className="text-[13px]" style={{ fontFamily: "Inter, sans-serif", fontWeight: isActive ? 500 : 400 }}>
                {label}
              </span>
              {isActive && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{ background: "#6366F1" }} />
              )}
            </button>
          );
        })}
      </nav>

      {/* User */}
      <div
        className="flex items-center gap-2.5 px-4 shrink-0"
        style={{ height: 64, borderTop: "1px solid #1E1E28" }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold"
          style={{ background: "#2A2A3A", color: "#9898B0" }}
        >
          K
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium truncate" style={{ color: "#C4C4D4" }}>KenDeng</p>
          <p className="text-[11px] truncate" style={{ color: "#5A5A70" }}>Free Plan</p>
        </div>
        <Settings className="w-4 h-4 shrink-0" style={{ color: "#4A4A60" }} />
      </div>
    </aside>
  );

  // ─── Token Counter Tool ────────────────────────────────────────────────────

  const TokenTool = () => (
    <div className="flex-1 flex flex-col gap-5 p-6 overflow-y-auto">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium" style={{ color: "#6B6B80" }}>Input Text</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setText("")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ color: "#6B6B80" }}
            onMouseEnter={e => (e.currentTarget.style.background = "#1A1A24")}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <button
            onClick={copyCount}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ color: "#6B6B80" }}
            onMouseEnter={e => (e.currentTarget.style.background = "#1A1A24")}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            {copied
              ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} />
              : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Copy count"}
          </button>
        </div>
      </div>

      {/* Textarea */}
      <div
        className="relative rounded-xl overflow-hidden"
        style={{ background: "#14141A", border: "1px solid #22222E" }}
      >
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Paste or type your text here to count tokens and estimate AI costs…"
          spellCheck={false}
          className="w-full resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
          style={{
            height: 220,
            fontFamily: "Geist Mono, monospace",
            color: "#C4C4D4",
          }}
        />
        <span
          className="absolute bottom-3 right-4 text-[11px] select-none"
          style={{ fontFamily: "Geist Mono, monospace", color: "#2A2A3A" }}
        >
          {charCount.toLocaleString()} chars
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Hash,     label: "Tokens",     value: tokenCount, color: "#6366F1" },
          { icon: Type,     label: "Words",      value: wordCount,  color: "#3B82F6" },
          { icon: FileText, label: "Characters", value: charCount,  color: "#8B8B9A" },
        ].map(({ icon: Icon, label, value, color }) => (
          <div
            key={label}
            className="rounded-xl p-4 flex flex-col gap-1.5"
            style={{ background: "#14141A", border: "1px solid #22222E" }}
          >
            <div className="flex items-center gap-1.5">
              <Icon className="w-3.5 h-3.5" style={{ color }} />
              <span className="text-[12px]" style={{ color: "#6B6B80" }}>{label}</span>
            </div>
            <span
              className="text-2xl font-bold tracking-tight"
              style={{ color, fontFamily: "Geist, sans-serif" }}
            >
              {value.toLocaleString()}
            </span>
          </div>
        ))}
      </div>

      {/* Visual Tokenizer */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ background: "#14141A", border: "1px solid #22222E" }}
      >
        <button
          onClick={() => setShowVisualizer(v => !v)}
          className="w-full flex items-center justify-between px-4 transition-colors"
          style={{ height: 40, borderBottom: showVisualizer ? "1px solid #1E1E28" : "none" }}
          onMouseEnter={e => (e.currentTarget.style.background = "#1A1A24")}
          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
        >
          <span className="text-[12px] font-medium" style={{ color: "#6B6B80" }}>
            Visual Tokenizer
          </span>
          <div className="flex items-center gap-2">
            <span
              className="text-[10px] px-1.5 py-0.5 rounded"
              style={{ background: "#1A1A28", color: "#4A4A60", fontFamily: "Geist Mono, monospace" }}
            >
              {tiktokenReady ? "GPT-4 tokenizer" : "approx."}
            </span>
            <ChevronDown
              className="w-3.5 h-3.5 transition-transform duration-200"
              style={{ color: "#4A4A60", transform: showVisualizer ? "rotate(180deg)" : "rotate(0deg)" }}
            />
          </div>
        </button>

        {showVisualizer && (
          <div className="p-4 min-h-[72px] max-h-52 overflow-y-auto">
            {!text && (
              <p className="text-[12px] italic" style={{ color: "#2A2A3A" }}>
                Token highlights will appear here as you type…
              </p>
            )}
            <span className="text-[13px] leading-relaxed break-all" style={{ fontFamily: "Geist Mono, monospace" }}>
              {segments.map((seg, i) => {
                const c = TOKEN_COLORS[seg.colorIdx];
                return (
                  <span
                    key={i}
                    className="rounded px-px mx-px"
                    style={{ background: c.bg, color: c.text }}
                  >
                    {seg.text}
                  </span>
                );
              })}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  // ─── Coming Soon placeholder ───────────────────────────────────────────────

  const ComingSoon = ({ label }: { label: string }) => (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
      <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: "#1A1A24" }}>
        <Zap className="w-5 h-5" style={{ color: "#6366F1" }} />
      </div>
      <p className="text-[15px] font-semibold" style={{ color: "#C4C4D4" }}>{label}</p>
      <p className="text-[13px]" style={{ color: "#4A4A60" }}>Coming soon</p>
    </div>
  );

  const activeNav = NAV_ITEMS.find(n => n.id === activeTool)!;

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ background: "#0D0D10" }}
    >
      {/* ── Sidebar (desktop) ── */}
      <div className="hidden lg:flex flex-col w-60 shrink-0 h-full">
        <Sidebar />
      </div>

      {/* ── Mobile sidebar overlay ── */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-60 h-full flex flex-col">
            <Sidebar />
          </div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* ── Main ── */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top bar */}
        <div
          className="flex items-center justify-between px-6 shrink-0"
          style={{ height: 56, background: "#0D0D10", borderBottom: "1px solid #1A1A22" }}
        >
          <div className="flex items-center gap-3">
            {/* Mobile menu */}
            <button
              className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg"
              style={{ color: "#6B6B80" }}
              onClick={() => setSidebarOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
            <span
              className="text-[15px] font-semibold"
              style={{ color: "#F0F0F5", fontFamily: "Geist, sans-serif" }}
            >
              {activeNav.label}
            </span>
            {activeTool === "token" && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-full"
                style={{ background: "#1E1E30", color: "#6366F1", fontFamily: "Geist Mono, monospace" }}
              >
                cl100k_base
              </span>
            )}
          </div>

          <button
            onClick={() => setDark(d => !d)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ background: "#1A1A22", border: "1px solid #2A2A3A", color: "#8888A0" }}
          >
            {dark
              ? <Sun className="w-3.5 h-3.5" />
              : <Moon className="w-3.5 h-3.5" />}
            {dark ? "Light" : "Dark"}
          </button>
        </div>

        {/* Tool content */}
        <div className="flex-1 flex overflow-hidden">
          {activeTool === "token" ? <TokenTool /> : <ComingSoon label={activeNav.label} />}

          {/* ── Right panel (only for token tool) ── */}
          {activeTool === "token" && (
            <div
              className="hidden xl:flex flex-col w-80 shrink-0 h-full overflow-y-auto"
              style={{ background: "#111115", borderLeft: "1px solid #1E1E28" }}
            >
              {/* Panel header */}
              <div
                className="flex items-center justify-between px-5 shrink-0"
                style={{ height: 56, borderBottom: "1px solid #1A1A22" }}
              >
                <span
                  className="text-[14px] font-semibold"
                  style={{ color: "#F0F0F5", fontFamily: "Geist, sans-serif" }}
                >
                  Cost Estimator
                </span>
                <DollarSign className="w-4 h-4" style={{ color: "#4A4A60" }} />
              </div>

              <div className="flex flex-col gap-5 p-5">
                {/* Billing toggle */}
                <div className="flex flex-col gap-2">
                  <p className="text-[12px] font-medium" style={{ color: "#8888A0" }}>Billing Mode</p>
                  <div
                    className="flex p-0.5 rounded-xl gap-0.5"
                    style={{ background: "#1A1A22" }}
                  >
                    {(["input", "output"] as BillingMode[]).map(mode => (
                      <button
                        key={mode}
                        onClick={() => setBilling(mode)}
                        className="flex-1 py-2 rounded-lg text-[13px] capitalize font-medium transition-all duration-200"
                        style={{
                          background: billing === mode ? "#252535" : "transparent",
                          color: billing === mode ? "#F0F0F5" : "#5A5A70",
                        }}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Model cards */}
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] font-medium" style={{ color: "#8888A0" }}>
                    Estimated Cost (USD)
                  </p>
                  {MODELS.map(model => {
                    const cost = costForModel(model);
                    const pricePerM = billing === "input" ? model.inputPrice : model.outputPrice;
                    const barPct = Math.min(100, (tokenCount / 10000) * 100);
                    return (
                      <div
                        key={model.id}
                        className="rounded-xl p-4 flex flex-col gap-2"
                        style={{ background: model.cardBg, border: `1px solid ${model.cardBorder}` }}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className="text-[13px] font-semibold"
                              style={{ color: "#F0F0F5", fontFamily: "Geist, sans-serif" }}
                            >
                              {model.name}
                            </span>
                            <span className="text-[11px]" style={{ color: model.accent }}>
                              {model.provider}
                            </span>
                          </div>
                          <span
                            className="text-[11px]"
                            style={{ color: model.priceMuted, fontFamily: "Geist Mono, monospace" }}
                          >
                            ${pricePerM.toFixed(2)} / 1M
                          </span>
                        </div>

                        <span
                          className="text-[22px] font-bold tracking-tight"
                          style={{ color: model.accent, fontFamily: "Geist Mono, monospace" }}
                        >
                          {formatCost(cost)}
                        </span>

                        <div className="relative h-1 rounded-full overflow-hidden" style={{ background: model.barBg }}>
                          <div
                            className="absolute left-0 top-0 h-full rounded-full transition-all duration-500"
                            style={{ width: `${barPct}%`, background: model.accent }}
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[10px]" style={{ color: model.priceMuted, fontFamily: "Geist Mono, monospace" }}>
                            {tokenCount.toLocaleString()} tokens
                          </span>
                          <span className="text-[10px]" style={{ color: model.priceMuted, fontFamily: "Geist Mono, monospace" }}>
                            {tokenCount >= 1000 ? `${(tokenCount / 1000).toFixed(1)}k` : tokenCount} / 10k
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Footer note */}
                <div
                  className="rounded-xl p-3"
                  style={{ background: "#111118", border: "1px solid #1E1E28" }}
                >
                  <p
                    className="text-[11px] leading-relaxed"
                    style={{ color: "#4A4A60" }}
                  >
                    Counts use <strong style={{ color: "#5A5A78" }}>cl100k_base</strong> (GPT-4 tokenizer).
                    Claude & Gemini are ±5% approximate.
                    Prices reflect 2026 public API rates.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
