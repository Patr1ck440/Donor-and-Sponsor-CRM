"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { category, importBatch, supporter } from "@/db/schema";
import { audit } from "@/lib/audit";
import { emit } from "@/lib/events";
import { requirePermission } from "@/lib/session";
import { normalizeLabel } from "./filters";
import { detectMapping, parseImportType, parseSpreadsheet } from "./import-parse";
import {
  IMPORT_FIELDS,
  type ImportConfirmState,
  type ImportDuplicate,
  type ImportField,
  type ImportPreviewState,
  type ImportRowError,
} from "./types";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function previewImportAction(
  _prev: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  await requirePermission("data.import");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "no_file" };
  if (file.size > MAX_IMPORT_BYTES) return { error: "file_too_large" };

  let sheet;
  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    sheet = parseSpreadsheet(file.name, buffer);
  } catch {
    return { error: "unsupported_file" };
  }
  if (sheet.headers.length === 0 || sheet.rows.length === 0) return { error: "import_empty" };
  if (sheet.rows.length > MAX_IMPORT_ROWS) return { error: "too_many_rows" };

  const mapping = detectMapping(sheet.headers);
  const existing = await db
    .select({
      id: supporter.id,
      email: supporter.email,
      phone: supporter.phone,
      displayName: supporter.displayName,
    })
    .from(supporter);

  const emailToId = new Map<string, string>();
  const phoneToId = new Map<string, string>();
  const nameToId = new Map<string, string>();
  for (const s of existing) {
    const em = (s.email ?? "").toLowerCase().trim();
    if (em) emailToId.set(em, s.id);
    const digits = (s.phone ?? "").replace(/\D/g, "");
    if (digits.length >= 5) phoneToId.set(digits, s.id);
    const nm = normalizeLabel(s.displayName);
    if (nm) nameToId.set(nm, s.id);
  }
  const batchEmails = new Set<string>();
  const batchPhones = new Set<string>();
  const batchNames = new Set<string>();
  const previewDuplicates: ImportDuplicate[] = [];
  const cell = (row: string[], field: ImportField): string => {
    const idx = mapping[field];
    if (idx === null) return "";
    return (row[idx] ?? "").trim();
  };

  for (let i = 0; i < sheet.rows.length; i++) {
    const row = sheet.rows[i];
    const combinedName = [cell(row, "firstName"), cell(row, "lastName")].filter(Boolean).join(" ").trim();
    const displayName = cell(row, "displayName") || combinedName;
    const rawEmail = cell(row, "email").toLowerCase();
    const email = EMAIL_RE.test(rawEmail) ? rawEmail : null;
    const phoneDigits = cell(row, "phone").replace(/\D/g, "");
    const nameKey = normalizeLabel(displayName);

    let dupReason: string | null = null;
    let existingId: string | undefined;
    if (email && (emailToId.has(email) || batchEmails.has(email))) {
      dupReason = "email";
      existingId = emailToId.get(email);
    } else if (
      phoneDigits.length >= 5 &&
      (phoneToId.has(phoneDigits) || batchPhones.has(phoneDigits))
    ) {
      dupReason = "phone";
      existingId = phoneToId.get(phoneDigits);
    } else if (nameKey.length >= 2 && (nameToId.has(nameKey) || batchNames.has(nameKey))) {
      dupReason = "name";
      existingId = nameToId.get(nameKey);
    }
    if (dupReason) {
      previewDuplicates.push({
        row: i + 1,
        name: displayName || email || cell(row, "phone") || `#${i + 1}`,
        reason: dupReason,
        existingId,
      });
      continue;
    }
    if (email) batchEmails.add(email);
    if (phoneDigits.length >= 5) batchPhones.add(phoneDigits);
    if (nameKey) batchNames.add(nameKey);
  }

  return {
    preview: {
      fileName: file.name,
      headers: sheet.headers,
      rows: sheet.rows,
      mapping,
      previewDuplicates,
    },
  };
}

function parseRowsJson(raw: string): string[][] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    if (!parsed.every((r) => Array.isArray(r) && r.every((c) => typeof c === "string"))) return null;
    return parsed as string[][];
  } catch {
    return null;
  }
}

function parseHeadersJson(raw: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((h) => typeof h === "string")) return null;
    return parsed as string[];
  } catch {
    return null;
  }
}

