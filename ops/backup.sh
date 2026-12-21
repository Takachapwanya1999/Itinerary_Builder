#!/bin/bash
set -euo pipefail
umask 077
cd /opt/chap-travel
exec 9>/run/chap-travel-backup.lock
flock -n 9 || exit 1
dir=/var/backups/chap-travel
install -d -m 700 "$dir"
work=$(mktemp -d /run/chap-backup.XXXXXX)
id=
cleanup() {
  if [[ -n "$id" ]]; then docker rm -fv "$id" >/dev/null; fi
  rm -f "$work/pg.env" "$work/backup.gpg"
  rmdir "$work"
}
trap cleanup EXIT
key=/etc/chap-travel/backup.key
test -s "$key"
image=postgres:18-bookworm
if [[ ${1:-} == --verify ]]; then
  archive=$(find "$dir" -maxdepth 1 -name 'chap-*.dump.gpg' -type f | sort | tail -1)
  test -s "$archive"
else
  python3 - > "$work/pg.env" <<'PY'
from urllib.parse import urlparse,unquote
url=urlparse(next(x.split('=',1)[1].strip() for x in open('runtime.env') if x.startswith('DATABASE_URL=')))
assert url.hostname.endswith('.neon.tech')
settings=dict(PGHOST=url.hostname.replace('-pooler.','.'),PGUSER=unquote(url.username),PGPASSWORD=unquote(url.password),PGDATABASE=unquote(url.path[1:]),PGPORT=url.port or 5432,PGSSLMODE='verify-full',PGSSLROOTCERT='/etc/ssl/certs/ca-certificates.crt',PGCHANNELBINDING='require',PGCONNECT_TIMEOUT='15')
for k,v in settings.items():
    assert not set(str(v)).intersection('\r\n')
    print(f"{k}={v}")
PY
  archive="$dir/chap-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
  docker run --rm --env-file "$work/pg.env" -v /etc/ssl/certs/ca-certificates.crt:/etc/ssl/certs/ca-certificates.crt:ro "$image" pg_dump -Fc --schema=public --no-owner --no-acl --lock-wait-timeout=30s |
    gpg --batch --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 --output "$work/backup.gpg"
  install -m 600 "$work/backup.gpg" "$archive"
fi
id=$(docker run --rm -d --network none --memory=1g --tmpfs /var/lib/postgresql:rw,size=768m -e POSTGRES_HOST_AUTH_METHOD=trust "$image" -c listen_addresses='')
for i in {1..45}; do
 if docker exec "$id" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres -q'; then break; fi
 sleep 1
done
docker exec "$id" createdb -U postgres recovery
docker exec "$id" psql -U postgres -d recovery -Xq -v ON_ERROR_STOP=1 -c "DROP SCHEMA public"
gpg --quiet --batch --pinentry-mode loopback --passphrase-file "$key" --decrypt "$archive" |
  docker exec -i "$id" pg_restore -U postgres --exit-on-error --no-owner --no-acl -d recovery
docker exec "$id" psql -U postgres -d recovery -XqAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM staff_users WHERE is_active AND role='admin'; SELECT count(*) FROM destinations; SELECT count(*) FROM proposals; SELECT count(*) FROM agency_records; SELECT count(*) FROM proposal_history;" | awk 'NR==1 && $1<1 {exit 1} END {if(NR!=5)exit 1}'
echo "Restore verified: $(basename "$archive")"
touch "$dir/last-verified"
if [[ ${1:-} != --verify ]]; then
 find "$dir" -maxdepth 1 -type f -name 'chap-????????T??????Z.dump.gpg' -mtime +14 -delete
fi