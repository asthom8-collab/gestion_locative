# Guide utilisateur

Ce guide présente l'application de gestion locative du point de vue du propriétaire : ce qu'elle fait, et à quoi
sert chaque onglet du menu. La description technique est dans [ARCHITECTURE.md](ARCHITECTURE.md).

> État au 2026-11-30. Pas encore disponible : les états des lieux (voir [AVANCEMENT.md](AVANCEMENT.md)).

## Sommaire

1. [Les grandes fonctions](#1-les-grandes-fonctions)
2. [Premiers pas](#2-premiers-pas)
3. [Le menu, onglet par onglet](#3-le-menu-onglet-par-onglet)
   - [Tableau de bord](#tableau-de-bord)
   - Patrimoine : [Biens](#biens) · [Propriétaires](#propriétaires) · [Locataires](#locataires) · [Locations](#locations-et-fiche-du-bail)
   - Finances : [Loyers et quittances](#loyers-et-quittances) · [Paiements](#paiements) · [Synchro bancaire](#synchro-bancaire) · [Charges](#charges) · [Dépenses](#dépenses) · [Emprunts](#emprunts) · [Impôts](#impôts) · [LMNP au réel](#lmnp-au-réel)
   - Gestion : [Interventions](#interventions) · [Documents](#documents)
   - Référentiels : [Indices IRL](#indices-irl) · [Règles fiscales](#règles-fiscales)
   - [Notifications](#notifications) · [Paramètres](#paramètres)
4. [Le déroulé d'une année](#4-le-déroulé-dune-année)
5. [Bon à savoir](#5-bon-à-savoir)

## 1. Les grandes fonctions

| Fonction | Ce que fait l'application | Onglets |
|---|---|---|
| **Patrimoine** | Les biens, leurs propriétaires avec leurs quotes-parts datées, les locataires et les baux. | Biens, Propriétaires, Locataires, Locations |
| **Loyers** | Elle génère les échéances chaque mois, enregistre les encaissements et établit les quittances en PDF signées. | Loyers et quittances, Paiements |
| **Banque** | Elle importe les relevés (CSV) ou les lit directement à la banque, puis propose de rapprocher chaque virement de son loyer. Vous validez. | Synchro bancaire |
| **Révision du loyer** | Elle calcule le loyer révisé selon l'IRL à la date anniversaire du bail, vous prévient à l'avance et prépare l'avis en PDF. | Fiche du bail, Indices IRL, Notifications |
| **Charges** | Elle enregistre les charges récupérables réelles et calcule la régularisation de chaque locataire au prorata de son occupation, avec le décompte en PDF. | Charges, fiche du bail |
| **Travaux et dépenses** | Elle suit les interventions et les dépenses du propriétaire, et donne leur traitement aux impôts selon le régime. | Interventions, Dépenses, Règles fiscales |
| **Emprunts** | Elle lit le tableau d'amortissement PDF de la banque et donne, pour chaque année, les intérêts, l'assurance et les frais, ainsi que votre part déductible. | Emprunts |
| **Impôts** | Elle prépare la déclaration de l'année, case par case, à hauteur des parts (2044, 2042, 2042-C-PRO, réduction Pinel en 2042-RICI), avec un récapitulatif PDF, pour votre foyer ou pour un copropriétaire. Elle tient le régime du foyer (micro ou réel) par année. | Impôts |
| **LMNP au réel** | Pour un meublé au réel, elle tient les immobilisations et les amortissements, calcule le résultat (amortissements différés, déficits reportés) et prépare le dossier PDF du comptable qui établit la liasse 2031 / 2033. | LMNP au réel, Impôts |
| **Documents** | Elle range les baux, diagnostics, factures, quittances et tableaux de prêt, par bien et par bail. | Documents |

**Copropriété.** Un bien peut appartenir à plusieurs personnes, chacune avec sa quote-part et ses dates de
détention. Tous les propriétaires d'un bien en voient tout le contenu et ont les mêmes droits. Les montants qui
comptent aux impôts (charges, intérêts d'emprunt) sont répartis jour par jour selon les quotes-parts.

## 2. Premiers pas

1. **Connexion.** Il n'y a pas d'inscription libre : un administrateur crée votre compte avec un mot de passe
   provisoire, à changer à la première connexion.
2. **Paramètres.** Saisissez votre identité et votre adresse, qui figurent sur les quittances. Ajoutez votre
   signature (une image) si vous le souhaitez, puis réglez les notifications.
3. **Biens.** Créez vos biens. Si vous en détenez un avec d'autres personnes, indiquez les quotes-parts dans
   **Propriétaires**.
4. **Locataires**, puis **Locations** : créez le bail en reliant un bien vacant à un locataire.
5. **Loyers et quittances** : « Générer le mois » crée les échéances. Le suivi d'un bail commence là.
6. Ensuite, au fil de l'eau : encaissements (à la main ou par la banque), charges, dépenses, interventions,
   emprunts et documents.

Une démonstration est disponible sur la base de test : les biens dont le nom commence par « Démo » montrent chaque
fonction avec des données fictives.

## 3. Le menu, onglet par onglet

Sur ordinateur, le menu est dans la barre latérale. Sur mobile, la barre du bas donne Accueil, Biens, Locations et
Loyers, et le bouton « Plus » donne le reste. La cloche, en haut, mène aux notifications.

### Tableau de bord

C'est la vue d'ensemble du mois choisi :
- **Indicateurs** : biens loués et vacants, revenus du mois, nombre de loyers payés.
- **Alertes et rappels** :
  - loyers en retard ;
  - échéances du mois à générer ;
  - bail qui arrive à son terme ;
  - révision du loyer à faire ;
  - régularisation des charges à refaire.

  Chaque alerte mène à l'écran où on la traite.
- **Suivi mensuel** : l'état de chaque échéance du mois (payée, partielle, en attente, en retard).

### Biens

C'est la liste de vos biens. Pour chacun, vous saisissez :
- le nom ;
- l'adresse ;
- le type (appartement, maison, local commercial…) ;
- la surface ;
- la **nature fiscale** : location nue, Pinel ou meublé (LMNP) ;
- le **trimestre IRL** de référence du bail.

Chaque tuile affiche les propriétaires du bien et l'historique de ses locataires, avec les périodes de vacance. Un clic
sur la tuile ouvre la **fiche du bien** : ses propriétaires, ses locations, puis ses derniers documents, interventions,
dépenses et emprunts. Chaque bloc a un lien « Tout voir » vers l'onglet correspondant, filtré sur le bien.

Un bien qui a déjà eu un bail ne peut pas être supprimé, pour garder l'historique.

### Propriétaires

Pour chaque bien, l'écran indique qui le détient, avec quelle quote-part, et depuis ou jusqu'à quand. Chaque
propriétaire a un statut : actuel, ancien ou à venir. « Modifier » permet de :
- ajouter un copropriétaire (il doit avoir un compte) ;
- changer les quotes-parts ;
- dater une vente ou une donation.

À chaque date, la somme des quotes-parts doit faire 100 %, sans trou ni chevauchement. Vous ne pouvez pas vous
retirer vous-même d'un bien. Un ancien propriétaire garde l'accès à l'historique.

Les quotes-parts servent :
- aux quittances : tous les bailleurs y figurent, à la date de la période ;
- à la répartition des charges et des intérêts d'emprunt ;
- plus tard, au récapitulatif des impôts.

### Locataires

Il y a deux onglets : **En cours** et **Anciens et sans bail**. Pour chaque locataire : nom, prénom, e-mail,
téléphone, et l'historique de ses baux. Un locataire qui a eu un bail ne peut pas être supprimé.

### Locations et fiche du bail

**Locations** liste les baux. « Nouveau bail » relie un bien vacant à un locataire. Le formulaire demande :
- le type de bail ;
- la date de début ;
- le loyer hors charges et la provision sur charges ;
- le jour d'échéance du loyer, entre le 1 et le 28.

Un bien n'a qu'un bail actif à la fois.

La **fiche du bail** (clic sur un bail) contient :
- **Conditions** du bail. « Modifier le bail » change :
  - le loyer et les charges, qui ne s'appliquent qu'aux échéances générées ensuite ;
  - l'IRL de référence ;
  - le **libellé du virement**, c'est-à-dire le texte qui apparaît sur le virement du locataire et sert au
    rapprochement bancaire.
- **Révision du loyer (IRL)**. Elle est possible une fois par an, à partir de la date anniversaire. L'application
  propose le loyer maximum (loyer × nouvel IRL / IRL de référence) ; vous pouvez appliquer moins. L'avis de révision
  se télécharge en PDF. Les échéances non payées concernées sont recalculées, au prorata si la révision tombe en
  cours de mois. Seule la dernière révision peut être annulée.
- **Régularisation des charges**. Elle se fait une fois par an, à partir des charges réelles saisies dans Charges.
  L'application calcule :
  - la part du locataire, selon les jours occupés ;
  - les provisions déjà versées ;
  - le solde à réclamer ou à rembourser.

  Elle suggère aussi une nouvelle provision mensuelle, et le décompte se télécharge en PDF. Si une charge change
  après coup, un bandeau « Régularisation à refaire » apparaît, avec « Voir et mettre à jour ».
- **Échéances et quittances** du bail, année par année.
- **Interventions pendant le bail** et **Documents du bail**.
- **Résilier le bail** : vous indiquez la date de fin, incluse. Le dernier mois est compté au prorata.

### Loyers et quittances

C'est l'écran du mois, avec les flèches « Mois précédent » et « Mois suivant » :
- **Générer le mois** crée une échéance pour chaque bail actif. Le montant est calculé au prorata si le bail
  commence ou finit dans le mois. Les montants sont ensuite figés.
- **Indicateurs** : attendu, encaissé, impayés.
- **Encaisser** : vous saisissez la date et le montant reçu. Un montant inférieur donne un **paiement partiel**.
  « Modifier le paiement » et l'annulation restent possibles, sauf pour un paiement qui vient de la banque : il faut
  alors le défaire dans Synchro bancaire.
- **Établir la quittance** : seulement pour un loyer payé en entier, et si l'adresse de chaque propriétaire est
  renseignée. Le PDF comprend tous les bailleurs, avec leur signature ou un espace pour signer. Modifier ou annuler
  le paiement supprime la quittance.

Une échéance non payée dont la date est passée apparaît **en retard**.

### Paiements

Ce sont les encaissements de l'année, avec un filtre par bien et les indicateurs attendu, encaissé, reste à encaisser
et nombre de loyers. Deux vues :
- les encaissements, exportables en CSV ;
- **À relancer** : les loyers en retard et les paiements partiels.

### Synchro bancaire

C'est le rapprochement entre les opérations du compte bancaire et les loyers. **L'application propose, vous
validez** : rien n'est rapproché sans votre accord.

- **Comptes** : un compte peut être renommé ou supprimé. Il y a deux façons d'y faire entrer les opérations :
  - **Importer un relevé CSV**. Le format est reconnu automatiquement, et réimporter un relevé qui chevauche le
    précédent ne crée pas de doublon.
  - **Connecter la banque** :
    1. vous choisissez votre banque ;
    2. vous donnez votre accord sur le site de la banque ;
    3. vous recopiez l'adresse de retour ;
    4. vous choisissez le compte.

    Les opérations sont ensuite relevées toutes les 12 heures, ou à la demande. L'accord expire au bout de 180
    jours ; une alerte prévient avant l'échéance.
- **À rapprocher** : l'application associe chaque encaissement à l'échéance qui lui correspond le mieux. Elle tient
  compte du montant, du libellé du virement du bail ou du nom du locataire, et de la date. Ce qu'elle peut faire :
  - **Tout valider** traite les correspondances sûres, après une liste de contrôle où vous pouvez décocher des
    lignes.
  - Un virement groupé peut être réparti sur plusieurs échéances.
  - « Autre échéance… » sert à choisir vous-même l'échéance et le montant.
  - « Ignorer » écarte une opération qui n'est pas un loyer.
- **Rapprochés** : ce qui a été validé. « Défaire » annule un rapprochement.
- **Ignorés** et **Débits** : ce qui n'est pas un loyer.

L'import ne crée d'échéances que pour les baux déjà suivis dans Loyers : un vieux relevé ne fait pas apparaître de
faux retards.

### Charges

Ce sont les charges récupérables réelles de l'année, par bien : eau, ordures ménagères, entretien des parties
communes… Chaque charge a un libellé, un montant et une période, soit l'année entière, soit un trimestre.

- Elles alimentent la **régularisation** de chaque bail (voir la fiche du bail). Le locataire paie selon ses jours
  d'occupation ; la vacance reste au bailleur.
- Si le bien a changé de propriétaire en cours d'année, la charge est répartie entre les propriétaires selon les
  jours de détention. Mieux vaut alors saisir les charges par trimestre.
- Un badge signale une régularisation à refaire, avec un lien vers le bail concerné.

### Dépenses

Ce sont les dépenses du propriétaire, hors travaux. Pour chaque dépense : catégorie, montant, date et bien. Le
justificatif peut être joint ; il est rangé dans les documents du bien.

Les catégories :
- **Taxe foncière** : indiquez la part non déductible, la taxe d'enlèvement des ordures ménagères (TEOM) ;
- **Assurance du bien** : propriétaire non occupant (PNO), loyers impayés ;
- **Frais de gestion** : agence, comptable, frais de procédure ;
- **Charges de copropriété** : la provision payée au syndic se déduit en entier l'année du paiement. Indiquez la
  part non déductible ou récupérable (arrêté des comptes) : elle est réintégrée l'année suivante (2044, ligne 230) ;
- **Assurance emprunteur** souscrite à part de la banque ;
- **Autre**.

L'écran propose des filtres (bien, catégorie, année) et trois totaux : payé, déductible, part non déductible. Le
**traitement fiscal** de chaque dépense dépend du régime de votre foyer l'année de la dépense :
- déductible des revenus fonciers ou charge du meublé, au réel ;
- rien, au micro.

### Emprunts

Ce sont les prêts qui financent vos biens. Un bien peut en avoir plusieurs (prêt principal, PTZ…).

- **Importer un tableau** :
  1. vous choisissez le bien financé et le tableau d'amortissement en PDF de la banque ;
  2. l'application montre ce qu'elle a lu : banque, référence, montant, taux, phases (préfinancement, différé,
     amortissement) et cumul par année ;
  3. vous enregistrez.

  L'application fait d'abord ses **contrôles** : rangs qui se suivent, capital restant dû cohérent, totaux d'intérêts
  de chaque période égaux à la somme des lignes. Une erreur bloque l'enregistrement ; un avertissement le laisse
  passer. Le PDF est rangé dans les documents du bien. Les noms des emprunteurs ne sont pas lus.
- **Saisir un prêt sans tableau** : pour un prêt à taux fixe, sans PDF. Vous saisissez le montant, le taux, la durée,
  la première échéance et l'assurance mensuelle. L'application affiche l'échéance qu'elle calcule et crée les
  échéances. L'import du tableau reste plus juste.
- **Filtres** : bien et année. **Totaux de l'année** : intérêts, assurance et frais, et **votre part
  déductible**.
- **Fiche du prêt** :
  - les caractéristiques ;
  - le tableau par année : échéances, intérêts, assurance et frais, capital remboursé, restant dû au 31/12, votre part
    déductible ;
  - le lien vers le PDF ;
  - Modifier ;
  - Supprimer ;
  - **Nouveau tableau** : quand la banque envoie un tableau révisé (renégociation, remboursement anticipé), il
    remplace les échéances.

Chaque échéance compte pour l'année de sa date. Votre part suit votre quote-part dans le bien à cette date. Les
intérêts, l'assurance et les frais ne se déduisent qu'au réel. L'assurance emprunteur souscrite hors de la banque se
note dans Dépenses.

### Impôts

C'est la préparation de la déclaration de revenus, à hauteur de vos parts. Quatre blocs :

**1. Déclaration des revenus.** Vous choisissez l'année de revenus (par défaut, celle qui se déclare cette année) et
pour qui : votre foyer, ou un copropriétaire d'un autre foyer (voir plus bas). L'écran donne :
- **Les cases à remplir** sur la déclaration en ligne :
  - **2042** : 4BE (micro-foncier), 4BA (revenus fonciers au réel), 4BB et 4BC (déficit) ;
  - **2042-C-PRO** : 5NI (déclarant 1) et 5OI (déclarant 2) pour la location meublée au micro-BIC ; au réel,
    5NA / 5OA (bénéfice) ou 5NY / 5OY (déficit), et 5GA à 5GJ pour les déficits des années passées (onglet LMNP au réel) ;
  - **2042-RICI** : la réduction Pinel (voir le bloc 2).
- **Les points à vérifier** : seuil du micro dépassé, intérêts payés avant la location, déficits des années passées
  (case 4BD) à reprendre de votre avis d'impôt, lignes à contrôler.
- **Une colonne de la 2044 par bien** en location nue ou Pinel : loyers (211), frais de gestion (221, 222),
  assurance (223), travaux (224), taxe foncière (227), copropriété (229, 230), intérêts d'emprunt (250) et résultat
  (263). Un clic sur une ligne montre ce qui la compose. Les lignes à zéro sont masquées.
- **La location meublée** : au micro-BIC, les recettes de chaque bien ; au réel, son compte de résultat (recettes,
  charges, amortissements déduits, bénéfice ou déficit), calculé dans l'onglet LMNP au réel ; et la part de chaque déclarant.
- **La réduction Pinel** de l'année : période, base, taux, réduction et montant à déclarer.
- **Récapitulatif PDF** : le même contenu, case par case, à garder ou à transmettre.

Chaque montant compte l'année de sa date (encaissement du loyer, paiement de la dépense, échéance du prêt), avec votre
quote-part à cette date. Le récapitulatif est une aide à vérifier, pas un formulaire officiel.

**Pour un copropriétaire d’un autre foyer** (bien en indivision) : choisissez son nom
dans « Pour ». Vous obtenez ses chiffres sur les biens que vous détenez ensemble, à sa quote-part. Son régime n'étant
pas connu de l'application, il reporte la ligne 211 en 4BE s'il est au micro-foncier, ou la colonne sur sa 2044 s'il
est au réel. Transmettez-lui le PDF.

**2. Réduction Pinel** (si vous avez un bien de nature Pinel). Pour chaque bien Pinel, « Renseigner » l'investissement :
date de l'acte (en VEFA, la signature de l'acte), date d'achèvement (à laisser vide pendant la construction), prix de
revient du logement entier (prix, frais de notaire et d'acquisition), engagement de location (6 ou 9 ans), prorogations
de 3 ans, et la case Pinel + le cas échéant. L'application calcule la base (plafonds de 5 500 €/m² et de 300 000 €, à
hauteur de votre part), le taux selon l'année d'acquisition, et l'échéancier de la réduction année par année.

Dans la déclaration, la première année d'une période, la case de la 2042-RICI reçoit le **montant de l'investissement**
(l'administration calcule la réduction) ; les années suivantes, la **fraction de réduction** de l'année. Les numéros de
case changent chaque année : ils ne sont connus que pour les revenus 2025 ; sinon la page indique « à repérer ». Le
plafonnement global des avantages fiscaux (10 000 € par foyer) est à vérifier vous-même.

**3. Foyer fiscal.** Si vous déclarez à deux (mariage, Pacs) et que l'autre déclarant a son propre compte, reliez vos
comptes :
1. vous saisissez l'e-mail de connexion de l'autre déclarant et l'invitez ; vous devenez déclarant 1 ;
2. l'autre déclarant accepte l'invitation depuis sa page Impôts.

Ensuite, la déclaration réunit les biens des deux déclarants, et le choix micro / réel du déclarant 1 s'applique à tout
le foyer, dans tous les écrans. Chacun voit les chiffres fiscaux de l'autre. « Quitter le foyer » défait le lien :
chacun retrouve ses propres choix.

**4. Régime de votre foyer fiscal**, par année de revenus. Il se choisit séparément pour les **revenus fonciers**
(micro-foncier ou réel) et pour la **location meublée** (micro-BIC ou réel). Le choix vaut pour les années suivantes,
jusqu'au prochain changement. Sans choix, l'application retient le réel en foncier et le micro-BIC en meublé. Un bien
Pinel impose le réel à tous les revenus fonciers du foyer.

**Pas encore géré** : le Pinel outre-mer, les meublés de tourisme, la rénovation énergétique (ligne 224 bis) et les
déficits fonciers des années passées (case 4BD).

### LMNP au réel

Pour un bien de nature « Location meublée (LMNP) » quand votre foyer est au **réel** en meublé (choix sur la page
Impôts). La liasse 2031 / 2033 se dépose par télédéclaration ; votre comptable l'établit, l'application lui prépare le
dossier. Les montants sont ceux du bien entier, comme sur la liasse ; la part de votre foyer va dans la déclaration.
Choisissez l'année en haut de la page (pastilles). Pour chaque meublé :

1. **Ouvrir le suivi.** Indiquez la première année que l'application calcule (en général, l'année à déclarer). Les
   années d'avant restent celles de vos liasses déposées : reprenez de la dernière les **amortissements réputés
   différés** et les **déficits** encore reportables, année par année. Pour un bien qui passe au réel, laissez-les à zéro.
2. **Répartir le prix du bien.** Saisissez le prix d'acquisition frais compris, la date de mise en location et le
   mobilier : l'application propose une grille (terrain 15 %, non amortissable ; gros œuvre 50 % sur 50 ans ; façade et
   toiture 10 % sur 25 ans ; installations 15 % sur 20 ans ; agencements 10 % sur 10 ans ; mobilier sur 7 ans). Ouvrez
   ensuite chaque composant pour ajuster montant et durée, et saisir les **amortissements déjà pratiqués** (dernière liasse).
3. **Immobiliser les travaux.** Les travaux d'amélioration saisis dans Interventions ne sont pas des charges : le bouton
   « Immobiliser » en fait une immobilisation amortie sur 10 ans (durée modifiable).
4. **Lire le résultat.** Recettes, charges (dépliables), résultat avant amortissements, amortissements déduits et
   différés, bénéfice ou déficit, et la case de la 2042-C-PRO. L'amortissement ne peut pas créer de déficit : ce qui
   dépasse le résultat est différé, sans limite de durée. Un déficit se reporte 10 ans, sur les seules locations meublées.
5. **Dossier pour le comptable** : le PDF reprend la synthèse, le compte de résultat détaillé, le tableau des
   immobilisations et des amortissements, les déficits et la reprise, avec les points à vérifier.

En meublé au réel, les dépenses se déduisent en entier (taxe d'ordures ménagères et charges récupérables comprises),
car les charges que vous refacturez au locataire sont comptées dans les recettes. Les chiffres de la liasse établie par
le comptable font foi : reportez-les s'ils diffèrent.

### Interventions

Ce sont les travaux sur les biens, faits par un professionnel ou par vous-même. Chaque intervention indique :
- le bien, et le bail en cours, proposé selon la date ;
- le type et la date ;
- le coût et qui le paie (propriétaire, locataire, assurance) ;
- le statut : prévue ou faite ;
- la **nature fiscale** : entretien, réparation, amélioration, construction ou agrandissement. Une aide explique
  chaque nature.

Les **factures et devis** se joignent à l'intervention. Pour des travaux faits vous-même, seul le coût des
matériaux compte : votre main-d'œuvre n'est jamais déductible.

L'écran propose des filtres (bien, type, année) et des totaux : dépenses à votre charge, déductible, à amortir,
prévues. Le **traitement fiscal** se calcule selon la nature du bien et le régime de votre foyer : déductible, non
déductible, à amortir (meublé au réel), ou rien au micro.

### Documents

Ce sont les documents rangés par bien et par bail :
- **Tuiles** des biens et des baux, en cours ou terminés, avec le nombre de documents de chacun.
- **Dossier** d'un bien ou d'un bail : documents classés par type (contrat, état des lieux, assurance, photos,
  diagnostics, titre de propriété, taxe foncière, factures, devis, tableau d'amortissement…), avec un filtre par
  type.
- **Actions** : ajouter (en choisissant le type), ouvrir, télécharger, renommer, supprimer.

Les justificatifs joints depuis Dépenses, Interventions et Emprunts arrivent ici aussi. Tous les propriétaires du
bien voient ses documents.

### Indices IRL

C'est l'indice de référence des loyers publié par l'INSEE, qui sert aux révisions. Les valeurs sont importées
automatiquement chaque jour. Pour chaque trimestre, l'écran donne la valeur, l'évolution sur un an, la source et la
date de publication. « Vérifier maintenant » relance l'import. En secours, une valeur peut être saisie à la main ;
la valeur officielle la remplace dès sa publication.

### Règles fiscales

C'est le référentiel de ce que l'application applique :
- le choix micro ou réel par foyer ;
- les natures de travaux et leur traitement selon le régime ;
- les dépenses ;
- les cas particuliers, comme le local commercial ou les travaux faits soi-même ;
- les **seuils et taux par année** ;
- d'où vient chaque ligne de la déclaration, les taux de la réduction Pinel et les règles du meublé au réel
  (amortissements, déficits) ;
- les simplifications connues et les sources officielles, avec leur date de relecture.

À consulter en cas de doute sur un classement.

### Notifications

On y accède par la cloche, qui indique le nombre de notifications non lues. Vous y trouvez :
- les rappels avant la date anniversaire d'un bail, avec le loyer révisé maximum et votre quote-part ;
- les alertes de régularisation à refaire.

Le bloc « Prochains rappels » montre ce qui arrive. « Vérifier maintenant » relance la recherche, et « Tout marquer
comme lu » vide la liste.

### Paramètres

On y accède par « Compte / Profil » :
- **Identité du bailleur** : nom, prénom, adresse (obligatoire pour les quittances) et e-mail, qui sert d'identifiant
  et reçoit les notifications.
- **Signature** : une image apposée sur les quittances et les courriers. La changer ne modifie pas les quittances déjà
  établies.
- **Mot de passe** : le changer ferme vos autres sessions.
- **Notifications** :
  - le délai de prévenance avant l'anniversaire du bail (60 jours par défaut) ;
  - l'envoi par e-mail, sur ntfy (application de notification sur téléphone) ou par SMS Free Mobile ;
  - « Envoyer un essai ».
- **Comptes** (administrateur seulement) : créer un compte avec un mot de passe provisoire, changer un rôle,
  réinitialiser un mot de passe, supprimer un compte. L'administrateur ne voit pas les biens des autres.

## 4. Le déroulé d'une année

| Quand | Quoi | Où |
|---|---|---|
| Chaque début de mois | Générer les échéances du mois | Loyers et quittances |
| Au fil du mois | Rapprocher les virements, ou encaisser à la main ; établir les quittances | Synchro bancaire, Loyers |
| Chaque mois | Relancer les retards et les partiels | Paiements |
| À l'anniversaire d'un bail | Réviser le loyer (rappel reçu à l'avance), envoyer l'avis | Notifications, fiche du bail |
| À réception d'une facture | Saisir la dépense ou l'intervention, joindre le justificatif | Dépenses, Interventions |
| En début d'année | Saisir les charges réelles de l'année passée, faire la régularisation de chaque bail, envoyer le décompte | Charges, fiche du bail |
| Début d'année (meublé au réel) | Immobiliser les travaux de l'année, vérifier les immobilisations, envoyer le dossier PDF au comptable | LMNP au réel |
| Avant la déclaration (avril–mai) | Vérifier le régime du foyer ; importer le tableau de prêt à jour ; contrôler loyers, dépenses et intérêts de l'année ; télécharger le récapitulatif et reporter les cases (meublé au réel : chiffres de la liasse) | Impôts, Emprunts, Dépenses |

## 5. Bon à savoir

- **Rien n'est rapproché ni déclaré sans vous** : l'application propose, vous validez.
- **Chacun voit son régime.** Le traitement fiscal affiché est celui du foyer de la personne connectée, si bien que
  deux copropriétaires peuvent voir des montants différents.
- **Les montants générés sont figés.** Changer le loyer d'un bail ne modifie pas les échéances déjà générées, sauf
  lors d'une révision IRL, qui recalcule les échéances non payées.
- **Les erreurs s'affichent à l'écran**, en haut de la page ou dans la fenêtre ouverte, qui reste ouverte pour
  corriger la saisie.
- **Compte bloqué** : un administrateur peut réinitialiser le mot de passe (voir CLAUDE.md, `reset-password`).
