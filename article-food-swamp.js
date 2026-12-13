// Calculate article statistics from the same state records as Figure 2.
const frame = document.querySelector("#fig-poverty iframe");
const finite = Number.isFinite;
const fmt = (v, n = 1) => v.toFixed(n);
function pearson(rows, x, y) {
  const pairs = rows.filter((d) => finite(d[x]) && finite(d[y]));
  if (pairs.length < 3) return null;
  const mx = d3.mean(pairs, (d) => d[x]),
    my = d3.mean(pairs, (d) => d[y]);
  let xx = 0,
    yy = 0,
    xy = 0;
  for (const d of pairs) {
    const dx = d[x] - mx,
      dy = d[y] - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
function describe(rows) {
  if (!Array.isArray(rows) || rows.length !== 51) return;
  const sorted = [...rows].sort((a, b) => b.poverty - a.poverty),
    thirds = [0, 1, 2].map((i) => sorted.slice(i * 17, (i + 1) * 17));
  const avgs = thirds.map((t) => d3.mean(t, (d) => (finite(d.swamp) ? d.swamp : undefined)));
  const ms = rows.find((d) => d.abbr === "MS"),
    nj = rows.find((d) => d.abbr === "NJ"),
    nv = rows.find((d) => d.abbr === "NV"),
    wv = rows.find((d) => d.abbr === "WV");
  const ranks = rows.filter((d) => finite(d.swamp)).sort((a, b) => b.swamp - a.swamp);
  const rp = pearson(rows, "swamp", "poverty"),
    ro = pearson(rows, "swamp", "obesity");
  const direction = (r) => (r > 0 ? "positive" : r < 0 ? "negative" : "zero");
  const correlations =
    finite(rp) && finite(ro)
      ? " Across states, the food swamp index has a " +
        direction(rp) +
        " correlation with poverty (r = " +
        fmt(rp, 2) +
        ") and a " +
        direction(ro) +
        " correlation with obesity (r = " +
        fmt(ro, 2) +
        ")."
      : "";
  if (
    avgs.every(finite) &&
    [ms, nj, nv, wv].every((d) => d && finite(d.swamp) && finite(d.obesity))
  ) {
    const first =
      avgs[0] > avgs[1] && avgs[1] > avgs[2]
        ? "Switching to the food swamp index reveals a similar pattern."
        : "The food swamp index adds another perspective.";
    const msRank =
      ranks[0] === ms ? "the highest food swamp index" : "a food swamp index of " + fmt(ms.swamp);
    const njRank =
      ranks[ranks.length - 2] === nj
        ? "the second-lowest food swamp index"
        : "a food swamp index of " + fmt(nj.swamp);
    document.getElementById("food-swamp-analysis").textContent =
      first +
      " The highest-poverty third of states averaged " +
      fmt(avgs[0]) +
      " fast-food restaurants or convenience stores per grocery store, compared with " +
      fmt(avgs[1]) +
      " in the middle third and " +
      fmt(avgs[2]) +
      " in the lowest-poverty third." +
      correlations +
      " Mississippi had " +
      msRank +
      (ranks[0] === ms ? " (" + fmt(ms.swamp) + ":1)" : "") +
      " and the second-highest obesity rate (" +
      fmt(ms.obesity) +
      "%) in 2024. New Jersey had " +
      njRank +
      (ranks[ranks.length - 2] === nj ? " (" + fmt(nj.swamp) + ":1)" : "") +
      " and one of the lowest obesity rates (" +
      fmt(nj.obesity) +
      "%). However, the pattern is not universal: Nevada had " +
      fmt(nv.swamp) +
      " outlets per grocery store but an obesity rate of " +
      fmt(nv.obesity) +
      "%, while West Virginia had the highest obesity rate (" +
      fmt(wv.obesity) +
      "%) with " +
      fmt(wv.swamp) +
      " outlets per grocery store.";
  }
}
if (frame) {
  const request = () =>
    frame.contentWindow?.postMessage({ type: "request-food-swamp-state-rows" }, location.origin);
  window.addEventListener("message", (e) => {
    if (
      e.origin === location.origin &&
      e.source === frame.contentWindow &&
      e.data?.type === "food-swamp-state-rows"
    )
      describe(e.data.rows);
  });
  frame.addEventListener("load", request);
  request();
}
