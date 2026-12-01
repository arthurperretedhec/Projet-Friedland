# Moteur de score v3 : simulation (étape 1)

Statut : **simulation à valider par le groupe, moteur non modifié** (Antoine Rossignol, 2026-12-01).
L'application calcule toujours la **v2** décrite dans [scoring.md](scoring.md). Cette note compare la
v2 à deux variantes calculées à part, pour que le groupe valide les poids et les règles avant tout
code dans le moteur (étape 2). Elle complète la proposition d'Arthur dans
[scoring-next-steps.md](scoring-next-steps.md).

## Comment relancer

Depuis `app/backend` :

```
PYTHONPATH=. .venv/bin/python scripts/simulate_scoring_v3.py  > /tmp/report_v3.md
PYTHONPATH=. .venv/bin/python scripts/simulate_scoring_v31.py > /tmp/report_v31.md
```

La v2 vient de l'API elle-même (`POST /api/score`), les deux variantes sont recalculées dans les
scripts à partir de la même base. Les rapports complets (top 15 de chaque deal, fonds surveillés)
sont produits par ces commandes ; les chiffres ci-dessous en sont extraits, données de `main`
du 2026-12-01.

## Ce qui est simulé

**Deals types** : LBO primaire majoritaire, secteurs industrie et santé, tickets 8, 30 et 120 M€,
VE fixée à 2 × le ticket (hypothèse, pas une donnée).

