/** `npm run db:seed:demo` adaugă datele demo; `npm run demo:reset` le șterge și le pune la loc. */
import "dotenv/config";
import { resetDemoData, seedDemoData } from "./demo";

const reset = process.argv.includes("--reset");
(reset ? resetDemoData() : seedDemoData())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
