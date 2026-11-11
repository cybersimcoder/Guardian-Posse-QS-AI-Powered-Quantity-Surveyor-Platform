function buildOption(data) {
  const rows = [...data].reverse();
  return {
    title: [
      { text: "Control accounts carry the cost outcome", subtext: "Budget versus actual cost, source $ units" },
      { text: "All 20 current control accounts, September 2025 snapshot; no work-package actuals allocated" }
    ],
    tooltip: { trigger: "axis", valueFormatter: value => "$" + Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 }) },
    legend: { data: ["Budget", "Actual"] },
    xAxis: { type: "value", min: 0, axisLabel: { formatter: value => "$" + (value / 1000000).toFixed(0) + "m" } },
    yAxis: { type: "category", data: rows.map(row => row.name) },
    series: [
      { name: "Budget", type: "bar", data: rows.map(row => row.budget), itemStyle: { color: "#61A9BD" } },
      { name: "Actual", type: "bar", data: rows.map(row => row.actual), itemStyle: { color: "#E98E2E" } }
    ]
  };
}
