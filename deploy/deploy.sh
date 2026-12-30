# Runs on the server as root, sent by the deploy job, which sets REPO, REGISTRY and TAG.
# Any failure before "up" leaves the version that is already running untouched.
set -eu
export REGISTRY TAG
cd /opt/kip

curl -fsSL "https://raw.githubusercontent.com/$REPO/$TAG/docker-compose.prod.yml" -o docker-compose.yml
docker compose pull --quiet
docker compose run --rm api alembic upgrade head
docker compose up --detach --no-build --remove-orphans --wait --wait-timeout 180

# Remember the version, so commands typed on the server by hand use it too
sed -i '/^REGISTRY=/d; /^TAG=/d' .env
printf 'REGISTRY=%s\nTAG=%s\n' "$REGISTRY" "$TAG" >> .env

docker image prune --all --force --filter until=168h > /dev/null
echo DEPLOY_OK
