import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSetting } from "@/lib/settings";
import { requirePermission } from "@/lib/session";
import { saveIntegrationsAction } from "./actions";

/** Gmail și WhatsApp. Proprietar: partea 4 (issue #4). */
export default async function Page() {
  await requirePermission("settings.manage");
  const t = await getTranslations("settings");
  const testMode = await getSetting("flows.test_mode", true);
  const requireApproval = await getSetting("flows.require_approval", true);
  const useAi = await getSetting("flows.use_ai", false);
  const quietHours = await getSetting("flows.quiet_hours", { start: 21, end: 8 });
  const gmail = await getSetting<{ from?: string }>("integrations.gmail", {});
  const whatsapp = await getSetting<{
    token?: string;
    phoneNumberId?: string;
    verifyToken?: string;
  }>("integrations.whatsapp", {});
  return (
    <>
      <PageHeader title={t("sections.integrations")} />
      <form action={saveIntegrationsAction} className="grid gap-6">
        <Card>
          <CardHeader><CardTitle>Mod comunicare</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="testMode">Mod test</Label>
              <select id="testMode" name="testMode" defaultValue={testMode ? "true" : "false"} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="true">Activ — toate mesajele merg în Mailpit</option>
                <option value="false">Producție — trimitere reală</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="requireApproval">Coadă de aprobare</Label>
              <select id="requireApproval" name="requireApproval" defaultValue={requireApproval ? "true" : "false"} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="true">Mesajele așteaptă aprobare</option>
                <option value="false">Trimitere automată</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="useAi">Personalizare AI</Label>
              <select id="useAi" name="useAi" defaultValue={useAi ? "true" : "false"} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="false">Șablonuri variabile</option>
                <option value="true">Personalizare AI</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-2"><Label htmlFor="quietStart">Ore liniște — de la</Label><Input id="quietStart" name="quietStart" type="number" min="0" max="23" defaultValue={quietHours.start} /></div>
              <div className="grid gap-2"><Label htmlFor="quietEnd">Ore liniște — până la</Label><Input id="quietEnd" name="quietEnd" type="number" min="0" max="23" defaultValue={quietHours.end} /></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Gmail</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="gmailFrom">Adresa expeditoare Gmail</Label>
              <Input id="gmailFrom" name="gmailFrom" type="email" defaultValue={gmail.from ?? ""} placeholder="office@hospice.ro" />
            </div>
            {/* link spre o rută API (redirect OAuth), nu o pagină */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/auth/gmail/start" className="inline-flex h-9 w-fit items-center rounded-md border border-input px-4 text-sm hover:bg-accent">
              Conectează contul Gmail prin OAuth
            </a>
            <p className="text-sm text-muted-foreground">Conectarea OAuth Gmail folosește GOOGLE_CLIENT_ID și GOOGLE_CLIENT_SECRET din .env.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>WhatsApp Business Cloud API</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2"><Label htmlFor="whatsappToken">Token Meta</Label><Input id="whatsappToken" name="whatsappToken" type="password" defaultValue={whatsapp.token ?? ""} /></div>
            <div className="grid gap-2"><Label htmlFor="whatsappPhoneNumberId">Phone Number ID</Label><Input id="whatsappPhoneNumberId" name="whatsappPhoneNumberId" defaultValue={whatsapp.phoneNumberId ?? ""} /></div>
            <div className="grid gap-2"><Label htmlFor="whatsappVerifyToken">Verify Token</Label><Input id="whatsappVerifyToken" name="whatsappVerifyToken" defaultValue={whatsapp.verifyToken ?? ""} /></div>
          </CardContent>
        </Card>
        <Button type="submit" className="w-fit">Salvează integrările</Button>
      </form>
    </>
  );
}
