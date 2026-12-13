// Shared BRFSS extract. Empty CSV cells are missing, not zero.
window.loadBRFSS = async function () {
  const number = (value) =>
    value == null || String(value).trim() === "" ? null : Number(String(value).replace(/,/g, ""));
  return d3.csv("data/brfss.csv", (r) => ({
    year: number(r.YearStart),
    state: r.LocationAbbr,
    measure: r.QuestionID,
    group: r.StratificationID1,
    value: number(r.Data_Value),
    lo: number(r.Low_Confidence_Limit),
    hi: number(r.High_Confidence_Limit),
    n: number(r.Sample_Size)
  }));
};
