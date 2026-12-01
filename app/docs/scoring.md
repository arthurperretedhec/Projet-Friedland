# Moteur de score (phase 2, F6)

Statut : moteur et tests écrits le 2026-11-20 sur la branche `arthur/scoring-engine` (Arthur Perret).
Règles, poids et seuils validés par Arthur le 2026-11-20 ; **à soumettre au groupe** (la liste
définitive des critères n'est pas encore validée par l'équipe). Branché sur la vraie base de Simon le
2026-11-25 (branche `arthur/connect-real-data`, voir « Branchement sur la vraie base »).

## Critères v2 : configuration par défaut depuis le 2026-11-25

Codés sur la branche `arthur/criteria-v2` (proposition D), **à valider par le groupe**. Les critères
v1 (35 / 35 / 20 / 10, décrits plus bas dans « Règles ») restent dans le code et dans
`SCORING_CONFIG_V1` (config.py), pour comparer et pour leurs tests.

**Pourquoi** : sur la vraie base, la VE n'est publiée que pour 22 stratégies sur 153, et la taille et
l'année du dernier fonds ne le sont jamais. G2, G3 et G4 donnaient donc presque le même nombre de points
à tout le monde (42 stratégies ex æquo à 67,5 pour le LBO d'exemple, 41 avant la traduction de
`family_succession`). La v2 n'utilise que des
colonnes remplies.

### Critères éliminatoires : inchangés (E1 à E4)

#### Tickets (E2, E3) : base, puis classeur des tickets (depuis le 2026-11-29)

Règle validée par Arthur le 2026-11-29 (`app/logic/scoring/real_data.py`, `ticket_for_strategy`).
Source du ticket d'une stratégie, dans cet ordre :

