# grist-annuaire

> **Widget-outil pour Grist, clé en main.** Il tient à jour les personnes et les structures d'un document Grist, au Système de design de l'État (DSFR) : recherche, fiches, arborescence des structures, champs personnalisés, doublons et fusion, import d'un fichier CSV, archivage et protection des données.

L'annuaire n'a pas de base à lui. Il gère les tables `Personnes` et `Structures` **du document où il est posé**, que les autres widgets du même document lisent aussi (projets, réunions, carte, graphe, management visuel). Il n'y a donc qu'une liste de personnes par document, sans doublon ni synchronisation. Deux documents différents ont deux annuaires différents.

Tout se règle dans Grist, sans toucher au code. Le dépôt ne contient que le code : aucune donnée réelle.

Démonstration avec des données fictives (rien n'est enregistré) : <https://lab17bis.github.io/grist-annuaire/v1/>

## À quoi ça sert

| Besoin | Ce que l'outil permet |
| --- | --- |
| **Retrouver quelqu'un** | Recherche sur le nom, le courriel, la fonction, la structure et les champs personnalisés, sans tenir compte des accents ni des majuscules. Filtres par structure (avec ses services), fonction, statut, champ personnalisé, personnes sans courriel, gestionnaires. 50 personnes par page, compteur annoncé aux lecteurs d'écran |
| **Tenir les fiches à jour** | Créer, modifier, archiver, réactiver. « Ma fiche » ouvre la fiche de la personne connectée, reconnue par l'adresse de son compte Grist |
| **Organiser les structures** | Arborescence (une structure, ses services, ses équipes), fiche avec ses membres et les endroits où elle est citée |
| **Ajouter ses propres champs** | Texte, texte long, liste de choix, choix multiples, date, nombre, case à cocher. Chaque champ devient une colonne de `Personnes` |
| **Nettoyer** | Doublons probables (même courriel, ou même nom sans accents ni ordre des mots). La fusion garde une fiche, y reporte toutes les références des autres tables, archive l'autre et garde un renvoi. Les noms écrits en texte (responsable d'une action de réunion, liens du graphe…) sont listés et se remplacent un à un |
| **Importer** | Un fichier CSV (point-virgule ou virgule) : correspondance des colonnes devinée puis modifiable, aperçu ligne par ligne (nouvelle, doublon probable, déjà présente, erreur), structures reconnues par nom ou sigle, création des structures inconnues. Rien n'est écrit avant validation. Le fichier est lu dans le navigateur |
| **Protéger les données** | Mention d'information réglable ; délai de conservation après archivage (12 mois par défaut) avec les fiches à supprimer ; « Apparaît dans » et export des données d'une personne (demande d'accès) ; suppression qui vide les références |

## Les droits

Les droits sont appliqués par les **règles d'accès de Grist**, pas par le widget. À l'installation, l'annuaire propose de les poser :

| Qui | Personnes | Structures |
| --- | --- | --- |
| Propriétaires du document | Tout | Tout |
| Gestionnaires de l'annuaire | Toutes les fiches, sauf celles des autres gestionnaires | Tout |
| Éditeurs | Consultent, créent des fiches, modifient la leur et celles qu'ils ont créées | Consultent |
| Lecteurs connectés | Consultent | Consultent |
| Sans accès au document, ou visiteur anonyme d'un document public | Rien | Consultent les structures si le document est public |

Le rôle **gestionnaire de l'annuaire** (case `Gestion_annuaire` d'une fiche) n'est attribué que par les propriétaires. Il repose sur un attribut utilisateur de Grist (`Profil_annuaire`) qui relie la personne connectée à sa fiche par le courriel.

Si les tables ont déjà des règles posées par un autre outil (par exemple grist-projet), elles sont gardées : l'annuaire y ajoute seulement les règles du rôle gestionnaire, juste avant la première règle qui accorde un droit.

**Pas de page publique.** Même si le document est rendu public, les règles de l'annuaire empêchent un visiteur anonyme de lire la table `Personnes`. L'annuaire contient des données personnelles : il s'utilise dans Grist, par les personnes invitées dans le document. Pour montrer des structures au public, utilisez [grist-carte](https://github.com/lab17bis/grist-carte) sur la table `Structures`.

## Le brancher en 3 minutes

