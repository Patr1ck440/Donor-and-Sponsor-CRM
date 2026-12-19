import type { Subscriber } from "@/lib/events/subscriber";
import { aiSubscribers } from "./ai/subscribers";
import { crmSubscribers } from "./crm/subscribers";
import { flowsSubscribers } from "./flows/subscribers";
import { objectivesSubscribers } from "./objectives/subscribers";

/** Toți abonații, înregistrați de worker la pornire. */
export const allSubscribers: Subscriber[] = [
  ...crmSubscribers,
  ...objectivesSubscribers,
  ...aiSubscribers,
  ...flowsSubscribers,
];
