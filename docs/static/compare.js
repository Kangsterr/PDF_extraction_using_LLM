// The two bar graphs under "The 3 LLM approaches compared": one for train, one for test.
// Runs after the script of kleister_overview_accuracy.html, uses its BENCHMARKS numbers and replaces its 6 small charts.
(() => {
  const APPROACHES = [["LLM, 2 calls with chunks", "Chunks, 2 calls"], ["LLM, 1 call with chunks", "Chunks, 1 call"], ["LLM, whole document", "Whole document"]];
  const sets = { llmCompareTrain: BENCHMARKS.tuning.llm_compare, llmCompareTest: BENCHMARKS.final.test.llm_compare };
  const largest = (key) => Math.max(...Object.values(sets).flatMap((set) => Object.values(set).map((c) => c[key])));

  // Each group has its own scale (different units), starting at 0 and the same in both graphs.
  const GROUPS = [
    { key: "f1", title: "F1 score", hint: "higher is better", full: 1, show: (v) => v.toFixed(3) },
    { key: "tokens", title: "Input tokens", hint: "lower is cheaper", full: largest("tokens"), show: (v) => `${(v / 1000).toFixed(1)}k` },
    { key: "seconds", title: "Time", hint: "lower is faster", full: largest("seconds"), show: (v) => `${v.toFixed(1)}s` },
  ];

  for (const [target, compare] of Object.entries(sets)) {
    const legend = el("div", { class: "vb-legend" });
    APPROACHES.forEach(([, label], i) => {
      const item = el("span");
      item.append(el("i", { class: `s${i}` }), label);
      legend.append(item);
    });
    const graph = el("div", { class: "vb-groups" });
    for (const g of GROUPS) {
      const group = el("div");
      const bars = el("div", { class: "vb-bars" });
      APPROACHES.forEach(([name, label], i) => {
        const value = compare[name][g.key];
        const bar = el("div", { class: `vb-bar s${i}`, style: `height:${(100 * value) / g.full}%`, title: `${label}: ${g.show(value)}` });
        bar.append(el("b", {}, g.show(value)));
        bars.append(bar);
      });
      group.append(bars, el("b", { class: "vb-title" }, g.title), el("span", { class: "vb-hint" }, g.hint));
      graph.append(group);
    }
    document.getElementById(target).replaceChildren(legend, graph);
  }
})();
