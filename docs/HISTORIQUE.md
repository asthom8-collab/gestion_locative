# Historique du projet

> Archives de `AVANCEMENT.md` (sections des phases livrées, ancien état détaillé, journal). Ce fichier n'est pas chargé à chaque session : on le consulte au besoin.

## Phase 4 bis (notifications, charges par trimestre, quotes-parts datées) : en cours (branche `phase4b-notifications`)

Demandes de Thomas (2026-11-21) : notifier les propriétaires, selon leurs quotes-parts, avant la date anniversaire des baux
pour préparer la communication au locataire ; détailler les charges par trimestre pour le prorata lors d'un changement de
propriétaire. Décisions de Thomas : canaux **application + e-mail + téléphone** ; délai **réglable, 60 jours par défaut** ;
**quotes-parts datées**.

Choix de Claude (à valider) :
- Téléphone : **ntfy** (application gratuite, notifications push) et **SMS Free Mobile** (option gratuite des abonnés), au choix de chacun dans Paramètres.
- E-mail : SMTP configuré dans le `.env` de l'API (`SMTP_HOST`…, ex. Gmail + mot de passe d'application) ; sans SMTP, pas d'e-mail (l'essai le dit).
- Rappel : un par propriétaire et par anniversaire, envoyé aux propriétaires **à la date anniversaire**, tâche au démarrage puis toutes les 6 h.
- Un ancien propriétaire garde l'accès au bien (historique) ; une seule période de détention par propriétaire et par bien.

Avancement :
- [x] Migration `20261121200000_notifications_quotes_parts` (appliquée sur la base de dev).
- [x] API : quotes-parts datées (`checkTimeline`), charges par trimestre (régularisation au prorata de chaque période), `GET /api/charges/allocation`,
  notifications (`/api/notifications`, préférences dans `/api/me`, essai), rappels de révision. Tests : 102 API.
- [x] Front : cloche et page Notifications, section Notifications dans Paramètres, dates dans la fenêtre Propriétaires,
  trimestre et répartition entre propriétaires sur la page Charges, détail par période dans la régularisation. Tests : 67 front.
