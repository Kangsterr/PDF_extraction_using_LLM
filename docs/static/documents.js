// The PDF viewer on the Accuracy tab: one report with its answers. Runs after the script of kleister_overview_accuracy.html and
// reuses its showTab, $, el, FIELDS. The list of reports on its left comes from spread.js, which opens reports with viewer.show().
const niceName = (t) => t.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(Of|And|The|For|In)\b/g, (w, _, at) => (at ? w.toLowerCase() : w));
const viewer = {};

(() => {
  const STATUS = { correct: "right", wrong: "wrong", missed: "no answer", extra: "not in the official record", none: "nothing to find" };
  let doc = null, boxes = null, focus = "charity_name", ticket = 0;
  let source = "llm";  // whose answers are shown, "llm" or "regex"
  let chunks = null;  // 0 or 1 when the list is about the chunk versions (2 calls, 1 call): their answer is added under the final one
  let waiting = null;  // the report to load once the Accuracy tab is opened

  const now = () => (source === "regex" ? doc.regex : doc);  // text, fields and score of the chosen source

  const stem = (name) => name.replace(/\.pdf$/, "");
  const pageImage = (number) => `pages/${stem(doc.name)}_${number}.webp`;

  async function get(path) {
    const r = await fetch(path);
    if (!r.ok) throw new Error(`${path} answered ${r.status}`);
    return r.json();
  }

  // ---------------------------------------------------------------- one document

  async function open(name) {
    const mine = ++ticket;  // a slower answer for a document that was left in the meantime is ignored
    doc = boxes = null;
    document.querySelectorAll("#dxDocs button").forEach((b) => b.classList.toggle("on", b.dataset.name === name));
    history.replaceState(null, "", `?doc=${encodeURIComponent(name)}${location.hash}`);
    notice("");
    $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "Loading the report…"));
    if (!$("dxFacts").children.length) $("dxHead").replaceChildren(el("h3", {}, "Loading…"));
    try {
      const d = await get(`data/${stem(name)}.json`);
      if (mine !== ticket) return;
      doc = d;
      boxes = d.boxes;
      $("dxText").scrollTop = $("dxPdf").scrollTop = 0;
      renderSide();
      renderText();
      renderPages();
      renderBoxes();
      if (focus) scrollToFocus();
    } catch (e) {
      if (mine !== ticket) return;
      notice(`Could not load this document: ${e.message}`);
      if (!$("dxPdf").querySelector(".dx-page")) $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "No PDF to show."));
    }
  }

  function notice(text) {
    $("dxNotice").textContent = text;
    $("dxNotice").hidden = !text;
  }

  const niceValue = (field, v) => (["charity_name", "address__street_line", "address__post_town"].includes(field) ? niceName(v) : v);

  function renderSide() {
    $("dxHead").replaceChildren(el("h3", {}, niceName(doc.title)),
      el("p", {}, `${source === "regex" ? "Regex" : "LLM"}: ${now().correct} of ${now().gold} facts right`));
    $("dxReply").textContent = doc.reply ? prettyReply(doc.reply) : "There is no saved reply for this document.";
    $("dxFacts").replaceChildren(...now().fields.map((f) => {
      const b = el("button", { type: "button", "data-field": f.field, title: `${LABELS[f.field]}: ${STATUS[f.status]}` });
      b.append(el("i", { class: f.status }), LABELS[f.field]);
      b.onclick = () => setFocus(f.field);
      return b;
    }));
    showAnswer();
  }

  // the chosen fact: the answer, whether it was right, and the words it came from
  function showAnswer() {
    document.querySelectorAll("#dxFacts button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.field === focus)));
    const f = now().fields.find((x) => x.field === focus), regex = source === "regex";
    const gold = f.gold === null ? "" : niceValue(f.field, f.gold);
    const say = el("div", { class: "dx-say" }), why = el("div", { class: "dx-why" });
    say.append(el("small", {}, regex ? "The regex says" : "The LLM says"), el("b", {}, f.answer === null ? "No answer" : niceValue(f.field, f.answer)));
    why.append(el("b", { class: f.status }, {
      correct: "Right. It matches the gold value.", wrong: `Wrong. The gold value is ${gold}.`, missed: `Missed. The gold value is ${gold}.`,
      extra: "There is no gold value here, so this counts as wrong.", none: "Right. There is no gold value here either.",
    }[f.status]));
    if (f.status === "wrong" || f.status === "missed") why.append(el("span", {}, f.note));
    if (f.answer === null && f.check === "dropped") {
      why.append(el("span", {}, regex ? `It matched "${f.raw}", but that failed the schema check, so it was dropped.`
        : `It said "${f.raw}", but that isn't in the report, so the answer was dropped.`));
    }
    if (chunks !== null && !regex) {
      const [status, answer] = doc.chunks[chunks][FIELDS.indexOf(f.field)];
      why.append(el("span", { class: "dx-chunk" }, `With chunks, ${chunks ? "1 call" : "2 calls"}: ${answer === null ? "no answer" : niceValue(f.field, answer)} (${
        { correct: "right", wrong: "wrong", missed: "missed", extra: "no gold value", none: "right" }[status]}).`));
    }
    const quoted = !regex && boxes[f.field].find((b) => b.kind === "evidence");  // where the quote is on the PDF
    if (f.evidence) {
      const quote = f.evidence.replace(/\s+/g, " ");
      why.append(el("span", { class: "dx-quote", title: f.evidence }, `${regex ? "Matched" : quoted ? `From page ${quoted.page + 1}` : "It quoted"}: “${quote}”`));
    }
    $("dxAnswer").replaceChildren(say, why);
  }

  function prettyReply(reply) {
    try { return JSON.stringify(JSON.parse(reply), null, 2); } catch { return reply; }
  }

  // ---------------------------------------------------------------- highlights

  function setFocus(field) {
    focus = field;
    showAnswer();
    renderText();
    markBoxes();
    if (field) scrollToFocus();
  }

  function renderText() {
    // cut the text at every span edge; each piece takes the look of the most specific span over it
    const rank = { evidence: 1, gold: 2, value: 3 };
    const all = [];
    const { text, fields } = now();
    for (const f of fields) {
      if (focus && f.field !== focus) continue;
      for (const kind of ["evidence", "value", "gold"]) {
        if (kind === "evidence" && !focus) continue;
        for (const [a, b] of f.spans[kind]) all.push({ a, b, kind, field: f.field });
      }
    }
    // Python counts characters by code point, JavaScript by UTF-16 unit; convert when they differ
    const chars = Array.from(text);
    const plain = chars.length === text.length;
    const cut = (a, b) => (plain ? text.slice(a, b) : chars.slice(a, b).join(""));
    const edges = [...new Set([0, chars.length, ...all.flatMap((s) => [s.a, s.b])])].sort((x, y) => x - y);
    const out = document.createDocumentFragment();
    for (let i = 0; i + 1 < edges.length; i++) {
      const [a, b] = [edges[i], edges[i + 1]];
      const top = all.filter((s) => s.a <= a && s.b >= b).sort((x, y) => rank[y.kind] - rank[x.kind])[0];
      if (!top) { out.append(cut(a, b)); continue; }
      const m = el("mark", { class: top.kind, title: top.field }, cut(a, b));
      m.onclick = () => { if (focus !== top.field) setFocus(top.field); };
      out.append(m);
    }
    $("dxPre").replaceChildren(out);
  }

  function renderPages() {  // only the pages that hold an answer
    if (!doc.pages.length) {
      $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "No answer could be placed on this PDF's pages. Choose Text to see them."));
      return;
    }
    const note = el("p", { class: "dx-pagenote" }, `Showing the ${doc.pages.length === 1 ? "page" : `${doc.pages.length} pages`} with answers, out of ${doc.page_count}.`);
    $("dxPdf").replaceChildren(note, ...doc.pages.map(([n, w, h]) => {
      const page = el("div", { class: "dx-page", "data-page": n, style: `aspect-ratio:${w}/${h}` });
      page.append(el("img", { loading: "lazy", alt: `Page ${n + 1}`, src: pageImage(n) }), el("span", {}, `page ${n + 1} of ${doc.page_count}`));
      return page;
    }));
  }

  function renderBoxes() {
    for (const [field, list] of Object.entries(boxes)) {
      for (const { page, kind, box: [x0, y0, x1, y1] } of list) {
        const b = el("div", { class: `dx-box ${kind}`, "data-field": field, title: `${field}${kind === "gold" ? " (gold)" : ""}`,
          style: `left:calc(${x0 * 100}% - 3px);top:calc(${y0 * 100}% - 3px);` +
                 `width:calc(${(x1 - x0) * 100}% + 6px);height:calc(${(y1 - y0) * 100}% + 6px)` });
        b.onclick = () => { if (focus !== field) setFocus(field); };
        $("dxPdf").querySelector(`[data-page="${page}"]`)?.append(b);
      }
    }
    markBoxes();
  }

  function markBoxes() {
    $("dxPdf").classList.toggle("dx-focused", Boolean(focus));
    document.querySelectorAll(".dx-box").forEach((b) => b.classList.toggle("on", b.dataset.field === focus));
    const view = $("dxPanes").dataset.view;
    notice("");
    if (boxes && (view === "pdf" || view === "both")) {
      const f = focus && doc.fields.find((x) => x.field === focus);
      notice(f && f.raw !== null && !boxes[focus].some((b) => b.kind === "value")
        ? "I couldn't find this exact answer on the PDF's pages, so it isn't marked." : "");
    }
  }

  function scrollToFocus() {
    const into = (pane, node) => {
      if (node && pane.offsetParent) {
        pane.scrollTop += node.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight / 3;
      }
    };
    const pick = (root, base) => ["value", "gold", "evidence"].map((k) => root.querySelector(`${base}.${k}`)).find(Boolean);
    into($("dxText"), pick($("dxPre"), "mark"));
    into($("dxPdf"), pick($("dxPdf"), ".dx-box.on"));
  }

  function setView(view) {
    $("dxPanes").dataset.view = view;
    document.querySelectorAll("#dxViews button").forEach((b) => {
      b.classList.toggle("on", b.dataset.view === view);
      b.setAttribute("aria-pressed", String(b.dataset.view === view));
    });
    const before = source;
    source = view === "regex" ? "regex" : "llm";
    $("dxQuoted").textContent = source === "regex" ? "what the rule matched" : "what it quoted";
    if (doc) {
      if (source !== before) { renderSide(); renderText(); }
      markBoxes();
      if (focus) scrollToFocus();
    }
  }

  // ---------------------------------------------------------------- start

  // on GitHub Pages (user.github.io/repo) the repository address follows from the page's own address
  const pagesHost = location.hostname.match(/^([^.]+)\.github\.io$/);
  if (pagesHost && $("repoLink").getAttribute("href") === "https://github.com") {
    $("repoLink").href = `https://github.com/${pagesHost[1]}/${location.pathname.split("/")[1] || location.hostname}`;
  }

  document.querySelectorAll("#dxViews button").forEach((b) => { b.onclick = () => setView(b.dataset.view); });
  setView("pdf");

  function load() {  // nothing is loaded before the Accuracy tab is opened
    if (!waiting || !$("tab-accuracy").classList.contains("active")) return;
    const name = waiting;
    waiting = null;
    open(name);
    if (!$("dxPrompt").textContent) get("data/prompt.json").then((d) => { $("dxPrompt").textContent = d.prompt; }).catch(() => {});
  }

  // Opens one report at one field. method: whose mistakes the list is about, in the order of SPREAD (0 final, 1 and 2 chunks, 3 regex).
  viewer.show = (name, field, method) => {
    focus = field;
    chunks = method === 1 || method === 2 ? method - 1 : null;
    const view = $("dxPanes").dataset.view;
    if (method === 3) setView("regex");
    else if (view === "regex") setView("pdf");
    waiting = name;
    load();
  };

  // No report in the list has its PDF here.
  viewer.clear = () => {
    ticket += 1;
    doc = boxes = waiting = null;
    notice("");
    for (const id of ["dxFacts", "dxAnswer", "dxPre", "dxReply"]) $(id).replaceChildren();
    $("dxHead").replaceChildren(el("h3", {}, "No PDF to show"), el("p", {}, "Select another number in the table."));
    $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "None of these reports has its PDF on this site."));
  };

  // The viewer used to be a tab of its own; old links to it still work.
  function route() {
    const old = location.hash === "#documents";
    if (old) history.replaceState(null, "", `${location.search}#accuracy`);
    showTab();
    load();
    if (old) $("viewer").scrollIntoView();
  }
  window.addEventListener("hashchange", route);
  route();
})();
