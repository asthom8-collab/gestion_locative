# Avancement du projet

> Point de reprise court, chargé à chaque session : le tenir **bref** (économie de contexte).
> Détails des phases livrées et journal : [HISTORIQUE.md](HISTORIQUE.md) (à consulter au besoin, à compléter en fin de session).
> Description technique (API, modèle de données, règles métier, tests) : [ARCHITECTURE.md](ARCHITECTURE.md).
> Guide utilisateur (fonctions, chaque onglet) : [GUIDE-UTILISATEUR.md](GUIDE-UTILISATEUR.md), à tenir à jour à chaque livraison.

## ▶ Reprise — état au 2026-12-01 : LMNP au réel testé et poussé ; suite : mise en ligne ou états des lieux (à choisir avec Thomas)

### Où en est le code
- `main` (= `origin/main`) : phases 2, 3 (rapprochement, fusionnée le 2026-11-26 en un seul commit, branche supprimée),
  4, 4 bis, Paiements, Documents. **Interventions** (2026-11-28, testées par Thomas). **Impôts lot 1** (2026-11-29, testé par Thomas, poussé). **Lot 2 emprunts** et guide utilisateur (2026-11-29, testés par Thomas, poussés). **Lot 3 déclarations** (2026-11-29, validé par Thomas sans revérifier chaque chiffre, poussé). **Lot 4 Pinel** et **fiche du bien** (2026-11-30, testés par Thomas, poussés). **LMNP au réel** (2026-11-30, testé par Thomas le 2026-12-01, poussé). Détail : HISTORIQUE.md. `npm run verify` : 194 tests API, 116 tests front.
  Migrations `20261125090000_rapprochement_bancaire`, `20261125220000_connexion_bancaire`, `20261128073312_interventions`, `20261128160000_depenses_regime_fiscal`, `20261129115801_emprunts` `20261129162916_foyer_fiscal`, `20261129201814_pinel` et `20261130111221_lmnp_reel`
  à appliquer (`npx prisma migrate deploy`) sur toute autre base (conteneurs compris : `api` et `web` redémarrent en boucle le 2026-11-28).

### Interventions (2026-11-28)
Page `/interventions` (menu Gestion), bloc sur la fiche du bail, lien sur chaque bien ; factures et devis joints (nouvelle
catégorie « Devis ») ; traitement fiscal calculé selon le régime du bien (règles : ARCHITECTURE.md § 5). Démo :
`npm run demo:interventions` (lancé sur la base de dev). Testées par Thomas, poussées.
- Règles de classement et simplifications à reprendre à l'étape Impôts : référentiel **Règles fiscales des travaux**
  (`/tax-rules`, menu Référentiels), à tenir à jour avec `lib/interventionTax.ts`. Local commercial pris en compte.

### Impôts (2026-11-28) — découpage dans PLAN-SUITE.md § 2
- **Au retour de Thomas** : choisir entre mise en ligne et états des lieux. Si « Erreur réseau » sur le front de test :
  l'API de dev (3002) est arrêtée, la relancer (voir plus bas).
- **LMNP au réel fait** (2026-11-30). Choix de Thomas : **son comptable** établit la liasse → l'application prépare
  le **dossier PDF du comptable** ; **reprise** de la dernière liasse (cumuls par composant, amortissements différés,
  déficits) ; **grille de composants proposée**, modifiable. Modèles `LmnpSetup` (ouverture) et `LmnpAsset`
  (immobilisations ; remplacent `LmnpEntry`, vide). Calcul du bien entier : amortissement linéaire prorata 360 j,
  limité au résultat (excédent différé, CGI 39 C), déficits 10 ans ; déclaration : 5NA / 5OA, 5NY / 5OY, 5GA à 5GJ
  (relues sur la 2042-C-PRO 2026). Meublé au réel : dépenses déduites en entier (charges refacturées dans les recettes).
  Onglet `/lmnp` (menu Finances), section 8 des Règles fiscales. Non fait : bilan 2033-A, regroupement de plusieurs
  meublés dans une liasse, option de déduction immédiate des frais d'acquisition, statut LMP (seulement signalé).