- [x] Premier test par Thomas (2026-11-21), retours corrigés :
  - formulaire des charges qui sortait du cadre : `inputCls` contient `w-full`, qui écrasait toutes les largeurs (`w-24`, `w-28`, `w-36`).
    Nouveau `fieldCls` (sans largeur) pour les champs à largeur fixe ; formulaire des charges en grille (sur deux lignes sur mobile) ;
  - liste « Année / T1… » peu claire : « Toute l’année », « 1er trimestre (janv.–mars) »… ;
  - dates de détention introuvables dans la fenêtre Propriétaires : champs plus visibles, avec un mode d'emploi de la vente ;
  - « refacturer à chaque locataire une partie des charges, régularisation selon la fin du bail » : la page Charges montre par bien la part
    de chaque locataire (prorata des jours occupés par période), les provisions, le solde à réclamer ou à rembourser, la vacance, et un lien vers la régularisation ;
  - rappel de révision invérifiable : bloc « Prochains rappels » (date d'envoi, état) et bouton « Vérifier maintenant » sur la page Notifications.
    (Le bail de test, anniversaire le 21/01/2027, était à 61 jours, donc juste hors du délai de 60 jours.)
  - Le SMS Free Mobile ne sert qu'aux abonnés Free : la page Paramètres le dit, et présente ntfy (tous opérateurs) comme le canal par défaut.
- [ ] **Second test par Thomas** : Paramètres → Notifications (sujet ntfy et/ou SMS, « Envoyer un essai ») ; un bail dont l'anniversaire tombe
  dans les 60 jours (rappel au redémarrage de l'API ou dans les 6 h) ; fenêtre Propriétaires avec des dates ; charges par trimestre.
- [ ] Pour l'e-mail : choisir un SMTP (ex. Gmail + mot de passe d'application) et le mettre dans `apps/api/.env` (jamais dans le dépôt).
- [ ] Puis fusion dans `main` et push.


## État actuel (2026-11-21)

### Fait
- **Axe 1 / socle** : CRUD pour les **biens** (`/api/properties`), les **locataires** (`/api/tenants`) et les **baux** (`/api/leases`, avec en plus `GET /property/:propertyId` et `POST /:id/terminate`). Endpoint `/health`.
- **Front** : Dashboard, Biens, Locataires, Baux. Layout avec Sidebar sur desktop et BottomNav sur mobile, manifest PWA.
- **Schéma Prisma complet** déjà en place (migration `init`), y compris pour les phases à venir : RentPayment/Receipt, BankTransaction, Charge/ChargeRegularization, IrlIndex, LmnpEntry, Document, Inventory (pièces, éléments, photos), User/Ownership (copropriété avec quote-part).
- **Industrialisation** : dépôt git, CI GitHub Actions (compilation, tests et images Docker publiées sur GHCR), `.dockerignore`, CLAUDE.md et ce fichier.
- **Tests automatisés** : 70 tests d'intégration API (Vitest + Supertest sur base `_test`, dont contrat API ↔ front, droits et sessions) et 48 tests front (Vitest + Testing Library). `npm run verify` à la racine = build + tests des deux apps.
- **Phase 2** (loyers, quittances PDF, Paramètres) : livrée sur `main`.
- **Refonte du front d'après la maquette** : étapes 1 à 4, sur `main` (voir plus bas).
- **Multipropriétaires** : connexion, données filtrées par propriétaire, copropriété, signatures , sur `main`, voir plus bas.

### Tester à distance (Thomas travaille souvent en SSH)
- La machine est dans le réseau Tailscale de Thomas (adresse : `tailscale ip -4`, notée ici `<IP_TAILSCALE>`). On lance l'API de dev sur un autre port que le conteneur, et Vite en l'écoutant **uniquement sur l'adresse Tailscale** :
  `PORT=3002 npm run dev` (dans `apps/api`) et `API_URL=http://localhost:3002 npx vite --port 5176 --strictPort --host <IP_TAILSCALE>` (dans `apps/web`).
  On ouvre ensuite http://<IP_TAILSCALE>:5176 depuis le PC ou l'iPhone. Sans Tailscale : `ssh -L 5176:<IP_TAILSCALE>:5176 <utilisateur>@<machine>`.
- `API_URL` (dans `vite.config.ts`) choisit la cible du proxy `/api` (par défaut `http://localhost:3001`).

### Pas encore fait / points d'attention
- **Avant une exposition sur Internet** : HTTPS puis `COOKIE_SECURE=true`, limitation des tentatives de connexion, en-têtes de sécurité dans nginx.
- `SESSION_SECRET` est obligatoire pour le conteneur `api` : il est dans le `.env` de la racine sur la machine de dev (à générer ailleurs avec `openssl rand -hex 32`).
- **Docker (snap) et AppArmor** : `docker compose up -d --build` échoue sur `cannot stop container: permission denied` (AppArmor `docker-default` refuse les signaux de `snap.docker.dockerd`). Les anciens conteneurs `api`/`web` tournent encore. Il faut un `sudo` (voir le journal du 2026-11-20).
- Racine : `package.json` contient des devDependencies inutilisées (`typescript ^7`, `@types/node ^26`), à nettoyer.

### Feuille de route (d'après le schéma)
| Phase | Contenu | Modèles |
|---|---|---|
| 2 | Loyers et quittances PDF (**développée**, voir plus bas) | RentPayment, Receipt |
| 3 | Rapprochement bancaire | BankTransaction |
| 4 | Charges, régularisation, révision IRL | Charge, ChargeRegularization, IrlIndex |
| 5 | Comptabilité LMNP | LmnpEntry |
| US-04 | Documents (bail, locataire) | Document |
| US-22 à 25 | États des lieux d'entrée et de sortie (photos, signatures, PDF) | Inventory* |

> La numérotation des phases et des US vient des commentaires du schéma. À confirmer ou compléter avec Thomas (l'historique de la conversation précédente n'est pas disponible).


## Phase 4 (charges et IRL) : livrée sur `main` (2026-11-21)

Choix retenus (Claude, à valider par Thomas) :
- **IRL** : indices saisis à la main (table `IrlIndex`, commune à tous ; pas de valeurs inventées). Révision une fois par an,
  à l'anniversaire du bail (ou de la dernière révision) : nouveau loyer = loyer × IRL du même trimestre (le plus récent) / IRL de référence,
  arrondi au centime ; on peut appliquer moins, jamais plus. Historique dans `RentRevision` ; seule la dernière s'annule.
  Une révision en cours de mois est proratisée au jour (`rentAt` dans `lib/period.ts`). Les échéances non payées concernées sont recalculées.
  Avis de révision en PDF (signatures des bailleurs) + lien « messagerie » comme dans la maquette.
- **Charges** : `Charge` = charges récupérables réelles d'un bien pour une année. Régularisation d'un bail pour une année :
  charges réelles × jours occupés / jours de l'année, moins les provisions appelées (échéances générées de l'année) ;
  mois sans échéance signalés. Une régularisation par bail et par année (`@@unique`), décompte en PDF.
- Front prévu : carte « Révision du loyer » et carte « Régularisation des charges » dans la fiche du bail ; page **Charges**
  (Finances) pour saisir les charges par bien et par année ; section **Indices IRL** dans Paramètres.

