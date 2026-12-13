import { loadRetailers, aggregateStates } from "./food-swamp-data.js";
const $ = (id) => document.getElementById(id);
const fmt = (v) => (Number.isFinite(v) ? v.toFixed(1) : "N/A"),
  pct = (v) => (Number.isFinite(v) ? fmt(v) + "%" : "N/A"),
  ratio = (v) => (Number.isFinite(v) ? fmt(v) + " : 1" : "N/A");
const num = (v) => (v == null || String(v).trim() === "" ? null : Number(v));
let rows = null,
  sort = "poverty",
  loading = false;
const sorts = [
  ["poverty", "Poverty"],
  ["swamp", "Food swamp index"],
  ["obesity", "Obesity"],
  ["name", "A–Z"]
];
const title = document.querySelector("main > h1"),
  dek = document.querySelector("main > .dek"),
  oldTitle = title.textContent,
  oldDek = dek.textContent;
function toggle(swamp) {
  $("insecurity-view").hidden = swamp;
  $("swamp-view").hidden = !swamp;
  $("metric-insecurity").setAttribute("aria-pressed", String(!swamp));
  $("metric-swamp").setAttribute("aria-pressed", String(swamp));
  title.textContent = swamp ? "Do food swamps and obesity vary with poverty?" : oldTitle;
  dek.textContent = swamp
    ? "States are ranked by poverty by default. Compare the food environment with obesity prevalence."
    : oldDek;
  if (swamp) {
    if (rows) render();
    else if (!loading) load();
  }
}
$("metric-insecurity").addEventListener("click", () => toggle(false));
$("metric-swamp").addEventListener("click", () => toggle(true));
$("swamp-retry").addEventListener("click", load);
async function load() {
  loading = true;
  $("swamp-status").hidden = false;
  $("swamp-retry").hidden = true;
  $("swamp-status").classList.remove("error");
  $("swamp-status").textContent = "Loading retailer counts…";
  try {
    const [states, ref, retail] = await Promise.all([
      d3.csv("data/poverty/states.csv"),
      d3.csv("data/counties.csv"),
      loadRetailers()
    ]);
    const counts = aggregateStates(retail.counts, ref);
    rows = states.map((s) => {
      const t = counts.get(s.abbr);
      return {
        abbr: s.abbr,
        name: s.name,
        poverty: num(s.poverty),
        obesity: num(s.obesity),
        swamp: t?.index ?? null,
        coverage: t?.complete ?? 0,
        matched: t?.matched ?? 0,
        reference: t?.reference ?? 0,
        fast: t?.fast ?? 0,
        convenience: t?.convenience ?? 0,
        grocery: t?.grocery ?? 0
      };
    });
    const n = rows.filter((r) => Number.isFinite(r.swamp)).length;
    if (!n) throw Error("No valid state ratios");
    $("swamp-status").textContent = "";
    $("swamp-status").hidden = true;
    if (!$("swamp-view").hidden) render();
    publishRows();
  } catch (e) {
    rows = null;
    $("swamp-status").hidden = false;
    $("swamp-status").classList.add("error");
    $("swamp-status").textContent =
      "Local USDA retailer data could not load. Check that the retailer CSV is present. " +
      e.message;
    $("swamp-retry").hidden = false;
  } finally {
    loading = false;
  }
}
// Reuse keyed rows when sorting.
let chart = null;
const rowHeight = 15;
const margin = { top: 70, right: 170, bottom: 50, left: 230 };
const width = 500,
  W = width + margin.left + margin.right;
const povertyX = -84,
  povertyWidth = 56;
const colors = { swamp: "var(--insecure)", obesity: "var(--obesity)" };
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const finite = (v) => Number.isFinite(v);
const orderFor = () =>
  [...rows].sort((a, b) =>
    sort === "name"
      ? d3.ascending(a.name, b.name)
      : d3.descending(a[sort] ?? -Infinity, b[sort] ?? -Infinity) || d3.ascending(a.name, b.name)
  );
