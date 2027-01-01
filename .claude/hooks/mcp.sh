#!/usr/bin/env bash
# Run by .mcp.json, never by an agent and never as a hook: bash .claude/hooks/mcp.sh mongodb|redis-cache|redis-queue
# Starts one MCP server for MongoDB or one of the two Redis instances of docker-compose.yml,
# with its URL read from the root .env.harness (MCP_MONGODB_URL,
# MCP_REDIS_CACHE_URL, MCP_REDIS_QUEUE_URL), so no URL or password is written in a tracked file or reaches the session.
# .claude/settings.json lists no MCP permission, so in the default mode every call asks first. The MongoDB server runs
# read-only; the Redis server has no such mode, so its writing tools are refused at the prompt.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
redis_server=redis-mcp-server@0.5.1

value() {
    sed -n "s/^$1=//p" "$root/.env.harness" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

case "${1:-}" in
    mongodb)
        MDB_MCP_CONNECTION_STRING="$(value MCP_MONGODB_URL)" MDB_MCP_TELEMETRY=disabled MDB_MCP_DISABLED_TOOLS=atlas \
            exec npx -y mongodb-mcp-server@3.6.0 --readOnly
        ;;
    redis-cache)
        exec uvx --from "$redis_server" redis-mcp-server --url "$(value MCP_REDIS_CACHE_URL)"
        ;;
    redis-queue)
        exec uvx --from "$redis_server" redis-mcp-server --url "$(value MCP_REDIS_QUEUE_URL)"
        ;;
    *)
        echo "usage: mcp.sh mongodb|redis-cache|redis-queue" >&2
        exit 2
        ;;
esac
