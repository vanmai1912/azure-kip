#!/usr/bin/env bash
# Run once on a new server, before the first deploy:
#   sudo bash setup-server.sh <database host> <domain>
# Gives the app its own database account and writes the secrets to /opt/kip/.env
set -euo pipefail

DB_HOST=${1:?Missing database host}
DOMAIN=${2:?Missing domain}
ENV_FILE=/opt/kip/.env

if [[ -e $ENV_FILE ]]; then
  echo "$ENV_FILE already exists, nothing was changed." >&2
  exit 1
fi
mkdir -p /opt/kip

read -rsp "Password of pgadmin: " PGPASSWORD
echo
export PGPASSWORD
APP_PASSWORD=$(openssl rand -hex 24)

docker run --rm -i -e PGPASSWORD postgres:17 \
  psql "host=$DB_HOST dbname=kip user=pgadmin sslmode=require" -v ON_ERROR_STOP=1 --quiet <<SQL
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;
SELECT 'CREATE ROLE kip LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'kip') \gexec
ALTER ROLE kip PASSWORD '$APP_PASSWORD';
-- Needed to hand the database over
GRANT kip TO pgadmin;
ALTER DATABASE kip OWNER TO kip;
-- On Azure the database owner does not own this schema, so it cannot create tables yet
GRANT ALL ON SCHEMA public TO kip;
-- Accounts of other projects on the same server stay out
REVOKE CONNECT ON DATABASE kip FROM PUBLIC;
SQL

umask 077
cat > "$ENV_FILE" <<ENV
DOMAIN=$DOMAIN
DATABASE_URL=postgresql+psycopg://kip:$APP_PASSWORD@$DB_HOST:5432/kip?sslmode=require
JWT_SECRET=$(openssl rand -hex 32)
ENV
echo "Done: $ENV_FILE"
