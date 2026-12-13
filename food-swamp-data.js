// Shared USDA retailer data loader.
const num = (v) => (v == null || String(v).trim() === "" ? null : Number(v));
const valid = (v) => Number.isFinite(v) && v >= 0;
const fips = (v) =>
  String(v ?? "")
    .trim()
    .padStart(5, "0");
// 2025 USDA Atlas snapshot; counts are from 2020.
// Resolve the path relative to this module.
export async function loadRetailers() {
  const url = new URL("./data/usda-retailers-2020.csv", import.meta.url);
  const r = await fetch(url);
  if (!r.ok)
    throw Error(
      "Could not load data/usda-retailers-2020.csv (HTTP " +
        r.status +
        "). Check that the file is present."
    );
  const lines = (await r.text()).trim().split(/\r?\n/);
  if (lines.shift() !== "fips,grocery,convenience,fast") throw Error("Invalid retailer CSV header");
  const counts = new Map();
  for (const line of lines) {
    const [id, grocery, convenience, fast, ...extra] = line.split(",");
    if (!/^\d{5}$/.test(id) || extra.length || fast === undefined || counts.has(id))
      throw Error("Invalid or duplicate retailer record: " + id);
    counts.set(id, { grocery: num(grocery), convenience: num(convenience), fast: num(fast) });
  }
  if (
    counts.size < 3000 ||
    ![...counts.values()].some(
      (r) => valid(r.fast) && valid(r.convenience) && valid(r.grocery) && r.grocery > 0
    )
  )
    throw Error("Incomplete USDA retailer snapshot");
  return { counts, year: 2020, source: "USDA Food Environment Atlas (2025 release)" };
}
// Exclude incomplete or suppressed counts.
// Sum counts before calculating the state ratio.
export function aggregateStates(counts, countyReference) {
  const totals = new Map(),
    reference = new Map(countyReference.map((r) => [fips(r.fips), r.state]));
  const fipsToState = new Map(
    "01:AL,02:AK,04:AZ,05:AR,06:CA,08:CO,09:CT,10:DE,11:DC,12:FL,13:GA,15:HI,16:ID,17:IL,18:IN,19:IA,20:KS,21:KY,22:LA,23:ME,24:MD,25:MA,26:MI,27:MN,28:MS,29:MO,30:MT,31:NE,32:NV,33:NH,34:NJ,35:NM,36:NY,37:NC,38:ND,39:OH,40:OK,41:OR,42:PA,44:RI,45:SC,46:SD,47:TN,48:TX,49:UT,50:VT,51:VA,53:WA,54:WV,55:WI,56:WY"
      .split(",")
      .map((s) => s.split(":"))
  );
  for (const [id, r] of counts) {
    if (!/^\d{5}$/.test(id) || id.endsWith("000") || id.endsWith("999")) continue;
    const st = fipsToState.get(id.slice(0, 2));
    if (!st) continue;
    const t = totals.get(st) || {
      fast: 0,
      convenience: 0,
      grocery: 0,
      complete: 0,
      matched: 0,
      reference: 0
    };
    totals.set(st, t);
    if (!valid(r.fast) || !valid(r.convenience) || !valid(r.grocery)) continue;
    t.fast += r.fast;
    t.convenience += r.convenience;
    t.grocery += r.grocery;
    t.complete++;
    if (reference.has(id)) t.matched++;
  }
  for (const st of reference.values()) {
    const t = totals.get(st) || {
      fast: 0,
      convenience: 0,
      grocery: 0,
      complete: 0,
      matched: 0,
      reference: 0
    };
    t.reference++;
    totals.set(st, t);
  }
  for (const t of totals.values())
    t.index = t.complete && t.grocery > 0 ? (t.fast + t.convenience) / t.grocery : null;
  return totals;
}
