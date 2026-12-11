# Food swamp data

The ranked state chart and standalone county scatterplot use the USDA Food Environment Atlas, 2025 release (2020 retailer counts).

## Retailer data

The loader reads `data/usda-retailers-2020.csv`. The included snapshot was extracted from the July 30, 2025 Atlas archive using fields `GROC20`, `CONVS20` and `FFR20`.

Food swamp index = (fast-food restaurants + convenience stores) / grocery stores.

Missing or suppressed counts remain blank. The charts do not download retailer counts at runtime. The original archive is available from the [USDA download page](https://www.ers.usda.gov/data-products/food-environment-atlas/data-access-and-documentation-downloads).

## Ranked state chart

Counts from counties with complete, nonnegative retailer data are summed by state before calculating the ratio. States with a zero grocery total have no estimate. Tooltips show the number of contributing counties.

Poverty uses Census SAIPE 2023, food insecurity uses the USDA 2021–2023 average, and obesity uses CDC BRFSS 2024. Poverty-third averages give equal weight to states with available estimates. Ratios and percentages have separate axes.

## County scatterplot

Open `food_swamp.html` through the local HTTP server. The scatterplot joins retailer counts to `data/counties.csv` by five-digit FIPS. County obesity uses CDC PLACES 2025 (2023 estimates), and income uses ACS 2019–2023.

Counties with incomplete retailer counts, zero grocery stores or missing obesity estimates are excluded. Pearson correlation and the least-squares line are recalculated for the displayed counties.

## Sources

- [USDA Food Environment Atlas](https://www.ers.usda.gov/data-products/food-environment-atlas/)
- [Retail Food Environment Index methodology](https://doi.org/10.3390/ijerph14111366)

These measures describe retail availability, not individual exposure or causation.
