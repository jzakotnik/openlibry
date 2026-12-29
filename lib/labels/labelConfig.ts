/**
 * Label Config Loader
 *
 * Reads sheet configurations and label templates from JSON files. Two layers:
 * the files shipped with the app, and the school's own files (see
 * lib/dataLayout.mjs), which win if both have the same name. Only the
 * school's folder is written to.
 */

import fs from "fs";
import path from "path";
import { defaultLabelsDir, labelsDir } from "@/lib/dataLayout.mjs";
import type { LabelTemplate, SheetConfig } from "./types";
// ─── Config Directory ──────────────────────────────────────────────

function getSheetsDir(): string {
  return path.join(labelsDir(), "sheets");
}

function getTemplatesDir(): string {
  return path.join(labelsDir(), "templates");
}

/** All JSON files of one kind, an own file replacing the shipped one. */
function readAll<T extends { name: string }>(
  kind: "sheets" | "templates",
): T[] {
  const files = new Map<string, string>();
  for (const root of [defaultLabelsDir(), labelsDir()]) {
    const dir = path.join(root, kind);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.endsWith(".json")) files.set(f, path.join(dir, f));
    }
  }
  return [...files.values()]
    .map((file) => JSON.parse(fs.readFileSync(file, "utf-8")) as T)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function readOne<T>(kind: "sheets" | "templates", id: string): T | null {
  for (const root of [labelsDir(), defaultLabelsDir()]) {
    let filePath: string;
    try {
      filePath = resolveSafePath(path.join(root, kind), id);
    } catch {
      return null;
    }
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
    }
  }
  return null;
}

/**
 * Validate an ID and resolve it to a safe path inside `dir`.
 * Throws if the ID contains path separators, traversal sequences,
 * or otherwise resolves outside the intended directory.
 */
function resolveSafePath(dir: string, id: string): string {
  // Reject anything that isn't a simple filename-safe token.
  // Adjust the allowed charset if you need to support more than
  // ASCII alnum/underscore/hyphen — but keep it explicit allow-list,
  // never a deny-list of "bad" characters.
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error(`Invalid id: "${id}"`);
  }

  const resolvedDir = path.resolve(dir);
  const resolvedPath = path.resolve(resolvedDir, `${id}.json`);

  // Belt-and-suspenders: confirm the resolved path is actually
  // inside resolvedDir, not just that the id "looked" clean.
  if (
    resolvedPath !== resolvedDir &&
    !resolvedPath.startsWith(resolvedDir + path.sep)
  ) {
    throw new Error(`Invalid id: "${id}"`);
  }

  return resolvedPath;
}

/**
 * Ensure the config directories exist, creating them if needed.
 */
export function ensureConfigDirs(): void {
  const sheetsDir = getSheetsDir();
  const templatesDir = getTemplatesDir();

  if (!fs.existsSync(sheetsDir)) {
    fs.mkdirSync(sheetsDir, { recursive: true });
  }
  if (!fs.existsSync(templatesDir)) {
    fs.mkdirSync(templatesDir, { recursive: true });
  }
}

// ─── Sheet Configs ─────────────────────────────────────────────────

export function listSheetConfigs(): SheetConfig[] {
  return readAll<SheetConfig>("sheets");
}

/**
 * Get a single sheet configuration by ID.
 * Returns null if not found or if the ID is invalid.
 */
export function getSheetConfig(id: string): SheetConfig | null {
  return readOne<SheetConfig>("sheets", id);
}

// ─── Label Templates ───────────────────────────────────────────────

export function listTemplates(): LabelTemplate[] {
  return readAll<LabelTemplate>("templates");
}

/**
 * Get a single label template by ID.
 * Returns null if not found or if the ID is invalid.
 */
export function getTemplate(id: string): LabelTemplate | null {
  return readOne<LabelTemplate>("templates", id);
}

/**
 * Save a label template. Creates or overwrites the file.
 * The template ID is used as the filename.
 * Throws if the ID is invalid.
 */
export function saveTemplate(template: LabelTemplate): void {
  ensureConfigDirs();
  const filePath = resolveSafePath(getTemplatesDir(), template.id);
  fs.writeFileSync(filePath, JSON.stringify(template, null, 2), "utf-8");
}

/**
 * Delete an own label template by ID (shipped ones stay).
 * Returns true if deleted, false if not found or the ID is invalid.
 */
export function deleteTemplate(id: string): boolean {
  let filePath: string;
  try {
    filePath = resolveSafePath(getTemplatesDir(), id);
  } catch {
    return false;
  }
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}
