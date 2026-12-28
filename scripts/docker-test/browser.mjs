// What a browser sees. Used by run.mjs and check.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright";

let browser;

export async function newContext(baseURL) {
  // --no-proxy-server: always talk to the server directly.
  browser ??= await chromium.launch({ args: ["--no-proxy-server"] });
  return browser.newContext({ baseURL, ignoreHTTPSErrors: true });
}

export async function closeBrowser() {
  await browser?.close();
}

/** Records everything that goes wrong while a page is in use. */
export function watch(page, baseURL) {
  const problems = [];
  const origin = new URL(baseURL).origin;
  page.on("requestfailed", (r) => {
    const reason = r.failure()?.errorText;
    // Aborted requests are normal when the page navigates away.
    if (reason !== "net::ERR_ABORTED") problems.push(`${r.url()} ${reason}`);
  });
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.origin !== origin)
      problems.push(`request leaves ${origin}: ${r.url()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  return problems;
}

/** Fails unless the page loads completely, with styles, from one address. */
export async function assertPageWorks(context, baseURL, path) {
  const page = await context.newPage();
  const problems = watch(page, baseURL);
  await page.goto(path, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const cssRules = await page.evaluate(() =>
    [...document.styleSheets].reduce((n, s) => n + s.cssRules.length, 0),
  );
  await page.close();
  assert.deepEqual(problems, [], `${path} has failing requests`);
  assert.ok(cssRules > 0, `${path} has no styles`);
}

/** Logs in through the login page and stays on the same address. */
export async function login(context, baseURL, user, password) {
  const page = await context.newPage();
  const problems = watch(page, baseURL);
  await page.goto("/auth/login");
  await page.waitForLoadState("networkidle");
  await page.fill("#user", user);
  await page.fill("#password", password);
  await page.press("#password", "Enter");
  await page
    .locator("[data-cy=indexpage]")
    .waitFor({ timeout: 20_000 })
    .catch(() => {
      throw new Error(
        `Login did not reach the start page (now at ${page.url()})\n` +
          problems.join("\n"),
      );
    });
  assert.equal(new URL(page.url()).origin, new URL(baseURL).origin);
  await page.close();
}

/** A visitor who is not logged in must end up on a login form, same address. */
export async function assertAsksForLogin(context, baseURL) {
  const page = await context.newPage();
  await page.goto("/manage");
  await page.locator("#password").waitFor({ timeout: 20_000 });
  assert.equal(new URL(page.url()).origin, new URL(baseURL).origin);
  await page.close();
}

/** Logs out with the button and stays on the same address. */
export async function logout(context, baseURL) {
  const page = await context.newPage();
  const problems = watch(page, baseURL);
  await page.goto("/manage");
  await page.click("[data-cy=topbar_logout_button]");
  await page.locator("#password").waitFor({ timeout: 20_000 }).catch(() => {
    throw new Error(`Logout left the site (now at ${page.url()})\n${problems.join("\n")}`);
  });
  assert.equal(new URL(page.url()).origin, new URL(baseURL).origin);
  await page.close();
}
