import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as layout from "@/lib/dataLayout.mjs";
import {
  deleteTemplate,
  getTemplate,
  listTemplates,
  saveTemplate,
} from "@/lib/labels/labelConfig";

let app: string;
const inApp = (...parts: string[]) => path.join(app, ...parts);
const VARIABLES = [
  "DATABASE_URL",
  "COVERIMAGE_FILESTORAGE_PATH",
  "LABEL_CONFIG_DIR",
  "OPENLIBRY_DATA_DIR",
];

beforeEach(() => {
  app = mkdtempSync(path.join(tmpdir(), "layout-"));
  vi.spyOn(process, "cwd").mockReturnValue(app);
  for (const name of VARIABLES) vi.stubEnv(name, "");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(app, { recursive: true, force: true });
});

describe("new installation", () => {
  it("keeps everything in data/", () => {
    expect(layout.databaseUrl()).toBe("file:./data/openlibry.db");
    expect(layout.coversDir()).toBe(inApp("data", "covers"));
    expect(layout.userImagesDir()).toBe(inApp("data", "userimages"));
    expect(layout.customDir()).toBe(inApp("data", "custom"));
    expect(layout.labelsDir()).toBe(inApp("data", "labels"));
  });

  it("follows OPENLIBRY_DATA_DIR", () => {
    const elsewhere = inApp("..", "volume");
    vi.stubEnv("OPENLIBRY_DATA_DIR", elsewhere);
    expect(layout.databaseFile()).toBe(path.resolve(elsewhere, "openlibry.db"));
    expect(layout.coversDir()).toBe(path.resolve(elsewhere, "covers"));
  });

  it("creates the folders and explains the own files", () => {
    layout.ensureDataDirs();
    expect(existsSync(inApp("data", "covers"))).toBe(true);
    expect(existsSync(inApp("data", "labels", "templates"))).toBe(true);
    expect(existsSync(inApp("data", "custom", "README.txt"))).toBe(true);
    expect(existsSync(inApp("database"))).toBe(false);
  });
});

describe("installation of an older version", () => {
  beforeEach(() => {
    // what an old Docker setup mounts
    mkdirSync(inApp("database"));
    mkdirSync(inApp("images"));
    vi.stubEnv("OPENLIBRY_DATA_DIR", inApp("data"));
  });

  it("keeps its places, even before a database exists", () => {
    expect(layout.databaseUrl()).toBe("file:./database/dev.db");
    expect(layout.coversDir()).toBe(inApp("images"));
    expect(layout.userImagesDir()).toBe(inApp("images", "userimages"));
    expect(layout.customDir()).toBe(inApp("database", "custom"));
    expect(layout.labelsDir()).toBe(inApp("database", "custom", "labels"));
  });

  it("has moved once the data folder has a database", () => {
    mkdirSync(inApp("data"));
    writeFileSync(inApp("data", "openlibry.db"), "");
    expect(layout.databaseUrl()).toBe("file:./data/openlibry.db");
    expect(layout.coversDir()).toBe(inApp("data", "covers"));
  });

  it("lets the old path variables win", () => {
    vi.stubEnv("DATABASE_URL", "file:./elsewhere.db");
    vi.stubEnv("COVERIMAGE_FILESTORAGE_PATH", "./database");
    vi.stubEnv("LABEL_CONFIG_DIR", "./labels");
    expect(layout.databaseFile()).toBe(inApp("elsewhere.db"));
    expect(layout.coversDir()).toBe("./database");
    expect(layout.userImagesDir()).toBe(path.join("database", "userimages"));
    expect(layout.labelsDir()).toBe("./labels");
  });
});

describe("label templates", () => {
  const shipped = { id: "default", name: "Shipped", sheetConfigId: "a" };

  beforeEach(() => {
    mkdirSync(inApp("defaults", "labels", "templates"), { recursive: true });
    writeFileSync(
      inApp("defaults", "labels", "templates", "default.json"),
      JSON.stringify(shipped),
    );
  });

  it("an own file replaces the shipped one until it is deleted", () => {
    expect(getTemplate("default")?.name).toBe("Shipped");

    saveTemplate({ ...shipped, name: "Own" } as never);
    expect(getTemplate("default")?.name).toBe("Own");
    expect(listTemplates().map((t) => t.name)).toEqual(["Own"]);

    expect(deleteTemplate("default")).toBe(true);
    expect(getTemplate("default")?.name).toBe("Shipped");
    expect(deleteTemplate("default")).toBe(false);
  });

  it("rejects ids that leave the folder", () => {
    expect(getTemplate("../default")).toBeNull();
  });
});
