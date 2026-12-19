"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { setSetting } from "@/lib/settings";
import { requirePermission } from "@/lib/session";

export async function saveIntegrationsAction(form: FormData) {
  const user = await requirePermission("settings.manage");
  const input = z.object({
    testMode: z.enum(["true", "false"]),
    requireApproval: z.enum(["true", "false"]),
    useAi: z.enum(["true", "false"]),
    quietStart: z.coerce.number().int().min(0).max(23),
    quietEnd: z.coerce.number().int().min(0).max(23),
    whatsappToken: z.string().optional(),
    whatsappPhoneNumberId: z.string().optional(),
    whatsappVerifyToken: z.string().optional(),
    gmailFrom: z.string().email().optional(),
  }).parse(Object.fromEntries(form));

  await setSetting("flows.test_mode", input.testMode === "true", user.id);
  await setSetting("flows.require_approval", input.requireApproval === "true", user.id);
  await setSetting("flows.use_ai", input.useAi === "true", user.id);
  await setSetting("flows.quiet_hours", { start: input.quietStart, end: input.quietEnd }, user.id);
  await setSetting(
    "integrations.whatsapp",
    {
      token: input.whatsappToken || undefined,
      phoneNumberId: input.whatsappPhoneNumberId || undefined,
      verifyToken: input.whatsappVerifyToken || undefined,
    },
    user.id,
  );
  await setSetting("integrations.gmail", { from: input.gmailFrom || undefined }, user.id);
  await audit({
    userId: user.id,
    action: "integrations.update",
    entity: "settings",
    changes: {
      testMode: input.testMode,
      requireApproval: input.requireApproval,
      useAi: input.useAi,
      quietStart: input.quietStart,
      quietEnd: input.quietEnd,
    },
  });
  revalidatePath("/settings/integrations");
}
