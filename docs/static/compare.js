// The bar graph under "The 3 LLM approaches compared", on the test reports.
// Runs after the script of kleister_overview_accuracy.html, uses its BENCHMARKS numbers and replaces its small charts.
// Colour says which way is good: blue where a tall bar is good, red where it is bad. The darkest bar is the final approach.
(() => {
  const APPROACHES = [["LLM, 2 calls with chunks", "Chunks, 2 calls"], ["LLM, 1 call with chunks", "Chunks, 1 call"], ["LLM, whole document", "Whole document"]];
  const compare = BENCHMARKS.final.test.llm_compare;
  const largest = (key) => Math.max(...Object.values(compare).map((c) => c[key]));

  // Each group has its own scale (different units), starting at 0. F1 starts at 0.80 so its small differences show; the chart says so.
  const GROUPS = [
    { key: "f1", title: "F1 score", start: 0.8, full: 0.9, show: (v) => v.toFixed(3) },
    { key: "tokens", title: "Input tokens", low: true, full: largest("tokens"), show: (v) => `${(v / 1000).toFixed(1)}k` },
    { key: "seconds", title: "Time", low: true, full: largest("seconds"), show: (v) => `${v.toFixed(1)}s` },
  ];

  const graph = el("div", { class: "vb-groups" });
  for (const g of GROUPS) {
    const group = el("div", { class: g.low ? "vb-low" : "vb-high" }), bars = el("div", { class: "vb-bars" }), names = el("div", { class: "vb-names" });
    APPROACHES.forEach(([name, label], i) => {
      const value = compare[name][g.key];
      const bar = el("div", { class: `vb-bar s${i}`, style: `height:${(100 * (value - (g.start ?? 0))) / (g.full - (g.start ?? 0))}%`, title: `${label}: ${g.show(value)}` });
      bar.append(el("b", {}, g.show(value)));
      bars.append(bar);
      names.append(el("span", {}, label));
    });
    const hint = el("span", { class: "vb-hint" }, g.low ? "↓ Lower is better" : "↑ Higher is better");
    if (g.start) hint.append(el("small", {}, ` · scale starts at ${g.start.toFixed(2)}`));
    if (g.start) bars.classList.add("vb-cut");
    group.append(el("b", { class: "vb-title" }, g.title), hint, bars, names);
    graph.append(group);
  }
  document.getElementById("llmCompareTest").replaceChildren(graph);
})();
