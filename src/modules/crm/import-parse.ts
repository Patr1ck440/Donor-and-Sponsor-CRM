/** Citirea fișierelor CSV / Excel și potrivirea coloanelor. Testabil fără DB. */
import * as XLSX from "xlsx";
import { IMPORT_FIELDS, type ImportField } from "./types";
import { normalizeLabel } from "./filters";

export interface SheetData {
  headers: string[];
  rows: string[][];
}

/** Decodează textul; fișierele CSV salvate de Excel pe Windows pot fi în cp1250. */
export function decodeText(data: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8").decode(data);
  if (!utf8.includes("\uFFFD")) return utf8.replace(/^\uFEFF/, "");
  try {
    return new TextDecoder("windows-1250").decode(data);
  } catch {
    return utf8;
  }
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
      else if (ch === "\t") tabs++;
    }
  }
  if (tabs > commas && tabs > semis) return "\t";
  if (semis > commas) return ";";
  return ",";
}

/** Parser CSV simplu, cu ghilimele, câmpuri goale și linii multiple în celule. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const delim = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else if (ch === "\r") {
      // ignorăm \r din \r\n
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export function parseSpreadsheet(fileName: string, data: Uint8Array): SheetData {
  const lower = fileName.toLowerCase();
  let matrix: string[][];
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const wb = XLSX.read(Buffer.from(data), { type: "buffer" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const raw = sheet
      ? (XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: "",
          blankrows: false,
        }) as unknown[][])
      : [];
    matrix = raw
      .map((r) => r.map((v) => String(v ?? "").trim()))
      .filter((r) => r.some((c) => c !== ""));
  } else if (lower.endsWith(".csv") || lower.endsWith(".txt") || lower.endsWith(".tsv")) {
    matrix = parseCsv(decodeText(data));
  } else {
    throw new Error("unsupported_file");
  }
  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0];
  const width = headers.length;
  const rows = matrix.slice(1).map((r) => {
    const out = r.slice(0, width);
    while (out.length < width) out.push("");
    return out;
  });
  return { headers, rows };
}

const ALIASES: Record<ImportField, string[]> = {
  email: ["email", "e mail", "mail", "adresa email", "email address"],
  phone: ["telefon", "telefon mobil", "phone", "mobile", "tel", "numar telefon", "phone number"],
  firstName: ["prenume", "first name", "firstname", "given name"],
  lastName: ["nume familie", "last name", "lastname", "nume de familie", "surname"],
  city: ["oras", "localitate", "city", "town", "judet", "county"],
  category: ["categorie", "category", "categorie sustinator", "supporter category"],
  type: ["tip", "tip sustinator", "type", "supporter type", "tipul sustinatorului"],
  locale: ["limba", "locale", "language", "lang"],
  notes: ["note", "notite", "observatii", "notes", "comentarii", "comments"],
  displayName: [
    "nume",
    "nume sustinator",
    "nume complet",
    "denumire",
    "organizatie",
    "organizatia",
    "name",
    "supporter",
    "donor",
    "sponsor",
    "company",
    "firma",
    "full name",
  ],
};

export function detectMapping(headers: string[]): Record<ImportField, number | null> {
  const norm = headers.map((h) => normalizeLabel(h));
  const used = new Set<number>();
  const mapping = {} as Record<ImportField, number | null>;
  for (const field of IMPORT_FIELDS) mapping[field] = null;

  const order: ImportField[] = [
    "email",
    "phone",
    "firstName",
    "lastName",
    "city",
    "category",
    "type",
    "locale",
    "notes",
    "displayName",
  ];
  for (const field of order) {
    const aliases = ALIASES[field];
    let found = -1;
    // potrivire exactă
    for (let i = 0; i < norm.length; i++) {
      if (used.has(i)) continue;
      if (aliases.includes(norm[i])) {
        found = i;
        break;
      }
    }
    // potrivire parțială
    if (found === -1) {
      for (let i = 0; i < norm.length; i++) {
        if (used.has(i) || !norm[i]) continue;
        if (aliases.some((a) => norm[i] === a || norm[i].includes(a))) {
          found = i;
          break;
        }
      }
    }
    if (found !== -1) {
      mapping[field] = found;
      used.add(found);
    }
  }
  return mapping;
}

const TYPE_MARKERS: Array<[string, string[]]> = [
  ["company", ["compan", "sponsor", "firm", "srl", "sa ", "s.a.", "company", "corporate", "business"]],
  ["foundation", ["fundat", "foundation", "grant", "fund", "asociat"]],
  ["partner", ["partener", "partner"]],
  ["individual", ["persoan", "individual", "fizic", "person", "donator"]],
];

export function parseImportType(raw: string): "individual" | "company" | "foundation" | "partner" {
  const v = normalizeLabel(raw);
  if (v === "company" || v === "foundation" || v === "partner" || v === "individual") {
    return v as "individual" | "company" | "foundation" | "partner";
  }
  for (const [type, markers] of TYPE_MARKERS) {
    if (markers.some((m) => v.includes(m))) {
      return type as "individual" | "company" | "foundation" | "partner";
    }
  }
  return "individual";
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizePhone(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizeName(value: string): string {
  return normalizeLabel(value);
}