- **Incident du 2026-11-30** : Docker a redémarré (mise à jour) et arrêté tous les conteneurs, base comprise →
  « Erreur interne ». Relancer `docker compose up -d db` (la base n'a pas de redémarrage automatique).
- **Lot 4 fait** (2026-11-29) : investissement Pinel par bien (`PinelInvestment` : acte, achèvement, prix de revient,
  6 / 9 ans, prorogations, Pinel +), base plafonnée (5 500 €/m², 300 000 €, part du foyer), taux par année
  d'acquisition, échéancier, case de la 2042-RICI (vérifiée sur le formulaire 2026 : 1re année = montant de
  l'investissement, ensuite la fraction ; cases connues pour les revenus 2025 seulement). Métropole seulement ;
  plafonnement global de 10 000 € signalé, pas calculé.
- **Fiche du bien** (2026-11-30, demande de Thomas) : la tuile de l'onglet Biens ouvre `/properties/:id` (propriétaires,
  baux, documents, interventions, dépenses, emprunts, liens « Tout voir ») ; remplace les petits liens. Testée, poussée
  avec le lot 4.
- **Suite** : mise en ligne ou états des lieux (à choisir avec Thomas). **Test de bout en bout** de chaque module prévu en fin de parcours
  (décidé le 2026-11-29 : les chiffres du lot 3 n'ont pas été revérifiés un par un), voir PLAN-SUITE.md.
- **Lot 3 fait** (2026-11-29) : page Impôts → **déclaration de l'année** (cases 4BA / 4BB / 4BC / 4BE, 5NI / 5OI ;
  une colonne de la 2044 par bien, lignes dépliables ; avertissements ; **récapitulatif PDF**), sélecteur foyer ou
  copropriétaire d'un autre foyer, **foyer fiscal** de deux comptes (invitation, acceptation ; régime du déclarant 1).
  Vérifié sur les formulaires 2026 : cases micro-BIC **5NI / 5OI** (5ND supprimée), lignes 211 à 263 de la notice
  2044 ; intérêts avant location déduits (BOI-RFPI-BASE-20-80 § 280). Non suivis : 4BD, 213, 225, 224 bis
  (référentiel Règles fiscales § 7). Charges de copropriété : désormais déduites en entier (229), part non déductible
  l'année suivante (230). Pas de nouvelle démo : la déclaration s'appuie sur les démos existantes.
- **Lot 1 fait** : pages **Dépenses** (`/expenses`) et **Impôts** (`/taxes`, régime micro / réel du foyer par année),
  référentiel « Règles fiscales » (seuils par année). Le bien ne porte plus que sa nature (NU, PINEL, LMNP). Démo
  `npm run demo:depenses`. Testé par Thomas le 2026-11-29.
