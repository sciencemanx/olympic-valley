import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Per-lot dependencies only. Editing another parcel does not invalidate this lot.
export function sourceHash(apn) {
  const hash = createHash("sha256");
  for (const file of [
    "scripts/lot-source.mjs",
    "scripts/lots.mjs",
    "scripts/lots/materials.mjs",
    "scripts/lots/pack.mjs",
    "package-lock.json",
    "scripts/lots/" + apn + ".mjs",
    "reviews/" + apn + ".json",
    "dossiers/" + apn + ".md",
    "dossiers/" + apn + ".json",
  ]) {
    hash.update(file).update("\0").update(readFileSync(file)).update("\0");
  }
  const owner = JSON.parse(readFileSync("surveys/owners.json", "utf8")).lot[
    apn
  ];
  return hash.update(JSON.stringify(owner)).digest("hex");
}
