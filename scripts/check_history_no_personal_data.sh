#!/usr/bin/env bash
# Fails if known personal-finance paths reappear in git history.
# Usage: ./scripts/check_history_no_personal_data.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

forbidden=(
  'Inversiones 2025.csv'
  'Inversiones 2025.xlsx'
  'plantilla_inversiones_hapi_alineada.csv'
  'backend/data/delfos_data.json'
)

hits="$(git rev-list --objects --all | grep -F -f <(printf '%s\n' "${forbidden[@]}") || true)"
if [[ -n "$hits" ]]; then
  echo "ERROR: personal finance paths still present in git history:" >&2
  echo "$hits" >&2
  exit 1
fi

echo "OK: no known personal finance paths in git history"
