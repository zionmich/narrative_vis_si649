// Ranked state comparison of poverty, food insecurity and obesity.
// Copper: food insecurity (USDA 2021–2023); teal: obesity (BRFSS 2024).
// Gray bars: poverty (SAIPE 2023).


// Load state data
// See data/poverty/README.md for data sources.


let states; 
try {
    states = await d3.csv("data/poverty/states.csv");
} catch (err) {
    console.error(err);
    document.querySelector("#load-error").style.display = "block";
    throw err;
}

console.log("Loaded states:", states);

// Prepare state records
// Preserve missing estimates as null.

const toNumber = v => (v === "" ? null : +v);

states.forEach(d=> {
    d.poverty = toNumber(d.poverty);
    d.foodInsecurity = toNumber(d.foodInsecurity);
    d.obesity = toNumber(d.obesity);
});

// Default order: descending poverty.

states.sort((a,b) => d3.descending(a.poverty, b.poverty));

// Poverty thirds and averages.
// d3.mean excludes missing estimates.
const size = Math.ceil(states.length/3)

const thirds = [
    {label:"Highest poverty third", rows: states.slice(0,size)},
    {label: "Middle third", rows: states.slice(size, 2*size)},
    {label: "Lowest poverty third", rows:states.slice(2*size)},
];

thirds.forEach((t,i) => {
    t.start = i * size;
    t.count = t.rows.length;
    t.avgFood = d3.mean(t.rows, d=> d.foodInsecurity);
    t.avgObesity = d3.mean(t.rows, d => d.obesity);
    t.povMin = d3.min(t.rows, d=>d.poverty);
    t.povMax = d3.max(t.rows, d => d.poverty);
});

console.log("Poverty thirds:", thirds)

// Chart dimensions

const rowHeight = 15;
const margin = {top: 70, right: 170, bottom: 50, left: 230};
const width = 900 - margin.left - margin.right;
const height = states.length * rowHeight;

// SVG setup

const svg = d3.select('#chart')
    .append('svg')
    .attr('viewBox', `0 0 ${width + margin.left + margin.right} ${height + margin.top + margin.bottom}`)
    .style('width','100%')
    .style('height','auto')
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);


// Scales

// Shared percentage axis.

const x = d3.scaleLinear()
    .domain([0,45])
    .range([0,width]);


// One band per state.

const y = d3.scaleBand()
    .domain(states.map(d => d.abbr))
    .range([0,height]);

// Poverty bar scale.
const povertyWidth = 56;
const povertyX = -84;
const pov = d3.scaleLinear()
    .domain([0,d3.max(states, d => d.poverty)])
    .range([0,povertyWidth]);


// Series colors are defined in obesity_poverty.html.

const color = d3.scaleOrdinal()
    .domain(['Food insecurity','Obesity'])
    .range(['var(--insecure)','var(--obesity)']);


const byAbbr = new Map(states.map(d=>[d.abbr,d]));


// Axes

const xAxisTop = d3.axisTop(x).ticks(9).tickFormat(d=> d+ "%");
const xAxisBottom = d3.axisBottom(x).ticks(9).tickFormat(d=> d+"%");


svg.append('g')
    .attr('class','grid')
    .attr('transform', `translate(0, ${height})`)
    .call(d3.axisBottom(x).ticks(9).tickSize(-height).tickFormat(''));


svg.append('g').attr('class','axis x-axis').call(xAxisTop);
svg.append('g').attr('class','axis x-axis')
    .attr('transform',`translate(0, ${height})`)
    .call(xAxisBottom);


// State labels

const yAxis = d3.axisLeft(y)
    .tickSize(0)
    .tickFormat(abbr => byAbbr.get(abbr).name);


const yAxisG = svg.append('g')
    .attr('class', 'y-axis')
    .attr('transform', `translate(${povertyX - 8}, 0)`)
    .call(yAxis);

yAxisG.select('.domain').remove();

// Poverty thirds
// Show bands only in poverty order.

// Draw bands behind the chart marks.

const thirdsG = svg.insert('g', ':first-child').attr('class','thirds');

thirdsG.selectAll('rect')
    .data(thirds)
    .join('rect')
    .attr('x', -margin.left + 8)
    .attr('y', d=> d.start * rowHeight)
    .attr('width', width + margin.left + margin.right - 16)
    .attr('height', d => d.count * rowHeight)
    .attr('rx',6)
    .attr('fill', (d,i) => (i% 2 == 0 ? 'var(--band)' : 'none'));


