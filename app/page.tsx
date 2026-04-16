"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Hash, Type, FileText, DollarSign, Zap, ChevronDown,
  Trash2, Copy, Check, Moon, Sun, Timer, Braces, Code,
  Palette, TextSearch, Link, Settings, Upload,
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

// Named CSS colors (basic set)
const CSS_NAMED_COLORS: Record<string, string> = {
  "#FF0000": "red", "#00FF00": "lime", "#0000FF": "blue",
  "#FFFF00": "yellow", "#00FFFF": "cyan", "#FF00FF": "magenta",
  "#FFFFFF": "white", "#000000": "black", "#808080": "gray",
  "#FFA500": "orange", "#800080": "purple", "#008000": "green",
  "#FFC0CB": "pink", "#A52A2A": "brown", "#000080": "navy",
  "#008080": "teal", "#C0C0C0": "silver", "#FFD700": "gold",
  "#F0E68C": "khaki", "#E6E6FA": "lavender",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCost(usd: number): string {
  if (usd === 0) return "$0.000000";
  if (usd < 0.000001) return "<$0.000001";
  return `$${usd.toFixed(6)}`;
}

function approximateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) }
    : null;
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6; break;
      case gn: h = ((bn - rn) / d + 2) / 6; break;
      case bn: h = ((rn - gn) / d + 4) / 6; break;
    }
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hn = h / 360, sn = s / 100, ln = l / 100;
  let r, g, b;
  if (sn === 0) {
    r = g = b = ln;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    r = hue2rgb(p, q, hn + 1 / 3);
    g = hue2rgb(p, q, hn);
    b = hue2rgb(p, q, hn - 1 / 3);
  }
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

