// The tables below the PDF viewer on the Accuracy tab: the LLM only (whole document), on the test reports.
// Runs after the script of kleister_overview_accuracy.html, uses its BENCHMARKS, and replaces the tables it drew, which also had the regex.
(() => {
  const ALL = "ALL FIELDS (micro)", test = BENCHMARKS.final.test, scores = test.approaches.LLM, clean = test.without_disputed.LLM;
  const count = (n) => n.toLocaleString("en-GB"), share = (x) => `${Math.round(100 * x)}%`;
  const label = (row) => td(row === ALL ? "All 8 facts" : LABELS[row]);
  const put = (id, node) => document.getElementById(id).replaceChildren(node);

  put("finalTable", table(["Fact", "Gold values", "Printed in Textract", "LLM answers", "LLM right", "Recall", "Precision", el("th", { class: "current" }, "F1")],
    ROWS.map((row) => {
      const s = scores[row];
      return [label(row), td(count(s.gold), "num"), td(share(test.ceiling[row]), "num"), td(count(s.predicted), "num"), td(count(s.correct), "num"),
        td(fmt(s.accuracy), "num"), td(fmt(s.precision), "num"), barCell(s.f1, false, true)];
    })));
  put("adjustedTable", table(["Fact", "F1, all gold values", "F1, without disputed"],
    ROWS.map((row) => [label(row), td(fmt(scores[row].f1), "num"), td(fmt(clean[row].f1), "num")])));

  const s = scores[ALL];
  document.getElementById("accIntro").textContent = `How well each method found the 8 facts in ${test.documents} test reports. They were kept aside while the prompt was written, and the final version was run on them once.`;
  document.getElementById("goldIntro").textContent = `The ${test.documents} test reports have ${count(s.gold)} gold values. ${share(test.ceiling[ALL])} of them are printed word for word in the Textract text (the scanned report turned into text by Amazon Textract), `
    + `and the LLM got ${share(s.correct / s.gold)} right. For a few facts, such as postcodes, it beats the Textract share, because it repairs letters the scan got wrong. `
    + "Recall is the share of gold values it got right. Precision is the share of its answers that were right. F1 combines the two.";
})();