Avancement :
- [x] Migration `20261121150000_charges_irl` (appliquée sur la base de dev) ; `lib/period.ts` : `rentAt`, `occupiedDaysInYear`, `addOneYear`.
- [x] `findLeasesCovering` inclut les révisions (génération des échéances au bon loyer).
- [x] API : routes `/api/irl` (GET, PUT), `/api/charges` (CRUD), `/api/leases/:id/revisions[/preview?date|/:rid/letter]`, `/api/leases/:id/regularizations[/preview?year|/:rid/statement]` ; 90 tests API. Indice retenu : le plus récent du trimestre **publié à la date d'effet** (INSEE ≈ le 15 du mois suivant le trimestre, `lastPublishedYear`). PDF vérifiés à l'œil.
- [x] Front : cartes « Révision du loyer (IRL) » et « Régularisation des charges » dans la fiche du bail (IRL de référence
  modifiable dans le bail), page **Charges** (menu Finances), section **Indices IRL** dans Paramètres ; l'alerte de révision
  du tableau de bord disparaît une fois la révision appliquée. Test de contrat étendu. `npm run verify` : 91 tests API, 60 front.
- [x] Vérifié sur l'API de dev (lectures) : le bail du seed (IRL T2 2023, jamais révisé) propose une révision dès maintenant avec l'indice T2 2026, à saisir.
- [x] **Test par Thomas** (2026-11-21) : « la révision du loyer fonctionne très bien », charges et régularisation aussi. Fusionnée dans `main`.

## Phase 2 (loyers et quittances) : livrée sur `main` (2026-11-20)

Décisions (validées par Thomas le 2026-11-20) :
- Adresse du bailleur : champs `address/zipCode/city` sur `User`, modifiables via `/api/me` et la page Paramètres.
- Échéances : bouton « Générer le mois », endpoint idempotent (`@@unique([leaseId, periodYear, periodMonth])`).
- Prorata au jour si le bail commence ou finit dans le mois (date de fin incluse). Loyer et charges sont arrondis séparément, et le total est leur somme.
- Quittance uniquement pour un loyer payé en entier (`RECEIVED`), PDF avec `pdfkit`, rangée dans `STORAGE_PATH/pdfs/quittances/<année>/<id>.pdf`. Copropriété : tous les propriétaires du bien apparaissent comme bailleurs.
- `LATE` est calculé à la lecture (échéance passée et statut `PENDING`), pas stocké. L'échéance tombe le `rentDayOfMonth` du bail (ou au début de la période si celle-ci commence plus tard).
- Modifier ou annuler un paiement supprime la quittance existante (elle ne correspondrait plus).

Fait :
- Migration `20261120090000_loyers_quittances` : adresse sur `User` ; `periodStart/periodEnd` et `rentAmount/chargesAmount` sur `RentPayment` ; contrainte unique. Générée avec `prisma migrate diff`, parce que `migrate dev` refuse de tourner en non-interactif quand il y a un avertissement.
- API `/api/rent-payments` : `GET ?year&month&leaseId`, `POST /generate {year, month}`, `PUT|DELETE /:id/payment`, `DELETE /:id`, `POST /:id/receipt` (génère le PDF), `GET /:id/receipt[?download]`. API `/api/me` (`GET`, `PATCH`).
- Front : page **Loyers** (`/rents` : navigation par mois, totaux, encaissement, quittance, annulation) et page **Paramètres** (`/settings` : identité et adresse du bailleur). Liens ajoutés dans la Sidebar et la BottomNav.
- Tests : 42 côté API (dont 15 rent-payments et 3 me) et 18 côté front.
- Vérifié à la main : parcours complet en curl sur l'API de dev, puis avec la nouvelle image Docker de l'API (PDF généré, texte contrôlé : accents, €, une page).

Reste à faire :
- [x] Interface testée par Thomas à distance (via Tailscale) : « ça fonctionne plutôt bien », mais pas encore tout vérifié. Poussée sur `main`.
- [ ] Plus tard : envoi de la quittance par e-mail (`Receipt.sentAt`, il faut un SMTP), reçu pour un paiement partiel, échéances sur le Tableau de bord.

## Multipropriétaires : livré sur `main` (2026-11-21)

Décisions (Thomas, 2026-11-21) : anticiper tout de suite le cas de plusieurs propriétaires par bien, avec un compte par
personne ; tous les copropriétaires ont les mêmes droits ; signatures des quittances en simple image, sans aller plus loin.
Choix par défaut proposés et retenus : comptes créés par l'administrateur (mot de passe provisoire), locataire commun
vu par chacun à travers ses propres baux, quote-part affichée maintenant et utilisée plus tard pour les impôts.