1. **Ajouter le widget** : dans un document Grist, *Ajouter › Ajouter une page › Personnalisé*, sur n'importe quelle table. Choisissez *URL personnalisée*, saisissez `https://lab17bis.github.io/grist-annuaire/v1/` et donnez l'**accès complet au document**.
2. **Installer** :
   - document sans table `Personnes` : *Créer les tables* (ou *avec un exemple fictif*). Le widget crée `Personnes`, `Structures` et `Comptes`, puis les règles d'accès ;
   - document qui a déjà `Personnes` (grist-projet, espace communauté…) : un bandeau propose *Mettre le document à jour*. Seules les colonnes manquantes sont ajoutées ; rien n'est renommé, converti ni supprimé. Puis onglet *Réglages*, rubrique *Règles d'accès*.
3. **Inviter** les personnes dans le document (*Partager*) : éditeur pour qu'elles tiennent leur fiche, lecteur pour la consultation.

À faire par un propriétaire du document.

## Le régler

La barre de l'éditeur est commune à tous les widgets : nom du widget et statut d'enregistrement à gauche, onglets *Réglages*, *En-tête et pied*, *Aperçu*, *Publication* et *Statistiques* au centre, bouton *Enregistrer* à droite. L'annuaire s'utilise dans l'onglet *Aperçu*, ouvert par défaut ; les réglages en cours, même non enregistrés, s'y appliquent.

**Éditeur du widget ou page d'usage, avec le même lien.** Chaque vue Grist choisit ce qu'elle affiche (onglet *Publication*, rubrique *Affichage de cette vue Grist*) : l'**éditeur du widget** (affichage par défaut) ou la **page d'usage** (l'outil avec son en-tête et son pied de page, sans barre de réglages ; un lien *Éditer le widget*, en bas de page, rouvre l'éditeur). Après *Appliquer à cette vue*, cliquez sur *Enregistrer* en haut à droite de la vue Grist pour garder le choix. Pour avoir les deux dans un document, ajoutez deux vues Personnalisées avec la même adresse. Ce choix n'est pas une protection : les droits restent ceux du document (Partager, Permissions avancées).

L'onglet *Réglages* regroupe :

| Rubrique | Ce qu'on y règle |
| --- | --- |
| Champs prévus | Fonction, téléphone fixe professionnel, téléphone portable professionnel (les deux téléphones sont désactivés par défaut) |
| Champs personnalisés | Libellé, type, valeurs possibles, masquer. Un champ masqué n'est jamais supprimé |
| Types de structures | Valeurs de la colonne `Structures.Type` |
| Protection des données | Délai de conservation après archivage (mois), mention d'information |
| Règles d'accès | État des règles de `Personnes`, `Structures` et `Comptes`, bouton pour les installer ou les compléter |
| Document de démonstration | Case à cocher pour un document montré à d'autres : ouvrir *Ma fiche* n'enregistre ni compte ni adresse, et les fiches ajoutées portent l'auteur fictif `demonstration@exemple.fr` |

Les réglages sont enregistrés en JSON dans la **description de la colonne `Config_annuaire`** de la table `Personnes`. Ne supprimez pas cette colonne.

## Modèle de données

| Table | Colonnes utilisées |
| --- | --- |
| `Personnes` | `Nom`, `Email` (ou `Email_saisi` quand `Email` est une formule, comme dans grist-projet), `Structure` (référence), `Fonction`, `Archive`, `Archive_le`, `Fusionne_dans` (référence), `Gestion_annuaire`, `Cree_par`, `Cree_le`, `Telephone_fixe` et `Telephone_portable` (si activés), champs personnalisés, `Config_annuaire` |
| `Structures` | `Nom`, `Sigle`, `Type` (choix), `Parent` (référence), `Adresse`, `Courriel`, `Site` |
| `Comptes` | `Email` (rempli par Grist avec l'adresse de la personne connectée), `Cree_le` : sert à « Ma fiche » |

Les colonnes propres à d'autres outils (`Role` de grist-projet, `Groupes` de l'espace communauté…) sont lues quand elles existent et ne sont jamais modifiées.

## Le reprendre et l'adapter

- **L'héberger chez vous** : copiez le dépôt (*Fork*), activez GitHub Pages ou déposez les fichiers sur un serveur web statique, puis changez l'adresse du widget dans Grist. Aucune compilation.
- **Tests** : `python3 -m http.server 8790` à la racine, puis `python3 tests/test_annuaire.py` (Playwright).
- **Version stable** : `sh outils/figer-version.sh 1` copie le code servi dans `v1/`.

