import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto";

const previous = process.env.BETTER_AUTH_SECRET;

afterEach(() => {
  if (previous === undefined) delete process.env.BETTER_AUTH_SECRET;
  else process.env.BETTER_AUTH_SECRET = previous;
});

describe("criptare chei API", () => {
  it("criptează și decriptează corect, cu IV diferit la fiecare apel", () => {
    process.env.BETTER_AUTH_SECRET = "secret-de-test-pentru-criptare-123456";
    const plain = "sk-ant-api03-exemplu-cheie-secreta";
    const a = encryptSecret(plain);
    const b = encryptSecret(plain);
    expect(a).not.toBe(b);
    expect(a.startsWith("v1:")).toBe(true);
    expect(a).not.toContain(plain);
    expect(decryptSecret(a)).toBe(plain);
    expect(decryptSecret(b)).toBe(plain);
  });

  it("respinge textul criptat modificat sau cu altă cheie", () => {
    process.env.BETTER_AUTH_SECRET = "secret-de-test-pentru-criptare-123456";
    const encrypted = encryptSecret("cheie-secreta");
    const parts = encrypted.split(":");
    parts[3] = Buffer.from("altceva").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();

    process.env.BETTER_AUTH_SECRET = "alt-secret-de-test-9876543210";
    expect(() => decryptSecret(encrypted)).toThrow();
  });

  it("respinge un format necunoscut", () => {
    process.env.BETTER_AUTH_SECRET = "secret-de-test-pentru-criptare-123456";
    expect(() => decryptSecret("text-simplu")).toThrow();
  });

  it("mască cheia păstrând doar ultimele 4 caractere", () => {
    expect(maskSecret("sk-ant-api03-abcd")).toBe("••••abcd");
    expect(maskSecret("abc")).toBe("••••");
  });
});
