import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import {
  assertAsksForLogin, assertPageWorks, login, logout, newContext,
} from "./browser.mjs";
import {
  adaptCompose, HTTPS_PORT, IMAGE, lanAddress, PORT, read, waitFor,
} from "./docker.mjs";

const USER = "docker_test_admin";
const PASSWORD = "DockerTest1234!";
const GUIDE = "doc/mkdocs/docs/installation/container.md";
const PROXY_GUIDE = "doc/mkdocs/docs/installation/nginx-ssl.md";

const address = () => `http://${lanAddress()}:${PORT}`;

// ── Helpers ─────────────────────────────────────────────────────────────────

/** .env as the guide creates it: a copy of .env_example, then edited. */
function envFile(values) {
  let env = read(".env_example");
  for (const [key, value] of Object.entries(values)) {
    const line = new RegExp(`^${key}=.*$`, "m");
    assert.match(env, line, `${key} is missing in .env_example`);
    env = env.replace(line, `${key}=${value}`);
  }
  return env;
}

function codeBlock(file, language, containing) {
  const blocks = read(file).matchAll(
    new RegExp("```" + language + "\\n([\\s\\S]*?)```", "g"),
  );
  const found = [...blocks].map((m) => m[1]).find((b) => b.includes(containing));
  assert.ok(found, `No ${language} block with "${containing}" in ${file}`);
  return found;
}

/** Folders and compose file exactly as the container guide describes. */
function prepareAsGuide(inst, env) {
  inst.write("docker-compose.yml",
    adaptCompose(codeBlock(GUIDE, "yaml", "services:")));
  inst.write(".env", envFile({ NEXTAUTH_SECRET: "docker-test-secret", ...env }));
  fs.mkdirSync(inst.file("data"));
  inst.asRoot("chown -R 1000:1000 data");
}

/** The compose file of the container guide up to version 1.13. */
const OLD_COMPOSE = `services:
  openlibry:
    image: jzakotnik/openlibry:release
    ports:
      - "3000:3000"
    volumes:
      - ./database:/app/database
      - ./images:/app/images
    env_file:
      - .env
    restart: unless-stopped
`;

async function started(context) {
  await waitFor("OpenLibry to answer",
    async () => (await context.request.get("/auth/login")).ok());
}

async function json(response) {
  assert.ok(response.ok(),
    `${response.status()} ${response.url()} ${(await response.text()).slice(0, 200)}`);
  return response.json();
}

async function createAdmin(context) {
  await json(await context.request.post("/api/login/create", {
    data: { user: USER, password: PASSWORD, email: "test@example.org", role: "admin" },
  }));
}

