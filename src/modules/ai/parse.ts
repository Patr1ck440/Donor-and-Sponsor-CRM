/** Extrage JSON dintr-un răspuns de model (acceptă și blocuri ```json ... ``` sau text în plus). */
export function parseJsonLoose<T = unknown>(text: string): T | null {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // încercăm să găsim primul array/obiect JSON din text
  }
  const firstArray = trimmed.indexOf("[");
  const firstObject = trimmed.indexOf("{");
  let start = -1;
  let close = "";
  if (firstArray !== -1 && (firstObject === -1 || firstArray < firstObject)) {
    start = firstArray;
    close = "]";
  } else if (firstObject !== -1) {
    start = firstObject;
    close = "}";
  }
  if (start === -1) return null;
  const end = trimmed.lastIndexOf(close);
  if (end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