- **Décidé le 2026-11-29** : récapitulatif PDF case par case, par propriétaire (sélecteur), à hauteur des parts ;
  récapitulatif **par foyer fiscal** (relier les comptes d'un même foyer, déclarant 1 / 2). Détail : PLAN-SUITE.md § 2.
- **Lot 2 fait** (emprunts) : page **Emprunts** (`/loans`, menu Finances, lien sur chaque bien) ; import du tableau
  d'amortissement PDF avec aperçu et contrôles, « Nouveau tableau » d'un prêt, saisie manuelle en secours ; intérêts,
  assurance et frais par année, part de chaque propriétaire. Ses deux tableaux réels (`apps/api/storage/exemples/`,
  hors git, **ne jamais committer**) sont lus sans erreur. Démo `npm run demo:emprunts` (lancé sur la base de dev).
- **Guide utilisateur** écrit le 2026-11-29 (`docs/GUIDE-UTILISATEUR.md`) ; page Impôts : lien vers Emprunts.

### Phase 3 : choix de Thomas (2026-11-25)
Import de fichier **et** connexion automatique ; banque en **CSV seulement** ; **un compte commun** ; l'application
propose, Thomas valide (partiel = paiement partiel ; virement groupé réparti sur plusieurs échéances).
- [x] **Import CSV** (format détecté : en-tête, `;`/`,`, Débit/Crédit ou Montant, Windows-1252), sans doublon au réimport.
- [x] **Suggestions** (montant, libellé du bail `bankLabel` ou nom du locataire, date), « Tout valider » pour les sûres,
  choix manuel avec montants, Ignorer, Défaire. Règles : ARCHITECTURE.md § 5.
- [x] **Testé par Thomas** (2026-11-25) : import d'un vrai relevé CSV de sa banque principale (853 opérations, reconnu tel
  quel), rapprochements. Relevé ensuite **supprimé à sa demande** (opérations, 2 rapprochements défaits, 35 échéances
  créées par l'import) : la base de dev ne garde que la démo.
- [x] Validation en bloc : liste de ce qui sera validé, lignes décochables (demande de Thomas, 2026-11-25).
- [ ] **Connexion automatique** — banque principale de Thomas : un réseau mutualiste français. Solutions étudiées le 2026-11-25 :
  GoCardless fermé aux inscriptions ; API officielle de la banque réservée aux prestataires agréés (AISP) ; Powens, Tink, Bridge… offres
  pour entreprises, payantes ; Woob (lecture du site) fragile avec la double authentification. **Retenu : Enable
  Banking** (gratuit pour ses propres comptes, sa banque y est listée).
  Fait le 2026-11-25 : application PRODUCTION « Gestion locative » créée par l'API (le champ certificat de leur site
  refusait le PEM), clé dans `apps/api/secrets/` (ignoré), identifiant dans `apps/api/.env` (`ENABLE_BANKING_*`).
  Appel signé vérifié (200), application **inactive** tant qu'aucun compte n'est relié. Adresse de retour provisoire
  `https://localhost:5176/bank` (http refusé) ; confidentialité = URL du dépôt (page à écrire).
  Compte relié par Thomas dans le portail : application **active**.
- [x] **Connecteur** (2026-11-25) : bouton « Connecter la banque » sur le compte, accord sur le site de la banque, adresse
  de retour à recopier (`https://localhost…`, page en erreur : normal), choix du compte, synchronisation à la demande
  et toutes les 12 h, alerte avant l'expiration de l'accord (180 jours). Migration `20261125220000_connexion_bancaire`.
- [x] **Connexion réelle testée** avec une **2e banque** (compte sans loyers, pour essayer) : accord, session jusqu'au
  24/05/2027, lecture OK (2 opérations en 90 jours, avec référence, émetteur et motif). Relié pour l'instant au compte
  **« Démo — compte commun »** : `npm run demo:banque -- --supprimer` le supprimerait avec la connexion.
- [ ] Banque principale (compte des loyers) : reportée à la fin, à la demande de Thomas (2026-11-26).
- [x] **Leçons du test corrigées** (2026-11-26) : (1) l'import et la synchro ne génèrent plus d'échéances que pour les
  baux **déjà suivis**, à partir de leur 1re échéance (avant : 35 échéances dont 22 sur de vrais biens) ; (2) à la
  1re connexion d'un compte qui a déjà des opérations, avertissement (nombre, date de la dernière, conseil d'un compte à part).
- Plus tard : adresse de retour en https réelle (certificats Tailscale à activer dans la console + `tailscale serve`) ;
  pour les conteneurs, monter `apps/api/secrets/` et passer les `ENABLE_BANKING_*` dans `docker-compose.yml`.
- Idées notées : notification (ntfy/e-mail) quand un loyer est rapproché (la maquette prévoyait un SMS) ; rattacher
  les débits aux charges ou à la future comptabilité LMNP.

### Prochaines étapes, dans l'ordre
Plan détaillé proposé le 2026-11-26 : **[PLAN-SUITE.md](PLAN-SUITE.md)** (à valider avec Thomas, questions en fin de fichier).
1. ~~Interventions~~ (livrées) → 2. ~~Impôts~~ (lots 1 à 4 poussés) → 3. ~~LMNP au réel~~ (poussé le
   2026-12-01) → 4. Mise en ligne
   (VPS chez un hébergeur français, HTTPS, durcissement, sauvegardes) → 5. États des lieux (PDF, validation par les deux parties).
