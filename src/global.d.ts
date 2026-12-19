import type { Locale } from "@/i18n/config";
import type common from "../messages/ro/common.json";
import type auth from "../messages/ro/auth.json";
import type settings from "../messages/ro/settings.json";
import type crm from "../messages/ro/crm.json";
import type objectives from "../messages/ro/objectives.json";
import type ai from "../messages/ro/ai.json";
import type flows from "../messages/ro/flows.json";
import type landing from "../messages/ro/landing.json";

// Cheile de traducere sunt verificate la compilare pe baza fișierelor în română.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: {
      common: typeof common;
      auth: typeof auth;
      settings: typeof settings;
      crm: typeof crm;
      objectives: typeof objectives;
      ai: typeof ai;
      flows: typeof flows;
      landing: typeof landing;
    };
  }
}
