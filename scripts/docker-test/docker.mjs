// A throwaway installation: its own folder and compose project.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = fileURLToPath(new URL("../../", import.meta.url));
export const IMAGE = process.env.IMAGE ?? "jzakotnik/openlibry:latest";
export const PORT = Number(process.env.PORT ?? 3300);
export const HTTPS_PORT = Number(process.env.HTTPS_PORT ?? 3443);

/** An address of this machine that is not localhost, like a colleague's browser. */
export function lanAddress() {
  if (process.env.HOST) return process.env.HOST;
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    if (/^(docker|br-|veth)/.test(name)) continue;
    const found = addresses.find((a) => a.family === "IPv4" && !a.internal);
    if (found) return found.address;
  }
  throw new Error("No network address found, set HOST=<ip of this machine>");
}

export const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");

function docker(args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Without the image every scenario, and its clean-up, fails obscurely. */
export function assertImageExists() {
  for (const args of [["image", "inspect", IMAGE], ["pull", IMAGE]]) {
    try {
      docker(args);
      return;
    } catch {
      // not there locally: try to pull it
    }
  }
  console.error(
    `Image "${IMAGE}" is not on this machine and cannot be pulled.\n` +
      `Build it in this folder: docker build -t ${IMAGE} ../..`,
  );
  process.exit(1);
}

export function createInstallation(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `openlibry-${name}-`));
  const project = `oltest-${name}`;
  const compose = (...args) =>
    docker(["compose", "-p", project, "--project-directory", dir, ...args]);
  // As root inside a container, so that no sudo is needed on the host.
  const asRoot = (command) =>
    docker(["run", "--rm", "-u", "0", "--entrypoint", "sh", "-v",
      `${dir}:/w`, "-w", "/w", IMAGE, "-c", command]);

  return {
    dir,
    compose,
    asRoot,
    file: (...parts) => path.join(dir, ...parts),
    write: (file, content) => fs.writeFileSync(path.join(dir, file), content),
    /** `command` is what a guide says, e.g. "docker compose up -d". */
    run: (command) => compose(...command.replace(/^docker compose /, "").split(" ")),
    logs: () => compose("logs", "--no-color", "--tail", "60"),
    remove() {
      compose("down", "--remove-orphans");
      asRoot("rm -rf ./* ./.[!.]*");
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Takes over a compose file, with the image under test and a free port. */
export function adaptCompose(yaml) {
  return yaml
    .replace(/image: .*/, `image: ${IMAGE}`)
    .replace(/"3000:3000"/, `"${PORT}:3000"`)
    // would collide with a real installation on the same machine
    .replace(/^\s*container_name: .*\n/m, "");
}

export async function waitFor(what, check, seconds = 90) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${what}${last ? `: ${last.message}` : ""}`);
}
