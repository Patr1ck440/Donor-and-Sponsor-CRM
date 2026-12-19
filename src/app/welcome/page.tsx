import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  Coins,
  FileText,
  HeartHandshake,
  Lock,
  Mail,
  MessageCircleQuestion,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  Users,
} from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ScrollReveal } from "@/components/motion";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "Donor & Sponsor CRM",
  description: "CRM pentru hospice: susținători, obiective, mulțumiri automate și AI local.",
};

const TECH = [
  "Next.js 16",
  "TypeScript",
  "Tailwind 4",
  "PostgreSQL",
  "Drizzle ORM",
  "pg-boss",
  "Vercel AI SDK",
  "Ollama",
  "Better Auth",
  "next-intl",
  "Recharts",
  "Playwright PDF",
  "Docker Compose",
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
      {children}
    </p>
  );
}

export default async function WelcomePage() {
  const t = await getTranslations("landing");

  const features = [
    { icon: Users, title: t("features.f1t"), text: t("features.f1") },
    { icon: Bell, title: t("features.f2t"), text: t("features.f2") },
    { icon: Target, title: t("features.f3t"), text: t("features.f3") },
    { icon: Mail, title: t("features.f4t"), text: t("features.f4") },
    { icon: Coins, title: t("features.f5t"), text: t("features.f5") },
    { icon: ShieldCheck, title: t("features.f6t"), text: t("features.f6") },
  ];
  const flows = [
    { icon: HeartHandshake, title: t("flows.t1"), when: t("flows.w1"), text: t("flows.d1") },
    { icon: Sparkles, title: t("flows.t2"), when: t("flows.w2"), text: t("flows.d2") },
    { icon: RefreshCcw, title: t("flows.t3"), when: t("flows.w3"), text: t("flows.d3") },
  ];
  const ai = [
    { icon: MessageCircleQuestion, title: t("ai.a1t"), text: t("ai.a1") },
    { icon: FileText, title: t("ai.a2t"), text: t("ai.a2") },
    { icon: TrendingDown, title: t("ai.a3t"), text: t("ai.a3") },
    { icon: BarChart3, title: t("ai.a4t"), text: t("ai.a4") },
  ];
  const demo = [t("demo.d1"), t("demo.d2"), t("demo.d3"), t("demo.d4"), t("demo.d5"), t("demo.d6")];
  const stats = [
    { value: "142", label: t("stats.s1") },
    { value: "3", label: t("stats.s2") },
    { value: "0", label: t("stats.s3") },
    { value: "2", label: t("stats.s4") },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <ScrollReveal />

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/welcome" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[oklch(0.62_0.09_150)] text-primary-foreground shadow-sm">
              <HeartHandshake className="size-5" aria-hidden />
            </span>
            <span className="font-display text-lg font-semibold">Donor CRM</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="transition-colors hover:text-foreground">
              {t("nav.features")}
            </a>
            <a href="#flows" className="transition-colors hover:text-foreground">
              {t("nav.flows")}
            </a>
            <a href="#ai" className="transition-colors hover:text-foreground">
              {t("nav.ai")}
            </a>
            <a href="#demo" className="transition-colors hover:text-foreground">
              {t("nav.demo")}
            </a>
            <a href="#tech" className="transition-colors hover:text-foreground">
              {t("nav.tech")}
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5 sm:inline-flex"
            >
              {t("nav.enter")}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div
          aria-hidden
          className="landing-blob pointer-events-none absolute -left-40 -top-40 size-[34rem] rounded-full bg-primary/20 blur-3xl"
        />
        <div
          aria-hidden
          className="landing-blob landing-blob-slow pointer-events-none absolute -right-32 top-24 size-[30rem] rounded-full bg-warm/30 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-16 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div className="[animation:fade-up_0.8s_ease_both]">
            <span className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              <Lock className="size-3.5 text-primary" aria-hidden />
              {t("hero.badge")}
            </span>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              {t("hero.title")}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              {t("hero.text")}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="group inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/30"
              >
                {t("hero.cta")}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-full border bg-card/60 px-6 py-3 text-sm font-medium backdrop-blur transition-colors hover:bg-accent"
              >
                {t("hero.secondary")}
              </a>
            </div>
          </div>

          {/* Machetă a aplicației */}
          <div className="relative [animation:fade-up_1s_0.15s_ease_both]">
            <div className="landing-float rounded-2xl border bg-card/90 p-5 shadow-2xl shadow-[oklch(0.3_0.05_190)]/15 backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-display text-lg font-semibold">{t("mock.today")}</span>
                <span className="flex gap-1.5" aria-hidden>
                  <span className="size-2.5 rounded-full bg-destructive/60" />
                  <span className="size-2.5 rounded-full bg-warm" />
                  <span className="size-2.5 rounded-full bg-primary/70" />
                </span>
              </div>
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="pulse-soft size-2 rounded-full bg-destructive" aria-hidden />
                  {t("mock.risk")} · 92/100
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t("mock.riskText")}</p>
              </div>
              <div className="mt-3 rounded-xl border p-3.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{t("mock.objective")}</span>
                  <span className="font-semibold text-primary">86%</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
                  <div className="bar-grow h-full w-[86%] rounded-full bg-gradient-to-r from-primary to-[oklch(0.62_0.09_150)]" />
                </div>
              </div>
              <div
                className="mt-3 grid grid-cols-6 items-end gap-1.5 rounded-xl border p-3.5"
                aria-hidden
              >
                {[40, 55, 35, 70, 62, 88].map((h, i) => (
                  <div
                    key={i}
                    className="landing-bar rounded-md bg-primary/70"
                    style={{ height: `${h}px`, animationDelay: `${0.4 + i * 0.08}s` }}
                  />
                ))}
              </div>
            </div>
            <div className="landing-float-slow absolute -bottom-8 -left-6 w-64 rounded-2xl border bg-card p-4 shadow-xl sm:-left-12">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Check className="size-3.5" aria-hidden />
                {t("mock.sent")}
              </div>
              <div className="mt-1.5 flex items-start gap-2.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-warm/30">
                  <Mail className="size-4 text-warm-foreground" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold leading-snug">{t("mock.mail")}</p>
                  <p className="text-xs text-muted-foreground">{t("mock.mailText")}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Cifre */}
        <div className="relative mx-auto max-w-6xl px-6 pb-20">
          <div className="grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="reveal bg-card p-6">
                <div className="font-display text-4xl font-semibold text-primary">{s.value}</div>
                <div className="mt-1 text-sm text-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Problema */}
      <section className="border-y bg-sidebar/60">
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <div className="reveal">
            <Eyebrow>{t("problem.eyebrow")}</Eyebrow>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("problem.title")}
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              {t("problem.text")}
            </p>
          </div>
        </div>
      </section>

      {/* Funcții */}
      <section id="features" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="reveal mb-12 max-w-2xl">
            <Eyebrow>{t("features.eyebrow")}</Eyebrow>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("features.title")}
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="reveal card-lift group rounded-2xl border bg-card p-6"
                style={{ transitionDelay: `${(i % 3) * 80}ms` }}
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-110">
                  <f.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Fluxuri */}
      <section
        id="flows"
        className="scroll-mt-20 bg-gradient-to-b from-transparent via-primary/5 to-transparent"
      >
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="reveal mb-14 max-w-2xl">
            <Eyebrow>{t("flows.eyebrow")}</Eyebrow>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("flows.title")}
            </h2>
          </div>
          <div className="relative grid gap-6 md:grid-cols-3">
            <div
              aria-hidden
              className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-primary/0 via-primary/40 to-primary/0 md:block"
            />
            {flows.map((f, i) => (
              <div
                key={f.title}
                className="reveal relative"
                style={{ transitionDelay: `${i * 120}ms` }}
              >
                <span className="relative flex size-14 items-center justify-center rounded-2xl border bg-card text-primary shadow-sm">
                  <f.icon className="size-6" aria-hidden />
                </span>
                <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-warm-foreground">
                  {f.when}
                </p>
                <h3 className="mt-1 text-xl font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
          <p className="reveal mt-12 max-w-2xl text-sm text-muted-foreground">{t("flows.note")}</p>
        </div>
      </section>

      {/* AI */}
      <section id="ai" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-[oklch(0.36_0.07_195)] via-[oklch(0.45_0.08_185)] to-[oklch(0.55_0.09_160)] p-8 text-white sm:p-12">
            <div
              aria-hidden
              className="landing-blob pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-white/10 blur-3xl"
            />
            <div className="relative grid gap-10 lg:grid-cols-2">
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
                  {t("ai.eyebrow")}
                </p>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {t("ai.title")}
                </h2>
                <p className="mt-5 leading-relaxed text-white/80">{t("ai.text")}</p>
                <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm backdrop-blur">
                  <ShieldCheck className="size-4" aria-hidden />
                  {t("ai.guard")}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {ai.map((a, i) => (
                  <div
                    key={a.title}
                    className="reveal rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur transition-colors hover:bg-white/15"
                    style={{ transitionDelay: `${i * 80}ms` }}
                  >
                    <a.icon className="size-5 text-white/90" aria-hidden />
                    <h3 className="mt-3 font-semibold text-white">{a.title}</h3>
                    <p className="mt-1.5 text-sm text-white/75">{a.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Demo */}
      <section id="demo" className="scroll-mt-20">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <div className="reveal mb-12 text-center">
            <Eyebrow>{t("demo.eyebrow")}</Eyebrow>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("demo.title")}</h2>
          </div>
          <ol className="relative space-y-4 border-l border-primary/25 pl-8">
            {demo.map((d, i) => (
              <li key={i} className="reveal relative" style={{ transitionDelay: `${i * 60}ms` }}>
                <span className="absolute -left-[3.05rem] flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-sm font-semibold text-primary-foreground">
                  {i + 1}
                </span>
                <div className="rounded-xl border bg-card p-4 text-sm leading-relaxed">{d}</div>
              </li>
            ))}
          </ol>
          <p className="reveal mt-8 text-center text-sm text-muted-foreground">{t("demo.tour")}</p>
        </div>
      </section>

      {/* Tehnic */}
      <section id="tech" className="scroll-mt-20 border-t bg-sidebar/60">
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <div className="reveal">
            <Eyebrow>{t("tech.eyebrow")}</Eyebrow>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("tech.title")}</h2>
            <p className="mx-auto mt-5 max-w-2xl leading-relaxed text-muted-foreground">
              {t("tech.text")}
            </p>
          </div>
          <div className="reveal mt-10 flex flex-wrap justify-center gap-2">
            {TECH.map((name) => (
              <span
                key={name}
                className="rounded-full border bg-card px-3.5 py-1.5 text-sm transition-colors hover:border-primary hover:text-primary"
              >
                {name}
              </span>
            ))}
          </div>
          <p className="reveal mt-8 text-sm text-muted-foreground">{t("tech.team")}</p>
        </div>
      </section>

      {/* Final */}
      <section>
        <div className="mx-auto max-w-4xl px-6 py-28 text-center">
          <div className="reveal">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">
              {t("final.title")}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">{t("final.text")}</p>
            <Link
              href="/login"
              className="group mt-10 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-xl"
            >
              {t("final.cta")}
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-1"
                aria-hidden
              />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <HeartHandshake className="size-4 text-primary" aria-hidden />
            {t("footer")}
          </span>
          <span>2026</span>
        </div>
      </footer>
    </div>
  );
}
