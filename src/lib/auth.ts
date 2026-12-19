import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import { account, session, user, verification } from "@/db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    // Fără înregistrare publică: conturile le creează administratorul din Setări.
    disableSignUp: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "user", input: false },
      locale: { type: "string", defaultValue: "ro", input: false },
      active: { type: "boolean", defaultValue: true, input: false },
    },
  },
  plugins: [nextCookies()], // trebuie să fie ultimul
});

export type AuthSession = typeof auth.$Infer.Session;