Fait :
- Migration `20261121090000_multi_proprietaires` : `User.signaturePath`, `mustChangePassword`, `sessionVersion` ;
  `Tenant.createdById` (repris des baux existants, sinon le premier administrateur).
- API : connexion par cookie de session signé, toutes les routes protégées ; filtrage de tous les accès par propriétaire
  (404 pour les données d'un autre) ; copropriétaires d'un bien ; comptes et mots de passe provisoires (administrateur) ;
  changement de mot de passe ; signature apposée sur les quittances, une par copropriétaire. Détails : ARCHITECTURE.md § 3.3 et § 5.
- Front : écran de connexion, changement obligatoire du mot de passe provisoire, déconnexion (barre latérale et menu
  « Plus »), Paramètres (signature, mot de passe, comptes), fenêtre « Propriétaires » sur chaque bien.
- Corrigé en route : les listes de biens et de locataires ne renvoyaient que les baux **en cours**, donc les historiques
  de la refonte (bien, onglet Anciens) restaient vides en vrai, alors que les tests du front passaient avec leurs
  données simulées. Corrigé côté API et couvert par un test.
- Vérifié sur l'API de dev à travers Vite : 401 sans session, connexion `admin@local.dev` / `changeme`, données, déconnexion.

À anticiper (ARCHITECTURE.md § 5.1) : répartition des revenus et charges par quote-part pour les impôts (et historique
des quotes-parts par année ?), régime fiscal par copropriétaire si besoin.

## Refonte du front d'après la maquette : étapes 1 à 4 livrées sur `main`

Référence : la maquette de Thomas (`GestionLocative.jsx`, sur le disque de la box, voir le journal du 2026-11-20 soir).
Principe : reprendre le visuel et l'organisation des écrans, **branchés sur la vraie API**. Les notions de la maquette
absentes du schéma (interventions, autres régimes fiscaux, colocation…) sont listées dans ARCHITECTURE.md § 4.3 et
attendront l'écran concerné.

Étapes :
- [x] 1. Menu et structure : icônes `lucide-react`, barre latérale en groupes avec le profil, en-tête mobile, barre du bas avec un menu « Plus » (Locataires y est maintenant). Commit `0f5f7f7`.
- [x] 2. Tableau de bord : indicateurs, alertes (loyers en retard, échéances à générer, fin de bail, révision annuelle), suivi mensuel branché sur `/api/rent-payments`. Validé visuellement par Thomas.
- [x] 3. Revue de cohérence des tests front et API (voir le journal) : test de contrat ajouté côté API, règle `coversMonth` alignée sur l'API.
- [x] 4. Biens (type, régime fiscal, propriétaires, historique avec vacance), Locataires (onglets En cours / Anciens, historique des baux), Locations (liste, et nouvelle **fiche du bail** `/leases/:id` : conditions, modification, résiliation avec date, échéances et quittances du bail). Erreurs de l'API affichées partout. Validé par Thomas.
- [ ] 5. Écrans des phases suivantes, un par un, chacun avec son API, sa migration et ses tests.

Laissé de côté pour l'instant : « Charger la simulation » (le seed joue ce rôle), le courrier de révision IRL (phase 4),
et dans la fiche du bail les blocs Documents (US-04) et Interventions (pas de modèle), le dépôt de garantie et la
colocation (pas dans le schéma, voir ARCHITECTURE.md § 4.3). Le dossier locataire (pièces obligatoires) attend US-04.

## Journal

### 2026-12-01
- LMNP au réel testé par Thomas (démo « Démo LMNP réel »), commité et poussé. API de dev relancée (arrêtée : « Erreur réseau » sur le front).

### 2026-11-30
- **LMNP au réel** (étape 3 de PLAN-SUITE.md) : modèles `LmnpSetup` et `LmnpAsset` (migration `20261130111221_lmnp_reel`,
  qui supprime `LmnpEntry`, vide et jamais utilisée) ; `lib/lmnp.ts` (grille de composants, amortissement linéaire
  prorata 360 j avec reprise du cumul, enchaînement des années : amortissements différés CGI 39 C, déficits 10 ans,
  comptes de l'année, cases 5GA à 5GJ) ; `services/lmnp.ts` (`computeLmnp`, ouverture, grille, immobilisations, travaux
  immobilisés) ; routes `/api/lmnp…` ; dossier PDF du comptable (`lib/lmnpPdf.ts`) ; déclaration : compte de résultat du
  meublé au réel et cases 5NA / 5OA, 5NY / 5OY, 5GA à 5GJ (relues sur la 2042-C-PRO 2026) ; `expenseTax` : dépenses
  du meublé déduites en entier. Front : onglet `/lmnp` (menu Finances), modales de reprise, grille et immobilisation,
  lien depuis la déclaration, section 8 des Règles fiscales. Démo `npm run demo:lmnp`. 194 tests API, 116 tests front.
- Incident : Docker redémarré (mise à jour) a arrêté la base ; l'API de dev renvoyait « Erreur interne ». Base relancée,
  ancienne instance de l'API (port 3002 occupé, schéma d'avant le Pinel) arrêtée.

