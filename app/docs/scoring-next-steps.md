# Moteur de score : prochaines étapes (v3 proposée)

Statut : **proposition, non codée** (Arthur Perret, 2026-11-30). Le moteur livré pour le rendu reste
la **v2** décrite dans [scoring.md](scoring.md) : les classements de la démo et du PowerPoint ne
changent pas. Cette note sert au business plan et à l'oral : elle dit ce que nous améliorerions
ensuite, pourquoi, à quel prix, et comment nous le validerions.

## Rappel : le moteur actuel (v2) en une minute

- **Critères éliminatoires** : type d'opération (E1), ticket minimum et maximum avec une tolérance
  de 25 % (E2, E3), position majoritaire ou minoritaire (E4). Un seul critère non rempli exclut le
  fonds. Une donnée **non publiée** n'exclut jamais.
- **Critères notés** (total 100) : secteur 40, type de fonds 25, capacité à mener l'opération 15,
  géographie 10, spécialité de transaction 10. Chaque critère donne 100 %, 50 % ou 0 % de ses points.
- **Donnée manquante sur un critère noté** : 50 % des points (règle neutre).
- **Indice de confiance** : nombre de données manquantes sur les 9 critères actifs (0–1 élevé,
  2–3 moyen, 4 ou plus faible).
- **Tiers** (dans l'interface) : Tier 1 si score ≥ 80, Tier 2 si ≥ 60, sinon Tier 3.

## Ce que montrent les chiffres aujourd'hui

Mesures du 2026-11-30 sur `main`, avec la route `POST /api/score` (145 stratégies à l'écran,
regroupées par société de gestion) :

| Opération type | Sociétés classées | Tier 1 / 2 / 3 | Scores différents | Plus gros groupe d'ex æquo | Sociétés du top 10 à égalité avec une autre |
|---|---|---|---|---|---|
| LBO agroalimentaire, VE 60 M€, ticket 25 M€ (cas test commun) | 62 | 9 / 26 / 27 | 21 | 10 sociétés à 70 | 7 |
| LBO agroalimentaire, VE 200 M€, ticket 80 M€ | 48 | 5 / 18 / 25 | 19 | 10 à 70 | 6 |
| LBO industrie, VE 40 M€, ticket 15 M€ | 65 | 23 / 24 / 18 | 23 | 8 à 90 | 9 |
| Build-up santé, VE 120 M€, ticket 40 M€ | 31 | 16 / 9 / 6 | 16 | 6 à 100 | 8 |
| Growth logiciel minoritaire, VE 30 M€, ticket 8 M€ | 64 | 8 / 18 / 38 | 15 | 16 à 55 | 10 |

Disponibilité des données (153 stratégies de la base) :

| Donnée | Stratégies renseignées |
|---|---|
| Ticket (base + classeur des tickets) | 110 |
| Valeur d'entreprise visée (VE), au moins une borne | environ 30 |
| Position (majoritaire / minoritaire) | 97 |
| Spécialité de transaction | 134 |
| Taille du dernier fonds levé | **0** |
| Année du dernier fonds levé | **0** |
| Année de la dernière prise de participation (`portfolio_extended.csv`) | 43 sociétés de gestion sur 109 |

**Ce qu'il faut en retenir** : les notes « tout ou rien » produisent **peu de scores différents** (15
à 23 pour 31 à 65 sociétés). Le haut du classement est donc souvent départagé par la règle d'égalité
plutôt que par le score. Et les critères de taille (VE, taille et âge du fonds) sont **désactivés**
faute de données, alors qu'ils comptent dans le choix d'un acheteur.

## Les six pistes

### a. Données manquantes : ne plus les mêler au score

- **Problème.** Un critère noté sans donnée rapporte 50 % de ses points. Le score mélange donc deux
  choses : l'adéquation du fonds et notre ignorance. Surtout, on ne peut pas activer un critère peu
  renseigné : la VE, connue pour environ 30 stratégies sur 153, donnerait 50 % des points à plus de
  120 fonds et écraserait les écarts. Aujourd'hui, 2 à 12 sociétés classées par opération ont au moins
  un critère noté sans donnée, et 15 à 32 un critère éliminatoire sans donnée.
- **Piste.** Calculer le score **sur les critères connus seulement** : score = 100 × points obtenus /
  points maximum des critères connus. Le manque de données se lit alors dans l'**indice de
  confiance**, plus dans le score. Dans le détail « Why this score », un critère sans donnée apparaît
  « non compté », avec son explication.
- **Compromis.** Sans garde-fou, un fonds dont on ne connaît que le secteur (et qui le cible)
  obtiendrait 100 et passerait devant un fonds complet et bien aligné. La règle actuelle à 50 % évite
  justement cela, au prix d'un score moins lisible.
- **Recommandation : garde-fou A, un plancher de couverture.** Si moins de 70 % du poids des
  critères notés est connu, le score est plafonné sous le seuil du Tier 1 et la confiance est
  « faible ». Le seuil de 70 % est une convention, réglable dans `config.py`. Un test vérifiera qu'un
  fonds incomplet ne passe jamais devant un fonds complet et bien aligné.
