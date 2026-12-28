// Installs OpenLibry with Docker the way users do and tests it over the network.
//   npm test                 all scenarios
//   npm test -- guide https  only these
//   IMAGE=jzakotnik/openlibry:latest npm test   another image than this checkout
import assert from "node:assert/strict";
import { closeBrowser } from "./browser.mjs";
import { createInstallation, IMAGE, prepareImage } from "./docker.mjs";
import * as scenarios from "./scenarios.mjs";

const wanted = process.argv.slice(2);
const all = {
  "compose-only": scenarios.composeOnly,
  guide: scenarios.guide,
  "custom-files": scenarios.customFiles,
  https: scenarios.https,
  update: scenarios.update,
  "wrong-url": scenarios.wrongUrl,
};
const unknown = wanted.filter((name) => !all[name]);
assert.deepEqual(unknown, [], `Unknown scenario. Known: ${Object.keys(all)}`);

prepareImage();
console.log(`Image under test: ${IMAGE}`);
const failed = [];
for (const [name, scenario] of Object.entries(all)) {
  if (wanted.length && !wanted.includes(name)) continue;
  console.log(`\n=== ${name}`);
  const installation = createInstallation(name);
  try {
    await scenario(installation, (step) => console.log(`  ok: ${step}`));
  } catch (e) {
    failed.push(name);
    console.error(`  FAILED: ${e.message}`);
    try {
      console.error(installation.logs());
    } catch {
      // no container to take logs from
    }
  } finally {
    installation.remove();
  }
}
await closeBrowser();
console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : "\nAll passed");
process.exitCode = failed.length ? 1 : 0;
