function buildOption(data) {
  const order = ["Earlier", "Same day", "Later"];
  return {
    title: [
      { text: "Most stored work-package finishes fall after plan", subtext: "Actual finish compared with stored planned finish; calendar days, not critical-path delay" },
      { text: "All 685 work packages with both finish dates; September 2025 snapshot; baseline revisions not independently validated" }
    ],
    tooltip: { trigger: "axis" },
    xAxis: { type: "category", data: order },
    yAxis: { type: "value", min: 0, name: "Work packages" },
    series: [{ name: "Packages", type: "bar", itemStyle: { color: "#61A9BD" }, data: order.map(name => data.find(r => r.name === name)?.value ?? 0) }]
  };
}
