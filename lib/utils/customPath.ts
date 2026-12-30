import { existsSync } from "fs";
import { join } from "path";
import { customDir } from "@/lib/dataLayout.mjs";

// =============================================================================
// Custom file path resolution
// =============================================================================
// School-specific files (reminder template, user-card background, pictures,
// Antolin data) are placed in the custom folder, see lib/dataLayout.mjs.
//
// Resolution order:
//   1. <custom folder>/<filename>   – the school's own file
//   2. public/<filename>            – default shipped with the image / repo
// =============================================================================

const PUBLIC_DIR = join(process.cwd(), "public");

/**
 * Resolve a file path by checking the custom directory first,
 * then falling back to the public directory.
 *
 * @param filename - Relative filename (e.g. "school_logo.png" or "antolin/antolingesamt.csv")
 * @returns Absolute path to the file (custom override if it exists, otherwise public default)
 */
export function resolveCustomPath(filename: string): string {
  const customPath = join(customDir(), filename);
  if (existsSync(customPath)) {
    return customPath;
  }
  return join(PUBLIC_DIR, filename);
}

/**
 * Check whether a custom override exists for a given filename.
 *
 * @param filename - Relative filename
 * @returns true if the file exists in database/custom/
 */
export function hasCustomOverride(filename: string): boolean {
  return existsSync(join(customDir(), filename));
}

/**
 * Get both possible paths for a file (for health checks / diagnostics).
 *
 * @param filename - Relative filename
 * @returns Object with customPath, publicPath, and which one is active
 */
export function getCustomPathInfo(filename: string): {
  customPath: string;
  publicPath: string;
  activeSource: "custom" | "public" | "missing";
} {
  const customPath = join(customDir(), filename);
  const publicPath = join(PUBLIC_DIR, filename);

  if (existsSync(customPath)) {
    return { customPath, publicPath, activeSource: "custom" };
  }
  if (existsSync(publicPath)) {
    return { customPath, publicPath, activeSource: "public" };
  }
  return { customPath, publicPath, activeSource: "missing" };
}
