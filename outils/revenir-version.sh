#!/bin/sh
# Remet la version stable dans un état antérieur, sans toucher à la version en cours.
# Usage : sh outils/revenir-version.sh v1-2026-12-18     (étiquette ; liste : git tag -l 'v*')
#         sh outils/revenir-version.sh a1b2c3d 1         (commit et numéro de version ; liste : git log --oneline -- v1)
set -e
E="${1:?Indiquez une étiquette (git tag -l 'v*') ou un commit suivi du numéro de version (git log --oneline -- v1)}"
N="${2:+v$2}"; N="${N:-${E%%-*}}"
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "Des changements ne sont pas enregistrés."; exit 1; }
git rev-parse -q --verify "$E^{commit}" >/dev/null || { echo "Étiquette ou commit inconnu : $E"; exit 1; }
git cat-file -e "$E:$N" 2>/dev/null || { echo "Le dossier $N n'existe pas dans $E."; exit 1; }
rm -rf "$N"
git checkout "$E" -- "$N"
git add -A "$N"
git diff --cached --quiet && { echo "$N est déjà dans cet état."; exit 0; }
git commit -q -m "Retour de $N à $E"
git push -q origin HEAD
echo "$N est revenue à $E"
