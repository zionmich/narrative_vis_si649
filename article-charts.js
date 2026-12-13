// Inline obesity charts and article links.
// Source: data/brfss.csv (Q036).
(async function () {
  const LOW = "INCLESS15",
    HIGH = "INC75PLUS",
    ALL = "OVERALL";
  const COLOR = { [LOW]: "var(--teal)", [HIGH]: "var(--accent)" };
  const LABEL = { [LOW]: "Under $15,000", [HIGH]: "$75,000 or more" };
  const NAMES = { AL: "Alabama", NJ: "New Jersey", ND: "North Dakota" };
  const fmt = d3.format(".1f");
  const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v));

  // Shared tooltip for both charts.
  const tip = d3
    .select("body")
    .append("div")
    .attr("class", "ac-tip")
    .attr("role", "status")
    .style("opacity", 0);
  const showTip = (event, html) => {
    tip.html(html).style("opacity", 1);
    const box = tip.node().getBoundingClientRect();
    let x = event.clientX + 14,
      y = event.clientY - box.height - 10;
    if (x + box.width > innerWidth - 8) x = event.clientX - box.width - 14;
    if (y < 8) y = event.clientY + 16;
    tip.style("left", x + "px").style("top", y + "px");
  };
  const hideTip = () => tip.style("opacity", 0);
  addEventListener("scroll", hideTip, { passive: true });

  // State links (Figure 1)
  const mapFrame = document.querySelector("#fig-map iframe");
  // Use the map's existing controls inside the iframe.
  function showOnMap(code, year, metric) {
    let doc;
    try {
      doc = mapFrame.contentDocument;
    } catch (_) {
      doc = null;
    }
    if (doc) {
      const countyView = doc.getElementById("county-view");
      if (countyView && !countyView.hidden) doc.getElementById("county-back")?.click();
      if (metric) doc.querySelector(`#map-mode button[data-metric="${metric}"]`)?.click();
      if (year)
        [...doc.querySelectorAll("#map-year button")]
          .find((b) => b.textContent.trim() === String(year))
          ?.click();
      if (code) {
        const shape = [...doc.querySelectorAll("#map-dashboard svg path")].find(
          (el) => el.__data__?.code === code
        );
        shape?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }
    }
    // Scroll to the selected state on narrow screens.
    let top = mapFrame.getBoundingClientRect().top + scrollY - 80;
    try {
      const target =
        innerWidth < 900 ? doc.querySelector(".map-detail") : doc.getElementById("map-heading");
      if (target) top += target.getBoundingClientRect().top - (innerWidth < 900 ? 20 : 0);
    } catch (_) {
      /* fall back to the figure top */
    }
    scrollTo({
      top,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }
  // Scatterplot links (Figure 5)
  const scatterFrame = document.querySelector("#fig-scatter iframe");
  function setScatterBehavior(id, tries = 60) {
    let select;
    try {
      select = scatterFrame.contentDocument.getElementById("sc-behavior");
    } catch (_) {
      return;
    }
    // Wait for the behavior menu to load.
    if (!select || !select.querySelector(`option[value="${id}"]`)) {
      if (tries > 0) setTimeout(() => setScatterBehavior(id, tries - 1), 200);
      return;
    }
    if (select.value === id) return;
    select.value = id;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (scatterFrame?.dataset.behavior) {
    const start = () => setScatterBehavior(scatterFrame.dataset.behavior);
    scatterFrame.addEventListener("load", start);
    if (scatterFrame.contentDocument?.readyState === "complete") start();
  }

  document.addEventListener("click", (event) => {
    const scatterLink = event.target.closest("[data-scatter-behavior]");
    if (scatterLink) {
      event.preventDefault();
      setScatterBehavior(scatterLink.dataset.scatterBehavior);
      const top = scatterFrame.getBoundingClientRect().top + scrollY - 80;
      scrollTo({
        top,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
      });
      return;
    }
    const link = event.target.closest("[data-map-state], [data-map-metric]");
    if (!link) return;
    event.preventDefault();
    showOnMap(
      link.dataset.mapState,
      link.dataset.mapYear ? +link.dataset.mapYear : undefined,
      link.dataset.mapMetric
    );
  });

  // Data
  let rows;
  try {
    rows = await window.loadBRFSS();
  } catch (error) {
    console.error(error);
    document.querySelectorAll(".inline-chart").forEach((n) => {
      n.textContent =
        "The chart data did not load. Open this page through GitHub Pages or a local HTTP server.";
    });
    return;
  }
  const obesity = rows.filter((r) => r.measure === "Q036");
  const get = (year, state, group) =>
    obesity.find((r) => r.year === year && r.state === state && r.group === group);

  // Three-state income comparison (2025)
  function drawStates() {
    const root = d3.select("#chart-states");
    if (root.empty()) return;
    root.selectAll("*").remove();
    const year = 2025,
      codes = ["AL", "NJ", "ND"];
    const width = root.node().clientWidth;
    const narrow = width < 560;
    const cols = narrow ? 1 : 3;
    const panelW = (width - (cols - 1) * 20) / cols;
    const panelH = narrow ? 110 : 200;
    const m = { top: 18, right: 12, bottom: 30, left: 36 };

    const legend = root.append("div").attr("class", "ac-legend");
    for (const g of [LOW, HIGH])
      legend.append("span").html(`<i style="background:${COLOR[g]}"></i>${LABEL[g]}`);
    legend.append("span").attr("class", "ac-ci").html("<b>⊢⊣</b> 95% confidence interval");

    const grid = root
      .append("div")
      .attr("class", "ac-panels")
      .style("grid-template-columns", `repeat(${cols}, 1fr)`);
    for (const code of codes) {
      const all = get(year, code, ALL),
        lo = get(year, code, LOW),
        hi = get(year, code, HIGH);
      const gap = lo.value - hi.value;
      const panel = grid.append("div").attr("class", "ac-panel");
      panel
        .append("div")
        .attr("class", "ac-head")
        .html(
          `<a href="#fig-map" data-map-state="${code}" data-map-year="${year}">${NAMES[code]}</a>` +
            `<span>All adults ${fmt(all.value)}% · gap <b>${signed(gap)} pp</b></span>`
        );
      const svg = panel
        .append("svg")
        .attr("viewBox", `0 0 ${panelW} ${panelH}`)
        .attr("role", "img")
        .attr(
          "aria-label",
          `${NAMES[code]}, ${year}: ${fmt(lo.value)}% of adults under $15,000 and ${fmt(hi.value)}% of adults at $75,000 or more have obesity, a gap of ${signed(gap)} points.`
        );

      const inner = { w: panelW - m.left - m.right, h: panelH - m.top - m.bottom };
      const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);
      if (narrow) {
        // Stack horizontal bars on narrow screens.
        const x = d3.scaleLinear([0, 50], [0, inner.w]);
        const y = d3.scaleBand([LOW, HIGH], [0, inner.h]).padding(0.3);
        g.append("g")
          .attr("class", "ac-grid")
          .attr("transform", `translate(0,${inner.h})`)
          .call(
            d3
              .axisBottom(x)
              .ticks(5)
              .tickSize(-inner.h)
              .tickFormat((d) => d + "%")
          );
        for (const [grp, d] of [
          [LOW, lo],
          [HIGH, hi]
        ]) {
          g.append("rect")
            .attr("x", 0)
            .attr("y", y(grp))
            .attr("height", y.bandwidth())
            .attr("width", x(d.value))
            .attr("fill", COLOR[grp])
            .attr("rx", 2);
          g.append("path")
            .attr("class", "ac-whisker")
            .attr(
              "d",
              `M${x(d.lo)},${y(grp) + y.bandwidth() / 2}H${x(d.hi)}M${x(d.lo)},${y(grp) + 4}v${y.bandwidth() - 8}M${x(d.hi)},${y(grp) + 4}v${y.bandwidth() - 8}`
            );
          // Keep labels clear of confidence intervals.
          g.append("text")
            .attr("class", "ac-value ac-inbar")
            .attr("x", 6)
            .attr("y", y(grp) + y.bandwidth() / 2)
            .attr("dy", "0.35em")
            .text(fmt(d.value) + "%");
        }
      } else {
        const x = d3.scaleBand([LOW, HIGH], [0, inner.w]).padding(0.28);
        const y = d3.scaleLinear([0, 50], [inner.h, 0]);
        g.append("g")
          .attr("class", "ac-grid")
          .call(
            d3
              .axisLeft(y)
              .ticks(5)
              .tickSize(-inner.w)
              .tickFormat((d) => d + "%")
          );
        for (const [grp, d] of [
          [LOW, lo],
          [HIGH, hi]
        ]) {
          const bx = x(grp),
            bw = x.bandwidth(),
            cx = bx + bw / 2;
          g.append("rect")
            .attr("x", bx)
            .attr("width", bw)
            .attr("y", y(d.value))
            .attr("height", inner.h - y(d.value))
            .attr("fill", COLOR[grp])
            .attr("rx", 2)
            .on("pointermove", (e) =>
              showTip(
                e,
                `<b>${NAMES[code]}, ${LABEL[grp]}</b>${fmt(d.value)}% with obesity<br>95% CI ${fmt(d.lo)}–${fmt(d.hi)}%<br>${d3.format(",")(d.n)} respondents`
              )
            )
            .on("pointerleave", hideTip);
          g.append("path")
            .attr("class", "ac-whisker")
            .attr(
              "d",
              `M${cx},${y(d.lo)}V${y(d.hi)}M${cx - 7},${y(d.lo)}h14M${cx - 7},${y(d.hi)}h14`
            );
          g.append("text")
            .attr("class", "ac-value")
            .attr("x", cx)
            .attr("y", y(d.hi) - 6)
            .attr("text-anchor", "middle")
            .text(fmt(d.value) + "%");
          g.append("text")
            .attr("class", "ac-tick")
            .attr("x", cx)
            .attr("y", inner.h + 18)
            .attr("text-anchor", "middle")
            .text(grp === LOW ? "< $15k" : "$75k+");
        }
      }
    }
  }

  // National income trends (2011–2025)
  function drawTrend() {
    const root = d3.select("#chart-trend");
    if (root.empty()) return;
    root.selectAll("*").remove();
    const years = d3.range(2011, 2026);
    const data = years
      .map((year) => ({ year, lo: get(year, "US", LOW)?.value, hi: get(year, "US", HIGH)?.value }))
      .filter((d) => d.lo != null && d.hi != null);
    const width = root.node().clientWidth;
    const narrow = width < 560;
    const height = narrow ? 300 : 360;
    const m = { top: 46, right: narrow ? 64 : 120, bottom: 32, left: 40 };
    const x = d3.scaleLinear([2011, 2025], [m.left, width - m.right]);
    const y = d3.scaleLinear([20, 40], [height - m.bottom, m.top]);

    const svg = root
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img")
      .attr(
        "aria-label",
        "National adult obesity by household income, 2011 to 2025. The gap between adults under $15,000 and adults at $75,000 or more narrowed from 9.5 points in 2011 to 2.8 points in 2025, with a sharp drop in 2021 coinciding with a revision to the survey's income question."
      );
    svg
      .append("g")
      .attr("class", "ac-grid")
      .attr("transform", `translate(${m.left},0)`)
      .call(
        d3
          .axisLeft(y)
          .ticks(4)
          .tickSize(-(width - m.left - m.right))
          .tickFormat((d) => d + "%")
      );
    svg
      .append("g")
      .attr("class", "ac-axis")
      .attr("transform", `translate(0,${height - m.bottom})`)
      .call(
        d3
          .axisBottom(x)
          .tickValues(narrow ? [2011, 2015, 2020, 2025] : d3.range(2011, 2026, 2))
          .tickFormat(d3.format("d"))
          .tickSize(0)
          .tickPadding(10)
      );

    // Mark the 2021 survey change.
    const breakX = x(2020.5);
    svg
      .append("line")
      .attr("class", "ac-break")
      .attr("x1", breakX)
      .attr("x2", breakX)
      .attr("y1", m.top - 14)
      .attr("y2", height - m.bottom);
    svg
      .append("text")
      .attr("class", "ac-note")
      .attr("x", breakX + 6)
      .attr("y", m.top - 18)
      .text(narrow ? "2021: survey change" : "2021: CDC revises income question");

    // Draw the gap separately on either side of the survey change.
    for (const part of [data.filter((d) => d.year <= 2020), data.filter((d) => d.year >= 2021)]) {
      svg
        .append("path")
        .attr("class", "ac-gap")
        .attr(
          "d",
          d3
            .area()
            .x((d) => x(d.year))
            .y0((d) => y(d.hi))
            .y1((d) => y(d.lo))(part)
        );
      for (const grp of ["lo", "hi"]) {
        svg
          .append("path")
          .attr("fill", "none")
          .attr("stroke", COLOR[grp === "lo" ? LOW : HIGH])
          .attr("stroke-width", 2.5)
          .attr(
            "d",
            d3
              .line()
              .x((d) => x(d.year))
              .y((d) => y(d[grp]))(part)
          );
      }
    }
    for (const grp of ["lo", "hi"]) {
      svg
        .append("g")
        .selectAll("circle")
        .data(data)
        .join("circle")
        .attr("cx", (d) => x(d.year))
        .attr("cy", (d) => y(d[grp]))
        .attr("r", 3)
        .attr("fill", COLOR[grp === "lo" ? LOW : HIGH]);
    }

    // Gap labels
    for (const year of [2011, 2020, 2021, 2025]) {
      const d = data.find((r) => r.year === year);
      const anchor = year === 2025 ? "end" : year === 2020 ? "end" : "start";
      const dx = year === 2025 || year === 2020 ? -6 : 6;
      svg
        .append("text")
        .attr("class", "ac-gaplabel")
        .attr("x", x(year) + dx)
        .attr("y", (y(d.lo) + y(d.hi)) / 2)
        .attr("dy", "0.35em")
        .attr("text-anchor", anchor)
        .text(fmt(d.lo - d.hi) + (narrow ? "" : " pp"));
    }

    // Label line endpoints.
    const last = data[data.length - 1];
    svg
      .append("text")
      .attr("class", "ac-endlabel")
      .attr("x", x(2025) + 8)
      .attr("y", y(last.lo) - 6)
      .attr("fill", COLOR[LOW])
      .text(narrow ? "< $15k" : "Under $15,000");
    svg
      .append("text")
      .attr("class", "ac-endlabel")
      .attr("x", x(2025) + 8)
      .attr("y", y(last.hi) + 14)
      .attr("fill", COLOR[HIGH])
      .text(narrow ? "$75k+" : "$75,000 or more");

    // Hover guide
    const rule = svg
      .append("line")
      .attr("class", "ac-rule")
      .attr("y1", m.top)
      .attr("y2", height - m.bottom)
      .style("opacity", 0);
    svg
      .append("rect")
      .attr("x", m.left)
      .attr("y", m.top)
      .attr("width", width - m.left - m.right)
      .attr("height", height - m.top - m.bottom)
      .attr("fill", "transparent")
      .on("pointermove", (event) => {
        const year = Math.round(x.invert(d3.pointer(event)[0]));
        const d = data.find((r) => r.year === year);
        if (!d) return;
        rule.attr("x1", x(year)).attr("x2", x(year)).style("opacity", 1);
        const n = get(year, "US", HIGH)?.n;
        showTip(
          event,
          `<b>${year}</b><span style="color:${COLOR[LOW]}">Under $15,000: ${fmt(d.lo)}%</span><br><span style="color:${COLOR[HIGH]}">$75,000 or more: ${fmt(d.hi)}%</span><br>Gap: ${fmt(d.lo - d.hi)} pp<br><small>$75,000+ respondents: ${d3.format(",")(n)}</small>`
        );
      })
      .on("pointerleave", () => {
        rule.style("opacity", 0);
        hideTip();
      });
  }

  const draw = () => {
    drawStates();
    drawTrend();
  };
  draw();
  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    if (Math.abs(innerWidth - lastWidth) > 20) {
      lastWidth = innerWidth;
      draw();
    }
  });
})();
