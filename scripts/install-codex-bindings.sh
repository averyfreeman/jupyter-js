#!/usr/bin/env bash
set -euo pipefail

TYPE="${1:-ts}"
FORCE="${2:-}"

if [[ "${TYPE}" != "ts" && "${TYPE}" != "json-schema" ]]; then
  echo "Usage: $0 [ts|json-schema] [--force]" >&2
  exit 1
fi

CODEX="$(command -v codex || true)"
if [[ -z "${CODEX}" ]]; then
  echo "codex runtime required, but not found. Install and try again." >&2
  echo "To install, run: curl -fsSL https://chatgpt.com/codex/install.sh | sh" >&2
  exit 1
fi

echo "codex found at ${CODEX}"

VERSION="$("${CODEX}" --version | awk '{print $2}')"
CODEX_FOLDER="vendor/openai/codex/${VERSION}/bindings/${TYPE}"
CURRENT_LINK="vendor/openai/codex/current/${TYPE}"

if [[ "${FORCE}" == "--force" ]] || [[ ! -d "${CODEX_FOLDER}" ]]; then
  rm -rf "${CODEX_FOLDER}"
  mkdir -p "${CODEX_FOLDER}"
  "${CODEX}" app-server "generate-${TYPE}" --out "${CODEX_FOLDER}"
else
  echo "Found ${TYPE} bindings for codex ${VERSION} at ${CODEX_FOLDER}."
fi

mkdir -p "$(dirname "${CURRENT_LINK}")"
ln -sfn "../${VERSION}/bindings/${TYPE}" "${CURRENT_LINK}"
echo "${TYPE} bindings for codex ${VERSION} ready -> ${CURRENT_LINK}"