| Dossier ou fichier | Rôle |
| --- | --- |
| `index.html`, `js/app.js`, `css/app.css` | Le widget |
| `commun/` | Coque commune aux widgets de la famille (en-tête et pied DSFR, page de configuration) |
| `exemples/demo.json` | Données fictives de la démonstration et de l'exemple |
| `vendor/dsfr/` | Système de design de l'État |

## Passerelles avec les autres outils

- L'annuaire repère les tables qui citent des personnes ou des structures (références ou noms en texte : réunions, actions, points, liens du graphe, propositions, signalements…) et montre où chaque personne apparaît. Une fusion réécrit les références ; les noms écrits en texte sont signalés.
- **Personnes connues ailleurs** : dans l'onglet *Importer*, l'annuaire liste les personnes qui ont une adresse dans un autre outil du document (votants d'une consultation, destinataires d'un sondage, inscrits, affectations du management) mais pas de fiche, et les ajoute d'un clic. Rien n'est écrit sans ce clic.

## Statistiques de visite

L'onglet *Statistiques* de l'éditeur compte les affichages des pages du document : pages publiques et vues dans Grist. Il donne le nombre de visites par jour (ou par mois), les heures les plus fréquentées, le détail par page, et permet de filtrer par page et par type d'affichage.

- **Mise en route, une fois par document** : *Créer le compteur de visites* ajoute une table `Visites` (moment, outil, page, contexte) et une page « Formulaire des visites », publiée ; il reste à copier le lien de ce formulaire (bouton *Copier le lien* de la page) et à le coller dans l'onglet. Tous les widgets du document partagent ensuite ce compteur.
- **Rien d'identifiant** : ni adresse IP, ni cookie, ni identifiant, rien n'est gardé dans le navigateur. Le moment de la visite est posé par Grist à l'arrivée de la ligne. Chaque affichage passe par le formulaire publié (droit d'ajout seul) : il n'apparaît pas dans l'historique d'annulation des personnes connectées, et une personne en lecture seule est comptée.
- **Ce qui n'est pas compté** : les robots qui se déclarent, les navigateurs pilotés par un programme, les pages jamais affichées à l'écran (onglet en arrière-plan, préchargement) et celles restées moins de 3 secondes sans aucune action. Une page compte une fois par chargement ; une personne qui revient trois fois compte trois fois.
- **Réglages** : compter ou non les vues dans Grist ; effacer les visites de plus de 13 mois.
- C'est un indicateur, pas une mesure exacte : un robot qui imite un navigateur peut être compté, et une ligne peut être ajoutée à la main par le lien du formulaire. Le code est commun à tous les widgets (`commun/visites.js`).

## Limites

- Un widget ne peut pas envoyer de courriel ni de notification.
- La fusion réécrit les références (colonnes de type référence vers `Personnes`) de tout le document ; les noms écrits en texte ne sont que signalés. Une fusion qui touche d'autres tables que l'annuaire demande d'être propriétaire du document.
- La recherche et les filtres se font dans le navigateur : au-delà de quelques milliers de personnes, l'affichage ralentit.
- Aucun audit RGAA n'a été mené.

## Version stable et version d'essai

L'adresse `…/v1/` est la version stable : c'est la seule à utiliser dans un document en service. L'adresse sans numéro suit la version en cours et sert à essayer les nouveautés.

### Annoncer une nouvelle version

Le fichier `versions.json`, à la racine du dépôt, permet d'annoncer une future version (`v2/`) aux documents en service. Tant que `proposer` vaut `false`, rien ne s'affiche. Une fois à `true`, les propriétaires d'un document voient un bandeau dans l'éditeur du widget : ils lisent les nouveautés, puis changent de version d'un clic, pour ce widget ou pour tous ceux du document. Seule l'adresse du widget change dans les vues ; les données, les tables, les réglages et les règles d'accès restent en place, et le retour en arrière est possible. Le format du fichier est décrit au début de `commun/migration.js`.

Pour publier une nouvelle version stable : essayez d'abord à l'adresse sans numéro, puis lancez `sh outils/publier-version.sh 1` (ou `2` pour une version qui change les tables). Le script contrôle les pages, copie la version, pose une étiquette et publie. En cas de problème, `sh outils/revenir-version.sh <étiquette>` (ou `<commit> 1`) remet la version stable dans un état antérieur.

## Licence

MIT. Le Système de design de l'État est soumis à ses propres conditions d'utilisation.

Widget conçu par le Lab 17 bis, le laboratoire d'innovation publique de l'académie de Reims.