### 2026-11-29
- Environnement de test relancé (API de dev redémarrée sur 3002 avec le client Prisma à jour).
- Impôts lot 1 testé par Thomas, commité et poussé (`df78fc5`), CI verte.
- Décisions sur les déclarations : récapitulatif PDF case par case, par foyer fiscal (le copropriétaire de son LMNP est
  dans son foyer), détail par propriétaire possible. Indivision vérifiée (FAQ LMNP impots.gouv : micro-BIC exclu pour
  une indivision ; BOI-RFPI-CHAMP-30-30 pour le foncier) : règle non appliquée, sans objet pour un seul foyer.
- **Impôts lot 2 (emprunts)** : modèles `Loan` / `LoanInstallment` (migration `20261129115801_emprunts`), lecture du
  tableau d'amortissement PDF avec pdfjs 3 (aperçu, contrôles, import, nouveau tableau d'un prêt), saisie manuelle,
  cumul par année avec la part de chaque propriétaire, page `/loans` « Emprunts » (menu Finances), lien sur chaque bien,
  PDF rangé dans les documents (`LOAN_SCHEDULE`). Les deux tableaux réels de Thomas sont lus sans erreur (tous les
  totaux de période concordent). Tests : PDF fictif généré à la même mise en page (`tests/loanPdf.ts`). Démo
  `npm run demo:emprunts`. `npm run verify` : 173 tests API, 108 tests front.
- **Guide utilisateur** (`docs/GUIDE-UTILISATEUR.md`) : grandes fonctions, chaque onglet du menu, déroulé d'une année, à
  tenir à jour à chaque livraison (consigne ajoutée dans CLAUDE.md).
- **Impôts lot 3 (déclarations)** : `lib/taxReturn.ts` (colonnes de la 2044 par bien, déficit `landDeficit`, cases
  2042 / 2042-C-PRO), `services/taxReturn.ts`, PDF `lib/taxReturnPdf.ts`, routes `/api/tax/return…` ; foyer fiscal
  (`HouseholdLink`, migration `20261129162916_foyer_fiscal`, routes `/api/tax/household…`, régime du déclarant 1 dans
  tous les écrans). Sources relues : notice 2044 et brochure 2042-C-PRO de 2026 (cases micro-BIC 5NI / 5OI, les
  anciennes 5ND / 5OD étant supprimées), BOI-RFPI-BASE-20-80 (intérêts pendant la construction). Provisions de
  copropriété alignées sur la 2044 (229 / 230). 180 tests API, 111 tests front. Poussé (Thomas : chiffres non
  revérifiés un par un, test de bout en bout prévu en fin de parcours).
- **Impôts lot 4 (Pinel)** : modèle `PinelInvestment` (migration `20261129201814_pinel`), `lib/pinel.ts` (taux par
  année d'acquisition et Pinel +, base plafonnée, étalement, cases 2042-RICI des revenus 2025), routes
  `/api/tax/pinel…`, bloc « Réduction Pinel » de la page Impôts (saisie, échéancier) et dans la déclaration et le PDF,
  section 7 du référentiel Règles fiscales. Sources : formulaire 2042-RICI 2026, service-public F31151 (BOFiP et
  economie.gouv refusés au téléchargement). Démo `npm run demo:pinel`. 187 tests API, 113 tests front.
- **Fiche du bien** (2026-11-30, demande de Thomas) : page `/properties/:id` ouverte par la tuile de l'onglet Biens
  (propriétaires, baux, documents, interventions, dépenses, emprunts ; liens « Tout voir » filtrés). Testés par Thomas,
  poussés avec le lot 4 le 2026-11-30.

### 2026-11-28
- **Interventions** (étape 1 de PLAN-SUITE.md) : modèle `Intervention` (migration `20261128073312_interventions`), catégorie
  de document `QUOTE` et lien `Document.interventionId` ; API `/api/interventions` (filtres bien, bail, type, année ; totaux) ;
  traitement fiscal par régime (`lib/interventionTax.ts`) ; page Interventions, bloc sur la fiche du bail, lien sur les biens ;
  démo `npm run demo:interventions`. Règle vérifiée sur le BOFiP (BOI-RFPI-BASE-20-30-30) : travaux faits soi-même,
  seuls les matériaux sur facture sont déductibles.
- Puis, à la demande de Thomas : amélioration d'un local commercial non déductible en location nue ; référentiel
  « Règles fiscales des travaux » (`/tax-rules`) pour capitaliser les règles, cas particuliers, limites et sources.
- Interventions commitées et poussées. Ajout de l'étape « Conformité RGPD » au plan (avant la mise en ligne).
- Impôts : décisions de Thomas : répartition au jour selon les quotes-parts datées ; micro / réel **par foyer et par
  année** (proposé après coup : le micro vaut pour tous les revenus du foyer, le Pinel impose le réel) ; emprunts par
  import du tableau d'amortissement PDF, plusieurs prêts par bien. Deux tableaux de sa banque lus avec pdfjs (texte, pas
  de scan) : sommes recalculées égales aux totaux du PDF ; l'assurance emprunteur n'y figure pas (contrat à part).
