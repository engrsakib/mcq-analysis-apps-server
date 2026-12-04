#!/usr/bin/env bash
# Restore mcqAnalysis BSON dump into mcq_mongo (run on VPS after backup is in BACKUP_DIR).
set -euo pipefail

BACKUP_DIR="${1:-/tmp/mcq-mongo-backup}"
MONGO_USER="${MONGO_INITDB_ROOT_USERNAME:-root}"
MONGO_PASS="${MONGO_INITDB_ROOT_PASSWORD:-rootpass}"
DB_NAME="${MONGO_DB_NAME:-mcqAnalysis}"
DUMP_PATH="${BACKUP_DIR}/dump/${DB_NAME}"

if [[ ! -d "$DUMP_PATH" ]]; then
  echo "Missing dump: $DUMP_PATH" >&2
  exit 1
fi

docker cp "$DUMP_PATH" "mcq_mongo:/tmp/mcq-restore-${DB_NAME}"
docker exec mcq_mongo mongorestore \
  --username "$MONGO_USER" \
  --password "$MONGO_PASS" \
  --authenticationDatabase admin \
  --drop \
  --db "$DB_NAME" \
  "/tmp/mcq-restore-${DB_NAME}"

echo "==> Collection counts:"
docker exec mcq_mongo mongosh \
  --username "$MONGO_USER" \
  --password "$MONGO_PASS" \
  --authenticationDatabase admin \
  "$DB_NAME" \
  --quiet \
  --eval 'const names=db.getCollectionNames().filter(n=>!n.startsWith("system.")).sort(); const out={}; names.forEach(n=>out[n]=db.getCollection(n).countDocuments()); print(EJSON.stringify(out));'
