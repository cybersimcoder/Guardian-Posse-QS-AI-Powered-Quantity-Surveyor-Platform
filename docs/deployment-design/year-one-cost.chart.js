function buildOption(data) {
  function money(value) { return "$" + (Number(value) / 1000).toFixed(1) + "K"; }
  return {
    title: [
      { text: "Reusing the current Hub gives the lowest modeled first-year subtotal", subtext: "Five one-site deployment choices · excludes full-suite and local-model quotes" },
      { text: "USD · first 12 months from setup · November 3, 2026 assumptions, not observed spend · GP licensing, tax and assessment excluded" }
    ],
    color: ["#61A9BD", "#CED14E", "#DD83C9"],
    legend: { show: true },
    xAxis: { type: "value", axisLabel: { formatter: money } },
    yAxis: { type: "category", inverse: true, data: data.map(function (row) { return row.name; }) },
    tooltip: {
      trigger: "axis",
      formatter: function (params) {
        if (!params) return "";
        var list = Array.isArray(params) ? params : [params];
        return list.filter(Boolean).map(function (p) {
          return p.seriesName + ": $" + Number(p.value || 0).toLocaleString("en-US") + " USD";
        }).join("<br>");
      }
    },
    series: [
      { name: "Hardware and infrastructure", type: "bar", stack: "year-one", data: data.map(function (r) { return r.hardware; }), label: { show: true, formatter: function (p) { return money(p.value); } } },
      { name: "One-time integration labor", type: "bar", stack: "year-one", data: data.map(function (r) { return r.integration; }), label: { show: true, formatter: function (p) { return money(p.value); } } },
      { name: "12 months modeled operations", type: "bar", stack: "year-one", data: data.map(function (r) { return r.annualOperating; }), label: { show: true, formatter: function (p) { return money(p.value); } } }
    ]
  };
}