/** A PNG of random noise: it cannot be compressed, so its size is predictable. */
function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = randomBytes((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) rows[y * (width * 3 + 1)] = 0;
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const upload = (buffer) => ({
  multipart: { file: { name: "test.png", mimeType: "image/png", buffer } },
});

/** A reader, a book, a cover and a photo (older releases have no photos). */
async function addData(context, { image = png(300, 400), photo = true } = {}) {
  const user = await json(await context.request.post("/api/user", {
    data: { firstName: "Docker", lastName: "Testreader" },
  }));
  const book = await json(await context.request.post("/api/book", {
    data: { title: "Docker test book", author: "Test", rentalStatus: "available", renewalCount: 0 },
  }));
  await json(await context.request.post(`/api/book/cover/${book.id}`, upload(image)));
  if (photo)
    await json(await context.request.post(`/api/user/${user.id}/image`, upload(image)));
  return { userId: user.id, bookId: book.id, photo };
}

async function assertData(context, { userId, bookId, photo }) {
  const books = await json(await context.request.get("/api/book"));
  assert.ok(books.some((b) => b.id === bookId), "the book is gone");
  const users = await json(await context.request.get("/api/user"));
  assert.ok(users.some((u) => u.id === userId), "the reader is gone");
  const images = [`/api/images/${bookId}`];
  if (photo) images.push(`/api/user/${userId}/image`);
  for (const url of images) {
    const response = await context.request.get(url);
    assert.ok(response.ok(), `${url} is gone (${response.status()})`);
  }
}

// ── Scenarios ───────────────────────────────────────────────────────────────

/** Someone takes only docker-compose.yml from the repository. */
export async function composeOnly(inst, ok) {
  inst.write("docker-compose.yml", adaptCompose(read("docker-compose.yml")));
  const context = await newContext(address());
  inst.compose("up", "-d");

  // Folders Docker creates itself are not writable for the app, on Linux and on
  // macOS. Docker Desktop on Windows makes every bind mount writable.
  if (process.platform !== "win32") {
    await waitFor("the warning about folder permissions",
      () => inst.logs().includes("is not writable for user"));
    ok("unwritable folders are reported in the log");
    // what the guide tells the admin to do
    inst.asRoot("chown -R 1000:1000 data");
    inst.compose("up", "-d", "--force-recreate");
  }

  await started(context);
  await assertPageWorks(context, address(), "/auth/login");
  await assertPageWorks(context, address(), "/manage");
  ok(`pages load with styles over ${address()}`);
}

/** The container guide, step by step, then "is my data safe?". */
export async function guide(inst, ok) {
  prepareAsGuide(inst, { NEXTAUTH_URL: address(), AUTH_ENABLED: "false" });
  const context = await newContext(address());
  inst.compose("up", "-d");
  await started(context);
  await assertPageWorks(context, address(), "/auth/register");
  await createAdmin(context);
  ok("first user created");

  // "Bearbeite die .env und setze AUTH_ENABLED=true", then the guide's command
  const command = read(GUIDE).match(/Container neu starten: `([^`]+)`/)?.[1];
  assert.ok(command, "The guide no longer says how to restart");
  inst.write(".env",
    fs.readFileSync(inst.file(".env"), "utf8").replace("AUTH_ENABLED=false", "AUTH_ENABLED=true"));
  inst.run(command);
  await started(context);
  const anonymous = await context.request.get("/api/book");
  assert.ok(!anonymous.url().endsWith("/api/book") || !anonymous.ok(),
    `still open to everyone after "${command}": the new .env was not applied`);
  ok(`login is required after "${command}"`);

  await login(context, address(), USER, PASSWORD);
  await assertPageWorks(context, address(), "/manage");
  ok("login works via the network address");

  const data = await addData(context);
  assert.ok(fs.existsSync(inst.file("data", "covers", `${data.bookId}.jpg`)),
    "the cover is not in data/covers on the host");
  assert.ok(fs.existsSync(inst.file("data", "openlibry.db")),
    "the database is not in the data folder on the host");
  inst.compose("down");
  inst.compose("up", "-d");
  await started(context);
  await assertData(context, data);
  ok("data, cover and photo survive removing the container");
}

/** School-specific files in the data folder are picked up. */
export async function customFiles(inst, ok) {
  prepareAsGuide(inst, { NEXTAUTH_URL: address(), AUTH_ENABLED: "false" });
  const context = await newContext(address());
  inst.compose("up", "-d");
  await started(context);
  const template = JSON.parse(read("defaults/labels/templates/default.json"));
  inst.write("own.json", JSON.stringify({ ...template, id: "docker-own", name: "Own" }));
  inst.asRoot("cp own.json data/labels/templates/");
  const templates = await json(await context.request.get("/api/labels/templates"));
  assert.ok(templates.some((t) => t.id === "docker-own"), "own label template not found");
  assert.ok(templates.some((t) => t.id === template.id), "shipped template not found");
  ok("own label template is used next to the shipped ones");
}

/** Behind the nginx configuration of the SSL guide. */
export async function https(inst, ok) {
  const base = `https://${lanAddress()}:${HTTPS_PORT}`;
  prepareAsGuide(inst, { NEXTAUTH_URL: base, AUTH_ENABLED: "false" });
  const nginx = codeBlock(PROXY_GUIDE, "nginx", "listen 443")
    // certbot's extra files, and IPv6, which not every Docker host offers
    .replace(/^\s*(include|ssl_dhparam|listen \[::\]).*\n/gm, "")
    .replace(/\/etc\/letsencrypt\/live\/[^/]+\//g, "/certs/")
    .replace(/http:\/\/localhost:3000/g, "http://openlibry:3000");
  inst.write("nginx.conf", nginx);
  fs.mkdirSync(inst.file("certs"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
    "-subj", "/CN=openlibry.test", "-keyout", inst.file("certs", "privkey.pem"),
    "-out", inst.file("certs", "fullchain.pem")], { stdio: "ignore" });
  inst.write("docker-compose.override.yml", `services:
  nginx:
    image: nginx:alpine
    # nginx exits if the app's host name does not resolve yet
    depends_on:
      - openlibry
    restart: unless-stopped
    ports:
      - "${HTTPS_PORT}:443"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
      - ./certs:/certs:ro
`);
  const context = await newContext(base);
  inst.compose("up", "-d");
  await started(context);
  await createAdmin(context);
  inst.write(".env",
    fs.readFileSync(inst.file(".env"), "utf8").replace("AUTH_ENABLED=false", "AUTH_ENABLED=true"));
  inst.compose("up", "-d");
  await started(context);
  await login(context, base, USER, PASSWORD);
  const cookies = (await context.cookies()).map((c) => c.name);
  assert.ok(cookies.includes("__Secure-next-auth.session-token"), `no secure cookie: ${cookies}`);
  await assertPageWorks(context, base, "/manage");
  ok("login with secure cookie, no mixed content");

  const large = png(1750, 1750);
  assert.ok(large.length > 9_000_000 && large.length < 10 * 1024 * 1024);
  await addData(context, { image: large });
  ok(`${(large.length / 1e6).toFixed(1)} MB upload passes the proxy`);
}

/** From the last release to the image under test. */
export async function update(inst, ok) {
  const previous = process.env.PREVIOUS_IMAGE ?? "jzakotnik/openlibry:release";
  inst.write("docker-compose.yml", adaptCompose(OLD_COMPOSE));
  inst.write(".env", envFile({
    NEXTAUTH_SECRET: "docker-test-secret", NEXTAUTH_URL: address(), AUTH_ENABLED: "false",
  }) + "\nDATABASE_URL=file:./database/dev.db\nCOVERIMAGE_FILESTORAGE_PATH=/app/images\n");
  fs.mkdirSync(inst.file("database"));
  fs.mkdirSync(inst.file("images"));
  inst.asRoot("chown -R 1000:1000 database images");
  const composeFile = inst.file("docker-compose.yml");
  const setImage = (image) => inst.write("docker-compose.yml",
    fs.readFileSync(composeFile, "utf8").replace(/image: .*/, `image: ${image}`));
  const context = await newContext(address());
  setImage(previous);
  inst.compose("up", "-d");
  await started(context);
  const data = await addData(context, { photo: false });
  setImage(IMAGE);
  inst.compose("up", "-d");
  await started(context);
  await assertData(context, data);
  ok(`data from ${previous} is still there`);

  // without any path variable the mounted folders are recognised
  inst.write(".env", fs.readFileSync(inst.file(".env"), "utf8")
    .replace(/^(DATABASE_URL|COVERIMAGE_FILESTORAGE_PATH)=.*\n/gm, ""));
  inst.compose("up", "-d");
  await started(context);
  await assertData(context, data);
  ok("and without the old path variables");
}

/** NEXTAUTH_URL left at localhost, as in .env_example, but opened by IP. */
export async function wrongUrl(inst, ok) {
  prepareAsGuide(inst, { AUTH_ENABLED: "false" });
  const context = await newContext(address());
  inst.compose("up", "-d");
  await started(context);
  await createAdmin(context);
  inst.write(".env",
    fs.readFileSync(inst.file(".env"), "utf8").replace("AUTH_ENABLED=false", "AUTH_ENABLED=true"));
  inst.compose("up", "-d");
  await started(context);
  await assertAsksForLogin(context, address());
  await login(context, address(), USER, PASSWORD);
  await logout(context, address());
  ok("login and logout by IP work although NEXTAUTH_URL says localhost");
}