function contrastRatio(r: number, g: number, b: number, bg: { r: number; g: number; b: number }): number {
  const lum = (c: { r: number; g: number; b: number }) => {
    const [rs, gs, bs] = [c.r, c.g, c.b].map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  };
  const l1 = lum({ r, g, b }), l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function findColorName(hex: string): string {
  const upper = hex.toUpperCase();
  return CSS_NAMED_COLORS[upper] || "";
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
        const tiktoken = await import("js-tiktoken") as any;
        const enc = (tiktoken.get_encoding || tiktoken.default?.get_encoding)("cl100k_base");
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

  // ─── Theme colors ──────────────────────────────────────────────────────────

  const th = {
    pageBg:        dark ? "#0D0D10"  : "#F0F0F5",
    sidebarBg:     dark ? "#111115"  : "#FAFAFA",
    sidebarBorder: dark ? "#1E1E28"  : "#E0E0E8",
    sidebarActive: dark ? "#C4C4D4"  : "#1A1A2E",
    sidebarInact:  dark ? "#6B7280"  : "#9090A0",
    sidebarActBg:  dark ? "#1E1E2E"  : "#EBEBF5",
    topbarBg:      dark ? "#0D0D10"  : "#FFFFFF",
    topbarBorder:  dark ? "#1A1A22"  : "#E5E5EA",
    cardBg:        dark ? "#14141A"  : "#FFFFFF",
    cardBorder:    dark ? "#22222E"  : "#E5E5EA",
    textareaBg:    dark ? "#14141A"  : "#F8F8FC",
    textPrimary:   dark ? "#F0F0F5"  : "#1A1A1A",
    textSecondary: dark ? "#6B6B80"  : "#6B6B80",
    textMuted:     dark ? "#4A4A60"  : "#9090A0",
    textMono:      dark ? "#C4C4D4"  : "#2A2A3A",
    hoverBg:       dark ? "#1A1A24"  : "#F0F0F8",
    divider:       dark ? "#1E1E28"  : "#E5E5EA",
    pillBg:        dark ? "#1E1E30"  : "#EBEBF5",
    inputBg:       dark ? "#1A1A24"  : "#F0F0F8",
    inputBorder:   dark ? "#2A2A3A"  : "#D0D0DC",
    toggleBg:      dark ? "#1A1A22"  : "#EBEBF0",
    toggleBorder:  dark ? "#2A2A3A"  : "#D5D5E0",
    toggleText:    dark ? "#8888A0"  : "#6666880",
    segBg:         dark ? "#252535"  : "#E8E8F0",
    segText:       dark ? "#F0F0F5"  : "#1A1A1A",
    segInact:      dark ? "#5A5A70"  : "#8888A0",
    userBg:        dark ? "#2A2A3A"  : "#E8E8F0",
    userText:      dark ? "#9898B0"  : "#6060A0",
    footerBg:      dark ? "#111118"  : "#F5F5FC",
    footerBorder:  dark ? "#1E1E28"  : "#E0E0EA",
    accentDot:     "#6366F1",
  };

  // ─── Sidebar ──────────────────────────────────────────────────────────────

  const Sidebar = () => (
    <aside
      className="flex flex-col h-full"
      style={{ background: th.sidebarBg, borderRight: `1px solid ${th.sidebarBorder}` }}
    >
      {/* Logo */}
      <div
        className="flex items-center gap-2.5 px-5 shrink-0"
        style={{ height: 56, borderBottom: `1px solid ${th.sidebarBorder}` }}
      >
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
        >
          <Zap className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-semibold text-sm" style={{ color: th.textPrimary, fontFamily: "Geist, sans-serif" }}>
          DevTools Hub
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 flex flex-col gap-0.5">
        <p
          className="px-2 mb-1 text-[10px] font-semibold tracking-widest uppercase"
          style={{ color: th.textMuted }}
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
                background: isActive ? th.sidebarActBg : "transparent",
                color: isActive ? th.sidebarActive : th.sidebarInact,
              }}
            >
              <Icon
                className="w-4 h-4 shrink-0"
                style={{ color: isActive ? "#6366F1" : th.sidebarInact }}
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
        style={{ height: 64, borderTop: `1px solid ${th.sidebarBorder}` }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold"
          style={{ background: th.userBg, color: th.userText }}
        >
          K
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium truncate" style={{ color: th.sidebarActive }}>KenDeng</p>
          <p className="text-[11px] truncate" style={{ color: th.textMuted }}>Free Plan</p>
        </div>
        <Settings className="w-4 h-4 shrink-0" style={{ color: th.textMuted }} />
      </div>
    </aside>
  );

  // ─── Token Counter Tool ────────────────────────────────────────────────────

  const TokenTool = () => (
    <div className="flex-1 flex flex-col gap-5 p-6 overflow-y-auto">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Input Text</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setText("")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ color: th.textSecondary }}
            onMouseEnter={e => (e.currentTarget.style.background = th.hoverBg)}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <button
            onClick={copyCount}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ color: th.textSecondary }}
            onMouseEnter={e => (e.currentTarget.style.background = th.hoverBg)}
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
        style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}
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
            color: th.textMono,
          }}
        />
        <span
          className="absolute bottom-3 right-4 text-[11px] select-none"
          style={{ fontFamily: "Geist Mono, monospace", color: th.textMuted }}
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
            style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}
          >
            <div className="flex items-center gap-1.5">
              <Icon className="w-3.5 h-3.5" style={{ color }} />
              <span className="text-[12px]" style={{ color: th.textSecondary }}>{label}</span>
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
        style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}
      >
        <button
          onClick={() => setShowVisualizer(v => !v)}
          className="w-full flex items-center justify-between px-4 transition-colors"
          style={{ height: 40, borderBottom: showVisualizer ? `1px solid ${th.divider}` : "none" }}
          onMouseEnter={e => (e.currentTarget.style.background = th.hoverBg)}
          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
        >
          <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>
            Visual Tokenizer
          </span>
          <div className="flex items-center gap-2">
            <span
              className="text-[10px] px-1.5 py-0.5 rounded"
              style={{ background: th.hoverBg, color: th.textMuted, fontFamily: "Geist Mono, monospace" }}
            >
              {tiktokenReady ? "GPT-4 tokenizer" : "approx."}
            </span>
            <ChevronDown
              className="w-3.5 h-3.5 transition-transform duration-200"
              style={{ color: th.textMuted, transform: showVisualizer ? "rotate(180deg)" : "rotate(0deg)" }}
            />
          </div>
        </button>

        {showVisualizer && (
          <div className="p-4 min-h-[72px] max-h-52 overflow-y-auto">
            {!text && (
              <p className="text-[12px] italic" style={{ color: th.textMuted }}>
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

  // ─── Time Converter Tool ───────────────────────────────────────────────────

  const TimeTool = () => {
    const [timeVal, setTimeVal] = useState("1");
    const [timeUnit, setTimeUnit] = useState("hours");
    const [nowTs, setNowTs] = useState(Date.now());
    const [tzInput, setTzInput] = useState(() => new Date().toISOString().slice(0, 16));
    const [copiedKey, setCopiedKey] = useState("");

    useEffect(() => {
      const id = setInterval(() => setNowTs(Date.now()), 1000);
      return () => clearInterval(id);
    }, []);

    const units = [
      { id: "milliseconds", label: "ms",      factor: 1 },
      { id: "seconds",      label: "sec",     factor: 1000 },
      { id: "minutes",      label: "min",     factor: 60000 },
      { id: "hours",        label: "hr",      factor: 3600000 },
      { id: "days",         label: "day",     factor: 86400000 },
      { id: "weeks",        label: "wk",      factor: 604800000 },
      { id: "months",       label: "mo",      factor: 2629800000 },
      { id: "years",        label: "yr",      factor: 31557600000 },
    ];

    const inputMs = parseFloat(timeVal || "0") * (units.find(u => u.id === timeUnit)?.factor || 1);

    const timezones = [
      { id: "UTC", label: "UTC",           tz: "UTC" },
      { id: "NY",  label: "New York",      tz: "America/New_York" },
      { id: "LA",  label: "Los Angeles",   tz: "America/Los_Angeles" },
      { id: "LN",  label: "London",        tz: "Europe/London" },
      { id: "TK",  label: "Tokyo",         tz: "Asia/Tokyo" },
      { id: "SY",  label: "Sydney",        tz: "Australia/Sydney" },
    ];

    const copyText = async (val: string, key: string) => {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    };

    const tzDate = new Date(tzInput);

    return (
      <div className="flex-1 flex flex-col gap-5 p-6 overflow-y-auto">
        {/* Unit Converter */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
          <div className="px-4 py-3" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <p className="text-[13px] font-semibold" style={{ color: th.textPrimary }}>Unit Converter</p>
          </div>
          <div className="p-4 flex flex-col gap-4">
            <div className="flex gap-3">
              <input
                type="number"
                value={timeVal}
                onChange={e => setTimeVal(e.target.value)}
                className="flex-1 rounded-lg px-3 py-2 text-[14px] outline-none"
                style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}
              />
              <select
                value={timeUnit}
                onChange={e => setTimeUnit(e.target.value)}
                className="rounded-lg px-3 py-2 text-[13px] outline-none"
                style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary }}
              >
                {units.map(u => (
                  <option key={u.id} value={u.id}>{u.id.charAt(0).toUpperCase() + u.id.slice(1)}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {units.filter(u => u.id !== timeUnit).map(u => {
                const converted = inputMs / u.factor;
                const display = converted >= 1e9 ? converted.toExponential(3) : converted.toLocaleString(undefined, { maximumFractionDigits: 6 });
                return (
                  <div key={u.id} className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: th.inputBg }}>
                    <span className="text-[12px]" style={{ color: th.textSecondary }}>{u.id.charAt(0).toUpperCase() + u.id.slice(1)}</span>
                    <span className="text-[13px] font-mono" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{display}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Current Timestamp */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
          <div className="px-4 py-3" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <p className="text-[13px] font-semibold" style={{ color: th.textPrimary }}>Current Timestamp</p>
          </div>
          <div className="p-4 flex flex-col gap-2">
            {[
              { label: "Unix (ms)", value: String(nowTs), key: "ts_ms" },
              { label: "Unix (s)",  value: String(Math.floor(nowTs / 1000)), key: "ts_s" },
              { label: "ISO 8601",  value: new Date(nowTs).toISOString(), key: "ts_iso" },
            ].map(({ label, value, key }) => (
              <div key={key} className="flex items-center justify-between rounded-lg px-3 py-2 gap-3" style={{ background: th.inputBg }}>
                <span className="text-[12px] shrink-0" style={{ color: th.textSecondary }}>{label}</span>
                <span className="text-[12px] font-mono flex-1 text-right truncate" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{value}</span>
                <button onClick={() => copyText(value, key)} className="shrink-0">
                  {copiedKey === key ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Timezone Converter */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
          <div className="px-4 py-3" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <p className="text-[13px] font-semibold" style={{ color: th.textPrimary }}>Timezone Converter</p>
          </div>
          <div className="p-4 flex flex-col gap-3">
            <input
              type="datetime-local"
              value={tzInput}
              onChange={e => setTzInput(e.target.value)}
              className="rounded-lg px-3 py-2 text-[13px] outline-none w-full"
              style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary }}
            />
            <div className="flex flex-col gap-2">
              {timezones.map(({ id, label, tz }) => {
                const formatted = isNaN(tzDate.getTime()) ? "—" : tzDate.toLocaleString("en-US", {
                  timeZone: tz, month: "short", day: "numeric", year: "numeric",
                  hour: "2-digit", minute: "2-digit", hour12: true,
                });
                return (
                  <div key={id} className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: th.inputBg }}>
                    <span className="text-[12px] w-24 shrink-0" style={{ color: th.textSecondary }}>{label}</span>
                    <span className="text-[12px] font-mono flex-1 text-right" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{formatted}</span>
                    <button className="ml-2 shrink-0" onClick={() => copyText(formatted, `tz_${id}`)}>
                      {copiedKey === `tz_${id}` ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ─── JSON Formatter Tool ───────────────────────────────────────────────────

  const JsonTool = () => {
    const [jsonInput, setJsonInput] = useState("");
    const [jsonOutput, setJsonOutput] = useState("");
    const [jsonError, setJsonError] = useState("");
    const [copiedJson, setCopiedJson] = useState(false);

    const format = () => {
      try {
        const parsed = JSON.parse(jsonInput);
        setJsonOutput(JSON.stringify(parsed, null, 2));
        setJsonError("");
      } catch (e: any) {
        setJsonError(e.message);
        setJsonOutput("");
      }
    };

    const minify = () => {
      try {
        const parsed = JSON.parse(jsonInput);
        setJsonOutput(JSON.stringify(parsed));
        setJsonError("");
      } catch (e: any) {
        setJsonError(e.message);
        setJsonOutput("");
      }
    };

    const copyJson = async () => {
      await navigator.clipboard.writeText(jsonOutput || jsonInput);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    };

    // Simple syntax highlighting
    const highlight = (str: string): React.ReactNode[] => {
      const lines = str.split("\n");
      return lines.map((line, li) => {
        const parts: React.ReactNode[] = [];
        let i = 0;
        let key = 0;
        while (i < line.length) {
          // Leading whitespace
          const wsMatch = line.slice(i).match(/^(\s+)/);
          if (wsMatch) { parts.push(<span key={key++}>{wsMatch[1]}</span>); i += wsMatch[1].length; continue; }
          // String
          if (line[i] === '"') {
            let j = i + 1;
            while (j < line.length && (line[j] !== '"' || line[j - 1] === '\\')) j++;
            j++;
            const str2 = line.slice(i, j);
            // Check if it's a key (followed by colon)
            const afterStr = line.slice(j).trimStart();
            const isKey = afterStr.startsWith(":");
            parts.push(<span key={key++} style={{ color: isKey ? "#A78BFA" : "#6EE7B7" }}>{str2}</span>);
            i = j;
            continue;
          }
          // Number
          const numMatch = line.slice(i).match(/^(-?\d+\.?\d*(?:[eE][+-]?\d+)?)/);
          if (numMatch) { parts.push(<span key={key++} style={{ color: "#FCD34D" }}>{numMatch[1]}</span>); i += numMatch[1].length; continue; }
          // Boolean / null
          const boolMatch = line.slice(i).match(/^(true|false|null)/);
          if (boolMatch) { parts.push(<span key={key++} style={{ color: "#FCA5A5" }}>{boolMatch[1]}</span>); i += boolMatch[1].length; continue; }
          // Other chars
          parts.push(<span key={key++} style={{ color: th.textMuted }}>{line[i]}</span>); i++;
        }
        return <div key={li}>{parts}</div>;
      });
    };

    const lineCount = jsonInput.split("\n").length;
    const charCnt = jsonInput.length;

    return (
      <div className="flex-1 flex flex-col gap-4 p-6 overflow-y-auto">
        {/* Input */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${jsonError ? "#F87171" : th.cardBorder}` }}>
          <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Input JSON</span>
            <div className="flex items-center gap-1 text-[11px]" style={{ color: th.textMuted, fontFamily: "Geist Mono, monospace" }}>
              <span>{lineCount} lines</span>
              <span className="mx-1">·</span>
              <span>{charCnt} chars</span>
            </div>
          </div>
          <textarea
            value={jsonInput}
            onChange={e => { setJsonInput(e.target.value); setJsonError(""); setJsonOutput(""); }}
            placeholder={'{\n  "paste": "your JSON here"\n}'}
            spellCheck={false}
            className="w-full resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
            style={{ height: 200, fontFamily: "Geist Mono, monospace", color: th.textMono }}
          />
          {jsonError && (
            <div className="px-4 pb-3">
              <p className="text-[12px]" style={{ color: "#F87171" }}>Error: {jsonError}</p>
            </div>
          )}
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { label: "Format", action: format },
            { label: "Minify", action: minify },
          ].map(({ label, action }) => (
            <button
              key={label}
              onClick={action}
              className="px-4 py-2 rounded-lg text-[13px] font-medium transition-colors"
              style={{ background: "#6366F1", color: "#FFFFFF" }}
            >
              {label}
            </button>
          ))}
          <button
            onClick={copyJson}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium transition-colors"
            style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary }}
          >
            {copiedJson ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" />}
            {copiedJson ? "Copied!" : "Copy"}
          </button>
          <button
            onClick={() => { setJsonInput(""); setJsonOutput(""); setJsonError(""); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium transition-colors"
            style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textSecondary }}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        {/* Output */}
        {jsonOutput && (
          <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
            <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Output</span>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto text-[13px] leading-relaxed" style={{ fontFamily: "Geist Mono, monospace" }}>
              {highlight(jsonOutput)}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ─── Base64 Encoder Tool ───────────────────────────────────────────────────

  const Base64Tool = () => {
    const [plainText, setPlainText] = useState("");
    const [b64Text, setB64Text] = useState("");
    const [b64Error, setB64Error] = useState("");
    const [copiedPlain, setCopiedPlain] = useState(false);
    const [copiedB64, setCopiedB64] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const encode = (val?: string) => {
      const input = val !== undefined ? val : plainText;
      try {
        setB64Text(btoa(unescape(encodeURIComponent(input))));
        setB64Error("");
      } catch {
        setB64Error("Encoding failed");
      }
    };

    const decode = (val?: string) => {
      const input = val !== undefined ? val : b64Text;
      try {
        setPlainText(decodeURIComponent(escape(atob(input))));
        setB64Error("");
      } catch {
        setB64Error("Invalid Base64 string");
      }
    };

    const handlePlainChange = (val: string) => {
      setPlainText(val);
      try {
        setB64Text(btoa(unescape(encodeURIComponent(val))));
        setB64Error("");
      } catch { /* ignore auto */ }
    };

    const handleB64Change = (val: string) => {
      setB64Text(val);
      try {
        setPlainText(decodeURIComponent(escape(atob(val))));
        setB64Error("");
      } catch {
        setB64Error("Invalid Base64");
      }
    };

    const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        setB64Text(result.split(",")[1] || "");
        setPlainText(`[File: ${file.name}, ${(file.size / 1024).toFixed(1)} KB]`);
        setB64Error("");
      };
      reader.readAsDataURL(file);
    };

    const panelStyle = {
      background: th.cardBg,
      border: `1px solid ${th.cardBorder}`,
    };

    return (
      <div className="flex-1 flex flex-col gap-4 p-6 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Plain text */}
          <div className="rounded-xl overflow-hidden flex flex-col" style={panelStyle}>
            <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Plain Text</span>
              <button onClick={() => { navigator.clipboard.writeText(plainText); setCopiedPlain(true); setTimeout(() => setCopiedPlain(false), 2000); }}>
                {copiedPlain ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
              </button>
            </div>
            <textarea
              value={plainText}
              onChange={e => handlePlainChange(e.target.value)}
              placeholder="Type or paste plain text here…"
              spellCheck={false}
              className="flex-1 resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
              style={{ height: 200, fontFamily: "Geist Mono, monospace", color: th.textMono }}
            />
          </div>

          {/* Base64 */}
          <div className="rounded-xl overflow-hidden flex flex-col" style={{ ...panelStyle, border: `1px solid ${b64Error ? "#F87171" : th.cardBorder}` }}>
            <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Base64</span>
              <button onClick={() => { navigator.clipboard.writeText(b64Text); setCopiedB64(true); setTimeout(() => setCopiedB64(false), 2000); }}>
                {copiedB64 ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
              </button>
            </div>
            <textarea
              value={b64Text}
              onChange={e => handleB64Change(e.target.value)}
              placeholder="Base64 encoded output will appear here…"
              spellCheck={false}
              className="flex-1 resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
              style={{ height: 200, fontFamily: "Geist Mono, monospace", color: th.textMono }}
            />
            {b64Error && (
              <div className="px-4 pb-2">
                <p className="text-[12px]" style={{ color: "#F87171" }}>{b64Error}</p>
              </div>
            )}
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => encode()} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ background: "#6366F1", color: "#fff" }}>
            Encode →
          </button>
          <button onClick={() => decode()} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ background: "#8B5CF6", color: "#fff" }}>
            ← Decode
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium"
            style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary }}
          >
            <Upload className="w-3.5 h-3.5" /> File to Base64
          </button>
          <button
            onClick={() => { setPlainText(""); setB64Text(""); setB64Error(""); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium"
            style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textSecondary }}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <input ref={fileRef} type="file" className="hidden" onChange={handleFile} />
        </div>

        {/* Info */}
        <div className="rounded-xl p-3" style={{ background: th.footerBg, border: `1px solid ${th.footerBorder}` }}>
          <p className="text-[11px] leading-relaxed" style={{ color: th.textMuted }}>
            Auto-mode is active: typing in either panel auto-converts. Use Encode/Decode buttons for manual conversion. Supports UTF-8 text and file uploads.
          </p>
        </div>
      </div>
    );
  };

  // ─── Color Picker Tool ────────────────────────────────────────────────────

  const ColorTool = () => {
    const [hex, setHex] = useState("#6366F1");
    const [rgb, setRgb] = useState({ r: 99, g: 102, b: 241 });
    const [hsl, setHsl] = useState({ h: 239, s: 84, l: 67 });
    const [history, setHistory] = useState<string[]>(["#6366F1"]);
    const [copiedColor, setCopiedColor] = useState("");

    const updateFromHex = (h: string) => {
      if (!/^#[0-9A-Fa-f]{6}$/.test(h)) return;
      const r2 = hexToRgb(h);
      if (!r2) return;
      setHex(h.toUpperCase());
      setRgb(r2);
      setHsl(rgbToHsl(r2.r, r2.g, r2.b));
    };

    const updateFromRgb = (r: number, g: number, b: number) => {
      const h = rgbToHex(r, g, b);
      setHex(h);
      setRgb({ r, g, b });
      setHsl(rgbToHsl(r, g, b));
    };

    const updateFromHsl = (h: number, s: number, l: number) => {
      const r2 = hslToRgb(h, s, l);
      const hex2 = rgbToHex(r2.r, r2.g, r2.b);
      setHex(hex2);
      setRgb(r2);
      setHsl({ h, s, l });
    };

    const addToHistory = (color: string) => {
      setHistory(prev => {
        const filtered = prev.filter(c => c !== color);
        return [color, ...filtered].slice(0, 12);
      });
    };

    const copyColor = async (val: string, key: string) => {
      await navigator.clipboard.writeText(val);
      addToHistory(hex);
      setCopiedColor(key);
      setTimeout(() => setCopiedColor(""), 2000);
    };

    const contrastWhite = contrastRatio(rgb.r, rgb.g, rgb.b, { r: 255, g: 255, b: 255 });
    const contrastBlack = contrastRatio(rgb.r, rgb.g, rgb.b, { r: 0, g: 0, b: 0 });
    const wcagPass = (ratio: number, level: "AA" | "AAA") =>
      level === "AA" ? ratio >= 4.5 : ratio >= 7;

    const colorName = findColorName(hex);

    const SliderRow = ({ label, value, max, onChange, color }: {
      label: string; value: number; max: number; onChange: (v: number) => void; color: string;
    }) => (
      <div className="flex items-center gap-3">
        <span className="text-[12px] w-6 shrink-0" style={{ color: th.textSecondary }}>{label}</span>
        <input
          type="range" min={0} max={max} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="flex-1 h-2 rounded-full outline-none cursor-pointer"
          style={{ accentColor: color }}
        />
        <input
          type="number" min={0} max={max} value={value}
          onChange={e => onChange(Math.min(max, Math.max(0, Number(e.target.value))))}
          className="w-14 rounded-lg px-2 py-1 text-[12px] outline-none text-center"
          style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}
        />
      </div>
    );

    return (
      <div className="flex-1 flex flex-col gap-4 p-6 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left column */}
          <div className="flex flex-col gap-4">
            {/* Color swatch */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="h-32 w-full transition-colors duration-200" style={{ background: hex }} />
              <div className="p-4 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={hex}
                    onChange={e => { updateFromHex(e.target.value.toUpperCase()); addToHistory(e.target.value.toUpperCase()); }}
                    className="w-8 h-8 rounded cursor-pointer border-0 p-0"
                    style={{ background: "transparent" }}
                  />
                  <input
                    type="text"
                    value={hex}
                    onChange={e => { setHex(e.target.value); updateFromHex(e.target.value); }}
                    maxLength={7}
                    className="flex-1 rounded-lg px-3 py-2 text-[14px] outline-none font-mono"
                    style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}
                  />
                </div>
                {colorName && (
                  <p className="text-[12px]" style={{ color: th.textMuted }}>Named: {colorName}</p>
                )}
              </div>
            </div>

            {/* Copy formats */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
                <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Copy Format</p>
              </div>
              <div className="p-3 flex flex-col gap-2">
                {[
                  { label: "HEX", val: hex, key: "hex" },
                  { label: "RGB", val: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`, key: "rgb" },
                  { label: "HSL", val: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`, key: "hsl" },
                ].map(({ label, val, key }) => (
                  <div key={key} className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: th.inputBg }}>
                    <span className="text-[11px] w-8 shrink-0 font-semibold" style={{ color: th.textMuted }}>{label}</span>
                    <span className="text-[12px] flex-1 font-mono" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{val}</span>
                    <button onClick={() => copyColor(val, key)}>
                      {copiedColor === key ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Color history */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
                <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>History</p>
              </div>
              <div className="p-3 flex flex-wrap gap-2">
                {history.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => { updateFromHex(c); }}
                    title={c}
                    className="w-8 h-8 rounded-lg border-2 transition-transform hover:scale-110"
                    style={{ background: c, borderColor: c === hex ? th.textPrimary : "transparent" }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-4">
            {/* RGB sliders */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
                <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>RGB</p>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <SliderRow label="R" value={rgb.r} max={255} onChange={v => updateFromRgb(v, rgb.g, rgb.b)} color="#F87171" />
                <SliderRow label="G" value={rgb.g} max={255} onChange={v => updateFromRgb(rgb.r, v, rgb.b)} color="#6EE7B7" />
                <SliderRow label="B" value={rgb.b} max={255} onChange={v => updateFromRgb(rgb.r, rgb.g, v)} color="#60A5FA" />
              </div>
            </div>

            {/* HSL sliders */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
                <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>HSL</p>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <SliderRow label="H" value={hsl.h} max={360} onChange={v => updateFromHsl(v, hsl.s, hsl.l)} color="#A78BFA" />
                <SliderRow label="S" value={hsl.s} max={100} onChange={v => updateFromHsl(hsl.h, v, hsl.l)} color="#A78BFA" />
                <SliderRow label="L" value={hsl.l} max={100} onChange={v => updateFromHsl(hsl.h, hsl.s, v)} color="#A78BFA" />
              </div>
            </div>

            {/* Contrast checker */}
            <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
              <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
                <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Contrast Checker (WCAG)</p>
              </div>
              <div className="p-4 flex flex-col gap-3">
                {[
                  { bg: "white", bgHex: "#FFFFFF", ratio: contrastWhite },
                  { bg: "black", bgHex: "#000000", ratio: contrastBlack },
                ].map(({ bg, bgHex, ratio }) => (
                  <div key={bg} className="rounded-lg p-3 flex items-center gap-3" style={{ background: bgHex, border: `1px solid ${th.divider}` }}>
                    <div className="flex-1">
                      <p className="text-[13px] font-semibold" style={{ color: bg === "white" ? "#1A1A1A" : "#FFFFFF" }}>
                        Aa — on {bg}
                      </p>
                      <p className="text-[11px]" style={{ color: bg === "white" ? "#555" : "#AAA" }}>
                        Ratio: {ratio.toFixed(2)}:1
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {["AA", "AAA"].map(level => (
                        <span
                          key={level}
                          className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                          style={{
                            background: wcagPass(ratio, level as "AA" | "AAA") ? "#22C55E" : "#EF4444",
                            color: "#fff",
                          }}
                        >
                          {level} {wcagPass(ratio, level as "AA" | "AAA") ? "✓" : "✗"}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ─── Regex Tester Tool ────────────────────────────────────────────────────

  const RegexTool = () => {
    const [pattern, setPattern] = useState("");
    const [flags, setFlags] = useState({ g: true, i: false, m: false, s: false });
    const [testStr, setTestStr] = useState("");
    const [regexError, setRegexError] = useState("");

    const MATCH_COLORS = [
      { bg: "#4C1D95", text: "#C4B5FD" },
      { bg: "#1E3A5F", text: "#93C5FD" },
      { bg: "#3D2A00", text: "#FCD34D" },
      { bg: "#1A3520", text: "#6EE7B7" },
      { bg: "#3D1A1A", text: "#FCA5A5" },
    ];

    const COMMON_PATTERNS = [
      { label: "Email",      pattern: "[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}" },
      { label: "URL",        pattern: "https?:\\/\\/[\\w\\-]+(\\.[\\w\\-]+)+([\\w.,@?^=%&:/~+#\\-]*[\\w@?^=%&/~+#\\-])?" },
      { label: "Phone (US)", pattern: "\\(?\\d{3}\\)?[\\s.\\-]?\\d{3}[\\s.\\-]?\\d{4}" },
      { label: "Date",       pattern: "\\d{4}-\\d{2}-\\d{2}" },
      { label: "IP Address", pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b" },
    ];

    interface RegexMatch {
      match: string;
      index: number;
      groups: string[];
    }

    const getMatches = (): RegexMatch[] => {
      if (!pattern || !testStr) return [];
      try {
        const flagStr = Object.entries(flags).filter(([, v]) => v).map(([k]) => k).join("");
        const re = new RegExp(pattern, flagStr);
        setRegexError("");
        const matches: RegexMatch[] = [];
        let m: RegExpExecArray | null;
        const re2 = new RegExp(pattern, flagStr.includes("g") ? flagStr : flagStr + "g");
        while ((m = re2.exec(testStr)) !== null) {
          matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
          if (!re.global) break;
        }
        return matches;
      } catch (e: any) {
        setRegexError(e.message);
        return [];
      }
    };

    const matches = getMatches();

    // Build highlighted spans
    const buildHighlighted = (): React.ReactNode => {
      if (!matches.length) return <span style={{ color: th.textMono }}>{testStr}</span>;
      const nodes: React.ReactNode[] = [];
      let pos = 0;
      matches.forEach((m, mi) => {
        if (m.index > pos) nodes.push(<span key={`t${mi}`} style={{ color: th.textMono }}>{testStr.slice(pos, m.index)}</span>);
        const c = MATCH_COLORS[mi % MATCH_COLORS.length];
        nodes.push(<span key={`m${mi}`} className="rounded px-px" style={{ background: c.bg, color: c.text }}>{m.match}</span>);
        pos = m.index + m.match.length;
      });
      if (pos < testStr.length) nodes.push(<span key="tail" style={{ color: th.textMono }}>{testStr.slice(pos)}</span>);
      return <>{nodes}</>;
    };

    return (
      <div className="flex-1 flex flex-col gap-4 p-6 overflow-y-auto">
        {/* Pattern input */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${regexError ? "#F87171" : th.cardBorder}` }}>
          <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Pattern</span>
            <div className="flex items-center gap-1">
              {(["g", "i", "m", "s"] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFlags(prev => ({ ...prev, [f]: !prev[f] }))}
                  className="w-7 h-7 rounded text-[12px] font-mono font-semibold transition-colors"
                  style={{
                    background: flags[f] ? "#6366F1" : th.inputBg,
                    color: flags[f] ? "#fff" : th.textMuted,
                    border: `1px solid ${flags[f] ? "#6366F1" : th.inputBorder}`,
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-0">
            <span className="pl-4 text-[16px] select-none" style={{ color: th.textMuted, fontFamily: "Geist Mono, monospace" }}>/</span>
            <input
              type="text"
              value={pattern}
              onChange={e => { setPattern(e.target.value); setRegexError(""); }}
              placeholder="regex pattern…"
              className="flex-1 bg-transparent outline-none px-2 py-3 text-[13px]"
              style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}
            />
            <span className="pr-4 text-[16px] select-none" style={{ color: th.textMuted, fontFamily: "Geist Mono, monospace" }}>
              /{Object.entries(flags).filter(([, v]) => v).map(([k]) => k).join("")}
            </span>
          </div>
          {regexError && (
            <div className="px-4 pb-2">
              <p className="text-[12px]" style={{ color: "#F87171" }}>Error: {regexError}</p>
            </div>
          )}
        </div>

        {/* Common patterns */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[12px]" style={{ color: th.textMuted }}>Quick:</span>
          {COMMON_PATTERNS.map(({ label, pattern: p }) => (
            <button
              key={label}
              onClick={() => setPattern(p)}
              className="px-3 py-1 rounded-lg text-[12px] transition-colors"
              style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textPrimary }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Test string */}
        <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
          <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
            <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Test String</span>
            <span
              className="text-[11px] px-2 py-0.5 rounded-full"
              style={{ background: matches.length > 0 ? "#1A3520" : th.inputBg, color: matches.length > 0 ? "#6EE7B7" : th.textMuted }}
            >
              {matches.length} match{matches.length !== 1 ? "es" : ""}
            </span>
          </div>
          <textarea
            value={testStr}
            onChange={e => setTestStr(e.target.value)}
            placeholder="Enter test string here…"
            spellCheck={false}
            className="w-full resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
            style={{ height: 120, fontFamily: "Geist Mono, monospace", color: th.textMono }}
          />
        </div>

        {/* Highlighted preview */}
        {testStr && (
          <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
            <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Match Highlights</span>
            </div>
            <div className="p-4 text-[13px] leading-relaxed break-all" style={{ fontFamily: "Geist Mono, monospace" }}>
              {buildHighlighted()}
            </div>
          </div>
        )}

        {/* Match list */}
        {matches.length > 0 && (
          <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
            <div className="px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Matches</span>
            </div>
            <div className="p-3 flex flex-col gap-1.5 max-h-48 overflow-y-auto">
              {matches.map((m, i) => {
                const c = MATCH_COLORS[i % MATCH_COLORS.length];
                return (
                  <div key={i} className="rounded-lg px-3 py-2 flex items-start gap-3" style={{ background: th.inputBg }}>
                    <span className="text-[10px] px-1.5 py-0.5 rounded shrink-0 mt-0.5" style={{ background: c.bg, color: c.text }}>#{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-mono break-all" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{JSON.stringify(m.match)}</p>
                      <p className="text-[11px]" style={{ color: th.textMuted }}>index: {m.index}{m.groups.length > 0 ? ` · groups: ${m.groups.map(g => JSON.stringify(g)).join(", ")}` : ""}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ─── URL Encoder Tool ─────────────────────────────────────────────────────

  const UrlTool = () => {
    const [rawUrl, setRawUrl] = useState("");
    const [encodedUrl, setEncodedUrl] = useState("");
    const [urlError, setUrlError] = useState("");
    const [copiedRaw, setCopiedRaw] = useState(false);
    const [copiedEnc, setCopiedEnc] = useState(false);

    const encode = (val?: string) => {
      const input = val !== undefined ? val : rawUrl;
      setEncodedUrl(encodeURIComponent(input));
      setUrlError("");
    };

    const decode = (val?: string) => {
      const input = val !== undefined ? val : encodedUrl;
      try {
        setRawUrl(decodeURIComponent(input));
        setUrlError("");
      } catch {
        setUrlError("Invalid encoded URL");
      }
    };

    const handleRawChange = (val: string) => {
      setRawUrl(val);
      setEncodedUrl(encodeURIComponent(val));
      setUrlError("");
    };

    const handleEncChange = (val: string) => {
      setEncodedUrl(val);
      try {
        setRawUrl(decodeURIComponent(val));
        setUrlError("");
      } catch {
        setUrlError("Invalid encoded URL");
      }
    };

    // Parse URL
    interface ParsedUrl {
      protocol: string;
      host: string;
      pathname: string;
      search: string;
      hash: string;
      params: { key: string; value: string }[];
      valid: boolean;
    }

    const parseUrl = (url: string): ParsedUrl | null => {
      try {
        const u = new URL(url);
        const params: { key: string; value: string }[] = [];
        u.searchParams.forEach((v, k) => params.push({ key: k, value: v }));
        return { protocol: u.protocol, host: u.host, pathname: u.pathname, search: u.search, hash: u.hash, params, valid: true };
      } catch {
        return null;
      }
    };

    const parsed = parseUrl(rawUrl);

    return (
      <div className="flex-1 flex flex-col gap-4 p-6 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Raw URL */}
          <div className="rounded-xl overflow-hidden flex flex-col" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
            <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Raw URL</span>
              <button onClick={() => { navigator.clipboard.writeText(rawUrl); setCopiedRaw(true); setTimeout(() => setCopiedRaw(false), 2000); }}>
                {copiedRaw ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
              </button>
            </div>
            <textarea
              value={rawUrl}
              onChange={e => handleRawChange(e.target.value)}
              placeholder="https://example.com/path?key=hello world&foo=bar"
              spellCheck={false}
              className="flex-1 resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
              style={{ height: 160, fontFamily: "Geist Mono, monospace", color: th.textMono }}
            />
          </div>

          {/* Encoded URL */}
          <div className="rounded-xl overflow-hidden flex flex-col" style={{ background: th.cardBg, border: `1px solid ${urlError ? "#F87171" : th.cardBorder}` }}>
            <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Encoded URL</span>
              <button onClick={() => { navigator.clipboard.writeText(encodedUrl); setCopiedEnc(true); setTimeout(() => setCopiedEnc(false), 2000); }}>
                {copiedEnc ? <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} /> : <Copy className="w-3.5 h-3.5" style={{ color: th.textMuted }} />}
              </button>
            </div>
            <textarea
              value={encodedUrl}
              onChange={e => handleEncChange(e.target.value)}
              placeholder="https%3A%2F%2Fexample.com%2Fpath%3Fkey%3Dhello%20world…"
              spellCheck={false}
              className="flex-1 resize-none outline-none bg-transparent p-4 text-[13px] leading-relaxed"
              style={{ height: 160, fontFamily: "Geist Mono, monospace", color: th.textMono }}
            />
            {urlError && (
              <div className="px-4 pb-2">
                <p className="text-[12px]" style={{ color: "#F87171" }}>{urlError}</p>
              </div>
            )}
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => encode()} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ background: "#6366F1", color: "#fff" }}>
            Encode →
          </button>
          <button onClick={() => decode()} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ background: "#8B5CF6", color: "#fff" }}>
            ← Decode
          </button>
          <button
            onClick={() => { setRawUrl(""); setEncodedUrl(""); setUrlError(""); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium"
            style={{ background: th.inputBg, border: `1px solid ${th.inputBorder}`, color: th.textSecondary }}
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        {/* URL Validator & Parser */}
        {rawUrl && (
          <div className="rounded-xl overflow-hidden" style={{ background: th.cardBg, border: `1px solid ${th.cardBorder}` }}>
            <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: `1px solid ${th.divider}` }}>
              <span className="text-[12px] font-medium" style={{ color: th.textSecondary }}>URL Analysis</span>
              <span
                className="text-[11px] px-2 py-0.5 rounded-full"
                style={{ background: parsed ? "#1A3520" : "#3D1A1A", color: parsed ? "#6EE7B7" : "#FCA5A5" }}
              >
                {parsed ? "Valid URL" : "Invalid URL"}
              </span>
            </div>
            {parsed && (
              <div className="p-4 flex flex-col gap-2">
                {[
                  { label: "Protocol", value: parsed.protocol },
                  { label: "Host",     value: parsed.host },
                  { label: "Path",     value: parsed.pathname },
                  { label: "Query",    value: parsed.search || "(none)" },
                  { label: "Hash",     value: parsed.hash || "(none)" },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center gap-3 rounded-lg px-3 py-1.5" style={{ background: th.inputBg }}>
                    <span className="text-[12px] w-20 shrink-0" style={{ color: th.textSecondary }}>{label}</span>
                    <span className="text-[12px] font-mono break-all" style={{ color: th.textPrimary, fontFamily: "Geist Mono, monospace" }}>{value}</span>
                  </div>
                ))}

                {parsed.params.length > 0 && (
                  <>
                    <p className="text-[12px] mt-2 font-medium" style={{ color: th.textSecondary }}>Query Parameters</p>
                    {parsed.params.map(({ key, value }, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-1.5" style={{ background: th.inputBg }}>
                        <span className="text-[12px] font-mono" style={{ color: "#A78BFA", fontFamily: "Geist Mono, monospace" }}>{key}</span>
                        <span className="text-[12px]" style={{ color: th.textMuted }}>=</span>
                        <span className="text-[12px] font-mono break-all" style={{ color: "#6EE7B7", fontFamily: "Geist Mono, monospace" }}>{value}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const activeNav = NAV_ITEMS.find(n => n.id === activeTool)!;

  const renderTool = () => {
    switch (activeTool) {
      case "token":  return <TokenTool />;
      case "time":   return <TimeTool />;
      case "json":   return <JsonTool />;
      case "base64": return <Base64Tool />;
      case "color":  return <ColorTool />;
      case "regex":  return <RegexTool />;
      case "url":    return <UrlTool />;
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ background: th.pageBg }}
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
          style={{ height: 56, background: th.topbarBg, borderBottom: `1px solid ${th.topbarBorder}` }}
        >
          <div className="flex items-center gap-3">
            {/* Mobile menu */}
            <button
              className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg"
              style={{ color: th.textSecondary }}
              onClick={() => setSidebarOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
            <span
              className="text-[15px] font-semibold"
              style={{ color: th.textPrimary, fontFamily: "Geist, sans-serif" }}
            >
              {activeNav.label}
            </span>
            {activeTool === "token" && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-full"
                style={{ background: th.pillBg, color: "#6366F1", fontFamily: "Geist Mono, monospace" }}
              >
                cl100k_base
              </span>
            )}
          </div>

          <button
            onClick={() => setDark(d => !d)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] transition-colors"
            style={{ background: th.toggleBg, border: `1px solid ${th.toggleBorder}`, color: th.textSecondary }}
          >
            {dark
              ? <Sun className="w-3.5 h-3.5" />
              : <Moon className="w-3.5 h-3.5" />}
            {dark ? "Light" : "Dark"}
          </button>
        </div>

        {/* Tool content */}
        <div className="flex-1 flex overflow-hidden">
          {renderTool()}

          {/* ── Right panel (only for token tool) ── */}
          {activeTool === "token" && (
            <div
              className="hidden xl:flex flex-col w-80 shrink-0 h-full overflow-y-auto"
              style={{ background: th.sidebarBg, borderLeft: `1px solid ${th.sidebarBorder}` }}
            >
              {/* Panel header */}
              <div
                className="flex items-center justify-between px-5 shrink-0"
                style={{ height: 56, borderBottom: `1px solid ${th.topbarBorder}` }}
              >
                <span
                  className="text-[14px] font-semibold"
                  style={{ color: th.textPrimary, fontFamily: "Geist, sans-serif" }}
                >
                  Cost Estimator
                </span>
                <DollarSign className="w-4 h-4" style={{ color: th.textMuted }} />
              </div>

              <div className="flex flex-col gap-5 p-5">
                {/* Billing toggle */}
                <div className="flex flex-col gap-2">
                  <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>Billing Mode</p>
                  <div
                    className="flex p-0.5 rounded-xl gap-0.5"
                    style={{ background: th.toggleBg }}
                  >
                    {(["input", "output"] as BillingMode[]).map(mode => (
                      <button
                        key={mode}
                        onClick={() => setBilling(mode)}
                        className="flex-1 py-2 rounded-lg text-[13px] capitalize font-medium transition-all duration-200"
                        style={{
                          background: billing === mode ? th.segBg : "transparent",
                          color: billing === mode ? th.segText : th.segInact,
                        }}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Model cards */}
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] font-medium" style={{ color: th.textSecondary }}>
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
                  style={{ background: th.footerBg, border: `1px solid ${th.footerBorder}` }}
                >
                  <p
                    className="text-[11px] leading-relaxed"
                    style={{ color: th.textMuted }}
                  >
                    Counts use <strong style={{ color: th.textSecondary }}>cl100k_base</strong> (GPT-4 tokenizer).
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
