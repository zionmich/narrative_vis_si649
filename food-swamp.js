import { loadRetailers } from "./food-swamp-data.js";
(async function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  if (window.self === window.top && !new URLSearchParams(location.search).has("embed"))
    $("home").hidden = false;
  const num = (v) => (v == null || String(v).trim() === "" ? null : Number(v)),
    valid = (v) => Number.isFinite(v) && v >= 0,
    fips = (v) =>
      String(v ?? "")
        .trim()
        .padStart(5, "0");
  const fmt = d3.format(",.0f"),
    one = d3.format(".1f"),
    two = d3.format(".2f");
  const states = new Map(
    "AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware,DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas,KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi,MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York,NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island,SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington,WV:West Virginia,WI:Wisconsin,WY:Wyoming"
      .split(",")
      .map((s) => s.split(":"))
  );
  const status = (msg, error = false) => {
    $("status").textContent = msg;
    $("status").classList.toggle("error", error);
  };
  let counties = [],
    data = [],
    selection = null,
    version = 0;
  const svg = d3.select("#chart"),
    W = 1000,
    H = 510,
    M = { left: 78, right: 26, top: 23, bottom: 68 };
  const grid = svg.append("g").attr("class", "grid"),
    gx = svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", "translate(0," + (H - M.bottom) + ")"),
    gy = svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", "translate(" + M.left + ",0)");
  svg
    .append("defs")
    .append("clipPath")
    .attr("id", "swamp-clip")
    .append("rect")
    .attr("x", M.left)
    .attr("y", M.top)
    .attr("width", W - M.left - M.right)
    .attr("height", H - M.top - M.bottom);
  const plot = svg.append("g").attr("clip-path", "url(#swamp-clip)"),
    dots = plot.append("g"),
    trend = plot.append("line").attr("class", "trend"),
    empty = svg
      .append("text")
      .attr("x", W / 2)
      .attr("y", H / 2)
      .attr("text-anchor", "middle");
  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", (M.left + W - M.right) / 2)
    .attr("y", H - 15)
    .attr("text-anchor", "middle")
    .text("Food swamp index (outlets per grocery store)");
  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", "translate(20," + (M.top + H - M.bottom) / 2 + ") rotate(-90)")
    .attr("text-anchor", "middle")
    .text("Adult obesity prevalence (%)");
  const palette = [
      "var(--county-income-light)",
      "var(--county-income-mid)",
      "var(--county-income-dark)",
      "var(--county-missing)"
    ],
    incomeGroup = (d) => (!valid(d.income) ? 3 : d.income < 60000 ? 0 : d.income < 90000 ? 1 : 2);
  function fit(a) {
    if (a.length < 2) return null;
    const mx = d3.mean(a, (d) => d.index),
      my = d3.mean(a, (d) => d.obesity),
      xx = d3.sum(a, (d) => (d.index - mx) ** 2),
      yy = d3.sum(a, (d) => (d.obesity - my) ** 2),
      xy = d3.sum(a, (d) => (d.index - mx) * (d.obesity - my));
    return xx > 0
      ? {
          slope: xy / xx,
          intercept: my - (xy / xx) * mx,
          r: yy > 0 ? xy / Math.sqrt(xx * yy) : null
        }
      : null;
  }
  const describe = (d) =>
    d.county + ", " + d.state + " · Index " + two(d.index) + " · Obesity " + one(d.obesity) + "%";
  function detail(d) {
    selection = d?.fips ?? null;
    $("county").value = selection ?? "";
    $("selected-name").textContent = d ? d.county + ", " + states.get(d.state) : "Select a county";
    const fields = d
      ? [
          ["Food swamp index", two(d.index)],
          ["Adult obesity", one(d.obesity) + "%"],
          ["Median household income", valid(d.income) ? "$" + fmt(d.income) : "N/A"],
          ["Fast-food restaurants", fmt(d.fast)],
          ["Convenience stores", fmt(d.convenience)],
          ["Grocery stores", fmt(d.grocery)]
        ]
      : [];
    const el = $("selected-values");
    el.replaceChildren();
    for (const [label, val] of fields) {
      const div = document.createElement("div"),
        s = document.createElement("span"),
        b = document.createElement("b");
      s.textContent = label;
      b.textContent = val;
      div.append(s, b);
      el.append(div);
    }
    const r = $("state").value === "all" ? 3.2 : 5;
    dots
      .selectAll("circle")
      .classed("selected", (p) => p.fips === selection)
      .attr("r", (p) => (p.fips === selection ? 7 : r));
    dots
      .selectAll("circle")
      .filter((p) => p.fips === selection)
      .raise();
  }
  function tooltip(e, d) {
    const t = $("tip");
    t.textContent = describe(d) + (valid(d.income) ? " · Income $" + fmt(d.income) : "");
    t.hidden = false;
    t.style.left =
      Math.max(8, Math.min(e.clientX + 12, window.innerWidth - t.offsetWidth - 8)) + "px";
    t.style.top =
      Math.max(8, Math.min(e.clientY + 12, window.innerHeight - t.offsetHeight - 8)) + "px";
  }
  function render() {
    const state = $("state").value,
      shown = data.filter((d) => state === "all" || d.state === state),
      total = counties.filter((d) => state === "all" || d.state === state).length,
      f = fit(shown);
    $("count").textContent = fmt(shown.length);
    $("coverage").textContent = fmt(total - shown.length) + " not plotted";
    $("corr").textContent = f?.r == null ? "N/A" : "r = " + two(f.r);
    $("median").textContent = shown.length ? two(d3.median(shown, (d) => d.index)) : "N/A";
    const xmax = d3.max(shown, (d) => d.index) || 1,
      ymin = d3.min(shown, (d) => d.obesity) ?? 0,
      ymax = d3.max(shown, (d) => d.obesity) ?? 60,
      x = d3
        .scaleLinear()
        .domain([0, xmax * 1.04])
        .nice()
        .range([M.left, W - M.right]),
      y = d3
        .scaleLinear()
        .domain([Math.max(0, ymin - 3), Math.min(100, ymax + 3)])
        .nice()
        .range([H - M.bottom, M.top]);
    grid.attr("transform", "translate(" + M.left + ",0)").call(
      d3
        .axisLeft(y)
        .ticks(7)
        .tickSize(-(W - M.left - M.right))
        .tickFormat("")
    );
    gx.call(d3.axisBottom(x).ticks(8));
    gy.call(
      d3
        .axisLeft(y)
        .ticks(7)
        .tickFormat((d) => d + "%")
    );
    const color = $("color").value;
    dots
      .selectAll("circle")
      .data(shown, (d) => d.fips)
      .join("circle")
      .attr("class", "point")
      .attr("cx", (d) => x(d.index))
      .attr("cy", (d) => y(d.obesity))
      .attr("fill", (d) => (color === "income" ? palette[incomeGroup(d)] : "var(--teal)"))
      .attr("aria-label", describe)
      .on("pointerenter pointermove", tooltip)
      .on("pointerleave", () => ($("tip").hidden = true))
      .on("click", (e, d) => detail(d));
    const ext = d3.extent(shown, (d) => d.index);
    trend.attr("display", f && ext[0] !== ext[1] ? null : "none");
    if (f)
      trend
        .attr("x1", x(ext[0]))
        .attr("x2", x(ext[1]))
        .attr("y1", y(f.intercept + f.slope * ext[0]))
        .attr("y2", y(f.intercept + f.slope * ext[1]));
    empty.text(shown.length ? "" : "No counties have complete data for this selection.");
    const legend = $("legend");
    legend.replaceChildren();
    for (const [label, c] of color === "income"
      ? [
          ["Under $60k", palette[0]],
          ["$60k–<$90k", palette[1]],
          ["$90k or more", palette[2]],
          ["Income unavailable", palette[3]]
        ]
      : [["County", "var(--teal)"]]) {
      const s = document.createElement("span"),
        i = document.createElement("i");
      i.style.background = c;
      s.append(i, document.createTextNode(label));
      legend.append(s);
    }
    const l = document.createElement("span");
    l.textContent = "─ Least-squares trend line";
    legend.append(l);
    const sorted = [...shown].sort(
      (a, b) => a.county.localeCompare(b.county) || a.state.localeCompare(b.state)
    );
    $("county").replaceChildren(
      new Option("Choose a county", ""),
      ...sorted.map((d) => new Option(d.county + ", " + d.state, d.fips))
    );
    detail(shown.find((d) => d.fips === selection));
  }
  function useCounts(counts, label) {
    const joined = counties.flatMap((c) => {
      const r = counts.get(c.fips);
      return r &&
        valid(c.obesity) &&
        valid(r.fast) &&
        valid(r.convenience) &&
        valid(r.grocery) &&
        r.grocery > 0
        ? [{ ...c, ...r, index: (r.fast + r.convenience) / r.grocery }]
        : [];
    });
    if (!joined.length) throw Error("No matching counties with complete data.");
    data = joined;
    $("visual").hidden = false;
    for (const id of ["state", "color", "county"]) $(id).disabled = false;
    status(label + " · " + fmt(data.length) + " matched counties");
    render();
  }
  async function loadUSDA() {
    const v = ++version;
    status("Loading USDA 2020 retailer counts…");
    try {
      const { counts } = await loadRetailers();
      if (v === version)
        useCounts(
          counts,
          "2020 food outlets (USDA 2025 release) · 2023 obesity (CDC 2025 release)"
        );
    } catch (e) {
      if (v === version) {
        status(
          "Local USDA data could not load. Check that the retailer CSV is present. " + e.message,
          true
        );
        $("data-options").open = true;
      }
    }
  }
  try {
    counties = await d3.csv("data/counties.csv", (r) => ({
      fips: fips(r.fips),
      state: r.state,
      county: r.county,
      obesity: num(r.obesity),
      income: num(r.median_income)
    }));
    counties = counties.filter((c) => states.has(c.state));
    $("state").append(
      ...[...new Set(counties.map((c) => c.state))]
        .sort((a, b) => states.get(a).localeCompare(states.get(b)))
        .map((s) => new Option(states.get(s), s))
    );
    for (const id of ["state", "color"])
      $(id).addEventListener("change", () => {
        if (id === "state") selection = null;
        render();
      });
    $("county").addEventListener("change", () =>
      detail(data.find((d) => d.fips === $("county").value))
    );
    $("usda").addEventListener("click", loadUSDA);
    await loadUSDA();
  } catch (e) {
    status("Could not load county data. Serve the repository over HTTP. " + e.message, true);
  }
})();