// Third averages
[['avgFood','Food insecurity'], ['avgObesity', 'Obesity']].forEach(([key, measure]) => {
    thirdsG.selectAll(`line.${key}`)
    .data(thirds)
    .join('line')
    .attr('class', key)
    .attr('x1', d => x(d[key]))
    .attr('x2', d => x(d[key]))
    .attr('y1', d => d.start * rowHeight + 2)
    .attr('y2', d => (d.start + d.count) * rowHeight - 2)
    .attr('stroke', color(measure))
    .attr('stroke-width', 2)
    .attr('stroke-dasharray', '3 3')
    .attr('opacity',0.8);
});


const thirdLabels = thirdsG.selectAll('g.third-label')
    .data(thirds)
    .join('g')
    .attr('class','third-label')
    .attr('transform', d => `translate(${width + 16}, ${d.start * rowHeight +16})`);

thirdLabels.append('text').attr('class', 'band-label').text(d => d.label);
thirdLabels.append('text').attr('class', 'small-label').attr('y',16)
    .text(d=> `poverty ${d.povMin.toFixed(1)}-${d.povMax.toFixed(1)}%`);

thirdLabels.append('text').attr('class','small-label strong').attr('y',34)
    .text(d=> `avg food insecure ${d.avgFood.toFixed(1)}%`);

thirdLabels.append('text').attr('class', 'small-label strong').attr('y',50)
    .text(d=> `avg obesity ${d.avgObesity.toFixed(1)}%`);

// State rows
// Key rows by state abbreviation for sorting.

const rows = svg.append('g')
    .attr('class','rows')
    .selectAll('g.row')
    .data(states, d => d.abbr)
    .join('g')
    .attr('class','row')
    .attr('transform', d => `translate(0, ${y(d.abbr)})`);


// Poverty bars

rows.append('rect')
    .attr('x', povertyX)
    .attr('y', 3)
    .attr('width', d => pov(d.poverty))
    .attr('height', rowHeight - 6)
    .attr('rx', 2)
    .attr('fill', 'var(--povbar)');


rows.append('text')
    .attr('class', 'small-label')
    .attr('x', d => povertyX + pov(d.poverty) + 4)
    .attr('y', rowHeight/2)
    .attr('dy', '0.35em')
    .text(d => d.poverty.toFixed(1));

// Connect the two estimates.
rows.filter(d=>d.obesity !=null)
    .append('line')
    .attr('x1',d => x(d.foodInsecurity))
    .attr('x2', d => x(d.obesity))
    .attr('y1', rowHeight/2)
    .attr('y2', rowHeight/2)
    .attr('stroke','var(--link)')
    .attr('stroke-width',1.5);

// Food insecurity

rows.append('circle')
    .attr('cx', d => x(d.foodInsecurity))
    .attr('cy', rowHeight/2)
    .attr('r',4.5)
    .attr('fill',color('Food insecurity'))
    .attr('stroke', 'var(--surface)')
    .attr('stroke-width',1.5);

// Obesity

rows.filter(d=> d.obesity != null)
    .append('circle')
    .attr('cx', d=> x(d.obesity))
    .attr('cy', rowHeight/2)
    .attr('r',4.5)
    .attr('fill',color('Obesity'))
    .attr('stroke','var(--surface)')
    .attr('stroke-width',1.5);


// Tennessee has no 2024 obesity estimate.

rows.filter(d=> d.obesity == null)
    .append('text')
    .attr('class', 'small-label')
    .attr('x', width + 12)
    .attr('y', rowHeight/2)
    .attr('dy','0.35em')
    .text('No 2024 obesity data');

// D.C. annotation

rows.filter(d=> d.abbr === 'DC')
    .append('text')
    .attr('class','callout')
    .attr('x', d=> x(d.obesity)+10)
    .attr('y',rowHeight/2)
    .attr('dy','0.35em')
    .text('<- high poverty, low obesity')

// Row hover and tooltip


const tooltip = d3.select('body')
    .append('div')
    .attr('class', 'tooltip')
    .style('position', 'absolute')
    .style('pointer-events','none')
    .style('opacity',0);


// Draw the highlight behind labels and marks.

const guide = svg.insert('rect','.y-axis')
    .attr('class','guide')
    .attr('x', -margin.left + 8)
    .attr('width', width + margin.left - 8)
    .attr('height',rowHeight)
    .attr('rx',3)
    .style('opacity',0);


function clearHover() {
    tooltip.style('opacity', 0);
    guide.style('opacity', 0);
    yAxisG.selectAll('.tick text').classed('row-hovered', false);
}

document.getElementById('metric-swamp').addEventListener('click', clearHover);

// Poverty rank remains fixed when sorting.
const povertyRank = new Map(states.map((d,i) => [d.abbr, i+1]));
const fmtPct = v => (v == null ? "no data" : `${v.toFixed(1)}%`);

