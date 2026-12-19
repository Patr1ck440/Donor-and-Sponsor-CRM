import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * Criptare simetrică pentru secretele AI păstrate în DB (chei API).
 * Cheia de criptare este derivată din BETTER_AUTH_SECRET (sau AI_ENCRYPTION_KEY, dacă există).
 * Format: v1:<iv base64>:<auth tag base64>:<text criptat base64>
 */
function encryptionKey(): Buffer {
  const secret = process.env.AI_ENCRYPTION_KEY || process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 8) {
    throw new Error("BETTER_AUTH_SECRET lipsește sau este prea scurt pentru criptarea cheilor AI.");
  }
  return scryptSync(secret, "donorcrm.ai.secret.v1", 32);
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Format necunoscut pentru secretul criptat.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** Afișează doar ultimele 4 caractere ale unei chei, restul fiind mascat. */
export function maskSecret(plain: string): string {
  if (plain.length <= 4) return "••••";
  return `••••${plain.slice(-4)}`;
}