- Banque principale de Thomas : **pas de connexion** pour l'instant (données sensibles, à voir à la fin, une fois hébergé).

### Compte bloqué
`npm run reset-password -- <email>` dans `apps/api` : mot de passe provisoire (sans e-mail : liste des comptes).

### E-mail (SMTP)
Configuré dans `apps/api/.env` (Gmail, mot de passe d'application ; ignoré par git, **jamais dans le dépôt**). L'API ne
relit ce fichier qu'au démarrage. Pour les conteneurs : mêmes variables `SMTP_*` dans le `.env` de la racine. L'e-mail part à l'adresse du compte (Paramètres → Identité), qui est aussi l'identifiant.

### Relancer l'environnement de test à distance (Tailscale)
```bash
docker compose up -d db                                   # base de dev (port 5433)
cd apps/api && PORT=3002 npm run dev                      # API de dev (code de la branche courante)
cd apps/web && API_URL=http://localhost:3002 npx vite --port 5176 --strictPort --host <IP_TAILSCALE>
```
Ouvrir `http://<IP_TAILSCALE>:5176` (adresse : `tailscale ip -4`), compte `admin@local.dev` / `changeme`.
Sur une autre base : `npx prisma migrate deploy` dans `apps/api`.

### Décisions en attente (à poser à Thomas le moment venu)
- Impôts : **décidé (2026-11-28)** : répartition au jour selon les quotes-parts datées ; micro / réel par foyer et par
  année (fait) ; emprunts par import du tableau d'amortissement PDF (plusieurs prêts par bien).
- Interventions, colocation, dépôt de garantie, autres types de bien et régimes de la maquette : nouveaux modèles (ARCHITECTURE.md § 4.3).
- Purge des anciens commits sur GitHub (`5424658`, `44e1a9c`) : demande au support GitHub si Thomas le souhaite.

### Points d'attention
- **Avant la mise en ligne** : changer le mot de passe (faible, de dev) du compte de Thomas, communiqué en clair à Claude le
  2026-11-28, et purger les transcriptions de session qui le contiennent.
- Dev (API 3002) et conteneurs partagent la **base** mais pas les **fichiers** (`apps/api/storage` contre le volume
  `app_storage`) : un document ou une quittance créé d'un côté s'ouvre en 404 de l'autre. Copie au besoin :
  `docker compose cp apps/api/storage/documents api:/app/storage/`.
- Avant une exposition sur Internet : HTTPS puis `COOKIE_SECURE=true`, limitation des tentatives de connexion, en-têtes de sécurité dans nginx.
- Racine : `package.json` contient des devDependencies inutilisées (`typescript ^7`, `@types/node ^26`), à nettoyer.
- Plus tard : envoi des quittances par e-mail (`Receipt.sentAt`, possible une fois le SMTP en place), reçu pour un paiement partiel.

### Règles à garder en tête
- Dépôt **public** : aucun détail du réseau, de la famille ou des locataires dans le dépôt (placeholders `<IP_TAILSCALE>`).
- `sudo` impossible depuis Claude : pour un outil manquant, passer par un conteneur Docker jetable.
- La maquette de Thomas est sur le partage de la box : chemin dans la mémoire locale de Claude, pas ici.

### Feuille de route
| Phase | Contenu | État |
|---|---|---|
| 2 | Loyers et quittances PDF | livrée |
| 4 / 4 bis | Charges, régularisation, IRL / notifications, trimestres, quotes-parts datées | livrées |
| 3 | Rapprochement bancaire (import CSV, suggestions) / connexion automatique | en test / à faire |
| 5 | LMNP au réel (LmnpSetup, LmnpAsset ; dossier du comptable) | livrée |
| US-04 | Documents (Document) | livrée |
| US-22 à 25 | États des lieux (Inventory*) | à faire |
