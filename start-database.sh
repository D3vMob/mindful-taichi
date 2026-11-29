#!/usr/bin/env bash
# Use this script to start a docker container for a local development database

# TO RUN ON WINDOWS:
# 1. Install WSL (Windows Subsystem for Linux) - https://learn.microsoft.com/en-us/windows/wsl/install
# 2. Install Docker Desktop for Windows - https://docs.docker.com/docker-for-windows/install/
# 3. Open WSL - `wsl`
# 4. Run this script - `./start-database.sh`

# On Linux and macOS you can run this script directly - `./start-database.sh`

DB_CONTAINER_NAME="mindful-taichi-postgres"
PROXY_CONTAINER_NAME="mindful-taichi-neon-proxy"

# The app talks to Postgres through the Neon HTTP driver, so a local Neon HTTP
# proxy must run in front of the database, published on host port
# NEON_LOCAL_PROXY_PORT from .env (default 4444). Use db.localtest.me as the host
# in POSTGRES_URL so the driver finds it.
start_proxy() {
  if [ "$(docker ps -q -f name=$PROXY_CONTAINER_NAME)" ]; then
    return
  fi
  if [ "$(docker ps -q -a -f name=$PROXY_CONTAINER_NAME)" ]; then
    docker start "$PROXY_CONTAINER_NAME"
    return
  fi
  set -a
  source .env
  set +a
  PROXY_DB_PORT=$(echo "$POSTGRES_URL" | awk -F':' '{print $4}' | awk -F'\/' '{print $1}')
  PROXY_DB_PASSWORD=$(echo "$POSTGRES_URL" | awk -F':' '{print $3}' | awk -F'@' '{print $1}')
  docker run -d \
    --name $PROXY_CONTAINER_NAME \
    --add-host host.docker.internal:host-gateway \
    -e PG_CONNECTION_STRING="postgres://postgres:$PROXY_DB_PASSWORD@host.docker.internal:$PROXY_DB_PORT/mindful-taichi" \
    -p "127.0.0.1:${NEON_LOCAL_PROXY_PORT:-4444}:4444" \
    ghcr.io/timowilhelm/local-neon-http-proxy@sha256:cd2ae14edf2feafbc3330492de5c80506f77274c3bd013154cdef697bdeb768a && echo "Neon HTTP proxy container '$PROXY_CONTAINER_NAME' started"
}

if ! [ -x "$(command -v docker)" ]; then
  echo -e "Docker is not installed. Please install docker and try again.\nDocker install guide: https://docs.docker.com/engine/install/"
  exit 1
fi

if [ "$(docker ps -q -f name=$DB_CONTAINER_NAME)" ]; then
  echo "Database container '$DB_CONTAINER_NAME' already running"
  start_proxy
  exit 0
fi

if [ "$(docker ps -q -a -f name=$DB_CONTAINER_NAME)" ]; then
  docker start "$DB_CONTAINER_NAME"
  echo "Existing database container '$DB_CONTAINER_NAME' started"
  start_proxy
  exit 0
fi

# import env variables from .env
set -a
source .env

DB_PASSWORD=$(echo "$POSTGRES_URL" | awk -F':' '{print $3}' | awk -F'@' '{print $1}')
DB_PORT=$(echo "$POSTGRES_URL" | awk -F':' '{print $4}' | awk -F'\/' '{print $1}')

if [ "$DB_PASSWORD" = "password" ]; then
  echo "You are using the default database password"
  read -p "Should we generate a random password for you? [y/N]: " -r REPLY
  if ! [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Please change the default password in the .env file and try again"
    exit 1
  fi
  # Generate a random URL-safe password
  DB_PASSWORD=$(openssl rand -base64 12 | tr '+/' '-_')
  sed -i -e "s#:password@#:$DB_PASSWORD@#" .env
fi

docker run -d \
  --name $DB_CONTAINER_NAME \
  -e POSTGRES_USER="postgres" \
  -e POSTGRES_PASSWORD="$DB_PASSWORD" \
  -e POSTGRES_DB=mindful-taichi \
  -p "127.0.0.1:$DB_PORT":5432 \
  docker.io/postgres && echo "Database container '$DB_CONTAINER_NAME' was successfully created" && start_proxy
