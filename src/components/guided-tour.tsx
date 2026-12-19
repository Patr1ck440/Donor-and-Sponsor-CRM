"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Compass, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Tur ghidat pentru prezentare: urmează scenariul din docs/DEMO.md, pagină cu pagină,
 * evidențiază elementul pe care trebuie apăsat (atributele `data-tour`) și explică ce face.
 * Nu modifică date; pasul curent e ținut în localStorage, deci rezistă la navigare/refresh.
 */
type StepKey =
  "s1" | "s2" | "s3" | "s4" | "s5" | "s6" | "s7" | "s8" | "s9" | "s10" | "s11" | "s12" | "s13";

interface Step {
  key: StepKey;
  /** Pagina pe care trebuie să fie utilizatorul; "supporter" = fișa unui susținător. */
  path: string;
  target?: string;
  link?: { href: string; label: "s7link" };
}

const MAILPIT_URL = process.env.NEXT_PUBLIC_MAILPIT_URL ?? "http://localhost:8025";

const STEPS: Step[] = [
  { key: "s1", path: "/" },
  { key: "s2", path: "/", target: "insights" },
  { key: "s3", path: "/supporters", target: "search" },
  { key: "s4", path: "/supporters", target: "supporter-link" },
  { key: "s5", path: "supporter", target: "risk" },
  { key: "s6", path: "supporter", target: "add-donation" },
  { key: "s7", path: "supporter", link: { href: MAILPIT_URL, label: "s7link" } },
  { key: "s8", path: "/objectives", target: "objectives" },
  { key: "s9", path: "/reports", target: "ask-ai" },
  { key: "s10", path: "/reports", target: "board-pdf" },
  { key: "s11", path: "/flows", target: "flows" },
  { key: "s12", path: "*", target: "prefs" },
  { key: "s13", path: "*" },
];

const STEP_KEY = "tour-step";
const SUPPORTER_KEY = "tour-supporter";
const SUPPORTER_RE = /^\/supporters\/[0-9a-f-]{36}$/i;