svg.append('rect')
    .attr('class', 'overlay')
    .attr('x', -margin.left + 8)
    .attr('width', width + margin.left - 8)
    .attr('height', height)
    .attr('fill', 'none')
    .attr('pointer-events', 'all')

    .on('mouseover', function () {
        tooltip.style('opacity', 1);
        guide.style('opacity', 1);
    })

    .on('mousemove', function (event) {
        // Find the state at the pointer's y position.
        const [, py] = d3.pointer(event);
        const index = Math.max(0, Math.min(states.length - 1, Math.floor(py / y.step())));
        const d = byAbbr.get(y.domain()[index]);

        guide.attr('y', y(d.abbr));
        yAxisG.selectAll('.tick text').classed('row-hovered', abbr => abbr === d.abbr);

        tooltip.html(
            `<strong>${d.name}</strong>` +
            `<br>Poverty: ${fmtPct(d.poverty)} (rank ${povertyRank.get(d.abbr)} of ${states.length})` +
            `<br><span style="color:${color("Food insecurity")}">&#9679;</span> Food insecure households: ${fmtPct(d.foodInsecurity)}` +
            `<br><span style="color:${color("Obesity")}">&#9679;</span> Adults with obesity: ${fmtPct(d.obesity)}`
        );

        tooltip
            .style('left', `${event.pageX + 16}px`)
            .style('top', `${event.pageY - 28}px`);
    })

    .on('mouseout', function () {
        clearHover();
    });


// Sorting

const sorts = [
    { key: "poverty",        label: "Poverty" },
    { key: "foodInsecurity", label: "Food insecurity" },
    { key: "obesity",        label: "Obesity" },
    { key: "name",           label: "A–Z" },
];

function sortBy(key) {
    clearHover();
    const order = states.slice().sort(key === "name"
        ? (a, b) => d3.ascending(a.name, b.name)
        : (a, b) => d3.descending(a[key] ?? -1, b[key] ?? -1));   // missing values go last
    y.domain(order.map(d => d.abbr));

    const t = d3.transition().duration(750);
    rows.transition(t)
        .delay(d => (y(d.abbr) / height) * 250)
        .attr('transform', d => `translate(0, ${y(d.abbr)})`);
    yAxisG.transition(t).call(yAxis);

    thirdsG.transition(t).style('opacity', key === "poverty" ? 1 : 0);

    buttons.attr('aria-pressed', d => d.key === key);
}

const buttons = d3.select('#sort')
    .selectAll('button')
    .data(sorts)
    .join('button')
    .attr('type', 'button')
    .attr('aria-pressed', d => d.key === "poverty")
    .text(d => d.label)
    .on('click', (event, d) => sortBy(d.key));


// Axis labels

svg.append('text')
    .attr('class', 'axis-label')
    .attr('x', width / 2)
    .attr('y', height + 38)
    .attr('text-anchor', 'middle')
    .text('Percent (households for food insecurity, adults for obesity)');

svg.append('text')
    .attr('class', 'axis-label')
    .attr('x', povertyX)
    .attr('y', -24)
    .text('Poverty %');


// Legend

const legendItems = [
    { label: "Households food insecure", type: "dot", fill: color("Food insecurity") },
    { label: "Adults with obesity",      type: "dot", fill: color("Obesity") },
    { label: "Poverty rate",             type: "bar", fill: "var(--povbar)" },
];

const legend = svg.append('g')
    .attr('class', 'legend')
    .attr('transform', `translate(${povertyX - 140}, ${-56})`);

legendItems.forEach((item, i) => {
    const legendRow = legend.append('g')
        .attr('transform', `translate(${i * 190}, 0)`);

    if (item.type === "dot") {
        legendRow.append('circle').attr('cx', 6).attr('cy', 0).attr('r', 5).attr('fill', item.fill);
    } else {
        legendRow.append('rect').attr('x', 0).attr('y', -4).attr('width', 14).attr('height', 8).attr('rx', 2).attr('fill', item.fill);
    }

    legendRow.append('text')
        .attr('x', 20)
        .attr('y', 0)
        .attr('dy', '0.35em')
        .attr('text-anchor', 'start')
        .attr('class', 'legend-label')
        .text(item.label);
});


// Caption

const [high, , low] = thirds;
d3.select('#caption').html(
    `In the <b>highest-poverty third</b> of states, an average of <b>${high.avgFood.toFixed(1)}%</b> of households are food insecure and ` +
    `<b>${high.avgObesity.toFixed(1)}%</b> of adults have obesity. In the <b>lowest-poverty third</b>, those averages fall to ` +
    `<b>${low.avgFood.toFixed(1)}%</b> and <b>${low.avgObesity.toFixed(1)}%</b>. ` +
    `The District of Columbia illustrates an exception, with relatively high poverty but low food insecurity and obesity.`
);

