#!/bin/sh
# Publie la version stable : contrôle, copie dans vN/, étiquette, envoi.
# Usage, depuis la racine du dépôt : sh outils/publier-version.sh 1
#
# Avant : publier le travail à la racine (git push), puis l'essayer à l'adresse sans numéro
#   https://lab17bis.github.io/<dépôt>/   (canal d'essai, jamais utilisé par un document en service).
# Après : l'étiquette vN-AAAA-MM-JJ-HHMM permet de revenir en arrière avec outils/revenir-version.sh.
set -e
N="${1:?Indiquez le numéro de version, par exemple : sh outils/publier-version.sh 1}"
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "Des changements ne sont pas enregistrés : faites d'abord un commit et essayez-les."; exit 1; }
python3 tests/test_fumee.py
sh outils/figer-version.sh "$N"
python3 tests/test_fumee.py "v$N"
git add "v$N"
git diff --cached --quiet && { echo "v$N est déjà à jour."; exit 0; }
E="v$N-$(date +%Y-%m-%d-%H%M)"
git commit -q -m "Version stable v$N ($E)"
git tag "$E"
git push -q origin HEAD "$E"
echo "Publié : v$N, étiquette $E"
