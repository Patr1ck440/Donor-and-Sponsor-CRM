import { HeartHandshake } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const t = await getTranslations();
  // În modul demo afișăm contul de prezentare (din .env); ascuns cu DEMO_MODE=false.
  const demo =
    process.env.DEMO_MODE !== "false" && process.env.SEED_ADMIN_PASSWORD
      ? {
          email: process.env.SEED_ADMIN_EMAIL ?? "admin@hospice.local",
          password: process.env.SEED_ADMIN_PASSWORD,
        }
      : null;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[oklch(0.42_0.08_190)] via-[oklch(0.5_0.09_180)] to-[oklch(0.62_0.09_150)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-16 size-[28rem] rounded-full bg-[oklch(0.8_0.1_55)]/25 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <HeartHandshake className="size-5" aria-hidden />
          </span>
          <span className="font-display text-xl font-semibold">{t("common.appName")}</span>
        </div>
        <div className="relative max-w-md [animation:fade-up_0.8s_ease_both]">
          <h1 className="text-4xl font-semibold leading-tight">{t("auth.heroTitle")}</h1>
          <p className="mt-4 text-white/80">{t("auth.heroText")}</p>
        </div>
        <p className="relative text-sm text-white/60">{t("common.tagline")}</p>
      </section>
      <section className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm [animation:fade-up_0.6s_ease_both]">
          <h2 className="text-2xl font-semibold">{t("auth.title")}</h2>
          <p className="mb-8 mt-1 text-sm text-muted-foreground">{t("auth.subtitle")}</p>
          <LoginForm demo={demo} />
        </div>
      </section>
    </main>
  );
}