**v3** (brief du groupe) : filtres v2 inchangés (type d'opération, ticket ± 25 %, position) plus un
filtre de rôle pour un LBO majoritaire (prêteurs, venture, co-investisseurs, acheteurs d'actifs
réels, add-on seulement). Score sur 100 : taille 30 (distance logarithmique au centre de la
fourchette), secteur 25, thèse prouvée 20 (participations au niveau de la société de gestion),
type et rôle 10, activité récente 5, spécialité 5, géographie 5. Donnée manquante : 40 % des
points. Tiers par règles (T1 : taille 75–100 %, preuve sectorielle, capacité à mener).

**v3.1** (proposition de l'assistant, en réponse aux défauts de la v3) :

1. Adéquation et confiance séparées : une donnée manquante baisse la confiance (haute, moyenne,
   basse) et s'affiche « à vérifier », elle ne fait plus descendre de tier.
2. Capacité à mener déduite du portefeuille : au moins 2 participations Buyout depuis 2021.
3. Borne de taille manquante estimée avec le rapport médian des stratégies qui publient les deux
   (ticket max ≈ 4,5 × min, VE max ≈ 5,4 × min), signalée « estimée ».
4. Thèse : seules les participations comparables comptent (pas Venture, Infrastructure ni Debt) ;
   preuve = 2 participations du secteur depuis 2021, ou 1 et au moins 15 % du portefeuille.
5. T1 demande aussi un score d'au moins 65 ; activité et récence graduées.

## Résultats

### Répartition par tier (sociétés de gestion classées)

| Deal | v2 T1/T2/T3 | v3 | v3.1 |
|---|---|---|---|
| Industrie 8 M€ | 20/25/16 | 10/14/36 | 13/17/30 |
| Industrie 30 M€ | 18/20/21 | 10/20/28 | 8/26/24 |
| Industrie 120 M€ | 15/12/13 | 2/13/24 | 2/19/18 |
| Santé 8 M€ | 11/27/23 | 9/15/36 | 5/23/32 |
| Santé 30 M€ | 11/26/22 | 10/21/27 | 5/30/23 |
| Santé 120 M€ | 11/15/14 | 4/12/23 | 5/16/18 |

Tiers v2 = seuils de l'interface (≥ 80, ≥ 60). Le filtre de rôle écarte 1 stratégie par deal.

### Cohérence et écart des scores (top 15)

| Deal | Ex-aequo v2 → v3 → v3.1 | 1er − 10e (pts) | Meilleur T2 − plus faible T1, v3 → v3.1 |
|---|---|---|---|
| Industrie 8 M€ | 11 → 0 → 1 | 5 → 16 → 17,5 | +21 → +1 |
| Industrie 30 M€ | 10 → 0 → 2 | 10 → 10 → 14 | +36 → +17 |
| Industrie 120 M€ | 10 → 0 → 0 | 10 → 13 → 17 | +14 → +5 |
| Santé 8 M€ | 9 → 1 → 1 | 20 → 22 → 22 | +35 → +3 |
| Santé 30 M€ | 10 → 1 → 1 | 20 → 17 → 19 | +28 → +12 |
| Santé 120 M€ | 8 → 0 → 0 | 17,5 → 19 → 21 | +28 → +18 |

Les ex-aequo disparaissent, mais environ la moitié des voisins restent à moins d'un point : le rang
exact au sein d'un tier n'est pas fiable, le tier l'est davantage.

### Cas suivis

- **Astorg vs Initiative & Finance, santé 40 M€** : Astorg 15e en v2, 33e en v3 (T3), 37e en v3.1
  (T3), car aucun ticket publié et une VE cible de 100–500 M€ ; I&F 34e en v2, 7e en v3 (T1),
  11e en v3.1 (T2). À 150 M€, I&F est exclu par son ticket maximum ; Astorg est 5e en v3 (T2) et
  1er en v3.1 (T1, « capacité à mener : à vérifier »).
- **InfraVia** passait en T1 en v3 à 30 M€ grâce à ses participations d'infrastructure ; en v3.1 il
  est en T2 avec 33 à 44 points.
- **ArchiMed** (santé, sans ticket publié) : 88,5 points mais T2 en v3 à 8 M€ ; 1er (T1) en v3.1.
- **PAI, Eurazeo, Dentressangle à 120 M€ en industrie** : T2 en v3 comme en v3.1, faute de preuve
  sectorielle récente dans notre portefeuille. Un banquier les citerait sans doute en premier.

## Limites (à dire avec les chiffres)

- **Pas de backtest.** Aucun fichier de backtest dans le dépôt et `deals.csv` (17 deals) n'a ni
  ticket ni VE : la comparaison top 5, top 10 et rang médian demandée par le brief n'est pas
  calculable.
- **Pas de vérité de référence.** « Plus pertinent » est jugé ici sur la cohérence (ex-aequo, écart
  entre tiers) et sur l'intuition de l'assistant, pas sur l'avis d'un banquier.
- **Données trouées.** 942 participations sans année d'entrée et 1 899 sans type : cela pèse plus
  que le choix des poids. 35 stratégies sur 145 ont un rôle « contrôle non vérifié », 11 une seule
  borne de taille, 22 aucune donnée de taille.
- **Interprétations du brief** : T2 « généraliste actif » lu comme taille ≥ 50 % et une
  participation depuis 2023 ; venture repéré par `investment_type = Venture` ; VE = 2 × ticket.
- Les scripts n'ont pas de tests calculés à la main (prévus à l'étape 2 dans `acceptance.md`).

## Décisions demandées au groupe

1. Retenir la v3 du brief ou la v3.1 comme base de l'étape 2.
2. Une voie T1 pour les grands généralistes (taille centrée, capacité à mener, au moins 3 Buyout
   depuis 2021 tous secteurs) : oui ou non.
3. « Contrôle non vérifié » admis en T1 avec la mention « à vérifier » : oui ou non.
4. Afficher comme équivalents les fonds à moins de 3 points d'écart dans un même tier.

## Avant de coder

- **Test à l'aveugle** : un banquier écrit son top 10 pour 3 deals avant de voir l'outil ; on
  compare v2, v3 et v3.1 à sa liste.
- **Backtest** : renseigner ticket et VE des 17 deals de `deals.csv`, puis mesurer le rang de
  l'acquéreur réel.
- **Données** : compléter année d'entrée et type des participations depuis les sites officiels des
  sociétés de gestion uniquement.
