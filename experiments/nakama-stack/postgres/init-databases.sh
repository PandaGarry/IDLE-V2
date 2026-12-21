#!/bin/sh
set -eu

# The official Postgres image executes this only when initializing an empty data volume.
# Keep Nakama and Payload isolated in separate databases and login roles on one server.
psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v nakama_password="$NAKAMA_DB_PASSWORD" \
  -v payload_password="$CMS_DB_PASSWORD" <<'SQL'
CREATE ROLE nakama LOGIN PASSWORD :'nakama_password';
CREATE DATABASE nakama OWNER nakama;
CREATE ROLE payload LOGIN PASSWORD :'payload_password';
CREATE DATABASE payload OWNER payload;
REVOKE ALL ON DATABASE nakama FROM PUBLIC;
REVOKE ALL ON DATABASE payload FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE nakama TO nakama;
GRANT CONNECT, TEMPORARY ON DATABASE payload TO payload;
SQL
