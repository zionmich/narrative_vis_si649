# BRFSS data

The state map, scatterplots and article charts load `data/brfss.csv` through `brfss.js`. This extract contains 21,888 unique records from the original BRFSS export, including missing estimates. Fields include survey year, state, question and stratification IDs, prevalence, confidence limits and sample size.

The HTML files contain map geometry and presentation metadata; survey estimates are loaded from the CSV.

## Run locally

From the repository root:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/. GitHub Pages also works. Opening the HTML files directly with `file://` may prevent CSV loading.
