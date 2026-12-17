// "Score and spread" at the top of the Accuracy tab: the filters, the scores, and how many facts were right per report.
// Runs after the script of kleister_overview_accuracy.html and uses its FIELDS, LABELS and el().
// Clicking a score or a number in a strip lists those reports in the viewer below (documents.js), which shows the first one.
// SPREAD (from server.py) has one entry per dev-0 report: one text per method (in the order of METHODS), then the charity's name,
// the report's date, and the file name if its pages are on this site (else ""). The texts have one letter per field:
// c = correct, w = wrong, m = missed, e = extra (an answer where there is no gold value), n = no value and none given.
(() => {
  const METHODS = [["LLM, whole document", "Final version", "s2"], ["LLM, chunks, 2 calls", "Best parts, 2 questions", "s0"],
    ["LLM, chunks, 1 call", "Best parts, 1 question", "s1"], ["Regex", "Hand-written rules", "regex"]];
  const MEASURES = {
    F1: "F1 combines recall and precision in one number.",
    Recall: "Recall: of the facts that have a known answer, how many were found correctly.",
    Precision: "Precision: of the answers given, how many were right.",
  };
  const ALL = "All 8";
  const FACTS = { [ALL]: FIELDS.map((_, i) => i), ...Object.fromEntries(FIELDS.map((f, i) => [LABELS[f], [i]])) };
  const LETTERS = { c: ["correct", "right"], w: ["wrong", "wrong"], m: ["missed", "no answer"], e: ["extra", "answered, but there is no gold value"], n: ["none", "nothing to find"] };
  const MISSED = "missed";  // every report where the method didn't get all the chosen facts right
  let openName = null;  // the report in the viewer
  const chosen = { fact: ALL, measure: "F1", method: 0, right: MISSED };  // right: how many facts were right, or MISSED
  const put = (id, ...nodes) => document.getElementById(id).replaceChildren(...nodes);
  const node = (tag, attrs, ...children) => { const n = el(tag, attrs); n.append(...children); return n; };

  function score(method, ids) {
    let gold = 0, predicted = 0, correct = 0;
    for (const report of SPREAD) {
      for (const i of ids) {
        const s = report[method][i];
        gold += "cwm".includes(s);
        predicted += "cwe".includes(s);
        correct += s === "c";
      }
    }
    return { F1: (2 * correct) / (gold + predicted), Recall: correct / gold, Precision: correct / predicted, gold };
  }

  const right = (report, method, ids) => ids.filter((i) => "cn".includes(report[method][i])).length;

  // How many reports had 0, 1, 2, ... of these facts right.
  function spread(method, ids) {
    const counts = Array(ids.length + 1).fill(0);
    for (const report of SPREAD) counts[right(report, method, ids)] += 1;
    return counts;
  }

  // One hue, darker = more reports.
  function shade(n, most) {
    if (!n) return "background:#f4f3ef;color:#666";
    const t = Math.sqrt(n / most), light = [231, 241, 252], dark = [8, 64, 156];
    return `background:rgb(${light.map((x, i) => Math.round(x + (dark[i] - x) * t))});color:${t > 0.5 ? "#fff" : "#111"}`;
  }

  function buttons(id, names, key) {
    put(id, ...names.map((name) => {
      const b = el("button", { type: "button", "aria-pressed": chosen[key] === name }, name);
      b.onclick = () => { chosen[key] = name; if (key === "fact") chosen.right = MISSED; draw(); document.querySelector(`#${id} [aria-pressed=true]`).focus(); };
      return b;
    }));
  }

  // A score or a number in a strip: shows its reports in the list.
  function picker(cls, method, value, text, attrs) {
    const on = chosen.method === method && chosen.right === value;
    const b = el("button", { type: "button", class: cls, "aria-pressed": on, "data-pick": `${method}-${value}`, ...attrs }, text);
    b.onclick = () => {
      Object.assign(chosen, { method, right: value });
      draw();
      document.querySelector(`[data-pick="${method}-${value}"]`).focus({ preventScroll: true });
    };
    return b;
  }

  // What went wrong in one report, in words.
  function problems(letters, ids) {
    const named = (s) => ids.filter((i) => letters[i] === s).map((i) => LABELS[FIELDS[i]]).join(", ");
    return [["w", "Wrong"], ["m", "No answer"], ["e", "Answered, but no gold value"]].filter(([s]) => named(s)).map(([s, label]) => `${label}: ${named(s)}`).join(". ");
  }

  function drawList(ids) {
    const { method, right: wanted } = chosen, k = ids.length;
    const found = SPREAD.filter((r) => (wanted === MISSED ? right(r, method, ids) < k : right(r, method, ids) === wanted));
    const here = found.filter((r) => r[6]), others = found.filter((r) => !r[6]);
    const what = k === 1 ? `${chosen.fact.toLowerCase()} ${wanted === k ? "right" : "not right"}`
      : wanted === MISSED ? "a mistake or a missing answer" : wanted === k ? `all ${k} facts right` : `${wanted} of ${k} facts right`;
    const title = `${found.length} ${found.length === 1 ? "report" : "reports"} with ${what}`;
    put("spListTitle", title);
    put("spListNote", el("b", {}, METHODS[method][0]), `: ${title}. Select a report to see its PDF, with the answer marked on the page. `
      + "One dot per fact: blue is right, red is wrong, a red ring is no answer, grey is nothing to find.");

    const show = (r) => {
      openName = r[6];
      document.querySelectorAll("#dxDocs button").forEach((b) => b.classList.toggle("on", b.dataset.name === openName));
      viewer.show(openName, FIELDS[ids.find((i) => !"cn".includes(r[method][i])) ?? ids[0]], method);
    };
    const item = (r) => {
      const letters = r[method], dots = el("span", { class: "dx-dots", "aria-hidden": "true" });
      [...letters].forEach((s, i) => dots.append(el("i", { class: `${LETTERS[s][0]}${ids.includes(i) ? "" : " off"}`, title: `${LABELS[FIELDS[i]]}: ${LETTERS[s][1]}` })));
      const row = r[6] ? el("button", { type: "button", "data-name": r[6] }) : el("div", { class: "dx-nopdf" });
      row.append(el("span", { class: "dx-title" }, niceName(r[4])), node("span", { class: "dx-line" }, el("span", {}, r[5]), dots),
        el("span", { class: "dx-problem", title: problems(letters, ids) }, problems(letters, ids)));
      if (r[6]) row.onclick = () => show(r);
      return node("li", {}, row);
    };
    put("dxDocs", ...here.map(item), ...(others.length ? [el("li", { class: "dx-rest" }, `${others.length} more without a PDF on this site`)] : []), ...others.map(item));
    document.getElementById("dxDocs").scrollTop = 0;
    if (here.length) {
      show(here.find((r) => r[6] === openName) || here[0]);
      const docs = document.getElementById("dxDocs"), on = docs.querySelector(".on");
      docs.scrollTop = on.getBoundingClientRect().top - docs.getBoundingClientRect().top;
    }
    else { openName = null; viewer.clear(); }
  }

  function draw() {
    const ids = FACTS[chosen.fact], k = ids.length, one = k === 1;
    buttons("spFacts", Object.keys(FACTS), "fact");
    buttons("spMeasures", Object.keys(MEASURES), "measure");
    const scores = METHODS.map((_, m) => score(m, ids)), spreads = METHODS.map((_, m) => spread(m, ids));
    const most = Math.max(...spreads.flat());
    put("spCount", el("b", {}, scores[0].gold.toLocaleString("en-GB")), ` known answers in ${SPREAD.length} reports`);
    put("spIntro", `${MEASURES[chosen.measure]} ` + (one ? "The strip shows in how many reports each method got this fact right."
      : `The strip shows how many of the ${k} facts each method got right in each report. Further right is better.`));

    const columns = one ? ["Not right", "Right"] : spreads[0].map((_, i) => (i === k ? `All ${k}` : `${i}`));
    const head = node("div", { class: "sp-row sp-head" }, el("span", {}, "Method"), el("span", {}, chosen.measure),
      node("div", { class: "sp-strip" }, ...columns.map((c) => el("span", {}, c))));
    const rows = METHODS.map(([name, hint, key], m) => node("div", { class: "sp-row" },
      node("div", { class: "sp-name" }, el("i", { class: key }), el("b", {}, name), el("small", {}, hint)),
      picker("sp-score", m, MISSED, scores[m][chosen.measure].toFixed(3), { title: `${name}: list the reports with something not right` }),
      node("div", { class: "sp-strip" }, ...spreads[m].map((n, i) => picker("sp-cell", m, i, n, { style: shade(n, most),
        title: `${name}: ${one ? columns[i].toLowerCase() : `${i} of ${k} right`} in ${n} reports (${((100 * n) / SPREAD.length).toFixed(1)}%)` })))));
    put("spRows", head, ...rows);

    const [whole, two, single, regex] = spreads.map((s) => s[k]);
    put("spNote", `Numbers in the strip are reports. Select one to list those reports, or select a score to list every report with something not right. Reading the whole document got ${one ? "this fact" : "every fact"} right in ${whole} of ${SPREAD.length} reports, `
      + `the chunk versions in ${two} (2 calls) and ${single} (1 call), and the regex in ${regex}. `
      + "A fact with no known answer counts as right when the method also left it blank.");
    drawList(ids);
  }

  // A link to one report (?doc=...) opens it, also when the final version got everything right in it.
  const linked = SPREAD.find((r) => r[6] && r[6] === new URLSearchParams(location.search).get("doc"));
  if (linked) {
    openName = linked[6];
    if (right(linked, 0, FACTS[ALL]) === FIELDS.length) chosen.right = FIELDS.length;
  }
  draw();
})();