- **Confiance.** Elle serait calculée sur la **part du poids connu**, et plus seulement sur un
  nombre de critères, car un critère à 30 points pèse plus qu'un critère à 5. Les données
  éliminatoires manquantes (ticket, position) continueraient de baisser la confiance.

### b. Notes progressives pour le ticket et la VE (échelle logarithmique)

- **Problème.** Aujourd'hui, le ticket est un oui ou non : un ticket de 25 M€ vaut autant au milieu
  d'une fourchette 10–100 M€ qu'au ras de sa borne. Avec des notes à 100 / 50 / 0, beaucoup de fonds
  sont ex æquo (tableau ci-dessus).
- **Piste.** Noter la **position dans la fourchette** du fonds, sur une échelle logarithmique. En
  log, 10 → 20 M€ est le même écart que 50 → 100 M€, ce qui correspond à la façon dont les fonds
  raisonnent en taille. Le centre est la moyenne géométrique √(min × max), par exemple 31,6 M€ pour
  10–100 M€. La note vaut 100 % au centre, environ 60 % sur une borne, puis baisse jusqu'à 0 à la
  limite de tolérance. Pour le ticket, E2/E3 restent la barrière d'exclusion (au-delà de ±25 %) et
  le nouveau critère classe les fonds gardés. Pour la VE, sans barrière, la note tombe à 0 au-delà
  d'un facteur 1,5 hors fourchette.
- **Cas limites prévus.** Fourchette réduite à un point (min = max) ; une seule borne publiée (note
  fixe si elle est respectée, borne absente signalée) ; aucune fourchette (critère non compté, voir a) ;
  ticket égal à la VE.
- **Compromis.** Les fourchettes publiées sont indicatives : la précision du log est en partie
  apparente. C'est néanmoins plus fidèle qu'un oui ou non, et cela réduit les ex æquo.
- **Recommandation.** À faire, avec un test de **monotonie** : un ticket plus proche du centre ne
  baisse jamais le score.

### c. Capacité à investir

- **Problème.** Un fonds en fin de période d'investissement, ou dont le ticket demandé dépasse 10 à
  15 % de la taille du fonds (limite de concentration usuelle), est un mauvais acheteur même s'il
  coche tous les critères. Mais **la base ne contient ni la taille ni l'année du dernier fonds** (0 sur
  153) : les critères G3 et G4 existent dans le code et sont désactivés.
- **Pistes.** Option 1 : coder le bonus et le malus (âge du fonds, part du ticket dans le fonds) et
  ne les appliquer que si la donnée existe. Aujourd'hui, cela n'aurait aucun effet. Option 2 : utiliser
  un **indicateur indirect d'activité**, l'année de la **dernière prise de participation** publiée
  (`portfolio_extended.csv`). Elle est connue pour 43 sociétés de gestion sur 109, dont 26 avec une
  entrée en 2026. Par exemple : léger bonus si la dernière entrée date de 2 ans ou moins, léger malus
  au-delà de 5 ans, rien si la donnée manque.
- **Compromis.** L'option 2 mesure l'**activité récente**, pas la période d'investissement : un fonds
  peut investir activement en fin de période. Une absence de participation publiée ne prouve pas
  l'inactivité, d'où « rien si la donnée manque ».
- **Recommandation : option 2**, avec un poids faible et une explication claire dans le détail du
  score. Les critères G3 et G4 restent prêts pour le jour où la taille et l'année des fonds seront
  collectées.

### d. Adéquation sectorielle graduée

- **Problème.** Le secteur (40 points, le plus gros poids) est noté 100 % (ciblé), 50 %
  (généraliste) ou 0. Un fonds « consommation » reçoit 0 pour une PME agroalimentaire, autant qu'un
  fonds « logiciel ».
- **Piste.** Trois niveaux : **secteur cœur** 100 %, **secteur voisin** environ 60 %, **généraliste**
  50 %, autre secteur 0. Les voisinages seraient listés dans une table unique (`reference.py`). Par
  exemple : agroalimentaire, agriculture et consommation ; logiciel, médias et télécoms, services aux
  entreprises ; industrie, transport et énergie.
- **Compromis.** La table des voisins est un **jugement**, pas une donnée sourcée. Elle doit être
  validée par le groupe (et idéalement par Friedland) et documentée ligne par ligne.
- **Recommandation.** À faire, avec une table courte et validée plutôt qu'exhaustive.

### e. Tiers calculés au backend

- **Problème.** Les seuils 80 / 60 sont définis **uniquement dans l'interface** (`lib/score.ts`). Le
  backend ne connaît pas les tiers : un export, ou un autre écran, devrait recopier les seuils, avec un
  risque d'écart. Par ailleurs, un fonds peut être en Tier 1 avec une confiance seulement moyenne (1 à
  8 sociétés selon l'opération ci-dessus). Aucun n'a aujourd'hui une confiance faible.
- **Piste.** Définir les seuils **à un seul endroit**, la configuration du moteur. L'API renverrait
  le tier de chaque société et les seuils utilisés (champs ajoutés, sans casser le format actuel), et
  l'interface les afficherait.
