import { execSync } from "child_process";
import { mkdirSync, rmSync } from "fs";
import path from "path";

// a throwaway database for the API tests
export default function setup() {
  const dir = path.resolve("node_modules/.tmp");
  mkdirSync(dir, { recursive: true });
  rmSync(path.join(dir, "vitest.db"), { force: true });
  execSync("npx prisma db push && npx prisma generate", {
    env: { ...process.env, DATABASE_URL: "file:./node_modules/.tmp/vitest.db" },
    stdio: "pipe",
  });
}
