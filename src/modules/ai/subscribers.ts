import { subscriber, type Subscriber } from "@/lib/events/subscriber";
import { summarizeNoteActivity } from "./activity-summary";
import { proposeTagsForSupporters } from "./tagging";

/**
 * Joburile AI din fundal (partea 3), declanșate de evenimente cât timp aplicația rulează:
 * - import.completed → auto-tagging (propune etichete: industrie, oraș, interes; utilizatorul confirmă)
 * - activity.logged de tip notă lungă → rezumat + next step, salvate ca activitate nouă
 */
export const aiSubscribers: Subscriber[] = [
  subscriber({
    queue: "ai.auto-tagging-on-import",
    event: "import.completed",
    handle: async (payload) => {
      const ids = Array.isArray(payload.supporterIds) ? payload.supporterIds : [];
      await proposeTagsForSupporters(ids, payload.importId);
    },
  }),
  subscriber({
    queue: "ai.summarize-long-note",
    event: "activity.logged",
    handle: async (payload) => {
      if (payload.type !== "note") return;
      await summarizeNoteActivity(payload.activityId);
    },
  }),
];