1. **`strategies.csv`** si une borne est remplie (`equity_ticket_min_eur_m` / `_max_eur_m`) ;
2. sinon le ticket du **classeur** `data/fund_tickets.csv` (onglet « Tickets » d'Alexandre) de la
   même société (`fund_id`) dont le `label` correspond au nom de la stratégie : **label identique**
   (majuscules et espaces ignorés), sinon **label approché** (l'un contient l'autre, comme
   `choose_ticket`). Correspondances approchées aujourd'hui : « PAI Mid-Market » pour « PAI
   Mid-Market Fund », « RAISE Invest » pour « RAISE Invest - Evergreen Growth Equity », « RAISE
   Impact » pour « RAISE Impact - Sustainable Small / Midcap ». **Label approché ambigu** (plusieurs
   labels de la société contiennent le nom, ou y sont contenus) : on ne choisit pas (décision
   d'Arthur, 2026-11-29) et on passe à l'étape 3 ; aucun cas aujourd'hui ;
3. sinon le **ticket général** de la société (ligne au `label` vide) ;
4. sinon **donnée manquante**, comme avant. Le ticket d'une **autre** stratégie de la société n'est
   jamais appliqué (par exemple « Sodero - Capital Développement » 0,5–10 n'est pas appliqué à
   « Sodero - Capital Transmission »).

**Tolérance** : les tickets retenus sont indicatifs ; le fonds passe si
**0,75 × minimum retenu ≤ ticket ≤ 1,25 × maximum retenu** (toutes sources, base comprise). Les
bornes élargies sont données au moteur ; `annotate_ticket_sources` réécrit ensuite les
explications E2 / E3 et les raisons d'exclusion avec la **borne publiée**, la tolérance et la
**source**, par exemple :

- « Ticket of €25m ≤ published maximum €20m × 1.25 = €25m (tolerance); source: tickets workbook,
  general ticket of ARLANE. »
- « Maximum ticket: Ticket of €80m above published maximum €10m × 1.25 = €12.5m (tolerance);
  source: tickets workbook, ticket labelled "Sodero - Capital Développement". »

Sources affichées : `Friedland base (strategies.csv)` ; `tickets workbook, ticket labelled "…"` ;
`… (approximate match with "…")` ; `tickets workbook, general ticket of <société>`. Un ticket
`to_confirm = yes` (source tierce) est utilisé, avec l'alerte « Ticket size: third-party source to
confirm (<lien>). » : **4 tickets à confirmer, dont 3 utilisés** (Butler, Elaïs, Yotta pour ses 2
stratégies) ; celui d'EPF Partners (`fund-045`) n'est rattaché à aucune stratégie de la base.

**Une seule borne dans la base** : la règle 1 garde `strategies.csv` dès qu'une borne y est
remplie ; l'autre borne reste une donnée manquante et n'est **pas** complétée par le classeur.
Exemple : Amethis Africa, base 25–40, classeur 25–(vide) : la base est utilisée et affichée (25–40). Les bornes élargies sont calculées en décimal (0,75 × 0,15 = 0,1125 exactement), et
les explications conservent les décimales utiles, y compris 0,1125. Les tickets internes
et à confirmer sont présentés comme des bornes retenues, avec leur provenance.

**Couverture** (153 stratégies) : 31 depuis la base, 22 au label identique, 3 au label approché,
51 au ticket général : **107 stratégies avec un ticket** (31 avant). Restent sans ticket : 23 dont
la société n'a de tickets que pour d'autres stratégies (dont Sodero Transmission, CAPZA Flex
Equity) et 23 dont la société n'a aucun ticket.

**Effet sur le cas test commun** (LBO primaire, agroalimentaire, majoritaire) : Tier 1 (≥ 80) à
VE 60 / ticket 25 : 8 sociétés ; à VE 200 / ticket 80 : 3 (identique à l'écran et sur la base
complète : aucune des sociétés concernées n'est dans `screening_exclusions.csv`). ARLANE (max 20), I&F PME (20), MBO+
Buyout (45) et Pleiade (25) sortent à 80 M€ (1,25 × max < 80), ainsi que DEMEA Agro depuis que
son ticket (10–25 M€) a été ajouté le 2026-11-30 (#49) ; avant, elle était 5e à 80 M€.
Le 2026-12-01, Capelia reçoit son ticket publié (3–12 M€ par projet, page d'accueil de
capelia.net) : 1,25 × 12 = 15 < 25, elle sort aux deux montants (9 → 8 et 4 → 3).

`score_operation_on_base(operation, data, config, tickets)` suit le même chemin que la route
**pour les tickets** (tolérance, puis explications annotées) ; sans `tickets`, seule la base sert
aux tickets. Différence : la route retire en plus les 8 stratégies de `screening_exclusions.csv`
(145 stratégies à l'écran, 153 dans la base complète).

**Affichage** : la colonne Ticket, le panneau et l’export utilisent le même ticket sélectionné
par le filtre. Ils montrent sa fourchette avant tolérance. Le panneau rappelle la tolérance et les
explications E2/E3 donnent les limites appliquées. Les chiffres de couverture ci-dessus
décrivent la PR #18 avant [l’enrichissement v3](financial-coverage-v3.md).

### Critères notés (total 100)

| | Critère | Colonne | Remplie | Poids | 100 % | 50 % | 0 |
|---|---|---|---|---|---|---|---|
| G1 | Secteur | codes + `sector_scope` | 148 / 153 | **40** | secteur ciblé | fonds généraliste | autre secteur |
| G5 | Type de fonds | `primary_bucket`, `secondary_buckets` | 153 / 153 | **25** | bucket principal attendu | bucket attendu en secondaire | sinon |
| G6 | Capacité à mener | `buyer_role` | 153 / 153 | **15** | voir ci-dessous | voir ci-dessous | autres rôles |
| G7 | Géographie | `geography_tags` | 151 / 153 | **10** | France citée | région française ; zone large incluant la France | autres zones |
| G8 | Spécialité de transaction | `transaction_modifiers` | 134 / 153 | **10** | spécialité de l'opération affichée | growth (aucune spécialité définie) | spécialité absente |

G2 (VE), G3 (taille du fonds) et G4 (période d'investissement) sont **désactivés** (`"enabled": False`),
leur code est gardé. Une donnée manquante sur un critère noté donne toujours 50 % des points, sans
exclusion.

- **Type de fonds (G5)** : bucket attendu = `BUYOUT` pour un LBO primaire ou secondaire, un build-up ou
  un carve-out ; `GROWTH_EQUITY` pour un growth. Il ne compte pas deux fois la même information
  que E1 : E1 (`deal_types`) est une porte sans points (« accepte-t-il ce type ? »), G5 donne des points
  pour le **métier principal** du fonds.
- **Capacité à mener (G6)** : opération **majoritaire** : `CONTROL_POSSIBLE` 100 %,
  `CONTROL_NOT_VERIFIED` 50 %, autres rôles 0. Opération **minoritaire** (règle proposée) :
  `MINORITY_CAPITAL_PARTNER` 100 % (c'est son métier) ; `CONTROL_POSSIBLE` et `CONTROL_NOT_VERIFIED` 50 %
  (peuvent prendre une minorité, mais ce n'est pas leur métier principal) ; autres rôles 0 (co-investisseur
  non chef de file, prêteur, venture, actifs réels...). E4 (`stake`) reste la porte, G6 donne les points.
- **Géographie (G7)** : régions françaises (50 %) : Bretagne, France_Southeast, Grand Est, Grand Ouest,
  Hauts_de_France, Ile_de_France, Normandie, Nouvelle Aquitaine (les deux orthographes de la base,
  avec espace ou `_`), Occitanie, Pays_de_la_Loire,
  Provence_Alpes_Cote_d_Azur (la région de l'entreprise n'est pas connue). Zones larges incluant la
  France (50 %) : Europe, Continental_Europe, Eurozone, Global, International, OECD. Autres zones (0) :
  pays étrangers cités seuls (Italy, Spain, Germany, Benelux, DACH, UK, Switzerland, Belgium...) et
  autres continents (`North America` et `North_America` : les deux orthographes sont reconnues). Cas
  discutable : `Neighboring_countries` est classé « autre zone ».
- **Spécialité (G8)** : `transmission` pour un LBO primaire ou secondaire, `buy_and_build` pour un
  build-up, `carve_out` pour un carve-out ; pour un growth, aucune spécialité définie : 50 % pour
  tous (part neutre, `no_speciality_ratio`), **sans regarder la donnée du fonds** : un fonds sans
  `transaction_modifiers` n'est donc pas compté en donnée manquante pour un growth (correction de la
  relecture du 2026-11-25). Limite : un fonds qui pratique la spécialité sans
  l'afficher a 0.

### Traduction des types d'opération (changement v2)

- `family_succession` couvre désormais le LBO primaire (comme `transmission`). Effet :
  `str-aldebaran-transform` devient éligible aux LBO primaires (77,5 pour le LBO d'exemple, SC8).
  Cette traduction vaut **pour les deux configurations** (elle est dans `reference.py`, partagé) :
  `SCORING_CONFIG_V1` signifie donc « poids et critères v1 avec les traductions actuelles » ; en
  v1, Aldebaran vaut désormais 67,5 au lieu d'être exclu.
- `acquisition` **reste un libellé vague, volontairement** : il peut désigner un rachat par le fonds,
  mais aussi une acquisition faite par une société du portefeuille ou un financement d'acquisition ; il
  ne prouve pas que le fonds mène un LBO. (Le traduire en LBO ferait entrer `str-ext-caravelle-holding`
  et `str-ext-samfi-holding`.)

### Départage des ex æquo (v2)

1. le score le plus haut ;
2. le moins de données manquantes (critères actifs, éliminatoires compris) ;
3. la meilleure **qualité de source** (`classification_basis`) : `SOURCE_DESCRIPTION` >
   `INTERPRETED_DESCRIPTION` > `BROAD_MAPPING` > `HISTORICAL_DIRECTORY_LABEL` > non renseigné ;
4. `strategy_id` par ordre alphabétique.

Les points en secteur ne départagent plus (règle v1 abandonnée).

### Indice de confiance (v2)

Pour chaque stratégie classée : `criteria_known / criteria_total` = critères actifs dont la donnée
est publiée, sur les **9 critères actifs**, éliminatoires compris (E1 à E4, G1, G5 à G8 ; un ticket
minimum ou maximum non publié compte) ; `level` ; `missing_data` = la même liste que
`FundResult.missing_data` (le niveau se calcule sur sa longueur ; en v1, une borne de VE absente y
compte aussi), recopiée volontairement pour que l'indice se lise seul dans l'interface.

Stratégies classées, avec le classeur des tickets. **Base complète** = les 153 stratégies
(`score_operation_on_base`) ; **écran** = la route `POST /api/score`, qui retire aussi les 8
stratégies de `screening_exclusions.csv` (Simon), soit 145 stratégies.

| Niveau | Règle (config.py) | LBO d'exemple : base complète (77 classées) | LBO : écran (73 classées) | Build-up : base complète (37) | Build-up : écran (35) |
|---|---|---|---|---|---|
| élevé | 0 ou 1 donnée manquante (`confidence_high_max_missing` = 1) | 47 | 47 | 24 | 24 |
| moyen | 2 ou 3 (`confidence_medium_max_missing` = 3) | 26 | 23 | 10 | 9 |
| faible | 4 ou plus | 4 | 3 | 3 | 2 |

(Avant le classeur des tickets, sur `main` le 2026-11-29 : LBO 13 / 77 / 5 sur la base complète,
13 / 74 / 4 à l'écran ; les tickets manquaient pour presque tous les fonds.)

Décision d'Arthur (2026-11-25) : compter aussi les critères éliminatoires. Effet : un fonds dont les
deux bornes de ticket sont inconnues est au mieux « moyen ». Le départage comptait
déjà ces données manquantes (`missing_data` inclut les critères éliminatoires).

### Classement par société de gestion (démo)

`rank_management_companies(data, result)` (dans `real_data.py`) renvoie une ligne par société de
gestion, dans l'ordre de sa meilleure stratégie (départage compris). Une société dont toutes les
stratégies sont exclues n'apparaît pas. Format d'une ligne, pour l'interface (Antoine) :

```json
{
  "rank": 7,
  "fund_id": "fund-001",
  "management_company": "Abenex Capital SAS",
  "best_strategy_id": "str-abenex-industries-90",
  "best_strategy_name": "Abenex Industries 9.0",
  "score": 90.0,
  "criteria": [
    {"id": "E1", "label": "Type d'opération", "kind": "eliminatory", "status": "pass",
     "status_label": "Critère rempli", "points": null, "max_points": null,
     "explanation": "Le fonds accepte les opérations primary_lbo."},
    {"id": "G1", "label": "Secteur", "kind": "graded", "status": "full",
     "status_label": "Correspondance complète", "points": 40.0, "max_points": 40.0,
     "explanation": "Secteur industrials ciblé par le fonds."}
  ],
  "confidence": {"criteria_known": 9, "criteria_total": 9, "level": "élevé", "missing_data": []},
  "missing_data": [],
  "warnings": [],
  "other_strategies": [
    {"strategy_id": "str-abenex-smallcap-ii", "strategy_name": "Abenex Small Cap II", "rank": 49,
     "score": 70.0, "excluded": false, "exclusion_reasons": []}
  ]
}
```

(Ligne réelle d'Abenex Capital pour le LBO d'exemple, abrégée : `criteria` contient tous les
critères actifs, E1 à E4 puis G1, G5 à G8.) `status` : `pass` / `fail` (éliminatoire), `full` /
`partial` / `none` (noté), `missing`. `other_strategies.rank` est `null` pour une stratégie exclue.
Le classement complet par stratégie reste disponible (`score_operation_on_base`).

## G9 « expérience prouvée » (validé pour test le 2026-11-30, codé)

Statut : idée d'Antoine, proposée par Alexandre Robin à partir du pilote NAF (`naf-pilot.md`).
Règle **validée pour test le 2026-11-30** ; codée sur la branche `alexandre/g9-engine`, puis
passée **en bonus** le même jour (branche `alexandre/g9-bonus`) : les poids v2 ne changent pas et G9
ajoute jusqu'à 15 points, score plafonné à 100. On peut revenir en arrière à tout moment (voir
« Comment c'est branché »).

### Comment c'est branché

- **Sans code NAF pour la cible, rien ne change** : `SCORING_CONFIG` (critères v2, 40 / 25 / 15 /
  10 / 10) s'applique, les exemples SC1 à SC12 sont inchangés.
- Avec un code NAF confirmé (carte « Use this company », hors code de holding), l'écran l'envoie à
  `POST /api/score` (`naf_code`) et le moteur utilise `SCORING_CONFIG_NAF` (config.py) : critères v2
  inchangés + G9 en bonus (`"bonus": True`), `config_version` = `2026-11-30-v2-naf-bonus`.
- NAF des participations : fichiers `app/backend/data/naf_lookup/part-*.csv` écrits par
  `scripts/naf_batch.py`, reliés aux participations par le site web (`app/data/naf_codes.py`). Une
  ligne compte comme **vérifiée** si `naf_source = legal_notice`, `name_check = ok` et
  `holding_code` vide ; `ai_estimated` compte pour le domaine seulement. Relire une ligne
  `to_check` et la passer à `ok`, ou remplacer un code de holding par le vrai code (et vider
  `holding_code`), suffit pour qu'elle compte au prochain démarrage.
- Enrichissement automatique (Simon, #55, 2026-11-30) : `part-enrichment-1-of-2.csv` reprend 201
  sociétés sans NAF après la lecture des mentions légales et ajoute 63 codes, en deux niveaux :
  - `naf_source = website_registry_correlated` avec `verification_level = website_correlated` :
    SIREN lu sur une page du site de la société (`website_identity_evidence_url`, même domaine que
    `company_website`, contrôlé au chargement), NAF du registre. Compte comme **vérifié** (14
    lignes) ;
  - `naf_source = registry_name_exact` avec `verification_level = name_only` : nom identique au
    registre, **non confirmé** par le site (un homonyme est possible). Compte pour le domaine
    seulement, comme `ai_estimated` (bonus de 7,5 au plus), et ne remplace jamais un code déjà
    trouvé (49 lignes).
  Après #55 : 508 sites avec un NAF utilisable, dont 459 vérifiés. Effet mesuré (LBO primaire
  majoritaire, VE 60, ticket 25) : cible logiciel NAF 62.01Z, 12 fonds avec un bonus G9 et 20 en
  Tier 1 ; cible chocolaterie 10.82Z, inchangé (10 en Tier 1).
- **Sites retrouvés et deuxième lecture des mentions légales (2026-12-01)** : 1 158 participations
  actuelles en equity (France ou pays vide) n'avaient pas de site. Six agents de recherche ont
  cherché chacune avec le nom de la société et celui du fonds (page portefeuille du fonds,
  communiqué, registre), puis un agent de deuxième passe a repris les 67 non trouvées par d'autres
  moyens (registre public, communiqué de l'opération, site du repreneur). Seuls les sites de
  confiance haute ou moyenne sont gardés : **1 102 sociétés**, ajoutés à `company_website` dans
  `portfolio_extended.csv` (cases vides seulement), la preuve de chacun dans
  `data/naf_lookup/websites-found.csv` (page source, confiance, méthode, note). Les sociétés de
  projet des partenariats public-privé (prisons, INSEP…) sont laissées sans site.
  `naf_batch.py` a ensuite lu les mentions légales de ces 1 049 nouveaux sites (même règle :
  vérifié si le nom au registre correspond, codes de holding écartés) : 654 codes trouvés.
  Les lignes `to_check` dont le nom au registre est le même à la mise en forme près
  (« HOME EXCHANGE SAS » pour HomeExchange) ou en est le sigle (« M.C.C. » pour Méhari Club Cassis)
  sont passées à `ok` (13 anciennes, 20 nouvelles) ; les autres restent à relire.
  Résultat : **999 sites avec un NAF utilisable, dont 950 vérifiés** (508 / 459 avant) ;
  **1 035 participations en equity avec un NAF (984 vérifiés), dans 89 sociétés de gestion**.
  Effet mesuré (LBO primaire majoritaire, VE 60, ticket 25 ; Tier 1 sans NAF → avec NAF, fonds
  avec un bonus G9) : chocolaterie 10.82Z 8 → 10, 8 fonds ; brasserie 11.05Z 8 → 8, 2 ; logiciel
  62.01Z 13 → 20, 24 ; mécanique 25.62B 21 → 23, 11 ; conseil 70.22Z 24 → 27, 22.
- Participations **actuelles** seulement (le chargeur de portfolio_extended.csv ne garde que
  `held…`) et en **equity** : les sorties ne comptent pas encore, contrairement à la règle ci-dessous.
- Retour en arrière : ne plus envoyer `naf_code` (ScreeningForm.tsx), ou supprimer
  `SCORING_CONFIG_NAF`.

### Pourquoi

Un fonds qui a déjà investi dans une entreprise comparable à la cible connaît son métier, ses clients
et ses repreneurs : c'est un argument que le banquier met en avant. G1 ne le voit pas : nos 10 codes
secteur sont trop larges (62 fonds sur 99 détiennent au moins 2 participations « industrials »). Le
code NAF (activité principale au registre Sirene) est plus fin et officiel, pour la cible comme pour
les participations.

### Règle proposée

On compare le NAF de la cible aux NAF des participations de la stratégie (`portfolio_extended.csv`,
lien par `fund_id`), en participations equity seulement, actuelles (les sorties prouveraient
aussi l'expérience : à ajouter quand le chargeur les gardera).

**Règle en vigueur depuis le 2026-12-01** (`config_version` `2026-12-01-v2-naf-depth`) : chaque
participation comparable apporte des points selon son niveau le plus proche, et les points
s'additionnent jusqu'au plafond de 15. Le code complet (avec la lettre) et le nombre de
participations comptent.

| Niveau (cible `10.71C`) | Points par participation | NAF requis |
|---|---|---|
| Même code complet, 5 caractères (`10.71C`) | **7,5** (deux suffisent pour 15) | vérifié |
| Même classe, autre lettre (`10.71A` boulangerie industrielle) | **5** | vérifié |
| Même groupe, 3 chiffres (`10.7x` : pâtes, biscuits) | **3** | vérifié |
| Même division, 2 chiffres (`10.xx` : agroalimentaire) | **1,5** | vérifié ou estimé |

Chaque participation compte une fois, à son meilleur niveau. Paramètres `exact_share` 0,5,
`class_share` 1/3, `group_share` 0,2, `division_share` 0,1 (parts du bonus de 15) dans
`SCORING_CONFIG_NAF`. Avant (2026-11-30) : tout ou rien sur la meilleure participation, 15 pour la
même classe à 4 chiffres (lettre ignorée), 7,5 pour la même division ; un fonds avec une seule
participation comparable avait le même bonus qu'un fonds qui en a quatre.

- Les codes de holding (`64.20Z`, `64.30Z`, `66.30Z`, `70.10Z`) ne disent pas le métier : ils sont
  ignorés des deux côtés (cible et participations).
- Le NAF de la cible vient de la recherche par site web (ci-dessous), confirmée par l'utilisateur, ou
  d'une saisie manuelle.
- **Donnée manquante : G9 est un bonus.** La règle générale donne 50 % quand une donnée manque ;
  ici elle donnerait 7,5 points à un fonds sans aucun NAF connu, plus qu'à un fonds dont on connaît
  les participations et qui n'a rien de comparable (0). Donc : sans NAF de la cible, G9 ne
  s'applique pas (critères v2 inchangés) ; sans NAF sur les participations d'un fonds, G9 = 0, sans
  compter de donnée manquante dans l'indice de confiance.

### Poids : G9 en bonus (+15 au plus, score plafonné à 100)

| Critère | Poids |
|---|---|
| G1 Secteur | 40 |
| G5 Type de fonds | 25 |
| G6 Capacité à mener | 15 |
| G7 Géographie | 10 |
| G8 Spécialité | 10 |
| G9 Expérience prouvée | **bonus +15** |

- Les cinq critères v2 gardent leurs poids (total 100). G9 s'ajoute : score = min(100, somme).
- Le contrôle de configuration (`load_config`) exige toujours 100 pour les critères notés **hors
  bonus** ; un critère marqué `"bonus": True` n'entre pas dans ce total.
- Départage des fonds à égalité (souvent à 100 à cause du plafond) : 1. score, 2. le moins de
  données manquantes, 3. **les points de G9**, 4. la qualité de la source, 5. strategy_id.
- Une première version (G1 40 → 30, G8 10 → 5, G9 15, total 100) faisait perdre jusqu'à 15 points
  aux fonds sans participation de NAF connu, donc presque tous tant que peu de NAF sont remplis : le
  Tier 1 se vidait (voir « Essai sur la vraie base »). Le bonus ne retire de points à personne.
- Écran : la barre du score montre G9 à part, marqué « bonus » (« +15 / 15 »), avec la mention
  « Bonus added on top of 100; the score is capped at 100 ».

### Exemples calculés à la main (testés : `tests/test_g9_proven_experience.py`, SC13)

Cible : brasserie, NAF `11.05Z`, secteur `food_beverage`, LBO primaire majoritaire en France.

Les cinq fonds sont BUYOUT, CONTROL_POSSIBLE, en France et affichent `transmission` : 100 sur les
critères v2 pour un spécialiste agroalimentaire, 80 pour un généraliste (G1 = 40 × 50 % = 20).

| Fonds | Participations (NAF) | G9 | Somme | Score | Rang |
|---|---|---|---|---|---|
| A, spécialiste agroalimentaire | une brasserie `11.05Z` (vérifié) | même code : **7,5** | 107,5 | **100** | 1 |
| B, spécialiste agroalimentaire | une marque de sodas `11.07A` | même groupe 11.0 : **3** | 103 | **100** | 2 |
| C, spécialiste agroalimentaire | une boulangerie industrielle `10.71C` | division 10 ≠ 11 : **0** | 100 | **100** | 3 |
| E, généraliste | une brasserie `11.05Z` (vérifié) | **7,5** | 87,5 | **87,5** | 4 |
| D, généraliste | aucun NAF connu | bonus : **0** | 80 | **80** | 5 |

A, B et C sont à égalité à 100, sans donnée manquante : les points de G9 les départagent (7,5, 3,
0). Sans NAF de la cible : A, B, C = 100 ; D, E = 80 (critères v2). Une brasserie seulement
estimée (sans SIREN) ne compte que pour la division : 1,5 (généraliste 81,5).

Profondeur (cible `10.71C`, fonds généralistes à 80 sans G9) : deux participations `10.71C`
vérifiées 7,5 + 7,5 = **15** (95) ; trois : 22,5 plafonné à **15** (95) ; une seule : **7,5**
(87,5) ; `10.71A` + `10.73A` + `10.11Z` : 5 + 3 + 1,5 = **9,5** (89,5).

Effet sur la vraie base (2026-12-01 ; LBO primaire majoritaire, VE 60, ticket 25 ; Tier 1 sans NAF
→ avec NAF, fonds avec un bonus, dont bonus complet) : logiciel 62.01Z 13 → 17, 24 dont 7 à 15 ;
conseil 70.22Z 24 → 26, 22 dont 8 ; chocolaterie 10.82Z 8 → 10, 8 dont 2 ; mécanique 25.62B
21 → 22, 11 dont 1 ; brasserie 11.05Z 8 → 8, 2 dont 0.

### Couverture des données (honnête)

- Mise à jour du 2026-12-01 : 1 035 participations en equity ont un NAF (984 vérifiés), voir
  « Sites retrouvés » ci-dessus. Les paragraphes suivants décrivent l'état du pilote.
- `company_naf_code` existe dans `portfolio_extended.csv` mais est **vide** (les codes sont dans
  `data/naf_lookup`, reliés par le site).
- 609 participations françaises sur 2 281 ont un site web ; le pilote trouve le bon NAF par le SIREN
  dans environ la moitié des cas (24 / 50). On peut donc espérer **environ 300 NAF vérifiés** au premier
  passage : G9 distinguera d'abord les fonds les mieux documentés. Les participations étrangères
  (environ 550) n'ont pas de NAF.
- Étapes avant de coder G9 : remplir `company_siren`, `company_naf_code` et la façon dont le code a été
  trouvé (traitement hors ligne, une fois) ; division estimée par l'IA à partir de la description quand
  il n'y a pas de SIREN, marquée comme estimée.

### Recherche de la cible par son site web (activée avec `npm run dev`)

Construite le 2026-11-30 sur la branche `alexandre/naf-scoring`, d'abord pour test local seulement ;
activée avec `npm run dev` depuis le 2026-12-01 :

- Sous le champ « Website », un bouton « Find the company from its website ». Le serveur ouvre la page
  d'accueil et les mentions légales, lit le SIREN (clé de Luhn ; SIRET et TVA FR reconnus ; SIREN des
  hébergeurs écarté), puis interroge `recherche-entreprises.api.gouv.fr` (gratuit, sans clé).
- Une carte montre nom, SIREN, commune, NAF, chiffre d'affaires publié et secteur proposé, avec le lien
  de la page source et du registre officiel. Rien n'est retenu sans clic sur « Use this company », qui
  remplit le nom (s'il est vide) et le secteur proposé. Un code de holding est signalé et ne propose
  aucun secteur. Sans SIREN, des entreprises de nom proche sont proposées avec un avertissement.
- **Activée avec `npm run dev`** (`devEnv` de `app-creator.config.json`) ; l'appel ne part qu'au clic
  sur le bouton. Désactivée avec `npm run demo` et dans les tests navigateur de `npm run verify`
  (`demoEnv`) : le bouton l'explique. Accord du groupe rapporté par Constantin Sorel le 2026-12-01 ;
  product.md est mis à jour.
- Essai réel sur 12 sites du pilote : 8 trouvés par le SIREN, 3 proposés par le nom, 1 sans
  résultat ; 1 à 6 secondes par site. Erreurs connues : un site publié par une autre société
  (CO2 Winery → W Platform), un code de holding (Arlettie, signalé).

### Du code NAF au secteur proposé (table officielle + choix de l'équipe)

Deux parties bien séparées :

- **Le côté NAF est officiel.** `app/backend/data/naf_rev2.csv` reprend la nomenclature NAF rév. 2
  de l'INSEE (732 sous-classes, 88 divisions, 21 sections, libellés officiels ; libellés de classe et de groupe ci-dessous tirés des listes INSEE niveaux 3 et 4), construite depuis les
  fichiers INSEE « NAF rév. 2, 2008 » (https://www.insee.fr/fr/information/2120875, téléchargés le
  2026-12-01, licence ouverte), sans retouche. Le libellé montré sur la carte de l'écran est ce
  libellé officiel (en français). `tests/test_naf_rev2.py` vérifie les comptes INSEE, que nos 88
  divisions sont exactement celles de l'INSEE, que chaque exception et chaque code de holding existe,
  et que **chaque code NAF de nos données** (`data/naf_lookup/part-*.csv`) existe.
- **Le passage au secteur est notre choix.** Les 10 secteurs de l'app suivent le vocabulaire des
  fonds (et la base des 153 stratégies), pas la NAF : il n'existe pas de table officielle entre les
  deux. La table ci-dessous est donc une proposition de l'équipe ; l'utilisateur voit le secteur
  proposé et le confirme à l'écran. Code : `DIVISION_SECTORS`, `_GROUP_SECTORS`, `_CLASS_SECTORS`
  dans `app/backend/app/logic/company_lookup.py`.

Ordre d'application : code de holding (64.20Z, 64.30Z, 66.30Z, 70.10Z) → aucun secteur ; sinon
exception de classe, puis exception de groupe, puis division.

**Exceptions par classe (4 chiffres)**

| Classe | Libellé INSEE (classe) | Secteur proposé |
|---|---|---|
| 26.60 | Fabrication d'équipements d'irradiation médicale, d'équipements électromédicaux et électrothérapeutiques | healthcare |
| 32.50 | Fabrication d'instruments et de fournitures à usage médical et dentaire | healthcare |
| 46.46 | Commerce de gros (commerce interentreprises) de produits pharmaceutiques | healthcare |
| 47.73 | Commerce de détail de produits pharmaceutiques en magasin spécialisé | healthcare |
| 47.74 | Commerce de détail d'articles médicaux et orthopédiques en magasin spécialisé | healthcare |
| 58.21 | Édition de jeux électroniques | software_it |
| 58.29 | Édition d'autres logiciels | software_it |

**Exceptions par groupe (3 chiffres)** : la division 46 (commerce de gros) mélange tous les produits.

| Groupe | Libellé INSEE (groupe) | Secteur proposé |
|---|---|---|
| 46.2 | Commerce de gros de produits agricoles bruts et d'animaux vivants | agriculture |
| 46.3 | Commerce de gros de produits alimentaires, de boissons et de tabac | food_beverage |

Exemple : Fabulous French Brasseurs (46.34Z, gros de boissons) était proposé en business_services
(division 46) ; il est maintenant proposé en food_beverage.

**Divisions (88, toutes celles de l'INSEE)** ; « — » = aucun secteur proposé.

| Division | Section | Libellé INSEE | Secteur proposé |
|---|---|---|---|
| 01 | A | Culture et production animale, chasse et services annexes | agriculture |
| 02 | A | Sylviculture et exploitation forestière | agriculture |
| 03 | A | Pêche et aquaculture | agriculture |
| 05 | B | Extraction de houille et de lignite | energy_environment |
| 06 | B | Extraction d'hydrocarbures | energy_environment |
| 07 | B | Extraction de minerais métalliques | industrials |
| 08 | B | Autres industries extractives | industrials |
| 09 | B | Services de soutien aux industries extractives | energy_environment |
| 10 | C | Industries alimentaires | food_beverage |
| 11 | C | Fabrication de boissons | food_beverage |
| 12 | C | Fabrication de produits à base de tabac | food_beverage |
| 13 | C | Fabrication de textiles | industrials |
| 14 | C | Industrie de l'habillement | consumer_retail |
| 15 | C | Industrie du cuir et de la chaussure | consumer_retail |
| 16 | C | Travail du bois et fabrication d'articles en bois et en liège, à l'exception des meubles ; fabrication d'articles en vannerie et sparterie | industrials |
| 17 | C | Industrie du papier et du carton | industrials |
| 18 | C | Imprimerie et reproduction d'enregistrements | industrials |
| 19 | C | Cokéfaction et raffinage | energy_environment |
| 20 | C | Industrie chimique | industrials |
| 21 | C | Industrie pharmaceutique | healthcare |
| 22 | C | Fabrication de produits en caoutchouc et en plastique | industrials |
| 23 | C | Fabrication d'autres produits minéraux non métalliques | industrials |
| 24 | C | Métallurgie | industrials |
| 25 | C | Fabrication de produits métalliques, à l'exception des machines et des équipements | industrials |
| 26 | C | Fabrication de produits informatiques, électroniques et optiques | industrials |
| 27 | C | Fabrication d'équipements électriques | industrials |
| 28 | C | Fabrication de machines et équipements n.c.a. | industrials |
| 29 | C | Industrie automobile | industrials |
| 30 | C | Fabrication d'autres matériels de transport | industrials |
| 31 | C | Fabrication de meubles | consumer_retail |
| 32 | C | Autres industries manufacturières | consumer_retail |
| 33 | C | Réparation et installation de machines et d'équipements | industrials |
| 35 | D | Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné | energy_environment |
| 36 | E | Captage, traitement et distribution d'eau | energy_environment |
| 37 | E | Collecte et traitement des eaux usées | energy_environment |
| 38 | E | Collecte, traitement et élimination des déchets ; récupération | energy_environment |
| 39 | E | Dépollution et autres services de gestion des déchets | energy_environment |
| 41 | F | Construction de bâtiments | construction_real_estate |
| 42 | F | Génie civil | construction_real_estate |
| 43 | F | Travaux de construction spécialisés | construction_real_estate |
| 45 | G | Commerce et réparation d'automobiles et de motocycles | consumer_retail |
| 46 | G | Commerce de gros, à l'exception des automobiles et des motocycles | business_services |
| 47 | G | Commerce de détail, à l'exception des automobiles et des motocycles | consumer_retail |
| 49 | H | Transports terrestres et transport par conduites | transport_logistics |
| 50 | H | Transports par eau | transport_logistics |
| 51 | H | Transports aériens | transport_logistics |
| 52 | H | Entreposage et services auxiliaires des transports | transport_logistics |
| 53 | H | Activités de poste et de courrier | transport_logistics |
| 55 | I | Hébergement | consumer_retail |
| 56 | I | Restauration | consumer_retail |
| 58 | J | Édition | media_telecom |
| 59 | J | Production de films cinématographiques, de vidéo et de programmes de télévision ; enregistrement sonore et édition musicale | media_telecom |
| 60 | J | Programmation et diffusion | media_telecom |
| 61 | J | Télécommunications | media_telecom |
| 62 | J | Programmation, conseil et autres activités informatiques | software_it |
| 63 | J | Services d'information | software_it |
| 64 | K | Activités des services financiers, hors assurance et caisses de retraite | financial_services |
| 65 | K | Assurance | financial_services |
| 66 | K | Activités auxiliaires de services financiers et d'assurance | financial_services |
| 68 | L | Activités immobilières | construction_real_estate |
| 69 | M | Activités juridiques et comptables | business_services |
| 70 | M | Activités des sièges sociaux ; conseil de gestion | business_services |
| 71 | M | Activités d'architecture et d'ingénierie ; activités de contrôle et analyses techniques | business_services |
| 72 | M | Recherche-développement scientifique | business_services |
| 73 | M | Publicité et études de marché | business_services |
| 74 | M | Autres activités spécialisées, scientifiques et techniques | business_services |
| 75 | M | Activités vétérinaires | healthcare |
| 77 | N | Activités de location et location-bail | business_services |
| 78 | N | Activités liées à l'emploi | business_services |
| 79 | N | Activités des agences de voyage, voyagistes, services de réservation et activités connexes | consumer_retail |
| 80 | N | Enquêtes et sécurité | business_services |
| 81 | N | Services relatifs aux bâtiments et aménagement paysager | business_services |
| 82 | N | Activités administratives et autres activités de soutien aux entreprises | business_services |
| 84 | O | Administration publique et défense ; sécurité sociale obligatoire | — |
| 85 | P | Enseignement | education |
| 86 | Q | Activités pour la santé humaine | healthcare |
| 87 | Q | Hébergement médico-social et social | healthcare |
| 88 | Q | Action sociale sans hébergement | healthcare |
| 90 | R | Activités créatives, artistiques et de spectacle | media_telecom |
| 91 | R | Bibliothèques, archives, musées et autres activités culturelles | media_telecom |
| 92 | R | Organisation de jeux de hasard et d'argent | consumer_retail |
| 93 | R | Activités sportives, récréatives et de loisirs | consumer_retail |
| 94 | S | Activités des organisations associatives | — |
| 95 | S | Réparation d'ordinateurs et de biens personnels et domestiques | business_services |
| 96 | S | Autres services personnels | consumer_retail |
| 97 | T | Activités des ménages en tant qu'employeurs de personnel domestique | — |
| 98 | T | Activités indifférenciées des ménages en tant que producteurs de biens et services pour usage propre | — |
| 99 | U | Activités des organisations et organismes extraterritoriaux | — |

Limite connue : G9 compare des codes NAF, pas des secteurs. Un grossiste en boissons (46.34Z) n'est
donc pas « comparable » à une brasserie (11.05Z) pour G9, même s'ils ont le même secteur proposé.

### Essai sur la vraie base (2026-11-30, données de test non enregistrées)

Échantillon : `naf_batch.py --part 1/4`, 261 sites → 164 NAF lus, **99 utilisables** (nom vérifié,
pas de holding) ; 23 stratégies sur 145 ont au moins une participation avec un NAF. Cible : LBO
primaire majoritaire, food & beverage, VE 60, ticket 15, NAF 10.82Z (chocolaterie).
- DEMEA Agro reste 1er (92,5) avec G9 complet : détient Vincent Guerlais (10.82Z).
- Ardian passe du 10e au **3e** (75) : My Pie (10.89Z) et Cérélia (10.71A), même domaine.
- **Effet de bord de la première version** (poids 30 / 25 / 15 / 10 / 5 + 15) : tant que peu de
  participations ont un NAF, la plupart des fonds avaient G9 = 0 et perdaient les points retirés à
  G1 et G8 (Amethis 90 → 77,5), et le Tier 1 (≥ 80) se vidait. Mesuré sur la base complète (1 041
  sites, cible food & beverage, VE 60, ticket 25) : Tier 1 / Tier 2 = 9 / 25 sans NAF, 1 / 28 avec
  10.82Z, 0 / 28 avec 11.05Z.
- **Avec G9 en bonus** (même cas, 2026-11-30) : 9 / 25 sans NAF ; **10 / 24** avec 10.82Z (6 fonds
  ont un bonus : DEMEA Agro 92,5 → 100, Ardian monte à 85) ; 9 / 25 avec 11.05Z (aucun fonds ne
  détient d'entreprise comparable, classement identique). Plus aucun fonds ne perd de points.

### Questions encore ouvertes

1. Garde-t-on la recherche par site pour le rendu (activée), ou seulement en démonstration locale ?
2. Le plafond à 100 fait que plusieurs fonds sont à 100 ; ils sont départagés par G9, mais l'écran
   montre le même score. Faut-il afficher la somme avant plafond (par exemple « 100 (+15) ») ?

## Route d'API POST /api/score (pour l'interface, Antoine)

Le moteur est appelé par **`POST /api/score`** (fichier `app/backend/app/api/score.py`). La base et
ses 153 fiches sont chargées et traduites **une seule fois au démarrage** du backend
(`app.state.scoring_base`), pas à chaque appel. Depuis le navigateur, appeler `/api/score` sur le
même site : Next.js transmet `/api/*` au backend.

### Requête (JSON)

| Champ | Obligatoire | Valeurs |
|---|---|---|
| `deal_type` | oui | `primary_lbo`, `secondary_lbo`, `build_up`, `growth`, `carve_out` |
| `sector` | oui | `software_it`, `healthcare`, `business_services`, `industrials`, `consumer_retail`, `food_beverage`, `financial_services`, `education`, `energy_environment`, `construction_real_estate`, `transport_logistics`, `media_telecom`, `agriculture` (pas `generalist`) |
| `equity_ticket_eur_m` | oui | vrai nombre JSON, > 0 et ≤ 100 000 (fonds propres recherchés, M€) ; refusés : `Infinity`, `NaN`, `1e999`, `true`, `"15"` |
| `stake_sought` | oui | `majority` ou `minority` |
| `enterprise_value_eur_m` | oui | vrai nombre JSON, > 0 et ≤ 100 000 (M€) ; mêmes refus que le ticket ; demandé par le format, mais pas noté en v2 |
| `company_name` | non | texte ; par défaut « Opération sans nom » |
| `operation_id` | non | texte ; par défaut « operation » |
| `analysis_date` | non | AAAA-MM-JJ ; par défaut la date du jour (sans effet sur le score en v2) |

Tout autre champ est refusé.

```json
POST /api/score
{
  "deal_type": "primary_lbo",
  "sector": "industrials",
  "equity_ticket_eur_m": 15,
  "stake_sought": "majority",
  "enterprise_value_eur_m": 40,
  "company_name": "PME industrielle (exemple)",
  "analysis_date": "2026-11-25"
}
```

### Réponse (200)

- `companies` : le classement par société de gestion (format « Classement par société de
  gestion » ci-dessus : rang, société, meilleure stratégie, score, détail par critère, indice de
  confiance, données manquantes, alertes, autres stratégies), plus `profile` (ajout du 2026-11-26) :
  `website`, `source_url`, `last_fund_name`, `equity_ticket_min_eur_m`, `equity_ticket_max_eur_m`,
  `target_ev_min_eur_m`, `target_ev_max_eur_m` de la meilleure stratégie, tels que publiés (`null` =
  non publié) ; plus `latest_investments_france` (3 participations au plus, voir architecture.md, avec
  `description_short` résumée par l'IA et signalée par `description_short_by_ai`), `sector_investments`
  (3 au plus, secteur de la cible, secteur classé par l'IA signalé par `sector_by_ai`) et `holdings_collected` ;
- `excluded_companies` : sociétés de gestion dont toutes les stratégies sont exclues, avec leur profil,
  pour que le banquier puisse en ajouter une à sa sélection ; chaque stratégie de `excluded` porte aussi
  son `fund_id` ;
- `excluded` : les **stratégies** exclues, chacune avec ses raisons ;
- `counts` : nombre de stratégies (total, classées, exclues) et de sociétés classées ;
- `message` : « Aucun fonds de la base n'est compatible avec cette opération. » quand
  `companies` est vide, sinon `null`.

Réponse réelle pour la requête ci-dessus, abrégée (1 société sur 82, 2 critères sur 9, 1 exclusion
sur 58) :

```json
{
  "operation_id": "operation",
  "company_name": "PME industrielle (exemple)",
  "analysis_date": "2026-11-25",
  "config_version": "2026-11-25-v2",
  "message": null,
  "counts": {"strategies_total": 153, "strategies_ranked": 95, "strategies_excluded": 58,
             "companies_ranked": 82},
  "companies": [
    {
      "rank": 1,
      "fund_id": "fund-075",
      "management_company": "MFGI",
      "best_strategy_id": "str-ext-mfgi-holding",
      "best_strategy_name": "MFGI - Owner-Led Industrial Buyouts",
      "score": 100.0,
      "criteria": [
        {"id": "E1", "label": "Type d'opération", "kind": "eliminatory", "status": "pass",
         "status_label": "Critère rempli", "points": null, "max_points": null,
         "explanation": "Le fonds accepte les opérations primary_lbo."},
        {"id": "G1", "label": "Secteur", "kind": "graded", "status": "full",
         "status_label": "Correspondance complète", "points": 40.0, "max_points": 40.0,
         "explanation": "Secteur industrials ciblé par le fonds."}
      ],
      "confidence": {"criteria_known": 7, "criteria_total": 9, "level": "moyen",
                     "missing_data": ["ticket_min_eur_m", "ticket_max_eur_m"]},
      "missing_data": ["ticket_min_eur_m", "ticket_max_eur_m"],
      "warnings": ["Ticket minimum : donnée manquante, à vérifier avant contact.",
                   "Ticket maximum : donnée manquante, à vérifier avant contact."],
      "other_strategies": []
    }
  ],
  "excluded": [
    {"strategy_id": "str-access-smallcap-coinvest",
     "strategy_name": "Small-cap Buy-out Co-investments",
     "management_company": "Access Capital Partners Group SA",
     "exclusion_reasons": ["Position recherchée : Le fonds ne prend que des participations minoritaires ; l'opération est majoritaire."]}
  ]
}
```

### Erreur (422)

Format commun d'architecture.md, un détail par champ fautif. Les messages sont **en anglais**
depuis la traduction de l'application (2026-11-27), comme l'interface :

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Invalid request: sector: unknown sector \"aerospace\"; allowed values: software_it, ...; equity_ticket_eur_m: must be strictly greater than 0",
    "details": [
      {"field": "sector", "message": "unknown sector \"aerospace\"; allowed values: software_it, ..."},
      {"field": "equity_ticket_eur_m", "message": "must be strictly greater than 0"}
    ]
  }
}
```

Autres messages : « required field missing », « unknown field », « must be a number »,
« invalid date (expected format: YYYY-MM-DD) », « invalid JSON », et, depuis le 2026-11-30,
« must be a finite number (Infinity and NaN are not accepted) » pour un ticket ou une VE
`Infinity`, `-Infinity`, `NaN` ou `1e999` (le lecteur JSON de Python accepte ces valeurs, qui ne
sont pas du JSON standard), et « must be at most 100000 (amounts are in €m) » au-delà de
100 000 M€ (100 Md€, même garde-fou que le formulaire). Les montants doivent être de **vrais
nombres JSON** (mode strict) : `true`, `false`, `"15"`, `"inf"` ou `"1_000"` donnent « must be a
number » ; `15` et `15.5` restent acceptés. Une valeur refusée recopiée dans un message
(type d'opération, secteur, position) est **raccourcie à 40 caractères** suivis de « … ». Avant la correction (observé le 2026-11-30 sur `main` `c01a2e6`,
via la route), un ticket infini était accepté (200, 23 sociétés classées pour un LBO industrie,
VE 40) et `NaN` était refusé avec le message trompeur « must be strictly greater than 0 ».
Aucun classement ne change pour des montants finis : le Tier 1 du cas test commun (8 sociétés à
25 M€, 3 à 80 M€ depuis le ticket de Capelia du 2026-12-01) reste vérifié par `test_tier1_differs_between_a_25m_and_an_80m_ticket`
(SC9). Avant le plafond, un ticket fini mais absurde (`1e308`) était accepté de la même façon ;
avant le mode strict, `true` valait un ticket de 1 M€ et `"15"` était lu comme 15.

## À quoi il sert

Pour une opération (l'entreprise décrite par le banquier) et la liste des fonds de la base, le moteur
calcule pour chaque fonds un **score de compatibilité de 0 à 100**, le **détail critère par critère**
(points obtenus, points maximum, explication en français) et, le cas échéant, la **raison
d'exclusion**. Il renvoie les fonds classés du meilleur au moins bon.

- **100 % déterministe** : aucune IA, aucun hasard, aucune date du jour. Les mêmes entrées donnent
  toujours le même résultat, quel que soit l'ordre des fonds.
- **Module séparé** : `app/backend/app/logic/scoring/`. Il ne lit aucun fichier et n'appelle aucun
  réseau. La base de fonds (Simon, Alexandre), la saisie de l'opération (Constantin) et l'interface
  (Antoine) l'appellent par une seule fonction : `score_operation(operation, funds)`.
- Pas encore de route d'API : elle sera ajoutée par la partie API / interface.

| Fichier | Rôle |
|---|---|
| `app/backend/app/logic/scoring/config.py` | **le seul fichier à modifier** : critères, poids, seuils (v2 par défaut, v1 gardée) |
| `app/backend/app/logic/scoring/models.py` | formats d'entrée (fiche fonds, fiche opération) et du résultat |
| `app/backend/app/logic/scoring/engine.py` | les règles de calcul et le classement |
| `app/backend/app/logic/reference.py` | **source unique** des listes de valeurs (secteurs, types d'opération, positions) et des traductions depuis la base |
| `app/backend/app/logic/scoring/real_data.py` | branchement sur la vraie base : traduit chaque stratégie en fiche fonds, puis appelle le moteur (`score_operation_on_base`) |
| `app/backend/tests/test_scoring_*.py` | tests pytest (critères, classement, configuration, corrections après revue, vraie base) |
| `app/backend/tests/fixtures/synthetic_scoring_data.py` | 7 fonds et 3 opérations **fictifs** (tests uniquement) |

## Hypothèses (à connaître pour l'oral)

1. **Périmètre : private equity uniquement** (architecture.md). Les listes de valeurs (types
   d'opération, positions, secteurs) sont celles d'architecture.md. Pas de VC, dette, immobilier ou
   infrastructure.
2. **Le stade de l'entreprise est mesuré par sa valeur d'entreprise (VE).** La base n'a pas de
   colonne « stade » ; pour du LBO, la taille de l'entreprise (fourchette `ev_min_eur_m` –
   `ev_max_eur_m` publiée par le fonds) dit mieux le segment visé qu'un libellé « amorçage /
   croissance / mature ».
3. **La période d'investissement est approchée par l'année du dernier fonds levé**
   (`last_fund_year`). La base n'a pas la date de fin de période d'investissement ; un fonds investit
   en général pendant environ 5 ans après sa levée. Poids faible (10) car la donnée est indirecte.
4. **Pas de critère géographique** : toute la base et toutes les opérations sont en France. Limite
   connue : un fonds régional (qui n'investit que dans une région) n'est pas distingué d'un fonds
   national.
5. **Pas de critère « type de fonds »** : toute la base est du PE. Le critère existe dans la
   configuration (E5) mais il est désactivé et non programmé.
6. **Les seuils (25 %, 10 %, 20 %, 4 ans, 6 ans) sont des conventions de bon sens**, pas des chiffres
   tirés d'une source. Ils sont dans `config.py` pour être ajustés.

## Entrées

**Fiche fonds** : les colonnes de `strategies.csv` utiles au score, mêmes noms. Une cellule vide
devient `None` (« non publié »), jamais 0. Les cellules multi-valeurs « a; b » sont acceptées.

`strategy_id`, `management_company`, `strategy_name`, `ticket_min_eur_m`, `ticket_max_eur_m`,
`ev_min_eur_m`, `ev_max_eur_m`, `stake`, `deal_types`, `sectors`, `last_fund_size_eur_m`,
`last_fund_year`.

**Fiche opération** (format minimal à valider avec Constantin) : tous les champs sont obligatoires,
une fiche incomplète ou invalide est refusée avec un message.

| Champ | Contenu |
|---|---|
| `operation_id`, `company_name` | identifiant et nom |
| `deal_type` | un type d'opération de la liste (`primary_lbo`, `secondary_lbo`, `build_up`, `growth`, `carve_out`) |
| `equity_ticket_eur_m` | fonds propres recherchés auprès du fonds, en M€ |
| `enterprise_value_eur_m` | valeur d'entreprise estimée, en M€ |
| `sector` | un secteur de la liste (pas `generalist`) |
| `stake_sought` | `majority` ou `minority` |
| `analysis_date` | date de l'analyse (AAAA-MM-JJ) ; sert à l'âge du dernier fonds, pour que le calcul ne dépende jamais de la date du jour |

## Règles (critères v1, `SCORING_CONFIG_V1`)

### Critères éliminatoires (sans poids)

Un seul critère non rempli : le fonds est **exclu** (score 0, pas de rang). Toutes les raisons sont
listées, pas seulement la première.

| | Critère | Exclu si | Pourquoi |
|---|---|---|---|
| E1 | Type d'opération | le type de l'opération n'est pas dans `deal_types` | un fonds qui ne fait pas ce type d'opération ne regardera pas le dossier |
| E2 | Ticket minimum | ticket < `ticket_min_eur_m` (**égal = accepté**) | en dessous, le dossier est trop petit pour le fonds ; l'égalité respecte sa fourchette publiée |
| E3 | Ticket maximum | ticket > `ticket_max_eur_m` (**égal = accepté**) | au-dessus, le fonds ne peut pas suivre seul |
| E4 | Position | fonds `majority` et opération minoritaire, ou l'inverse ; `both` accepte tout | un fonds majoritaire ne prend pas de minorité, et inversement |

### Critères graduels (total 100)

Points = poids × part obtenue.

| | Critère | Poids | 100 % | 50 % | 0 | Pourquoi |
|---|---|---|---|---|---|---|
| G1 | Secteur | 35 | secteur dans `sectors` | fonds `generalist` | autre secteur | premier filtre d'un fonds ; un généraliste accepte sans l'avantage d'un spécialiste |
| G2 | Adéquation de taille (VE) | 35 | VE dans [`ev_min`, `ev_max`] (bornes incluses) | hors fourchette mais à moins de 25 % d'une borne (VE ≥ 0,75 × min ou ≤ 1,25 × max) | plus loin | mesure du stade (hypothèse 2) ; les fourchettes publiées sont indicatives |
| G3 | Taille du fonds | 20 | ticket ≤ 10 % du dernier fonds | ≤ 20 % | > 20 % | un fonds diversifie et évite de concentrer son capital sur une ligne |
| G4 | Période d'investissement | 10 | dernier fonds levé il y a ≤ 4 ans | 5 ou 6 ans | ≥ 7 ans | hypothèse 3 ; âge = année de `analysis_date` − `last_fund_year` |

Adéquation de taille au total : ticket (E2, E3, éliminatoire) + VE (G2, 35) + ticket / fonds
(G3, 20) = 55 points sur 100 ; secteur : 35.

**Une seule borne de VE publiée** (décision d'Arthur, 2026-11-20) : le calcul se fait sur la borne
connue (par exemple VE ≥ minimum pour 100 %), et la borne absente est **listée dans `missing_data`**
avec une alerte (« VE maximum non publiée, calcul sur le minimum ; à vérifier »). Le fonds compte
donc une donnée manquante au départage. Aucune borne publiée : règle « donnée manquante » ci-dessous,
et **les deux bornes absentes comptent pour une seule donnée manquante** (une seule entrée
`"ev_min_eur_m, ev_max_eur_m"` dans `missing_data`, décision d'Arthur, 2026-11-20) : c'est le
critère VE qui manque, pas deux critères. Conséquence au départage : un fonds sans aucune borne et un
fonds avec une seule borne comptent chacun une donnée manquante pour la VE.

Si le dernier fonds est daté après la date d'analyse, il est traité comme récent (100 %), avec
une alerte dans `warnings` (« année du dernier fonds postérieure à la date d'analyse ; à vérifier »),
car c'est probablement une faute de frappe ou une date d'analyse ancienne.
`last_fund_year` doit être entre 1980 et 2100 : une faute de frappe (3000) est refusée.

**Bornes exactes et nombres décimaux.** Un ordinateur calcule 0,75 × 80,4 = 60,300000000000004.
Pour qu'une valeur exactement sur un seuil reste du bon côté (bornes incluses), les comparaisons
se font avec une marge d'un milliardième (`_EPS` dans `engine.py`), sans effet sur un cas réel.

### Valeur manquante (règle explicite)

| Critère | Effet | Ce que le résultat affiche |
|---|---|---|
| éliminatoire | **pas d'exclusion** : une information non publiée ne prouve pas une incompatibilité | statut « Donnée manquante », explication « critère non vérifiable, fonds conservé ; à vérifier avant contact », et une alerte dans `warnings` |
| graduel | **50 % des points** (`missing_data_ratio`) : règle neutre, ni punition des fonds discrets ni récompense de l'absence d'information | statut « Donnée manquante », explication « la moitié des points (règle neutre) » |

Chaque champ manquant utilisé est listé dans `missing_data`.

### Score et classement

- Score = somme des points graduels, arrondie à 0,1 (points de chaque critère arrondis à 0,01),
  **au plus proche, la moitié vers le haut** (60,25 → 60,3), comme à la main. Le calcul se fait en
  décimal pour éviter les erreurs d'arrondi informatique. Le score est la somme des points **déjà
  arrondis** de chaque critère, volontairement, pour que les points affichés s'additionnent toujours
  exactement au score. Une différence avec l'arrondi du total exact n'est possible qu'avec un ratio à
  3 décimales ou plus (par exemple 0,2414) ; la configuration actuelle n'en a pas.
- Classement des fonds non exclus, dans cet ordre :
  1. score le plus haut ;
  2. en cas d'égalité, le moins de données manquantes (le score le mieux étayé passe devant) ;
  3. puis le plus de points sur le secteur (`tie_break_criterion`) ;
  4. puis `strategy_id` par ordre alphabétique (l'ordre est toujours le même).
- Fonds exclus : listés à part (`excluded`), par `strategy_id`.

## Résultat

```
operation_id, config_version
ranked:   [{rank, strategy_id, strategy_name, management_company, excluded: false, score,
            criteria: [{id, label, kind, status, status_label, points, max_points, explanation}],
            missing_data, warnings, exclusion_reasons: []}]
excluded: [{rank: null, ..., excluded: true, score: 0, exclusion_reasons: [...],
            criteria: [critères éliminatoires seulement]}]
```

`status` : `pass` / `fail` (éliminatoire), `full` / `partial` / `none` (graduel), `missing`
(donnée manquante). `status_label` en donne le libellé français. Pour un critère éliminatoire,
`points` et `max_points` valent `null`.

## Deux exemples calculés à la main (aussi dans acceptance.md, SC1 et SC2)

Opération A (fictive) : LBO primaire, ticket 15 M€, VE 60 M€, `software_it`, majoritaire,
analyse le 2026-11-20.

| | SC1 : fonds Bravo | SC2 : fonds Foxtrot |
|---|---|---|
| Fiche | primary_lbo + build_up, ticket 5–20, VE 20–100, both, generalist, 100 M€ en 2021 | primary_lbo, ticket 10–15, VE 70–150, both, industrials, 75 M€ en 2019 |
| Éliminatoires | 5 ≤ 15 ≤ 20, both : conservé | 10 ≤ 15 ≤ 15 (égal au maximum : accepté), both : conservé |
| G1 secteur (35) | généraliste : 35 × 0,5 = 17,5 | industrials : 0 |
| G2 VE (35) | 20 ≤ 60 ≤ 100 : 35 | 60 < 70 mais 0,75 × 70 = 52,5 ≤ 60 : 35 × 0,5 = 17,5 |
| G3 taille du fonds (20) | 15 / 100 = 15 % : 20 × 0,5 = 10 | 15 / 75 = 20 % exactement : 20 × 0,5 = 10 |
| G4 période (10) | 2026 − 2021 = 5 ans : 10 × 0,5 = 5 | 2026 − 2019 = 7 ans : 0 |
| **Total** | **17,5 + 35 + 10 + 5 = 67,5** | **0 + 17,5 + 10 + 0 = 27,5** |

## Modifier la configuration

> Les poids, les filtres et les règles de confiance sont aussi affichés sur la page Methodology du site
> (`app/frontend/lib/methodology.ts`, vérifiés par `lib/methodology.test.ts`) : les modifier ensemble.
> Les seuils et libellés de tiers y sont lus directement dans `lib/score.ts`.

Tout se fait dans `app/backend/app/logic/scoring/config.py`, sans toucher à `engine.py` :

- **changer un poids** : modifier `"weight"` ; les poids des critères graduels actifs doivent faire
  **100** ;
- **changer un seuil** : modifier la valeur dans `"params"` (par exemple `"full_max_share": 0.10`) ;
- **désactiver un critère** : `"enabled": False` (et redistribuer son poids s'il est graduel) ;
- **changer la règle des données manquantes** : `"missing_data_ratio"` (0,5 = moitié des points) ;
- **changer la version** : `"version"`, recopiée dans chaque résultat.

Contrôles automatiques au chargement (le moteur refuse de se charger et dit pourquoi) : poids = 100,
entre 5 et 15 critères actifs (`active_criteria_min` ≤ `active_criteria_max`), ratios entre 0 et 1,
seuil partiel pas plus strict que le seuil complet, paramètres attendus présents et aucun paramètre
inconnu, poids positifs sur les critères graduels, ni poids ni paramètres sur les critères
éliminatoires, pas d'identifiant en double, critère de départage actif. Une configuration passée à
`score_operation` est revérifiée de la même façon.

Ajouter un **nouveau** critère demande d'écrire sa règle dans `engine.py` (une fonction, puis
l'enregistrer dans `ELIMINATORY_RULES` ou `GRADED_RULES`) et ses tests.

Après toute modification : `npm run verify`, puis mettre à jour ce fichier et, si les exemples
changent, les cas SC1 et SC2 d'acceptance.md (recalculés à la main).

## Branchement sur la vraie base (2026-11-25)

**Source des données** : la base de Simon, `app/backend/data/` : **153 stratégies appartenant à
109 sociétés de gestion** (`funds.csv` en liste 112, dont 3 sans aucune stratégie ; une société peut
avoir jusqu'à 6 stratégies). Lue par son chargeur `app/data/investors.py` (`load_investors`).
Chaque stratégie a une `source_url` ; la trace des sources est dans `source_log.csv`. Aucune donnée
synthétique dans la base (les données fictives restent dans `tests/fixtures/`).

**Niveau de calcul** : le moteur note des **stratégies** (153). Pour afficher une ligne par
société de gestion, `best_strategy_per_management_company(data, result)` garde la stratégie la
mieux classée de chaque société (fonction `buyer_longlist` de Simon, regroupement par `fund_id`).

**Utilisation** : la base est chargée **une fois** (au démarrage de l'application,
`app.state.investor_data`, ou dans un test), puis passée au moteur :
`score_operation_on_base(operation, data)` traduit les 153 stratégies (`real_data.py`, avec les
tables de `reference.py`) et appelle le moteur ; `real_data.py` ne lit aucun fichier. Les fichiers
de Simon ne sont pas modifiés ; les tables `LEGACY_*` et `scoring_input` de son `investor_scoring.py`
ne sont plus utilisées par le moteur (à retirer ou faire pointer vers `reference.py` par Simon).

### Correspondance colonnes et critères

| Critère | Colonne(s) de la base | Format | Traduction |
|---|---|---|---|
| E1 Type d'opération | `strategies.deal_types` | ~55 libellés libres, séparés par « ; » | union de ce que couvrent les libellés (table ci-dessous) |
| E2 Ticket minimum | `equity_ticket_min_eur_m`, sinon `fund_tickets.csv` (depuis le 2026-11-29) | M€ | voir « Tickets (E2, E3) » ; tolérance 0,75 × min |
| E3 Ticket maximum | `equity_ticket_max_eur_m`, sinon `fund_tickets.csv` (depuis le 2026-11-29) | M€ | voir « Tickets (E2, E3) » ; tolérance 1,25 × max |
| E4 Position | `stake` | libellés séparés par « ; » | `majority` ; `minority`, `controlling_minority`, `significant_minority`, `lead_minority`, `co-investor`, `reference_shareholder` → minoritaire ; majoritaire + minoritaire → `both` ; `control_not_explicit` ignoré |
| G1 Secteur | `normalized_sector_codes` + `strategy_sector_summary.sector_scope` + `strategy_sectors.polarity` | 10 codes (`sectors.csv`) | voir ci-dessous |
| G2 VE | `target_ev_min_eur_m`, `target_ev_max_eur_m` | M€ | directe |
| G3 Taille du fonds | **aucune** | – | toujours donnée manquante |
| G4 Période d'investissement | **aucune** | – | toujours donnée manquante |

Toutes les colonnes de montants sont en **M€** (de 0,15 à 800 M€ dans la base : aucune valeur en €).

**Types d'opération (E1)** :
- `buyout`, `lbo`, `transmission` → LBO primaire **et** secondaire (« buyout » ne précise pas) ;
- `primary_lbo`, `mbo`, `mbi`, `obo`, `management_buyout`, `primary_buyout` → LBO primaire ;
- `growth`, `growth_capital`, `growth_equity` → growth ; `growth_buyout` → growth et LBO primaire ;
- `build_up`, `buy_and_build`, `add_on` → build-up ; `carve_out` → carve-out ;
- libellés **hors PE** (venture, mezzanine, dette senior, quasi-fonds propres, infrastructure,
  financement de projet, immobilier hôtelier, création d'entreprise...) : connus, ne couvrent rien ;
  un fonds qui n'a que ceux-là reçoit `non_pe` et est exclu de toute opération de PE ;
- `family_succession` → LBO primaire (depuis les critères v2, 2026-11-25) ;
- libellés **vagues** (`impact`, `long_term`, `turnaround`, `acquisition`,
  `market_consolidation`, `public_to_private`...) : ignorés ; un fonds qui n'a que ceux-là a une
  liste « donnée manquante ».

Listes complètes (recopiées dans les tests, `test_scoring_real_data_guards.py`) :
- **hors PE (18)** : `venture`, `venture_growth`, `mezzanine`, `senior_debt`, `quasi_equity`,
  `hybrid_capital`, `convertible_financing`, `acquisition_financing`, `sponsorless_financing`,
  `infrastructure`, `infrastructure_equity`, `infrastructure_growth`, `growth_infrastructure`,
  `project_finance`, `greenfield`, `brownfield`, `hospitality_real_estate`, `company_creation` ;
- **vagues (19)** : `impact`, `long_term`, `evergreen`, `long_term_direct_investment`, `technology`,
  `transformation`, `special_situations`, `turnaround`, `restructuring`, `co_investment`,
  `minority_co_investment`, `flexible_capital`, `international_expansion`, `acquisition`,
  `change_of_ownership`, `shareholder_reorganisation`, `public_to_private`,
  `market_consolidation`, `sponsorless`.
- `sector_scope` connus : `GENERALIST_OPEN`, `GENERALIST_PLUS_PREFERENCES`, `SECTOR_THEMES`,
  `UNKNOWN_SECTOR` (3 stratégies, secteur → donnée manquante) ; `polarity` : `INCLUDED`,
  `EXCLUDED_EXPLICIT`.

**Secteurs (G1)** : `TECH_SOFTWARE` → logiciel ; `HEALTHCARE` → santé ; `BUSINESS_SERVICES` →
services aux entreprises ; `INDUSTRIALS` → industrie ; `CONSUMER` → consommation et distribution ;
`FINANCIAL_SERVICES` → services financiers ; `ENERGY_ENV` → énergie et environnement ; `FOOD_AGRI` →
agroalimentaire **et** agriculture ; `INFRA_TRANSPORT` → transport et logistique ;
`REAL_ESTATE_HOSPITALITY` → construction et immobilier (**approximation** : l'hôtellerie n'a pas
d'équivalent dans le vocabulaire du moteur). `sector_scope` = `GENERALIST_OPEN` → fonds généraliste ;
`GENERALIST_PLUS_PREFERENCES` → secteurs préférés + généraliste. Un fonds qui **exclut** explicitement
un secteur (2 fonds) → donnée manquante, car le moteur ne sait pas exprimer une exclusion.

### Qualité des données, critère par critère (après traduction, 153 stratégies)

| Critère | Donnée manquante | Remarque |
|---|---|---|
| E1 Type d'opération | 5 | 14 fonds reconnus hors PE (`non_pe`) |
| E2 / E3 Ticket | 124 / 124 avec la base seule ; **46** stratégies sans ticket avec le classeur (2026-11-29) | voir « Tickets (E2, E3) » |
| E4 Position | 57 | |
| G1 Secteur | 5 | |
| G2 VE | **131 sans aucune borne** (+ 3 avec une seule borne) | la VE manque pour 131 fonds sur 153 |
| G3 Taille du fonds | **153** | colonne absente de la base |
| G4 Période d'investissement | **153** | colonne absente de la base |

**Conséquences à connaître** :
- **G3 et G4 n'ont aucune donnée** : chaque fonds reçoit les mêmes **15 points neutres**
  (20 × 0,5 + 10 × 0,5). Ils ne départagent aucun fonds ; le classement repose sur le secteur (G1)
  et la VE (G2). Une proposition pour les remplacer est à soumettre au groupe.
- La VE manquant pour 131 fonds, la plupart reçoivent 17,5 points sur G2 : beaucoup d'ex æquo
  (par exemple 42 stratégies à 67,5 pour un LBO small cap, 41 avant la traduction de
  `family_succession`), départagés par le nombre de données
  manquantes, puis les points en secteur, puis **l'ordre alphabétique** de `strategy_id`.
- E1 est strict : un fonds qui publie `buyout` sans `build_up` est **exclu d'un build-up**. Pour
  le build-up mid cap d'exemple, **112 stratégies sont exclues au total, dont 107 au moins en
  partie par E1** (84 par E1 seul). Règle à rediscuter avec le groupe.
- Libellés « vagues » proches du LBO : `family_succession` couvre le LBO primaire depuis les critères
  v2 (Aldebaran Transform devient éligible). Restent à rediscuter : `acquisition` (ferait entrer
  `str-ext-caravelle-holding` et `str-ext-samfi-holding`), `public_to_private`,
  `change_of_ownership` et `shareholder_reorganisation` (sans effet sur un fonds aujourd'hui exclu).

## Limites connues

- Les seuils sont des conventions, pas des données sourcées.
- Le stade et la période d'investissement reposent sur des approximations (hypothèses 2 et 3).
- Les fonds régionaux ne sont pas distingués (hypothèse 4).
- Sur la vraie base, G3 et G4 n'ont aucune donnée (voir ci-dessus) et la VE manque pour 131 fonds.
- La traduction des libellés de la base est un choix (validé par Arthur, 2026-11-25), pas une donnée
  sourcée ; une nouvelle valeur dans le CSV (type d'opération, position, code secteur,
  `sector_scope` ou `polarity`) fait échouer un test tant qu'elle n'est pas classée dans
  `reference.py`.
