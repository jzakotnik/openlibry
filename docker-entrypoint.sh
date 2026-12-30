#!/bin/sh
set -e

# where the data is, see lib/dataLayout.mjs
layout() {
  node --input-type=module -e "import * as layout from '/app/lib/dataLayout.mjs'; console.log(layout.$1())"
}
DB_PATH="$(layout databaseFile)"
DB_DIR="$(dirname "$DB_PATH")"

echo "=== OpenLibry entrypoint ==="
echo "Database: $DB_PATH"

# ---------------------------------------------------------------------------
# Database initialisation
# Both fresh installs and schema updates go through `prisma db push`, which
# diffs the live database against prisma/schema.prisma and applies whatever
# is needed to match it. There is no migration history to track.
# ---------------------------------------------------------------------------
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

if ! can_write_dir "$DB_DIR" ||
  { [ -f "$DB_PATH" ] && ! ( : >> "$DB_PATH" ) 2>/dev/null; }; then
  warn_not_writable "The database folder or file" "saving data will fail." \
    "$DB_DIR" "$DB_PATH"
fi

IMAGE_DIR="$(layout coversDir)"
if [ -d "$IMAGE_DIR" ] && ! can_write_dir "$IMAGE_DIR"; then
  warn_not_writable "$IMAGE_DIR" "uploading covers and photos will fail." \
    "$IMAGE_DIR"
fi

if [ ! -f "$DB_PATH" ]; then
  echo "No database found at $DB_PATH. Running: prisma db push"
else
  echo "Database exists. Syncing schema. Running: prisma db push"
fi
npx prisma db push

exec "$@"
