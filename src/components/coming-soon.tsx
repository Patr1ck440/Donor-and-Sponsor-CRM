import { getTranslations } from "next-intl/server";

/** Placeholder pentru paginile pe care le construiește fiecare parte. Ștergeți-l când pagina e gata. */
export async function ComingSoon({ issue }: { issue: number }) {
  const t = await getTranslations("common");
  return (
    <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
      {t("comingSoon", { issue })}
    </div>
  );
}
