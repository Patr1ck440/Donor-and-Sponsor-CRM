import { asc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/db";
import { user, userPermission } from "@/db/schema";
import { requireAdmin } from "@/lib/session";
import { createUserAction } from "./actions";
import { UserRow } from "./user-row";

/** Setări → Utilizatori și permisiuni. Doar administratorul. Proprietar: partea 1. */
export default async function UsersPage() {
  const me = await requireAdmin();
  const t = await getTranslations("settings.users");

  const [users, perms] = await Promise.all([
    db.select().from(user).orderBy(asc(user.createdAt)),
    db.select().from(userPermission),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("add")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createUserAction} className="grid items-end gap-3 sm:grid-cols-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="name">{t("name")}</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input id="email" name="email" type="email" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input id="password" name="password" type="password" minLength={8} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="role">{t("role")}</Label>
              <select
                id="role"
                name="role"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="user">{t("user")}</option>
                <option value="admin">{t("admin")}</option>
              </select>
            </div>
            <Button type="submit">{t("add")}</Button>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3">
        {users.map((u) => (
          <UserRow
            key={u.id}
            isMe={u.id === me.id}
            u={{
              id: u.id,
              name: u.name,
              email: u.email,
              role: u.role === "admin" ? "admin" : "user",
              active: u.active,
              permissions: perms.filter((p) => p.userId === u.id).map((p) => p.permission),
            }}
          />
        ))}
      </div>
    </>
  );
}
