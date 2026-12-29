// The only place that knows where changeable data lives.
//
// Plain JavaScript without imports of the app, because prisma.config.mjs and
// docker-entrypoint.sh use it too.
//
// Order for every item:
//   1. a path variable of older versions is set  -> use it
//   2. a `database/` folder exists and the data
//      folder has no database yet (old layout)   -> keep the old places
//   3. otherwise                                 -> OPENLIBRY_DATA_DIR (./data)
import fs from "node:fs";
import path from "node:path";

const inApp = (...parts) => path.join(process.cwd(), ...parts);

/**
 * Installations from before the data folder, with or without Docker. Once the
 * data folder has a database, it stays in use.
 */
export function isLegacyLayout() {
  return (
    !fs.existsSync(path.join(dataDir(), "openlibry.db")) &&
    fs.existsSync(inApp("database"))
  );
}

export function dataDir() {
  return path.resolve(process.env.OPENLIBRY_DATA_DIR || inApp("data"));
}

export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const file = isLegacyLayout()
    ? inApp("database", "dev.db")
    : path.join(dataDir(), "openlibry.db");
  // relative where possible: that form works on every operating system
  const relative = path.relative(process.cwd(), file);
  const outside = relative.startsWith("..") || path.isAbsolute(relative);
  return `file:${outside ? file : `./${relative}`}`.replace(/\\/g, "/");
}

export function databaseFile() {
  return path.resolve(
    process.cwd(),
    databaseUrl()
      .replace(/^file:/, "")
      .split("?")[0],
  );
}

/** Book covers, named <bookId>.jpg */
export function coversDir() {
  if (process.env.COVERIMAGE_FILESTORAGE_PATH)
    return process.env.COVERIMAGE_FILESTORAGE_PATH;
  if (!isLegacyLayout()) return path.join(dataDir(), "covers");
  return fs.existsSync(inApp("images"))
    ? inApp("images")
    : inApp("database", "covers");
}

/** Photos for the user ID cards, named <userId>.jpg */
export function userImagesDir() {
  // older versions keep them inside the cover folder
  if (process.env.COVERIMAGE_FILESTORAGE_PATH || isLegacyLayout())
    return path.join(coversDir(), "userimages");
  return path.join(dataDir(), "userimages");
}

/** The school's own files: templates, pictures, Antolin list. */
export function customDir() {
  return isLegacyLayout()
    ? inApp("database", "custom")
    : path.join(dataDir(), "custom");
}

/** Own label sheets and templates, subfolders sheets/ and templates/ */
export function labelsDir() {
  if (process.env.LABEL_CONFIG_DIR) return process.env.LABEL_CONFIG_DIR;
  return isLegacyLayout()
    ? inApp("database", "custom", "labels")
    : path.join(dataDir(), "labels");
}

/** Label definitions shipped with the app (read only). */
export function defaultLabelsDir() {
  return inApp("defaults", "labels");
}

const CUSTOM_README = `Your own files. A file placed here replaces the built-in one.
Eigene Dateien. Eine Datei hier ersetzt die mitgelieferte.

  mahnung-template.docx     reminder letter / Mahnschreiben
  userlabeltemplate.jpg     background of user ID cards / Ausweis-Hintergrund
  userimage-default.jpg     user without photo / Benutzer ohne Foto
  default-cover.jpg         book without cover / Buch ohne Cover
  login.jpg                 picture on the login page / Bild der Anmeldeseite
  splash.jpg                banner on the start page / Banner der Startseite
  antolin/antolingesamt.csv Antolin list / Antolin-Liste
`;

/** Creates the folders the app writes to, so that they belong to its user. */
export function ensureDataDirs() {
  const dirs = [
    path.join(customDir(), "antolin"),
    path.join(labelsDir(), "sheets"),
    path.join(labelsDir(), "templates"),
  ];
  if (!process.env.COVERIMAGE_FILESTORAGE_PATH) dirs.push(coversDir());
  for (const dir of dirs) fs.mkdirSync(dir, { recursive: true });

  const readme = path.join(customDir(), "README.txt");
  if (!fs.existsSync(readme)) fs.writeFileSync(readme, CUSTOM_README);
}
