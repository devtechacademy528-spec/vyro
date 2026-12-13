import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, LayoutGrid, Orbit } from "lucide-react";
import { useLang } from "../lib/i18n.jsx";

const rad = (d) => (d * Math.PI) / 180;
const SPRING = { type: "spring", stiffness: 140, damping: 20, mass: 0.9 };

/* ------------------------------------------------------------------ glyph */
function Glyph({ Icon, tone, size }) {
  const c = tone === "crimson" ? "#EF233C" : "#94A3B8";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <motion.svg viewBox="0 0 100 100" className="absolute inset-0" animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 22, ease: "linear" }}>
        <circle cx="50" cy="50" r="46" fill="none" stroke={c} strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="3 7" />
        <circle cx="50" cy="4" r="2.6" fill={c} />
      </motion.svg>
      <motion.svg viewBox="0 0 100 100" className="absolute inset-0" animate={{ rotate: -360 }}
        transition={{ repeat: Infinity, duration: 34, ease: "linear" }}>
        <circle cx="50" cy="50" r="36" fill="none" stroke="#E2E8F0" strokeOpacity=".28" strokeWidth="1" strokeDasharray="14 10" />
      </motion.svg>
      <div className="relative grid place-items-center rounded-full"
        style={{ width: size * 0.5, height: size * 0.5, background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.14), rgba(0,0,0,.4))", boxShadow: `0 0 22px ${c}55 inset, 0 0 18px ${c}33` }}>
        <Icon size={size * 0.24} color={tone === "crimson" ? "#ff6678" : "#E2E8F0"} strokeWidth={1.7} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- card */
