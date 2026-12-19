import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NAMESPACES } from "./config";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
const load = (locale: string, ns: string) =>
  JSON.parse(readFileSync(path.join(__dirname, "../../messages", locale, `${ns}.json`), "utf8"));

describe("traduceri", () => {
  for (const ns of NAMESPACES) {
    it(`${ns}: ro și en au aceleași chei`, () => {
      expect(keys(load("en", ns)).sort()).toEqual(keys(load("ro", ns)).sort());
    });
  }
});