- **Compromis.** Des seuils **relatifs** (les 10 premiers, ou le meilleur quart) garantiraient
  toujours un Tier 1, même pour une opération sans bon acheteur : c'est trompeur pour le banquier. Des
  seuils **absolus** peuvent donner un Tier 1 vide, mais c'est une information utile.
- **Recommandation : seuils absolus, et le Tier 1 exige une confiance non faible.** Sinon le fonds
  descend en Tier 2, avec la raison affichée. Après la normalisation (a), les scores vont monter : les
  seuils 80 / 60 seront recalibrés avec la méthode de validation ci-dessous. Ce changement touche des
  fichiers de l'interface (Antoine, Alexandre) et se fera avec eux.

### f. Départage des égalités

- **Problème.** L'ordre est déjà déterministe et documenté : score, puis le moins de données
  manquantes, puis la qualité de la source, puis l'identifiant de la stratégie. Mais avec peu de
  scores différents, ces règles décident souvent du haut du classement (jusqu'à 10 sociétés du top 10
  à égalité avec une autre). Et en dernier recours, l'ordre alphabétique de l'identifiant n'a aucun
  sens métier.
- **Piste.** Les pistes b et d réduisent d'abord les égalités. Puis le départage devient : score,
  **part du poids connu** (plus fine que le nombre de données manquantes), qualité de la source,
  identifiant. La société de gestion garde sa meilleure stratégie selon le même ordre.
- **Recommandation.** À faire, avec un test : le même résultat quel que soit l'ordre des fonds en
  entrée.

## Poids v3 proposés (hypothèse à calibrer)

Ces poids sont un **point de départ**, pas un résultat. Ils seront ajustés par la méthode de
validation ci-dessous.

| Critère | v2 (actuel) | v3 (proposé) | Pourquoi |
|---|---|---|---|
| Secteur (gradué, piste d) | 40 | **30** | reste le premier critère ; le niveau « voisin » le rend plus fin |
| Type de fonds | 25 | **20** | métier principal du fonds |
| Capacité à mener l'opération | 15 | **15** | inchangé |
| Position du ticket dans la fourchette (piste b) | – | **10** | nouveau : 110 stratégies ont un ticket |
| Position de la VE dans la fourchette (piste b) | – | **10** | nouveau : possible grâce à la normalisation (a) |
| Géographie | 10 | **10** | inchangé |
| Spécialité de transaction | 10 | **5** | donnée déclarative, souvent absente des sites |
| **Total** | 100 | **100** | |

L'indicateur d'activité (piste c) serait un léger bonus ou malus, de quelques points, et non un
critère pondéré, tant que sa couverture reste partielle.

## Méthode de validation prévue

1. **Tests automatiques** (pytest), écrits avant le code :
   - le score reste entre 0 et 100 ;
   - monotonie : un ticket plus proche du centre ne baisse jamais le score ;
   - un fonds avec des données manquantes ne passe pas devant un fonds complet et bien aligné ;
   - cas limites : ticket égal à la VE, valeurs pile sur les bornes, fonds sans fourchette publiée ;
   - classement identique quel que soit l'ordre des fonds.
2. **Analyse de sensibilité.** Un petit script fait varier **chaque poids de ±20 %** (les autres sont
   ajustés pour garder un total de 100) sur les cinq opérations types ci-dessus. Il mesure, pour
   chaque variation, combien de sociétés entrent ou sortent du **top 10** et du Tier 1. Si une
   variation de 20 % d'un seul poids change plus de 2 sociétés du top 10, le classement dépend trop de
   ce poids : on le revoit ou on le présente comme fragile.
3. **Calibrage sur des opérations réelles.**
   - Première vérification interne : les opérations publiques de `deals.csv`, dont l'acheteur est
     connu. Le vrai acheteur apparaît-il dans notre top 10 ou en Tier 1 ?
   - Ensuite, avec Friedland : quelques mandats passés, anonymisés, avec la liste des fonds réellement
     intéressés. On mesure la part de ces fonds présents dans notre top 10 et en Tier 1, puis on ajuste
     les poids et les seuils des tiers.
   - Ces données de mandats sont confidentielles. Leur usage demande l'accord de Friedland.
4. **Relecture humaine.** Un banquier relit le top 10 de 2 ou 3 opérations et signale les fonds
   absurdes ou manquants. Ces cas deviennent des tests.

## Ordre de mise en œuvre (après le rendu)

1. Tests de propriétés sur le moteur v2, pour figer son comportement.
2. Normalisation et nouvelle confiance (a).
3. Notes progressives pour le ticket et la VE (b).
4. Secteur gradué (d).
5. Indicateur d'activité (c).
6. Départage (f).
7. Tiers au backend, puis dans l'interface avec ses responsables (e).
8. Analyse de sensibilité, puis calibrage des poids et des seuils.
9. Mise à jour de `scoring.md` et des critères d'acceptation.

La v2 resterait disponible dans le code pour comparer les classements, comme la v1 aujourd'hui.
