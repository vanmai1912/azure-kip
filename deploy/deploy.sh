# Runs on the server as root, sent by the deploy job, which sets REPO, REGISTRY and TAG.
# Any failure before "up" leaves the version that is already running untouched.
set -eu
SERVER=$(hostname)
export REGISTRY TAG SERVER
cd /opt/kip

curl -fsSL "https://raw.githubusercontent.com/$REPO/$TAG/docker-compose.prod.yml" -o docker-compose.yml
docker compose pull --quiet
docker compose run --rm api alembic upgrade head

# With a load balancer in front, new visitors go to the other servers from here on.
# It needs a few failed checks to notice.
if [ -n "$(docker compose ps --quiet gate)" ]; then
  docker compose stop gate
  sleep 15
fi
docker compose up --detach --no-build --remove-orphans --wait --wait-timeout 180

# Remember the version, so commands typed on the server by hand use it too
sed -i '/^REGISTRY=/d; /^TAG=/d; /^SERVER=/d' .env
printf 'REGISTRY=%s\nTAG=%s\nSERVER=%s\n' "$REGISTRY" "$TAG" "$SERVER" >> .env

docker image prune --all --force --filter until=168h > /dev/null
echo DEPLOY_OK
