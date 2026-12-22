#!/bin/sh
# Remet la version stable dans l'état d'une étiquette (retour arrière), sans toucher à la version en cours.
# Usage : sh outils/revenir-version.sh v1-2026-12-18      (liste : git tag -l 'v*')
set -e
E="${1:?Indiquez une étiquette. Étiquettes disponibles : git tag -l 'v*'}"
N="${E%%-*}"
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "Des changements ne sont pas enregistrés."; exit 1; }
git rev-parse -q --verify "refs/tags/$E" >/dev/null || { echo "Étiquette inconnue : $E"; exit 1; }
rm -rf "$N"
git checkout "$E" -- "$N"
git add -A "$N"
git diff --cached --quiet && { echo "$N est déjà dans cet état."; exit 0; }
git commit -q -m "Retour de $N à $E"
git push -q origin HEAD
echo "$N est revenue à $E"
