/* State income profiles and county maps use separate estimates. */
window.createCountyDrilldown = function ({ states, rows, getView, selectState, restore, hideTip }) {
  const $ = (id) => document.getElementById(id);
  const brackets = [
    ["INCLESS15", "<15k"],
    ["INC1525", "15–25k"],
    ["INC2535", "25–35k"],
    ["INC3550", "35–50k"],
    ["INC5075", "50–75k"],
    ["INC75PLUS", "75k+"]
  ];
  const number = (value) =>
    value == null || String(value).trim() === "" || !Number.isFinite(+value) || +value < 0
      ? null
      : +value;
  const pct = (v) => (Number.isFinite(v) ? v.toFixed(1) + "%" : "N/A");
  const money = (v) => (Number.isFinite(v) ? "$" + d3.format(",.0f")(v) : "N/A");
  const fips = (v) => String(v).padStart(5, "0");
  const stateByCode = new Map(states.map((s) => [s.code, s]));
  const survey = new Map(
    rows
      .filter((r) => r.measure === "Q036")
      .map((r) => [[r.year, r.state, r.group].join("|"), number(r.value)])
  );
  const profileMax = Math.max(
    50,
    Math.ceil((d3.max([...survey.values()].filter(Number.isFinite)) || 50) / 10) * 10
  );
  let countyState = null,
    countyRows = [],
    selected = null,
    hovered = null,
    mode = "both",
    filter = null,
    request = 0,
    geometry = null,
    warning = "";
  const cache = new Map();
  const palette = [
    ["#d6e4ef", "#7ea9cb", "#2c6a97"],
    ["#f3dfcf", "#dda06c", "#b86a1e"],
    ["#efd6d6", "#d78686", "#ab4148"]
  ];
  const oi = d3.scaleThreshold().domain([30, 40]).range([0, 1, 2]);
  const ii = d3.scaleThreshold().domain([60000, 90000]).range([0, 1, 2]);
  function updateIncomeThresholds() {
    const values = countyRows
      .map((d) => d.income)
      .filter(Number.isFinite)
      .sort(d3.ascending);
    if (!values.length) {
      ii.domain([60000, 90000]);
      return;
    }
    const low = d3.quantileSorted(values, 1 / 3),
      high = d3.quantileSorted(values, 2 / 3);
    const a = Math.round(low / 1000) * 1000;
    const b = Math.max(a + 1000, Math.round(high / 1000) * 1000);
    ii.domain([a, b]);
  }
  const shortMoney = (v) => "$" + d3.format(",.0f")(v / 1000) + "k";
  const missing = "#d7d9d5";
  const obesityColors = ["#e4ecdf", "#84b794", "#15594e"];
  const incomeColors = [
    "var(--county-income-light)",
    "var(--county-income-mid)",
    "var(--county-income-dark)"
  ];
  function color(d) {
    const o = Number.isFinite(d.obesity),
      i = Number.isFinite(d.income);
    if (mode === "obesity") return o ? obesityColors[oi(d.obesity)] : missing;
    if (mode === "income") return i ? incomeColors[ii(d.income)] : missing;
    return o && i ? palette[oi(d.obesity)][ii(d.income)] : missing;
  }
  function matching(d) {
    return (
      !filter ||
      ((filter.o == null || (Number.isFinite(d.obesity) && oi(d.obesity) === filter.o)) &&
        (filter.i == null || (Number.isFinite(d.income) && ii(d.income) === filter.i)))
    );
  }
  const profileYears = [
    ...new Set(rows.filter((r) => r.measure === "Q036").map((r) => r.year))
  ].sort(d3.ascending);
  let profileYear = null;
  function updateStateButton(code) {
    $("county-open").textContent =
      "Explore " + (stateByCode.get(code)?.name || "state") + " counties";
  }
  // Plot the selected state's six income brackets.
  function renderStateProfile(year, code) {
    const svg = d3.select("#state-profile");
    svg.selectAll("*").remove();
    const name = stateByCode.get(code)?.name || code;
    $("state-profile-title").textContent = name + " obesity by income bracket";
    $("profile-year").value = year;
    const x = d3
      .scalePoint()
      .domain(brackets.map((b) => b[0]))
      .range([65, 327]);
    const y = d3.scaleLinear().domain([0, profileMax]).range([192, 25]);
    svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", "translate(39,0)")
      .call(
        d3
          .axisLeft(y)
          .ticks(5)
          .tickFormat((d) => d + "%")
      );
    svg
      .append("line")
      .attr("x1", 39)
      .attr("x2", 340)
      .attr("y1", 192)
      .attr("y2", 192)
      .attr("stroke", "#aab9b2");
    for (const [key, label] of brackets) {
      svg
        .append("line")
        .attr("x1", x(key))
        .attr("x2", x(key))
        .attr("y1", 25)
        .attr("y2", 192)
        .attr("stroke", "#d1d9d1");
      svg
        .append("text")
        .attr("x", x(key))
        .attr("y", 209)
        .attr("text-anchor", "middle")
        .attr("font-size", 10)
        .attr("fill", "#465b5a")
        .text(label);
    }
    svg
      .append("text")
      .attr("x", 190)
      .attr("y", 229)
      .attr("text-anchor", "middle")
      .attr("font-size", 10)
      .attr("fill", "#465b5a")
      .text("Annual household income ($)");
    const values = brackets.map(([g, label]) => ({
      g,
      label,
      v: survey.get([year, code, g].join("|")) ?? null
    }));
    const line = d3
      .line()
      .defined((p) => Number.isFinite(p.v))
      .x((p) => x(p.g))
      .y((p) => y(p.v));
    svg
      .append("path")
      .attr("d", line(values))
      .attr("fill", "none")
      .attr("stroke", "var(--teal)")
      .attr("stroke-width", 2.5);
    const valid = values.filter((d) => Number.isFinite(d.v));
    svg
      .selectAll("circle")
      .data(valid)
      .join("circle")
      .attr("cx", (d) => x(d.g))
      .attr("cy", (d) => y(d.v))
      .attr("r", 3.5)
      .attr("fill", "var(--teal)")
      .append("title")
      .text((d) => name + " · " + d.label + " · " + pct(d.v));
    svg
      .selectAll("text.value-label")
      .data(valid)
      .join("text")
      .attr("class", "value-label")
      .attr("x", (d) => x(d.g))
      .attr("y", (d) => y(d.v) - 10)
      .attr("text-anchor", "middle")
      .attr("font-size", 9)
      .attr("stroke", "#fff")
      .attr("stroke-width", 3)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke")
      .attr("fill", "var(--teal)")
      .text((d) => pct(d.v));
    $("profile-readout").textContent =
      name + " · " + year + " · " + valid.length + " of 6 income groups reporting";
  }
  // Fetch boundaries with a timeout.
  async function json(url) {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 18000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw Error("HTTP " + response.status);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }
  const url = (base, params) => base + "?" + new URLSearchParams(params);
  let countyDataPromise;
  function allCountyData() {
    if (!countyDataPromise)
      countyDataPromise = d3
        .csv("data/counties.csv", (r) => ({
          id: fips(r.fips),
          state: r.state,
          name: r.county,
          obesity: number(r.obesity),
          income: number(r.median_income)
        }))
        .catch((e) => {
          countyDataPromise = null;
          throw e;
        });
    return countyDataPromise;
  }
  async function boundaries(state) {
    const data = await json(
      url(
        "https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2023/State_County/MapServer/12/query",
        {
          where: "STATE='" + state.fips + "'",
          outFields: "GEOID,NAME",
          returnGeometry: "true",
          outSR: "4326",
          f: "geojson"
        }
      )
    );
    if (!data.features?.length) throw Error("No county boundaries");
    // D3 expects clockwise exterior rings for small spherical polygons.
    for (const feature of data.features) {
      if (d3.geoArea(feature) > 2 * Math.PI) {
        const g = feature.geometry;
        if (g.type === "Polygon") g.coordinates = g.coordinates.map((r) => r.slice().reverse());
        if (g.type === "MultiPolygon")
          g.coordinates = g.coordinates.map((p) => p.map((r) => r.slice().reverse()));
      }
    }
    return data;
  }
  async function load(state) {
    if (cache.has(state.code)) return cache.get(state.code);
    const [p, g] = await Promise.allSettled([allCountyData(), boundaries(state)]);
    const estimates = p.status === "fulfilled" ? p.value.filter((r) => r.state === state.code) : [];
    const geo = g.status === "fulfilled" ? g.value : null;
    const data = new Map(estimates.map((r) => [r.id, r]));
    for (const feature of geo?.features || []) {
      const id = fips(feature.properties.GEOID);
      if (!data.has(id))
        data.set(id, { id, name: feature.properties.NAME, obesity: null, income: null });
    }
    const messages = [];
    if (p.status === "rejected") messages.push("Local county data unavailable");
    if (g.status === "rejected") messages.push("County boundaries unavailable");
    const out = {
      rows: [...data.values()].sort((a, b) => d3.ascending(a.name, b.name)),
      geo,
      warning: messages.join(" · ")
    };
    if (!messages.length) cache.set(state.code, out);
    return out;
  }
  function renderLegend() {
    const root = d3.select("#county-key");
    root.selectAll("*").remove();
    const ol = ["<30%", "30–<40%", "≥40%"],
      [lo, hi] = ii.domain(),
      il = ["<" + shortMoney(lo), shortMoney(lo) + "–<" + shortMoney(hi), "≥" + shortMoney(hi)];
    const svg = root
      .append("svg")
      .attr("viewBox", mode === "both" ? "0 0 350 195" : "0 0 350 83")
      .attr("role", "group")
      .attr("aria-label", "Map color legend; select a class to highlight matching counties");
    const cells =
      mode === "both"
        ? d3.cross([0, 1, 2], [0, 1, 2], (o, i) => ({ o, i, c: palette[o][i] }))
        : d3
            .range(3)
            .map((k) =>
              mode === "obesity"
                ? { o: k, i: null, c: obesityColors[k] }
                : { o: null, i: k, c: incomeColors[k] }
            );
    const active = (c) => filter && c.o === filter.o && c.i === filter.i;
    const label = (c) =>
      [c.o == null ? null : ol[c.o] + " obesity", c.i == null ? null : il[c.i] + " income"]
        .filter(Boolean)
        .join(", ");
    const marks = svg
      .selectAll("rect.swatch")
      .data(cells)
      .join("rect")
      .attr("class", "swatch")
      .attr("x", (d, k) => (mode === "both" ? 91 + d.i * 83 : 60 + k * 83))
      .attr("y", (d) => (mode === "both" ? 12 + (2 - d.o) * 39 : 8))
      .attr("width", mode === "both" ? 79 : 79)
      .attr("height", mode === "both" ? 35 : 24)
      .attr("fill", (d) => d.c)
      .attr("stroke", (d) => (active(d) ? "#182f31" : "#fff"))
      .attr("stroke-width", (d) => (active(d) ? 3 : 1))
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", label)
      .attr("aria-pressed", (d) => String(!!active(d)))
      .style("cursor", "pointer");
    function toggle(d) {
      filter = active(d) ? null : { o: d.o, i: d.i };
      hovered = null;
      if (filter) choose(null);
      renderLegend();
      highlight();
    }
    marks
      .on("click", (_, d) => toggle(d))
      .on("keydown", (e, d) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle(d);
        }
      });
    marks.append("title").text(label);
    if (mode === "both") {
      ol.forEach((v, i) =>
        svg
          .append("text")
          .attr("x", 84)
          .attr("y", 34 + (2 - i) * 39)
          .attr("text-anchor", "end")
          .attr("font-size", 11)
          .text(v)
      );
      il.forEach((v, i) =>
        svg
          .append("text")
          .attr("x", 130 + i * 83)
          .attr("y", 145)
          .attr("text-anchor", "middle")
          .attr("font-size", 11)
          .text(v)
      );
      svg
        .append("text")
        .attr("x", 213)
        .attr("y", 165)
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .text("Median household income →");
      svg
        .append("text")
        .attr("transform", "translate(10,68) rotate(-90)")
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .text("Obesity prevalence →");
      svg
        .append("text")
        .attr("x", 175)
        .attr("y", 187)
        .attr("text-anchor", "middle")
        .attr("font-size", 10)
        .text("Hue = obesity · saturation = income");
    } else {
      (mode === "obesity" ? ol : il).forEach((v, i) =>
        svg
          .append("text")
          .attr("x", 99 + i * 83)
          .attr("y", 48)
          .attr("text-anchor", "middle")
          .attr("font-size", 11)
          .text(v)
      );
      svg
        .append("text")
        .attr("x", 175)
        .attr("y", 68)
        .attr("text-anchor", "middle")
        .attr("font-size", 12)
        .text(mode === "obesity" ? "Obesity prevalence" : "Median household income");
    }
    if (mode !== "obesity")
      root.append("span").text("Income groups use approximate thirds of counties in each state.");
    root.append("span").text("Gray = missing estimate");
    if (filter) root.append("span").text("Gray outlines = counties outside the selected class");
    if (filter)
      root
        .append("button")
        .attr("type", "button")
        .text("Clear legend selection")
        .on("click", () => {
          filter = null;
          renderLegend();
          highlight();
        });
  }
  function renderCountyMap() {
    const svg = d3.select("#county-svg");
    svg.selectAll("*").remove();
    if (!geometry) {
      svg
        .append("text")
        .attr("x", 325)
        .attr("y", 250)
        .attr("text-anchor", "middle")
        .text("County boundaries unavailable");
      return;
    }
    const byId = new Map(countyRows.map((d) => [d.id, d]));
    const center = d3.geoCentroid(geometry);
    const projection = d3
      .geoMercator()
      .rotate([-center[0], 0])
      .fitExtent(
        [
          [15, 15],
          [635, 485]
        ],
        geometry
      );
    const path = d3.geoPath(projection);
    const paths = svg
      .selectAll("path")
      .data(
        geometry.features
          .map((f) => ({ feature: f, row: byId.get(fips(f.properties.GEOID)) }))
          .filter((d) => d.row)
      )
      .join("path")
      .attr("d", (d) => path(d.feature))
      .attr("fill", (d) => color(d.row))
      .attr("stroke", "#fff")
      .attr("stroke-width", 0.8)
      .attr("tabindex", 0)
      .attr("role", "button")
      .style("cursor", "pointer")
      .style("pointer-events", "all")
      .attr(
        "aria-label",
        (d) =>
          d.row.name + ", obesity " + pct(d.row.obesity) + ", median income " + money(d.row.income)
      );
    paths
      .append("title")
      .text(
        (d) =>
          d.row.name +
          " · " +
          pct(d.row.obesity) +
          " obesity · " +
          money(d.row.income) +
          " median income"
      );
    paths
      .on("click", (e, d) => {
        e.stopPropagation();
        choose(d.row.id);
      })
      .on("keydown", (e, d) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose(d.row.id);
        }
      })
      .on("pointerenter", (_, d) => {
        hovered = d.row.id;
        highlight();
      })
      .on("pointerleave", () => {
        hovered = null;
        highlight();
      });
  }
  function highlight() {
    d3.select("#county-svg")
      .selectAll("path")
      .attr("fill", (d) => (matching(d.row) ? color(d.row) : "none"))
      .attr("aria-pressed", (d) => String(d.row.id === selected))
      .attr("stroke", (d) =>
        d.row.id === selected || d.row.id === hovered
          ? "#182f31"
          : matching(d.row)
            ? "#fff"
            : "#a9ada7"
      )
      .attr("stroke-width", (d) => (d.row.id === selected || d.row.id === hovered ? 2.4 : 0.8));
  }
  function choose(id) {
    const d = countyRows.find((r) => r.id === id);
    if (d && !matching(d)) {
      filter = null;
      renderLegend();
    }
    selected = id;
    $("county-select").value = id || "";
    $("county-name").textContent = d?.name || "Select a county";
    $("county-obesity").textContent = pct(d?.obesity);
    $("county-income").textContent = money(d?.income);
    highlight();
  }
  async function open(code) {
    const state = stateByCode.get(code);
    if (!state) return;
    const token = ++request;
    countyState = code;
    selected = null;
    hovered = null;
    filter = null;
    countyRows = [];
    geometry = null;
    updateIncomeThresholds();
    hideTip();
    $("national-view").hidden = true;
    $("county-view").hidden = false;
    $("map-title-metric").textContent = "Obesity and income in " + state.name;
    $("map-title-year").textContent = "2023";
    $("map-title-group").textContent = "County obesity prevalence and median household income";
    $("county-state").value = code;
    $("county-status").textContent = "Loading county data…";
    renderStateProfile(profileYear ?? getView().year, code);
    $("county-select").replaceChildren();
    choose(null);
    d3.select("#county-svg").selectAll("*").remove();
    renderLegend();
    const data = await load(state);
    if (token !== request) return;
    countyRows = data.rows;
    geometry = data.geo;
    warning = data.warning;
    updateIncomeThresholds();
    renderLegend();
    const pairedCount = countyRows.filter(
      (d) => Number.isFinite(d.obesity) && Number.isFinite(d.income)
    ).length;
    const missingObesity =
      countyRows.length > 0 && !countyRows.some((d) => Number.isFinite(d.obesity));
    const noRelease = missingObesity && ["KY", "PA"].includes(code);
    if (noRelease && mode !== "income") {
      mode = "income";
      $("county-mode").value = mode;
      renderLegend();
    }
    $("county-status").textContent =
      countyRows.length +
      " counties / county equivalents · " +
      pairedCount +
      " with both map measures" +
      (noRelease
        ? " · CDC did not publish 2023 obesity estimates for this state; income remains available."
        : "") +
      (warning ? " · " + warning + "." : "");
    if (!countyRows.length) {
      $("county-status").textContent =
        "County data could not load. Return to the national map or choose another state. " +
        warning;
      return;
    }
    d3.select("#county-select")
      .selectAll("option")
      .data([{ id: "", name: "Select a county" }, ...countyRows])
      .join("option")
      .attr("value", (d) => d.id)
      .text((d) => d.name);
    renderCountyMap();
    choose(
      countyRows.find((d) => Number.isFinite(d.obesity) && Number.isFinite(d.income))?.id ||
        countyRows[0].id
    );
  }
  d3.select("#county-state")
    .selectAll("option")
    .data(states)
    .join("option")
    .attr("value", (s) => s.code)
    .text((s) => s.name);
  d3.select("#profile-year")
    .selectAll("option")
    .data(profileYears)
    .join("option")
    .attr("value", (d) => d)
    .text((d) => d);
  $("profile-year").addEventListener("change", (e) => {
    profileYear = +e.target.value;
    renderStateProfile(profileYear, countyState);
  });
  $("county-open").addEventListener("click", () => {
    profileYear = getView().year;
    open(getView().state);
  });
  $("county-back").addEventListener("click", () => {
    ++request;
    $("county-view").hidden = true;
    $("national-view").hidden = false;
    restore();
    $("county-open").focus();
  });
  $("county-state").addEventListener("change", (e) => {
    selectState(e.target.value);
    open(e.target.value);
  });
  $("county-mode").addEventListener("change", (e) => {
    mode = e.target.value;
    filter = null;
    renderLegend();
    highlight();
  });
  $("county-select").addEventListener("change", (e) => choose(e.target.value));
  return { updateStateButton };
};
