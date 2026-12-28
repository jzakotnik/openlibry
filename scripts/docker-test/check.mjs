// Checks an installation that is already running, without changing data:
//   node check.mjs http://raspberrypi:3000
//   OPENLIBRY_USER=me OPENLIBRY_PASSWORD=secret node check.mjs https://...
import { assertPageWorks, closeBrowser, login, newContext } from "./browser.mjs";

const url = process.argv[2];
if (!url) {
  console.error("Usage: node check.mjs http://<host>:3000");
  process.exit(1);
}

try {
  const context = await newContext(url);
  await assertPageWorks(context, url, "/auth/login");
  console.log("ok: login page loads with styles and scripts");
  const { OPENLIBRY_USER: user, OPENLIBRY_PASSWORD: password } = process.env;
  if (user && password) {
    await login(context, url, user, password);
    console.log("ok: login works and stays on the same address");
    await assertPageWorks(context, url, "/manage");
    console.log("ok: start page loads");
  }
} catch (e) {
  console.error(`FAILED: ${e.message}`);
  process.exitCode = 1;
} finally {
  await closeBrowser();
}