function onPath(step: Step, pathname: string) {
  if (step.path === "*") return true;
  if (step.path === "supporter") return SUPPORTER_RE.test(pathname);
  return pathname === step.path;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTour() {
  const t = useTranslations("common.tour");
  const router = useRouter();
  const pathname = usePathname();
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [cardH, setCardH] = useState(200);
  const cardRef = useRef<HTMLDivElement>(null);
  const step = index === null ? null : STEPS[index];

  // Reluăm turul după navigare sau refresh.
  useEffect(() => {
    const saved = localStorage.getItem(STEP_KEY);
    const n = saved === null ? NaN : Number(saved);
    // localStorage există doar în browser, deci îl citim după montare.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Number.isInteger(n) && n >= 0 && n < STEPS.length) setIndex(n);
  }, []);

  const go = useCallback((next: number | null) => {
    if (next === 0) localStorage.removeItem(SUPPORTER_KEY);
    if (next === null || next < 0 || next >= STEPS.length) {
      localStorage.removeItem(STEP_KEY);
      setIndex(null);
      return;
    }
    // Înainte de a ieși de pe lista de susținători, ținem minte prima fișă.
    // Preferăm primul susținător cu risc mare de pe Azi (fișa lui are banda de risc).
    const link =
      document.querySelector<HTMLAnchorElement>('[data-tour="risk-link"]') ??
      (localStorage.getItem(SUPPORTER_KEY)
        ? null
        : document.querySelector<HTMLAnchorElement>('[data-tour="supporter-link"]'));
    if (link) localStorage.setItem(SUPPORTER_KEY, link.getAttribute("href") ?? "");
    localStorage.setItem(STEP_KEY, String(next));
    setRect(null);
    setIndex(next);
  }, []);

  // Dacă pasul e pe altă pagină, mergem acolo.
  useEffect(() => {
    if (!step || onPath(step, pathname)) return;
    if (step.path === "supporter") {
      const href = localStorage.getItem(SUPPORTER_KEY);
      router.push(href && SUPPORTER_RE.test(href) ? href : "/supporters");
    } else if (step.path !== "*") {
      router.push(step.path);
    }
  }, [step, pathname, router]);

  // Urmărim elementul evidențiat (poziția se schimbă la scroll, resize, încărcare).
  useEffect(() => {
    if (!step || !onPath(step, pathname)) return;
    let frame = 0;
    let scrolled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      if (cardRef.current) setCardH(cardRef.current.offsetHeight);
      setDialogOpen(Boolean(document.querySelector('[role="dialog"]:not([data-tour-card])')));
      const el = step.target
        ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
        : null;
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
          scrolled = true;
        }
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev &&
          prev.top === r.top &&
          prev.left === r.left &&
          prev.width === r.width &&
          prev.height === r.height
            ? prev
            : { top: r.top, left: r.left, width: r.width, height: r.height },
        );
      } else {
        setRect(null);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step, pathname]);

  // Tastatură: săgeți pentru pași, Esc închide (doar când nu e deschis un dialog).
  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]:not([data-tour-card])')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") go(null);
      else if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  const startButton = (
    <Button
      variant="outline"
      size="sm"
      className="w-full justify-start gap-2"
      onClick={() => go(0)}
      data-tour-start
    >
      <Compass className="size-4" aria-hidden />
      {t("start")}
    </Button>
  );

  if (!step || index === null) return startButton;

  const ready = onPath(step, pathname);
  const pad = 6;
  const highlight = ready && rect && !dialogOpen;

  // Cardul stă sub element dacă încape, altfel deasupra; fără element, în centru.
  let cardStyle: React.CSSProperties = {
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
  };
  if (highlight && rect) {
    const cardW = Math.min(360, window.innerWidth - 24);
    const below = rect.top + rect.height + pad + 12;
    const top =
      below + cardH < window.innerHeight ? below : Math.max(12, rect.top - pad - 12 - cardH);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardW - 12);
    cardStyle = { top, left, width: cardW };
  }
  if (dialogOpen) cardStyle = { right: 16, bottom: 16, width: 300 };

  const last = index === STEPS.length - 1;

  // Overlay-ul stă în <body>, ca să fie deasupra întregii pagini (bara laterală e sticky).
  return (
    <>
      {startButton}
      {createPortal(
        <>
          {highlight && rect ? (
            <div
              aria-hidden
              className="tour-highlight pointer-events-none fixed z-[60] rounded-xl ring-2 ring-primary"
              style={{
                top: rect.top - pad,
                left: rect.left - pad,
                width: rect.width + pad * 2,
                height: rect.height + pad * 2,
                boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.45)",
              }}
            />
          ) : (
            !dialogOpen && (
              <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] bg-black/45" />
            )
          )}
          <div
            ref={cardRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby="tour-title"
            data-tour-card
            className="tour-card fixed z-[61] w-[360px] max-w-[calc(100vw-24px)] rounded-xl border bg-card p-4 text-card-foreground shadow-xl"
            style={cardStyle}
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-primary">
                {t("step", { current: index + 1, total: STEPS.length })}
              </span>
              <button
                type="button"
                onClick={() => go(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                aria-label={t("close")}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <h2 id="tour-title" className="mb-1.5 font-display text-lg font-semibold">
              {t(`${step.key}t`)}
            </h2>
            <p className="text-sm text-muted-foreground">{ready ? t(step.key) : t("waiting")}</p>
            {step.link && (
              <a
                href={step.link.href}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-medium text-primary underline"
              >
                {t(step.link.label)} ↗
              </a>
            )}
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${((index + 1) / STEPS.length) * 100}%` }}
              />
            </div>
            <div className="mt-3 flex justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => go(index - 1)}
                disabled={index === 0}
              >
                {t("back")}
              </Button>
              <Button size="sm" onClick={() => go(last ? null : index + 1)}>
                {last ? t("finish") : t("next")}
              </Button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
