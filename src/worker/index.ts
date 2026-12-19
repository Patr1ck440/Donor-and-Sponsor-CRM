/**
 * Worker-ul de fundal: rulează abonații la evenimente și joburile programate.
 * Pornire în dezvoltare: `npm run worker`. În Docker: serviciul `worker`.
 */
import "dotenv/config";
import { getBoss } from "@/lib/queue";
import { syncBnrRates } from "@/lib/exchange-rates";
import { runDailyReminderRules } from "@/modules/crm/reminders";
import { registerAiJobs } from "@/modules/ai/jobs";
import { allSubscribers } from "@/modules/subscribers";
import {
  processFlowRun,
  startFlow,
  sendQueuedMessage,
} from "@/modules/flows/engine";

async function main() {
  const boss = await getBoss();

  const queues = new Set<string>();
  for (const s of allSubscribers) {
    if (queues.has(s.queue)) throw new Error(`Coadă duplicată: ${s.queue}`);
    queues.add(s.queue);
    await boss.createQueue(s.queue, { retryLimit: 5, retryBackoff: true });
    await boss.subscribe(s.event, s.queue);
    await boss.work(s.queue, async (jobs) => {
      for (const job of jobs) await s.handle(job.data as never);
    });
    console.log(`[worker] ${s.event} → ${s.queue}`);
  }

  await boss.createQueue("flows.process-run");
  await boss.work("flows.process-run", async (jobs) => {
    for (const job of jobs) await processFlowRun((job.data as { runId: string }).runId);
  });

  await boss.createQueue("flows.send-message");
  await boss.work("flows.send-message", async (jobs) => {
    for (const job of jobs) await sendQueuedMessage((job.data as { messageId: string }).messageId);
  });

  await boss.createQueue("flows.impact-30-days");
  await boss.work("flows.impact-30-days", async (jobs) => {
    for (const job of jobs) {
      const data = job.data as {
        supporterId: string;
        donationId: string;
      };
      await startFlow(
        { kind: "impact", supporterId: data.supporterId, donationId: data.donationId },
        "manual",
      );
    }
  });

  await boss.createQueue("flows.reactivation-180-days");
  await boss.work("flows.reactivation-180-days", async (jobs) => {
    for (const job of jobs) {
      const data = job.data as {
        supporterId: string;
        donationId: string;
      };
      await startFlow(
        { kind: "reactivation", supporterId: data.supporterId, donationId: data.donationId },
        "supporter.inactive",
      );
    }
  });

  // Curs BNR: zilnic în zilele lucrătoare, după publicare (~13:00).
  await boss.createQueue("system.bnr-sync");
  await boss.schedule("system.bnr-sync", "30 13 * * 1-5", null, { tz: "Europe/Bucharest" });
  await boss.work("system.bnr-sync", async () => {
    const r = await syncBnrRates();
    console.log(`[worker] curs BNR ${r.day}: ${r.count} valute`);
  });

  // CRM: regula „fără contact de 90 de zile”, zilnic la 08:00 (ora României).
  await boss.createQueue("system.crm-reminders");
  await boss.schedule("system.crm-reminders", "0 8 * * *", null, { tz: "Europe/Bucharest" });
  await boss.work("system.crm-reminders", async () => {
    const n = await runDailyReminderRules();
    console.log(`[worker] remindere CRM automate create: ${n}`);
  });
  // Joburi AI în fundal (partea 3): risc de pierdere + next best action, zilnic.
  await registerAiJobs(boss);

  console.log("[worker] pornit");
  const stop = async () => {
    await boss.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
