"use server";
import { audit } from "@/lib/audit";
import { startJob } from "@/lib/jobs";
import { requireAdmin } from "@/lib/session";

export async function demoResetEnabled() {
  return process.env.DEMO_MODE !== "false";
}

/** Șterge datele CRM / fluxuri / AI și pune la loc datele demo, în fundal. Doar admin. */
export async function resetDemoAction(): Promise<{ jobId?: string; error?: string }> {
  const admin = await requireAdmin();
  if (!(await demoResetEnabled())) return { error: "disabled" };
  await audit({ userId: admin.id, action: "demo.reset", entity: "demo" });
  const jobId = await startJob("demo.reset", admin.id, async () => {
    const { resetDemoData } = await import("@/db/demo");
    return resetDemoData();
  });
  return { jobId };
}
