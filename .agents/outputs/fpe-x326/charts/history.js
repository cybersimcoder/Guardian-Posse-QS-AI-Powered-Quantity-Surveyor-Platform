function buildOption(data) {
  return {
    title: [
      { text: "Historical earned value converged to plan", subtext: "Monthly snapshots of currently retained control accounts, source $ units" },
      { text: "June 2020–August 2025; 10–20 accounts per month; 4,738 unmatched historical rows excluded" }
    ],
    tooltip: { trigger: "axis", valueFormatter: value => "$" + Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 }) },
    legend: { data: ["Planned value", "Earned value", "Actual cost"] },
    xAxis: { type: "time" },
    yAxis: { type: "value", scale: true, axisLabel: { formatter: value => "$" + (value / 1000000).toFixed(0) + "m" } },
    series: [
      { name: "Planned value", type: "line", showSymbol: false, data: data.map(row => [row.date, row.PV]), itemStyle: { color: "#61A9BD" } },
      { name: "Earned value", type: "line", showSymbol: false, data: data.map(row => [row.date, row.EV]), itemStyle: { color: "#CED14E" } },
      { name: "Actual cost", type: "line", showSymbol: false, data: data.map(row => [row.date, row.AC]), itemStyle: { color: "#44986D" } }
    ]
  };
}
