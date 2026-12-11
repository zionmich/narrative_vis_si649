# County data

The county view uses `data/counties.csv` for overall adult obesity prevalence and median household income. The adjacent state profile uses income-specific estimates from `data/brfss.csv` and has its own year selector.

## Sources

- Obesity: [CDC PLACES 2025 release, 2023 estimates](https://github.com/countyhealthrankings/county_health_measure_calculations/blob/main/raw_data/BRFSS/PLACES__County_Data_(GIS_Friendly_Format),_2025_release_20251205.csv), field `OBESITY_CrudePrev` (source blob `1b82b5e86bb508eb8ae337a0d4ead71528394956`).
- Income: [OpenIntro 2023 ACS five-year county extract](https://github.com/openintrostat/openintro/blob/main/data-raw/county_2023/county_2023.csv), median household income (source blob `3f9ca1a29f4dcd763adaba394e4e4cc6567f1fdc`).
- Boundaries: Census TIGERweb, generalized ACS 2023 county boundaries.

The estimates are joined by five-digit county FIPS codes. Missing values remain blank. County boundaries and data coverage may differ. No API key is required.

## Map classes

Obesity classes are below 30%, 30% to below 40%, and 40% or above. Income classes use approximate county terciles within the selected state, rounded to the nearest $1,000. The combined map uses both classifications.

County-level estimates do not establish individual-level associations.