- **Impôts, lot 1** : migration `20261128160000_depenses_regime_fiscal` (`FiscalRegime` = NU, PINEL, LMNP ; `TaxProfile` ;
  `Expense` et `Document.expenseId`) ; API `/api/expenses`, `/api/tax/profile`, `/api/tax/parameters` ; pages Dépenses et
  Impôts (régime du foyer) ; référentiel renommé « Règles fiscales » (régime, dépenses, seuils par année). Seuils
  vérifiés : FAQ LMNP de la DGFiP (mars 2026, loi Le Meur) et loi de finances pour 2026 (déficit foncier doublé pour la
  rénovation énergétique jusqu'à fin 2027). Démo `npm run demo:depenses`. 165 tests API, 103 tests front.

### 2026-11-25
- Phase 3 démarrée, choix de Thomas : import de fichier **et** connexion automatique ; banque exportant en **CSV
  seulement** ; **un compte commun** ; l'application **propose** et Thomas **valide** (partiel = paiement partiel,
  virement groupé réparti).
- GoCardless Bank Account Data ne prend plus de nouvelles inscriptions (depuis juillet 2025) : piste **Enable Banking**
  (offre gratuite restreinte à ses propres comptes) pour la connexion automatique, à vérifier avec la banque de Thomas.
- Branche `phase3-rapprochement` : migration `20261125090000_rapprochement_bancaire` (`BankAccount`,
  `BankTransaction.accountId`, `Lease.bankLabel`, un virement peut régler plusieurs échéances), import CSV
  (`lib/bankCsv.ts`), suggestions (`lib/bankMatching.ts`), routes `/api/bank-accounts` et `/api/bank-transactions`,
  écran « Synchro bancaire » (`/bank`), libellé du virement sur la fiche du bail, Loyers : « Rapproché en banque » à la
  place de Modifier/Annuler. Démo `npm run demo:banque`. 136 tests API, 86 tests front.
- Validation en bloc : liste détaillée et cases à décocher (demande de Thomas).
- Banque principale de Thomas : un réseau mutualiste français. Alternatives étudiées (API de la banque réservée aux AISP, Powens/Tink/Bridge payants,
  Woob fragile) : Enable Banking retenu. Le champ certificat de leur site refusant le PEM, application PRODUCTION
  créée par leur API (exige https pour l'adresse de retour, description, adresses de confidentialité et de
  conditions). Compte relié par Thomas, application active. Connecteur livré (migration
  `20261125220000_connexion_bancaire`). 143 tests API, 92 tests front.
