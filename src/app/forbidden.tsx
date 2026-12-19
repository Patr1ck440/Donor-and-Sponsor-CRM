import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function Forbidden() {
  const t = await getTranslations("common");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <p className="text-muted-foreground">{t("forbidden")}</p>
      <Link href="/" className="text-sm underline">
        {t("nav.today")}
      </Link>
    </main>
  );
}
