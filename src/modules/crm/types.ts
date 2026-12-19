/** Tipuri comune pentru partea 2 (CRM). Fără "use server" aici — pot fi importate și în client. */

export interface ActionState {
  /** cheie de traducere din `crm.errors.*` */
  error?: string;
  ok?: boolean;
}

/** Câmpurile pe care le putem potrivi din foaia de calcul a hospice-ului. */
export const IMPORT_FIELDS = [
  "displayName",
  "firstName",
  "lastName",
  "type",
  "category",
  "email",
  "phone",
  "city",
  "notes",
  "locale",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export interface ImportPreview {
  fileName: string;
  headers: string[];
  rows: string[][];
  /** câmp CRM → indexul coloanei din fișier (sau null) */
  mapping: Record<ImportField, number | null>;
  /** duplicate detectate deja la previzualizare (cu maparea automată) */
  previewDuplicates: ImportDuplicate[];
}

export interface ImportDuplicate {
  row: number;
  name: string;
  /** "email" | "phone" | "name" */
  reason: string;
  existingId?: string;
}

export interface ImportRowError {
  row: number;
  /** "missing_name" | "invalid_type" etc. */
  reason: string;
}

export interface ImportReport {
  batchId: string;
  totalRows: number;
  imported: number;
  duplicates: number;
  skipped: number;
  duplicateDetails: ImportDuplicate[];
  errorDetails: ImportRowError[];
  supporterIds: string[];
}

export interface ImportConfirmState extends ActionState {
  report?: ImportReport;
}

export interface ImportPreviewState extends ActionState {
  preview?: ImportPreview;
}

export type ReminderRule = "thank_you_48h" | "no_contact_90d";