- Tests de Thomas : import CSV réel de sa banque reconnu ; connexion d'une 2e banque réussie (0 opération reçue : la
  synchro reprenait après le CSV, importé sur le même compte de démo). CSV supprimé à sa demande, avec ses effets
  (2 rapprochements défaits, 35 échéances générées par l'import). Branche poussée pour sauvegarde.

### 2026-11-24
- Validés par Thomas : indices IRL (import INSEE), comptes et rôles, notifications ntfy. Phase 4 bis complète.
- Nouvelle commande `npm run reset-password -- <email>` (apps/api) pour un compte bloqué : mot de passe provisoire,
  sessions fermées. Utilisée une première fois pour le compte administrateur de Thomas.
- Branche `phase4b-notifications` fusionnée dans `main` et poussée.
- Conteneurs remplacés après `sudo snap restart docker` (blocage AppArmor levé) : variables `SMTP_*` et `APP_URL`
  passées à l'API dans `docker-compose.yml` ; `SMTP_PORT` vide → 465 par défaut.
- Branche `paiements-documents` : page **Paiements** (encaissements de l'année, loyers à relancer, export CSV) et
  page **Documents** (fichiers rattachés à un bien ou à un bail, migration `20261124210000_documents`, envoi brut
  dans le corps, signature binaire vérifiée, 15 Mo). Choix de Thomas : rattachement au bail **et** au bien.
- Documents refait en tuiles (biens / baux) et boutons, sans listes déroulantes, à la demande de Thomas. Données de
  démonstration `npm run demo`. Paiements et Documents validés, branche fusionnée dans `main` et poussée.

### 2026-11-23
- Second test de Thomas : e-mail du compte rendu modifiable, accès aux dates de détention. Le prorata des charges par trimestre « a l'air de bien fonctionner ».
- Demandes de Thomas, faites : alerte de régularisation périmée (tableau de bord, Charges, bail, cloche) avec un exemple en base
  (`npm run demo:regularisation`) ; onglet Propriétaires (« très bien, on part là-dessus ») ; comptes remis dans Paramètres
  avec deux rôles (administrateur, propriétaire sans visibilité sur les autres comptes) ; badges de régularisation plus visibles ;
  indices IRL sortis des Paramètres (page Référentiels → Indices IRL, valeurs espacées) et importés chaque jour depuis l'INSEE.
- SMTP Gmail configuré par Thomas dans `apps/api/.env` : notification reçue (ntfy non configuré).
- Validés par Thomas : démo de régularisation à refaire, badges de la page Charges. Mot de passe du compte de test réinitialisé (provisoire) à sa demande.

### 2026-11-21
- Retours de Thomas sur la phase 4 bis (formulaire des charges hors cadre, libellés des périodes, dates des propriétaires, prorata par locataire, rappels invérifiables) : corrigés sur la branche, voir la section Phase 4 bis.
- Phase 4 validée par Thomas et fusionnée dans `main`. Nouvelles demandes : notifier les propriétaires avant l'anniversaire des baux (appli, e-mail, téléphone) et saisir les charges par trimestre, avec des quotes-parts datées (changement de propriétaire en cours d'année).
- Phase 4 (charges, IRL) développée sur `phase4-charges-irl` (voir la section Phase 4). Bug évité grâce aux tests : la révision prenait l'indice le plus récent saisi, même publié après la date d'effet.
- Tests à la main par Thomas (connexion, Paramètres, copropriété, second compte, quittance à deux signatures, écrans de la refonte) : « tout fonctionne super bien ». `multi-proprietaires` fusionnée dans `main` (fast-forward) et poussée.
- Multipropriétaires développé (voir la section dédiée). 70 tests API, 48 tests front.
- Bug trouvé pendant le développement du front : une boucle infinie de requêtes quand la session est absente (la 401 du profil relançait le profil). Corrigé et couvert par les tests de l'écran de connexion.

### 2026-11-20 (nuit)
- **Historique de `main` réécrit** (accord de Thomas, dépôt public) : le journal poussé plus tôt contenait des détails du réseau local. Les commits `5424658` et `44e1a9c` sont fusionnés en `60f7cf3` (mêmes fichiers finaux), puis `main` a été forcée sur GitHub. La branche `refonte-front` a été reconstruite par-dessus. Des sauvegardes locales des anciennes branches existent (`sauvegarde/*`), à ne pas pousser. Règle : **aucun détail du réseau, de la famille ou des locataires dans le dépôt** (le dépôt est public).
- Refonte, étape 4 : Biens, Locataires, Locations et fiche du bail.
- Bugs trouvés et corrigés en route :
  - **erreurs de l'API perdues** sur Biens, Locataires et Baux : un refus (ex. 409 « bien avec historique de baux », 400 « e-mail invalide ») ne s'affichait pas et la fenêtre se fermait comme si tout allait bien. Ajout de `useActionError` et `ErrorAlert`, testés écran par écran ;
  - **résiliation** : l'API acceptait une date de fin antérieure au début du bail. Elle renvoie maintenant 400 (test ajouté). Côté front, la saisie passe par une fenêtre avec un champ date (avant : `prompt()` en texte libre) ;
  - **cache** : créer ou résilier un bail ne rafraîchissait pas la liste des locataires (ni les échéances après une résiliation) ;
  - **historique d'un bien** : un bail fini le 31/12 suivi d'un bail commencé le 01/01 aurait affiché un jour de vacance.
- Tests : simulateur `fetch` du front enrichi (méthode HTTP, codes d'erreur), test de contrat étendu à `GET /api/leases/:id` et `GET /api/rent-payments?leaseId=`. Vérification sur la vraie API de dev des requêtes de la fiche du bail.
- `docs/ARCHITECTURE.md` mis à jour (routes du front, gestion des erreurs, règle de résiliation, outils de test).

### 2026-11-20 (soir, suite)
- Refonte du front, étapes 1 et 2 (menu, tableau de bord). Thomas : rien à redire sur le tableau de bord.
- **Revue de cohérence des tests front ↔ API**. Constat : les tests du front simulent `fetch` avec des données écrites à la main, ils ne voient donc pas un changement de forme de l'API. Comparaison faite avec les vraies réponses de l'API de dev :
  - `Lease.endDate` vaut `null` dans l'API, alors que le type front le déclarait optionnel : type corrigé (`string | null`).
  - L'alerte « échéances à générer » ne suivait pas la règle de l'API : elle se serait affichée pour toujours sur un bail encore actif dont la date de fin est passée, et elle ignorait le dernier mois d'un bail résilié. Corrigé (`coversMonth`, même règle que `findLeasesCovering`) et couvert par 6 tests de cas limites.
  - Ajout de `apps/api/tests/frontContract.test.ts` : il fige les champs que lisent les écrans. S'il casse, on met à jour les types et les données simulées du front.
- Création de `docs/ARCHITECTURE.md` (dossier d'architecture technique, modèle de données en Mermaid).
- Cache du navigateur : pas de service worker, et Vite sert les modules sans cache. Pas de risque de voir une ancienne version sur le port 5176. La seule « ancienne version » visible est celle des conteneurs sur le port 5175 (blocage AppArmor).

### 2026-11-20 (soir)
- Test de la phase 2 par Thomas à distance, via Tailscale (voir « Tester à distance »). Les conteneurs sur 5175/3001 sont encore ceux d'avant la phase 2 (blocage AppArmor).
- Phase 2 poussée sur `main`.
- Maquette du front faite par Thomas, sur le disque de la Freebox (partage SMB de la box ; chemin et accès notés hors du dépôt, dans la mémoire locale de Claude ; fichier principal `GestionLocative.jsx`). On la lit avec un conteneur jetable (`alpine` + `samba-client`), puisque `sudo` n'est pas disponible depuis Claude. Elle sert de référence pour le visuel et pour les écrans des phases suivantes (Interventions, Impôts, Documents, États des lieux…).
- Ensuite : reprendre l'habillage de la maquette (menu en groupes, `lucide-react`, composants) sur la branche `refonte-front`.

### 2026-11-20
- Reprise après une pause. La pile Docker locale était arrêtée depuis 3 mois (`web` redémarrait en boucle faute d'`api`) : relancée et reconstruite.
- Ajout des tests automatisés API et front, intégrés à la CI (service PostgreSQL) et à `npm run verify`.
- Bugs trouvés par les tests et corrigés :
  - suppression d'un bien → 500 (contrainte `Ownership`) ; les quotes-parts sont maintenant supprimées dans la même transaction ;
  - suppression d'un bien ou d'un locataire avec un bail résilié → 500 ; renvoie désormais 409 (l'historique est conservé) ;
  - création d'un bail sur un bien ou un locataire inexistant → 500 ; renvoie désormais 404 ;
  - le seed créait l'admin avec un id aléatoire alors que l'API utilise un `DEV_USER_ID` fixe : les biens créés étaient orphelins. Le seed utilise maintenant `DEV_USER_ID`.
- Port de dev Vite unifié sur 5175 (dans `vite.config.ts`). Suppression de `deploy-back.sh` / `deploy-front.sh`.
- Vérification locale de la pile en conteneurs (via nginx :5175) : accueil, liens profonds, lecture des données seed, création/suppression d'un bien, validation 400.
- Droit `workflow` ajouté au jeton GitHub (PAT dans `~/.git-credentials`, `gh` n'est pas installé) : commits `c3a6162` et `26f6b37` poussés sur `main`.
- Phase 2 développée : loyers, échéances avec prorata, encaissements, quittances PDF, page Paramètres (détails dans la section Phase 2). Commit local, pas encore poussé, en attendant un test de l'interface par Thomas.
- Docker : la reconstruction des images fonctionne, mais le remplacement des conteneurs est bloqué par AppArmor (Docker en snap). Pistes : `sudo snap restart docker`, puis `docker compose up -d --build` ; si ça ne suffit pas, `sudo systemctl reload apparmor` ou un redémarrage de la machine.

### 2026-11-18
- Reprise du projet dans Claude Code. Le code local a été poussé sur GitHub (commit `83cfd2f`).
- Mode de fonctionnement adopté : boucle courte en local, push quand c'est stable, capitalisation dans ce fichier, CI pour les images Docker.
- Vérifié : `apps/api` et `apps/web` compilent, et les deux images Docker se construisent en local.
- Ajout de la CI (`.github/workflows/ci.yml`), des `.dockerignore`, de `CLAUDE.md` et de `docs/AVANCEMENT.md`. Dans `docker-compose.yml`, les images sont nommées d'après GHCR.