export function GlassCard({ item, compact = false }) {
  const { t } = useLang();
  const Icon = item.icon;
  const tone = item.tone || "silver";
  return (
    <div className="h-full w-full rounded-2xl p-px" style={{ background: "linear-gradient(145deg, rgba(226,232,240,.55), rgba(148,163,184,.12) 40%, rgba(239,35,60,.5))" }}>
      <div className={`flex h-full w-full flex-col rounded-[15px] ${compact ? "p-2.5 sm:p-4" : "p-5"}`}
        style={{ background: "linear-gradient(170deg, #17171d 0%, #0b0b0e 70%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.07)" }}>
        <div className="flex items-start justify-between gap-2">
          {item.stepNo ? <span className="font-display text-[11px] text-silver-dim">{item.stepNo}</span> : <span />}
          {item.badge && (
            <span className={`rounded-full px-2 py-0.5 text-[10px] sm:text-xs ${item.badgeTone === "ok" ? "bg-emerald-500/15 text-emerald-300" : item.badgeTone === "bad" ? "bg-crimson/20 text-red-300" : "bg-slate-400/15 text-slate-300"}`}>
              {item.badge}
            </span>
          )}
        </div>
        <div className="my-auto flex justify-center py-2">
          <Glyph Icon={Icon} tone={tone} size={compact ? 64 : 112} />
        </div>
        <h3 className={`font-display leading-snug metal ${compact ? "text-[11px] sm:text-sm" : "text-[15px]"} line-clamp-2`}>{item.title}</h3>
        {item.subtitle && (
          <p className={`mt-1 text-silver-dim ${compact ? "text-[10px] sm:text-xs line-clamp-2" : "text-[13px] line-clamp-3"}`}>{item.subtitle}</p>
        )}
        {item.href && (
          <a href={item.href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
            className="mt-2 inline-flex items-center gap-1 text-xs text-crimson hover:underline">
            <ExternalLink size={12} /> {t("Open", "افتح")}
          </a>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- ring */
function RingCard({ item, index, step, rot, rx, w, h, onPick, renderCard }) {
  const angle = (r) => index * step + r;
  const x = useTransform(rot, (r) => Math.sin(rad(angle(r))) * rx);
  const depth = useTransform(rot, (r) => (Math.cos(rad(angle(r))) + 1) / 2);
  const scale = useTransform(depth, (d) => 0.6 + d * 0.4);
  const opacity = useTransform(depth, (d) => 0.3 + d * 0.7);
  const y = useTransform(depth, (d) => (1 - d) * -34);
  const filter = useTransform(depth, (d) => `blur(${Math.min(4, (1 - d) * 10).toFixed(2)}px)`);
  const rotateY = useTransform(rot, (r) => -Math.sin(rad(angle(r))) * 30);
  const zIndex = useTransform(depth, (d) => Math.round(d * 100));
  return (
    <motion.div
      role="button" tabIndex={-1}
      onClick={() => onPick(index)}
      style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -w / 2, marginTop: -h / 2, width: w, height: h, x, y, scale, opacity, filter, rotateY, zIndex, transformPerspective: 1000, cursor: "pointer" }}
    >
      {renderCard(item)}
    </motion.div>
  );
}

function Ring({ items, renderCard }) {
  const n = items.length;
  const step = 360 / n;
  const rot = useMotionValue(0);
  const wrap = useRef(null);
  const moved = useRef(false);
  const [width, setWidth] = useState(900);
  const [active, setActive] = useState(0);
  const small = width < 560;
  const cw = small ? 210 : 264;
  const ch = small ? 310 : 352;
  const rx = Math.min(width * 0.37, 380);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => rot.on("change", (r) => {
    const idx = ((Math.round(-r / step) % n) + n) % n;
    setActive((a) => (a === idx ? a : idx));
  }), [rot, step, n]);

  const goTo = useCallback((target) => animate(rot, target, SPRING), [rot]);
  const nudge = (dir) => goTo(Math.round(rot.get() / step) * step + dir * -step);
  const pick = (i) => {
    if (moved.current) return;
    const rel = ((((i * step + rot.get()) % 360) + 540) % 360) - 180;
    goTo(rot.get() - rel);
  };

  return (
    <motion.div
      ref={wrap} tabIndex={0} aria-label="3D carousel"
      className="ring-stage relative mx-auto w-full cursor-grab active:cursor-grabbing"
      style={{ height: ch + 70 }}
      onPointerDown={() => { moved.current = false; }}
      onPan={(e, info) => { if (Math.abs(info.offset.x) > 6) moved.current = true; rot.set(rot.get() + info.delta.x * 0.34); }}
      onPanEnd={(e, info) => goTo(Math.round((rot.get() + info.velocity.x * 0.1) / step) * step)}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") nudge(-1); if (e.key === "ArrowRight") nudge(1); }}
    >
      {items.map((it, i) => (
        <RingCard key={it.id} item={it} index={i} step={step} rot={rot} rx={rx} w={cw} h={ch} onPick={pick} renderCard={renderCard} />
      ))}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-3">
        <button className="pointer-events-auto btn btn-ghost !p-2" onClick={() => nudge(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
        <div className="flex gap-1.5" aria-hidden="true">
          {items.map((it, i) => (
            <span key={it.id} className={`h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-crimson" : "w-1.5 bg-slate-500/60"}`} />
          ))}
        </div>
        <button className="pointer-events-auto btn btn-ghost !p-2" onClick={() => nudge(1)} aria-label="Next"><ChevronRight size={18} /></button>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------- grid */
function Grid({ items, renderCard }) {
  const { t } = useLang();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / 9));
  const shown = items.slice(page * 9, page * 9 + 9);
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4" style={{ perspective: 900 }}>
        {shown.map((it, i) => (
          <motion.div key={it.id} className="aspect-[3/4]"
            initial={{ opacity: 0, scale: 0.78, rotateX: -22, y: 24 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
            transition={{ delay: i * 0.045, type: "spring", stiffness: 150, damping: 18 }}>
            {renderCard(it, true)}
          </motion.div>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm text-silver-dim">
          <button className="btn btn-ghost !py-1.5 !px-3" disabled={page === 0} onClick={() => setPage(page - 1)}>{t("Prev", "السابق")}</button>
          <span>{page + 1} / {pages}</span>
          <button className="btn btn-ghost !py-1.5 !px-3" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t("Next", "التالي")}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- wrapper */
export default function RingGrid({ items, empty = null, defaultMode = "ring", renderCard, className = "" }) {
  const { t } = useLang();
  const uid = useId();
  const [mode, setMode] = useState(defaultMode);
  const render = renderCard || ((it, compact) => <GlassCard item={it} compact={!!compact} />);

  return (
    <div className={className}>
      <div className="mb-3 flex justify-center">
        <div className="relative inline-flex rounded-full border border-slate-400/25 bg-black/50 p-1 backdrop-blur" role="tablist">
          {[
            { k: "ring", label: "RING", Icon: Orbit },
            { k: "grid", label: "GRID", Icon: LayoutGrid },
          ].map(({ k, label, Icon }) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
              className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-display transition-colors ${mode === k ? "text-white" : "text-silver-dim hover:text-silver"}`}>
              {mode === k && (
                <motion.span layoutId={`pill-${uid}`} className="absolute inset-0 -z-10 rounded-full bg-crimson shadow-glow"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }} />
              )}
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        empty || <p className="py-10 text-center text-silver-dim">{t("Nothing here yet.", "لسه مفيش حاجة هنا.")}</p>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {mode === "ring" ? (
            <motion.div key="ring" initial={{ opacity: 0, scale: 0.92, filter: "blur(6px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.92, filter: "blur(6px)" }} transition={{ duration: 0.28 }}>
              <Ring items={items} renderCard={render} />
            </motion.div>
          ) : (
            <motion.div key="grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Grid items={items} renderCard={render} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
