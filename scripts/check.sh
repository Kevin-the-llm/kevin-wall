#!/usr/bin/env bash
# check.sh -- every check a pull request must pass. Needs Node.js 20 or
# newer, bash and python3.
#
#   ./scripts/check.sh
set -euo pipefail
cd "$(dirname "$0")/.."

for javascript_file in MMM-KevinWall/*.js; do
  node --check "$javascript_file"
done
node --test tests/*.test.js
bash -n pi/setup-pi-hardening.sh
python3 -c 'import ast, sys; ast.parse(open(sys.argv[1]).read())' pi/hide-cursor.py
echo "All checks passed."
