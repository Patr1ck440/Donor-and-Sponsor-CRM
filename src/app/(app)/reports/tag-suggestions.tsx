"use client";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { acceptTagAction, dismissTagAction } from "./actions";

export interface TagSuggestionView {
  id: string;
  supporterName: string;
  kind: string;
  value: string;
}

export function TagSuggestions({ items }: { items: TagSuggestionView[] }) {
  const t = useTranslations("ai.tags");
  const [pending, startTransition] = useTransition();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{item.supporterName}</span>
                  <Badge>{t(`kinds.${item.kind as "industry"}`)}</Badge>
                  <span>{item.value}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => startTransition(() => acceptTagAction(item.id))}
                  >
                    {t("accept")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => startTransition(() => dismissTagAction(item.id))}
                  >
                    {t("dismiss")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
