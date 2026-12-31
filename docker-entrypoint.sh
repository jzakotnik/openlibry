#!/bin/sh
set -e

DB_PATH="/app/database/dev.db"
CUSTOM_DIR="/app/database/custom"
DEFAULTS_LABELS_DIR="/app/defaults/labels"
CUSTOM_LABELS_DIR="$CUSTOM_DIR/labels"

echo "=== OpenLibry entrypoint ==="
echo "DATABASE_URL: $DATABASE_URL"

# ---------------------------------------------------------------------------
# Database initialisation
# Both fresh installs and schema updates go through `prisma db push`, which
# diffs the live database against prisma/schema.prisma and applies whatever
# is needed to match it. There is no migration history to track.
# ---------------------------------------------------------------------------
# Safety net: ensure the mount point exists and is writable before we try
# to create/sync the database. The Dockerfile already creates this dir
# as the node user, but explicit is better than implicit.
mkdir -p /app/database

# Docker creates missing bind-mount folders as root, but the app runs as an
# unprivileged user. These checks report that and leave the decision to the
# admin. They never stop the container: an installation that starts today must
# keep starting.
# Try to write instead of reading the permissions (test -w): on shared folders,
# as with Docker Desktop, the permissions shown need not match what works.
warn_not_writable() {
  what="$1"
  consequence="$2"
  shift 2
  echo "WARNING: $what is not writable for user $(id -u) (group $(id -g)): $consequence"
  echo "Current owner and permissions (user and group as numbers):"
  ls -ldn "$@" 2>/dev/null || true
  echo "Please check that this is intended. See the container installation guide."
}

can_write_dir() {
  probe="$1/.write-test-$$"
  ( : > "$probe" ) 2>/dev/null && rm -f "$probe"
}

if ! can_write_dir /app/database ||
  { [ -f "$DB_PATH" ] && ! ( : >> "$DB_PATH" ) 2>/dev/null; }; then
  warn_not_writable "The database folder or file" "saving data will fail." \
    /app/database "$DB_PATH"
fi

IMAGE_DIR="${COVERIMAGE_FILESTORAGE_PATH:-}"
if [ -n "$IMAGE_DIR" ] && [ -d "$IMAGE_DIR" ] && ! can_write_dir "$IMAGE_DIR"; then
  warn_not_writable "$IMAGE_DIR" "uploading covers and photos will fail." \
    "$IMAGE_DIR"
fi

if [ ! -f "$DB_PATH" ]; then
  echo "No database found at $DB_PATH. Running: prisma db push"
else
  echo "Database exists. Syncing schema. Running: prisma db push"
fi
# Call the CLI directly: the image has no npm/npx
node_modules/.bin/prisma db push

# ---------------------------------------------------------------------------
# Ensure the custom templates directory exists.
# Schools place their own files here (school logo, reminder template,
# user-card background, Antolin data). These take precedence over the
# defaults shipped in /app/public/.
# ---------------------------------------------------------------------------
if [ ! -d "$CUSTOM_DIR" ]; then
  echo "Creating custom directory at $CUSTOM_DIR ..."
  mkdir -p "$CUSTOM_DIR"
  echo "Place your school-specific files here to override defaults." > "$CUSTOM_DIR/README.txt"
fi

# ---------------------------------------------------------------------------
# Seed default label sheets and templates into the database volume.
# Only missing files are copied — existing files are never overwritten,
# so any school-specific label customisations survive container updates.
# ---------------------------------------------------------------------------
if [ -d "$DEFAULTS_LABELS_DIR" ]; then
  for subdir in sheets templates; do
    mkdir -p "$CUSTOM_LABELS_DIR/$subdir"
    for src in "$DEFAULTS_LABELS_DIR/$subdir"/*.json; do
      [ -f "$src" ] || continue
      dest="$CUSTOM_LABELS_DIR/$subdir/$(basename "$src")"
      if [ ! -f "$dest" ]; then
        cp "$src" "$dest"
        echo "Seeded label file: $dest"
      fi
    done
  done
else
  echo "Warning: defaults labels directory not found at $DEFAULTS_LABELS_DIR — skipping seed."
fi

# ---------------------------------------------------------------------------
# Log what is present in the custom directory for easier debugging.
# ---------------------------------------------------------------------------
echo "Custom files in $CUSTOM_DIR:"
ls -1R "$CUSTOM_DIR" 2>/dev/null || echo "(none)"

exec "$@"