export async function confirmImportAction(
  _prev: ImportConfirmState,
  formData: FormData,
): Promise<ImportConfirmState> {
  const me = await requirePermission("data.import");

  const rows = parseRowsJson(text(formData, "rowsJson"));
  const headers = parseHeadersJson(text(formData, "headersJson"));
  if (!rows || !headers) return { error: "invalid_data" };
  if (rows.length === 0) return { error: "import_empty" };
  if (rows.length > MAX_IMPORT_ROWS) return { error: "too_many_rows" };

  const mapping = {} as Record<ImportField, number | null>;
  for (const field of IMPORT_FIELDS) {
    const raw = text(formData, `map_${field}`);
    if (raw === "") {
      mapping[field] = null;
      continue;
    }
    const idx = Number.parseInt(raw, 10);
    mapping[field] = Number.isFinite(idx) && idx >= 0 && idx < headers.length ? idx : null;
  }
  if (
    mapping.displayName === null &&
    mapping.email === null &&
    (mapping.firstName === null || mapping.lastName === null)
  ) {
    return { error: "mapping_required" };
  }

  const cell = (row: string[], field: ImportField): string => {
    const idx = mapping[field];
    if (idx === null) return "";
    return (row[idx] ?? "").trim();
  };

  const [categories, existing] = await Promise.all([
    db
      .select({ id: category.id, key: category.key, nameRo: category.nameRo, nameEn: category.nameEn })
      .from(category),
    db
      .select({
        id: supporter.id,
        email: supporter.email,
        phone: supporter.phone,
        displayName: supporter.displayName,
      })
      .from(supporter),
  ]);

  const categoryByLabel = new Map<string, string>();
  for (const c of categories) {
    categoryByLabel.set(normalizeLabel(c.key), c.id);
    categoryByLabel.set(normalizeLabel(c.nameRo), c.id);
    categoryByLabel.set(normalizeLabel(c.nameEn), c.id);
  }

  const emailToId = new Map<string, string>();
  const phoneToId = new Map<string, string>();
  const nameToId = new Map<string, string>();
  for (const s of existing) {
    const em = (s.email ?? "").toLowerCase().trim();
    if (em) emailToId.set(em, s.id);
    const digits = (s.phone ?? "").replace(/\D/g, "");
    if (digits.length >= 5) phoneToId.set(digits, s.id);
    const nm = normalizeLabel(s.displayName);
    if (nm) nameToId.set(nm, s.id);
  }
  const batchEmails = new Set<string>();
  const batchPhones = new Set<string>();
  const batchNames = new Set<string>();

  const duplicateDetails: ImportDuplicate[] = [];
  const errorDetails: ImportRowError[] = [];
  const toInsert: Array<typeof supporter.$inferInsert> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 1; // rândul de date (fără header)
    const firstName = cell(row, "firstName");
    const lastName = cell(row, "lastName");
    const combinedName = [firstName, lastName].filter(Boolean).join(" ").trim();
    const displayName = cell(row, "displayName") || combinedName;
    if (!displayName) {
      errorDetails.push({ row: rowNumber, reason: "missing_name" });
      continue;
    }

    const rawEmail = cell(row, "email").toLowerCase();
    const email = EMAIL_RE.test(rawEmail) ? rawEmail : null;
    const rawPhone = cell(row, "phone") || null;
    const phoneDigits = (rawPhone ?? "").replace(/\D/g, "");
    const city = cell(row, "city") || null;
    const notes = cell(row, "notes") || null;
    const type = parseImportType(cell(row, "type"));
    const categoryLabel = cell(row, "category");
    const categoryId = categoryLabel ? (categoryByLabel.get(normalizeLabel(categoryLabel)) ?? null) : null;
    const locale = normalizeLabel(cell(row, "locale")).startsWith("en") ? "en" : "ro";

    const nameKey = normalizeLabel(displayName);
    let dupReason: string | null = null;
    let existingId: string | undefined;
    if (email && (emailToId.has(email) || batchEmails.has(email))) {
      dupReason = "email";
      existingId = emailToId.get(email);
    } else if (
      phoneDigits.length >= 5 &&
      (phoneToId.has(phoneDigits) || batchPhones.has(phoneDigits))
    ) {
      dupReason = "phone";
      existingId = phoneToId.get(phoneDigits);
    } else if (nameKey.length >= 2 && (nameToId.has(nameKey) || batchNames.has(nameKey))) {
      dupReason = "name";
      existingId = nameToId.get(nameKey);
    }
    if (dupReason) {
      duplicateDetails.push({ row: rowNumber, name: displayName, reason: dupReason, existingId });
      continue;
    }

    toInsert.push({
      type,
      categoryId,
      displayName: displayName.slice(0, 300),
      firstName: firstName ? firstName.slice(0, 200) : null,
      lastName: lastName ? lastName.slice(0, 200) : null,
      email,
      phone: rawPhone ? rawPhone.slice(0, 80) : null,
      city: city ? city.slice(0, 120) : null,
      notes: notes ? notes.slice(0, 4000) : null,
      locale,
      ownerId: me.id,
    });

    // duplicate în interiorul aceluiași fișier
    if (email) batchEmails.add(email);
    if (phoneDigits.length >= 5) batchPhones.add(phoneDigits);
    if (nameKey) batchNames.add(nameKey);
  }

  const inserted = toInsert.length
    ? await db.insert(supporter).values(toInsert).returning({ id: supporter.id })
    : [];
  const supporterIds = inserted.map((r) => r.id);

  const totalRows = rows.length;
  const duplicates = duplicateDetails.length;
  const skipped = duplicates + errorDetails.length;
  const fileName = text(formData, "fileName").slice(0, 255) || null;

  const [batch] = await db
    .insert(importBatch)
    .values({
      fileName,
      createdBy: me.id,
      totalRows,
      imported: supporterIds.length,
      duplicates,
      skipped,
      errors: [
        ...duplicateDetails.map((d) => ({ row: d.row, reason: `duplicate_${d.reason}` })),
        ...errorDetails,
      ],
    })
    .returning({ id: importBatch.id });

  await audit({
    userId: me.id,
    action: "import.create",
    entity: "import_batch",
    entityId: batch.id,
    changes: {
      fileName,
      totalRows,
      imported: supporterIds.length,
      duplicates,
      skipped,
    },
  });
  await emit(
    "import.completed",
    { importId: batch.id, supporterIds },
    me.id,
  );
  revalidatePath("/supporters");
  revalidatePath("/");
  revalidatePath("/supporters/import");

  return {
    ok: true,
    report: {
      batchId: batch.id,
      totalRows,
      imported: supporterIds.length,
      duplicates,
      skipped,
      duplicateDetails,
      errorDetails,
      supporterIds,
    },
  };
}