function render() {
  if (!rows) return;
  const ordered = orderFor();
  const buttons = d3
    .select("#swamp-sort")
    .selectAll("button")
    .data(sorts)
    .join("button")
    .attr("type", "button")
    .attr("aria-pressed", (d) => String(d[0] === sort))
    .text((d) => d[1])
    .on("click", (e, d) => {
      if (sort !== d[0]) {
        sort = d[0];
        render();
      }
    });
  if (!chart) {
    buildChart(ordered);
    return;
  }
  const { y, marks, yAxisG, yAxis, bands, clear } = chart;
  clear();
  y.domain(ordered.map((d) => d.abbr));
  marks.interrupt("sort");
  yAxisG.interrupt("sort");
  bands.interrupt("sort");
  const duration = reduced.matches ? 0 : 750;
  const t = d3.transition("sort").duration(duration);
  marks
    .transition(t)
    .delay((d) => (duration ? (y(d.abbr) / chart.height) * 250 : 0))
    .attr("transform", (d) => "translate(0," + y(d.abbr) + ")");
  yAxisG.transition(t).call(yAxis);
  yAxisG.select(".domain").remove();
  bands.transition(t).style("opacity", sort === "poverty" ? 1 : 0);
}
function buildChart(ordered) {
  const height = rows.length * rowHeight;
  const sortedPoverty = [...rows].sort((a, b) => d3.descending(a.poverty, b.poverty)),
    size = Math.ceil(rows.length / 3);
  const thirds = [0, 1, 2].map((i) => ({
    i,
    start: i * size,
    rows: sortedPoverty.slice(i * size, (i + 1) * size),
    label: ["Highest poverty third", "Middle third", "Lowest poverty third"][i]
  }));
  const rank = new Map(sortedPoverty.map((d, i) => [d.abbr, i + 1]));
  const byAbbr = new Map(rows.map((d) => [d.abbr, d]));
  const swMax = d3.max(rows, (d) => d.swamp) || 1,
    obMax = Math.max(45, d3.max(rows, (d) => d.obesity) || 0);
  // Use separate scales for ratios and percentages.
  const sw = d3
    .scaleLinear()
    .domain([0, swMax * 1.05])
    .nice()
    .range([0, 230]);
  const ob = d3.scaleLinear().domain([0, obMax]).nice().range([270, width]);
  const pov = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (d) => d.poverty) || 1])
    .range([0, povertyWidth]);
  const y = d3
    .scaleBand()
    .domain(ordered.map((d) => d.abbr))
    .range([0, height]);
  const container = d3.select("#swamp-chart");
  container.selectAll("*").remove();
  const svg = container
    .append("svg")
    .attr("viewBox", "0 0 " + W + " " + (height + margin.top + margin.bottom))
    .attr("role", "img")
    .attr("aria-label", "Ranked state comparison of poverty, food swamp index and adult obesity");
  const g = svg.append("g").attr("transform", "translate(" + margin.left + "," + margin.top + ")");
  const bands = g
    .append("g")
    .attr("class", "thirds")
    .style("opacity", sort === "poverty" ? 1 : 0);
  bands
    .selectAll("rect")
    .data(thirds)
    .join("rect")
    .attr("x", -margin.left + 8)
    .attr("y", (d) => d.start * rowHeight)
    .attr("width", W - 16)
    .attr("height", (d) => d.rows.length * rowHeight)
    .attr("rx", 6)
    .attr("fill", (d) => (d.i % 2 === 0 ? "var(--band)" : "none"));
  const series = [
    { key: "swamp", scale: sw, label: "Food swamp index", tick: d3.format("~g"), format: ratio },
    { key: "obesity", scale: ob, label: "Adults with obesity", tick: (d) => d + "%", format: pct }
  ];
  for (const s of series) {
    g.append("g")
      .attr("class", "grid")
      .attr("transform", "translate(0," + height + ")")
      .call(d3.axisBottom(s.scale).ticks(5).tickSize(-height).tickFormat(""));
    g.append("g")
      .attr("class", "axis x-axis")
      .call(d3.axisTop(s.scale).ticks(5).tickFormat(s.tick));
    g.append("g")
      .attr("class", "axis x-axis")
      .attr("transform", "translate(0," + height + ")")
      .call(d3.axisBottom(s.scale).ticks(5).tickFormat(s.tick));
    g.append("text")
      .attr("class", "axis-label")
      .attr("x", d3.mean(s.scale.range()))
      .attr("y", height + 38)
      .attr("text-anchor", "middle")
      .text(s.key === "swamp" ? "Outlets per grocery store" : "Adult obesity (%)");
    bands
      .selectAll("line.avg-" + s.key)
      .data(thirds.filter((d) => finite(d3.mean(d.rows, (r) => r[s.key]))))
      .join("line")
      .attr("class", "avg-" + s.key)
      .attr("x1", (d) => s.scale(d3.mean(d.rows, (r) => r[s.key])))
      .attr("x2", (d) => s.scale(d3.mean(d.rows, (r) => r[s.key])))
      .attr("y1", (d) => d.start * rowHeight + 2)
      .attr("y2", (d) => (d.start + d.rows.length) * rowHeight - 2)
      .attr("stroke", colors[s.key])
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "3 3")
      .attr("opacity", 0.8);
  }
  const labels = bands
    .selectAll("g.third-label")
    .data(thirds)
    .join("g")
    .attr("class", "third-label")
    .attr("transform", (d) => "translate(" + (width + 16) + "," + (d.start * rowHeight + 16) + ")");
  labels
    .append("text")
    .attr("class", "band-label")
    .text((d) => d.label);
  labels
    .append("text")
    .attr("class", "small-label")
    .attr("y", 16)
    .text(
      (d) =>
        "poverty " +
        fmt(d3.min(d.rows, (r) => r.poverty)) +
        "–" +
        pct(d3.max(d.rows, (r) => r.poverty))
    );
  labels
    .append("text")
    .attr("class", "small-label strong")
    .attr("y", 34)
    .text((d) => "avg food swamp " + ratio(d3.mean(d.rows, (r) => r.swamp)));
  labels
    .append("text")
    .attr("class", "small-label strong")
    .attr("y", 50)
    .text((d) => "avg obesity " + pct(d3.mean(d.rows, (r) => r.obesity)));
  const yAxis = d3
    .axisLeft(y)
    .tickSize(0)
    .tickFormat((abbr) => byAbbr.get(abbr).name);
  const yAxisG = g
    .append("g")
    .attr("class", "y-axis")
    .attr("transform", "translate(" + (povertyX - 8) + ",0)")
    .call(yAxis);
  yAxisG.select(".domain").remove();
  g.append("text").attr("class", "axis-label").attr("x", povertyX).attr("y", -24).text("Poverty %");
  const legend = g
    .append("g")
    .attr("class", "legend")
    .attr("transform", "translate(" + (povertyX - 140) + ",-56)");
  [
    { label: "Food swamp index", color: colors.swamp },
    { label: "Adults with obesity", color: colors.obesity },
    { label: "Poverty rate", color: "var(--povbar)", bar: true }
  ].forEach((d, i) => {
    const item = legend.append("g").attr("transform", "translate(" + i * 190 + ",0)");
    if (d.bar)
      item
        .append("rect")
        .attr("x", 0)
        .attr("y", -4)
        .attr("width", 14)
        .attr("height", 8)
        .attr("rx", 2)
        .attr("fill", d.color);
    else item.append("circle").attr("cx", 6).attr("r", 5).attr("fill", d.color);
    item
      .append("text")
      .attr("x", 20)
      .attr("dy", ".35em")
      .attr("class", "legend-label")
      .text(d.label);
  });
  const guide = g
    .insert("rect", ".y-axis")
    .attr("class", "guide")
    .attr("x", -margin.left + 8)
    .attr("width", width + margin.left - 8)
    .attr("height", rowHeight)
    .attr("rx", 3)
    .style("opacity", 0);
  const marks = g
    .append("g")
    .attr("class", "rows")
    .selectAll("g.row")
    .data(rows, (d) => d.abbr)
    .join("g")
    .attr("class", "row")
    .attr("transform", (d) => "translate(0," + y(d.abbr) + ")");
  marks
    .filter((d) => finite(d.poverty))
    .append("rect")
    .attr("x", povertyX)
    .attr("y", 3)
    .attr("width", (d) => pov(d.poverty))
    .attr("height", rowHeight - 6)
    .attr("rx", 2)
    .attr("fill", "var(--povbar)");
  marks
    .append("text")
    .attr("class", "small-label")
    .attr("x", (d) => povertyX + pov(d.poverty ?? 0) + 4)
    .attr("y", rowHeight / 2)
    .attr("dy", ".35em")
    .text((d) => fmt(d.poverty));
  for (const s of series) {
    marks
      .filter((d) => finite(d[s.key]))
      .append("circle")
      .attr("cx", (d) => s.scale(d[s.key]))
      .attr("cy", rowHeight / 2)
      .attr("r", 4.5)
      .attr("fill", colors[s.key])
      .attr("stroke", "var(--surface)")
      .attr("stroke-width", 1.5);
    if (s.key === "swamp")
      marks
        .filter((d) => !finite(d.swamp))
        .append("text")
        .attr("class", "small-label")
        .attr("x", 8)
        .attr("y", rowHeight / 2)
        .attr("dy", ".35em")
        .text("No data");
  }
  marks
    .filter((d) => !finite(d.obesity))
    .append("text")
    .attr("class", "small-label")
    .attr("x", width + 12)
    .attr("y", rowHeight / 2)
    .attr("dy", ".35em")
    .text("No 2024 obesity data");
  const tip = d3
    .select("body")
    .append("div")
    .attr("class", "tooltip")
    .style("position", "fixed")
    .style("pointer-events", "none")
    .style("opacity", 0);
  function hover(event, d) {
    // Read the current row position during a transition.
    const current = d3.select(event.currentTarget.parentNode).attr("transform");
    guide.attr("transform", current).style("opacity", 1);
    yAxisG.selectAll(".tick text").classed("row-hovered", (abbr) => abbr === d.abbr);
    tip.selectAll("*").remove();
    tip.append("b").text(d.name);
    for (const [label, value, color] of [
      ["Poverty", pct(d.poverty) + " (rank " + rank.get(d.abbr) + " of " + rows.length + ")", null],
      ["Food swamp index", ratio(d.swamp), colors.swamp],
      ["Adults with obesity", pct(d.obesity), colors.obesity],
      ["Counties with complete retailer counts", String(d.coverage), null]
    ]) {
      const r = tip.append("div").attr("class", "row");
      if (color) r.append("span").style("color", color).text("● ");
      r.append("span").text(label + ": " + value);
    }
    tip.style("opacity", 1);
    const box = tip.node().getBoundingClientRect();
    const px = event.clientX ?? event.currentTarget.getBoundingClientRect().right,
      py = event.clientY ?? event.currentTarget.getBoundingClientRect().top;
    tip
      .style("left", Math.max(8, Math.min(px + 16, window.innerWidth - box.width - 8)) + "px")
      .style("top", Math.max(8, Math.min(py - 28, window.innerHeight - box.height - 8)) + "px");
  }
  function clear() {
    tip.style("opacity", 0);
    guide.style("opacity", 0);
    yAxisG.selectAll(".tick text").classed("row-hovered", false);
  }
  marks
    .append("rect")
    .attr("x", -margin.left + 8)
    .attr("width", width + margin.left - 8)
    .attr("height", rowHeight)
    .attr("fill", "transparent")
    .attr("tabindex", 0)
    .attr(
      "aria-label",
      (d) =>
        d.name +
        "; poverty " +
        pct(d.poverty) +
        "; food swamp " +
        ratio(d.swamp) +
        "; obesity " +
        pct(d.obesity)
    )
    .on("pointerenter pointermove focus", hover)
    .on("pointerleave blur", clear);
  $("metric-insecurity").addEventListener("click", clear);
  const [high, , low] = thirds;
  $("swamp-caption").innerHTML =
    `In the <b>highest-poverty third</b> of states, there are an average of <b>${fmt(d3.mean(high.rows, (d) => d.swamp))}</b> fast-food restaurants or convenience stores per grocery store, and <b>${pct(d3.mean(high.rows, (d) => d.obesity))}</b> of adults have obesity. In the <b>lowest-poverty third</b>, the corresponding averages are <b>${fmt(d3.mean(low.rows, (d) => d.swamp))}</b> outlets per grocery store and <b>${pct(d3.mean(low.rows, (d) => d.obesity))}</b> adult obesity.`;
  chart = { y, marks, yAxisG, yAxis, bands, clear, height };
}

// Send state records to the article.
function publishRows() {
  if (rows && window.parent !== window)
    window.parent.postMessage(
      {
        type: "food-swamp-state-rows",
        rows: rows.map(({ abbr, name, poverty, obesity, swamp }) => ({
          abbr,
          name,
          poverty,
          obesity,
          swamp
        }))
      },
      location.origin
    );
}
window.addEventListener("message", (e) => {
  if (
    e.origin === location.origin &&
    e.source === window.parent &&
    e.data?.type === "request-food-swamp-state-rows"
  )
    publishRows();
});
// Load article statistics when embedded.
if (window.parent !== window) load();
