import { existsSync } from "node:fs";
import { NextResponse } from "next/server";
import { chromium } from "playwright-core";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { buildReportHtml, getBoardReport, reportTitle, type BoardReportData } from "@/modules/ai/reports";

export const runtime = "nodejs";

function findBrowserExecutable(): string | undefined {
  const fromEnv = process.env.CHROME_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/usr/bin/microsoft-edge",
          ];
  return candidates.find((p) => existsSync(p));
}

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!can(user, "reports.view")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const report = await getBoardReport(id);
  if (!report) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const html = buildReportHtml(report);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "10mm", bottom: "10mm", left: "8mm", right: "8mm" },
    });
    const data = report.data as BoardReportData;
    const locale = report.locale === "en" ? "en" : "ro";
    const title = reportTitle(data.kind, report.year, report.period, locale);
    const filename = `${title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`;
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[reports] PDF export failed:", err);
    return NextResponse.json(
      {
        error: "pdf_failed",
        message: err instanceof Error ? err.message : "PDF export failed",
      },
      { status: 500 },
    );
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
