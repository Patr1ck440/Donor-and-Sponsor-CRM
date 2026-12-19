"use client";
import { useActionState, useRef } from "react";
import { KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction } from "./actions";

export function LoginForm({ demo }: { demo?: { email: string; password: string } | null }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState(loginAction, { error: false });
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const fillDemo = () => {
    if (!demo || !emailRef.current || !passwordRef.current) return;
    emailRef.current.value = demo.email;
    passwordRef.current.value = demo.password;
    passwordRef.current.focus();
  };
  return (
    <form action={action} className="flex flex-col gap-4">
      {demo && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <KeyRound className="size-4" aria-hidden />
            {t("demo.title")}
          </div>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">{t("email")}</dt>
            <dd className="font-mono select-all">{demo.email}</dd>
            <dt className="text-muted-foreground">{t("password")}</dt>
            <dd className="font-mono select-all">{demo.password}</dd>
          </dl>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={fillDemo}>
            {t("demo.fill")}
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input ref={emailRef} id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          ref={passwordRef}
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {state.error && <p className="text-sm text-destructive">{t("error")}</p>}
      <Button type="submit" disabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
