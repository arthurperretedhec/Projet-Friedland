# Enrichissement financier v3

Référence avant modifications : `db07cbb` (PR #13 et #18). La branche et l’index étaient propres.
Les rapports du kit existaient dans Téléchargements et ses changements étaient absents des CSV
du dépôt. Les stashes ont été comparés par différence avec leur parent, sans application.

- Le kit apporte six observations promues et onze lignes financières ou génériques.
  Le [registre du kit](financial-public-evidence.csv) conserve les qualifications et les pistes.
- Le stash WIP fournit 48 ajouts par mesure ou ligne sur 32 stratégies, après rapprochement avec
  le kit et la version actuelle. Le [registre public du stash](financial-stash-evidence.csv)
  conserve les sources et les décisions historiques. Les anciennes attentes de test et les
  anciens rapports de couverture décrivent un autre état de la base. Deux lignes de tickets
  d’affichage du stash sont redondantes avec les bornes priorisées de la base. Le deuxième stash
  contient une règle d’ignorance locale et trois entrées historiques AI-USAGE, sans données financières.
- Le registre d’exclusion reste celui de la PR #13. Le classeur des tickets reste celui de l’équipe.

## Couverture avant / après

Un ticket exploitable désigne au moins une borne effectivement retenue par les règles de la
PR #18, y compris les tickets généraux autorisés et ceux signalés à confirmer. L’EV est celle
de la fiche stratégie. Les observations indicatives du catalogue ne sont pas comptées.

| Population | Effectif | Ticket retenu | Sans ticket retenu ni EV | Ticket direct dans la base |
|---|---:|---:|---:|---:|
| Stratégies actives | 145 | 107 → 110 | 32 → 25 | 31 → 38 |
| Catalogue complet | 153 | 107 → 110 | 40 → 33 | 31 → 38 |

Sur les 110 tickets actifs retenus, 38 viennent de la base, 19 d’un libellé exact,
3 d’un libellé rapproché et 50 du ticket général. Parmi eux, 32 portent déjà la
catégorie interne du classeur et 4 stratégies utilisent un ticket marqué à confirmer.

## Bornes ajoutées en M€

| Stratégie | Ticket d’equity | EV | EBITDA |
|---|---:|---:|---:|
| Argos Climate Action | 15–100 | 25–200 | 5–25 |
| Argos Mid-Market | 30–100 | — | — |
| AREV I | 25–75, ticket initial | 40–200 | — |
| Initiative & Finance PME | 3–20 | — | — |
| Initiative & Finance Tomorrow | 20–80 | — | — |
| NCI PME/ETI | 3–15, communiqué RD6 et page PME/ETI concordants | — | — |
| Verdoso | maximum 10 | — | — |
| Vivalto Partners | — | 50–500 | — |
| Alpha Private Equity | — | 100–500 | — |
| Ardian Buyout | — | 400–2 000 | — |
| Astorg Flagship | — | minimum 500 conservé, borne haute ouverte | — |
| B & Capital | — | 30–150 | — |
| Weinberg Co-Invest | — | 25–200 | — |
| FrenchFood Agro Invest | — | 2–25 | — |
| Meanings Infrastructure | — | 30–150 | — |
| Sparring Transmission | — | — | 3–15 |
| InnovaFonds Equity | — | — | 2–20 |
| InnovaFonds Flex | — | — | 2–12 |

Les maxima d’EBITDA sont dans le catalogue financier. Celui-ci contient aussi les nouvelles
observations de chiffre d’affaires et les observations indicatives provenant des deux sources.

## Conflits, observations et vérification

- MBO+ Buyout : la page Buyout actuelle indique 20–200, comme la base. Le communiqué daté
  indique 20–150. L’ancienne fourchette est conservée à titre historique.
- Initiative & Finance PME : la page anglaise donne une EV d’environ 10–80, contre 10–75
  en base. Elle indique séparément un CA d’environ 5–100, tandis que la page générale donne
  5–75 en général. L’écart reste documenté et les valeurs de la base sont préservées.
- Pléiade : la page actuelle concorde avec la base. Elle indique un CA supérieur à 20 avec
  exception et 8–25 à l’entrée. Les observations antérieures restent traçables.
- La page anglaise d’AREV qualifie 25–75 de ticket d’equity initial. Le doublon générique
  a été retiré du catalogue et demeure traçable dans le registre.
- DEMEA : 8–60 et 8–50 selon le bloc de la page Buyout. Les EV indicatives ont été rapprochées
  de chaque activité (20–250 Buyout, 20–300 Mezzanine, 20–500 Senior). Le ticket du sponsor reste vide.
- RAISE : les montants génériques publiés et les tickets d’affichage historiques couvrent des
  périmètres à clarifier. La priorité de la PR #18 demeure. Les montants mixtes de CAPZA et les
  montants génériques d’IDIA ou de Sagard ne créent pas de bornes d’equity.
- Vivalto cite 15–50 en incluant les co-investissements. Alpha et Chevrillon publient des
  fourchettes avec exceptions. Ces montants restent documentaires. Les observations historiques,
  tierces, non rattachées (Eurazeo et Montefiore) ou ambiguës restent signalées dans le registre.
- Les six promotions du kit ont été revérifiées sur les pages officielles. Les données
  additionnelles s’appuient aussi sur les preuves publiques datées du 28 novembre et extraites
  du stash. La présence d’une observation dans le registre ne signifie pas qu’elle renseigne
  une borne du moteur. Les sources tierces à confirmer et les anciens tickets du classeur
  restent régis par la PR #18.

## Scoring et affichage

Le profil API réutilise la même sélection que le filtre et le même classeur chargé au démarrage.
Le tableau, le panneau et l’export utilisent les bornes retenues et le panneau conserve
la qualification de la source. Les explications distinguent les bornes retenues des limites après multiplication : 0,75 pour le
minimum et 1,25 pour le maximum. À ticket industriel 15 M€, 75 → 73 stratégies actives classées
et 67 → 65 sociétés : AREV exige au moins 18,75 après tolérance, Verdoso accepte au plus 12,5.
Le cas build-up de référence reste à 37 stratégies classées sur le catalogue complet.

## Tests

`npm run verify` a réussi (419 tests backend, 38 tests frontend et 7 parcours Chromium).
Les scénarios à 1440 et 390 px vérifient la présence de la fourchette publiée et du rappel
de tolérance. Un parcours Capital Grand Est contrôle la valeur exacte dans le classement,
la fiche, le bandeau et le CSV téléchargé. `git diff --check` a réussi.
