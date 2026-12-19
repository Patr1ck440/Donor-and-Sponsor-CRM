import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/session";
import { ChangePasswordForm } from "./change-password-form";

/** Contul meu: datele contului și schimbarea propriei parole. Accesibil oricărui utilizator logat. */
export default async function AccountPage() {
  const me = await requireUser();
  const t = await getTranslations("settings");

  return (
    <>
      <PageHeader title={t("account.title")} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("account.profile")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">{t("account.name")}</dt>
            <dd>{me.name}</dd>
            <dt className="text-muted-foreground">{t("account.email")}</dt>
            <dd>{me.email}</dd>
            <dt className="text-muted-foreground">{t("account.role")}</dt>
            <dd>{me.role === "admin" ? t("account.roleAdmin") : t("account.roleUser")}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("account.changePassword")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </>
  );
}
