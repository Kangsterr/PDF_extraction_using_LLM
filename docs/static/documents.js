// Documents tab. Runs after the script of kleister_overview_accuracy.html and reuses its TABS, showTab, $, el, FIELDS, LABELS.
(() => {
  const QUESTIONS = {
    charity_name: "What's the charity called?", charity_number: "What's its number?", address__street_line: "Which street?",
    address__post_town: "Which town?", address__postcode: "What's the postcode?",
    income_annually_in_british_pounds: "How much came in?", spending_annually_in_british_pounds: "How much was spent?",
    report_date: "When did the year end?",
  };
  const STATUS = { correct: "right", wrong: "wrong", missed: "no answer", extra: "not in the official record", none: "nothing to find" };
  let doc = null, boxes = null, focus = "charity_name", ticket = 0;  // the chosen question stays when the report changes

  const stem = (name) => name.replace(/\.pdf$/, "");
  const pageImage = (number) => `pages/${stem(doc.name)}_${number}.jpg`;

  async function get(path) {
    const r = await fetch(path);
    if (!r.ok) throw new Error(`${path} answered ${r.status}`);
    return r.json();
  }

  // ---------------------------------------------------------------- list

  function renderList(data) {
    $("dxCount").replaceChildren(el("b", {}, "Pick a report"),
      `${data.docs.length} of the ${data.total} test reports. One dot per question: blue is right, red is wrong, a ring is no answer.`);
    $("dxPrompt").textContent = data.prompt;
    $("dxDocs").replaceChildren(...data.docs.map((d) => {
      const b = el("button", { "data-name": d.name });
      const dots = el("span", { class: "dx-dots", "aria-hidden": "true" });
      d.status.forEach((s, i) => dots.append(el("i", { class: s, title: `${LABELS[FIELDS[i]]}: ${STATUS[s]}` })));
      const line = el("span", { class: "dx-line" });
      line.append(dots, `${d.correct} of ${d.gold}`);
      b.append(el("span", { class: "dx-title" }, niceName(d.title)), line);
      b.onclick = () => open(d.name);
      const li = el("li");
      li.append(b);
      return li;
    }));
  }

  // ---------------------------------------------------------------- one document

  async function open(name) {
    const mine = ++ticket;  // a slower answer for a document that was left in the meantime is ignored
    doc = boxes = null;
    document.querySelectorAll("#dxDocs button").forEach((b) => b.classList.toggle("on", b.dataset.name === name));
    history.replaceState(null, "", `?doc=${encodeURIComponent(name)}${location.hash}`);
    notice("");
    $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "Loading the report…"));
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

  const niceName = (t) => t.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Of|And|The|For|In)\b/g, (w, _, at) => (at ? w.toLowerCase() : w));
  const niceValue = (field, v) => (["charity_name", "address__street_line", "address__post_town"].includes(field) ? niceName(v) : v);

  function renderSide() {
    $("dxHead").replaceChildren(el("h2", {}, "Ask this report"), el("p", {}, `${niceName(doc.title)}: ${doc.correct} of ${doc.gold} answers right`));
    $("dxReply").textContent = doc.reply ? prettyReply(doc.reply) : "There is no saved reply for this document.";
    $("dxCards").replaceChildren(...doc.fields.map((f) => {
      const card = el("div", { class: "dx-card", "data-field": f.field });
      const q = el("button", { class: "dx-q" });
      q.append(el("i", { class: f.status, title: STATUS[f.status] }), el("span", {}, QUESTIONS[f.field]),
               f.llm === null ? el("b", { class: "none" }, "no answer") : el("b", {}, niceValue(f.field, f.llm)));
      q.onclick = () => setFocus(focus === f.field ? null : f.field);
      card.append(q);
      return card;
    }));
    showAnswer();
  }

  // the open question: one big answer, the piece of the page it came from, and whether it was right
  function showAnswer() {
    document.querySelectorAll(".dx-card").forEach((c) => {
      const on = c.dataset.field === focus;
      c.classList.toggle("on", on);
      c.firstChild.setAttribute("aria-expanded", String(on));
      c.querySelector(".dx-a")?.remove();
      if (!on) return;
      const f = doc.fields.find((x) => x.field === focus);
      const gold = f.gold === null ? "" : niceValue(f.field, f.gold);
      const a = el("div", { class: "dx-a" });
      c.append(a);
      if (f.llm !== null) {
        const text = niceValue(f.field, f.llm);
        a.append(el("small", {}, "The AI says"), el("span", { class: `dx-big${text.length > 24 ? " long" : text.length > 11 ? " mid" : ""}` }, text));
        addProof(a, f);
      } else {
        a.append(el("span", { class: "dx-big mid" }, "No answer"));
        if (f.check === "dropped") a.append(el("small", {}, `It said "${f.raw}", but that isn't in the report, so the answer was dropped.`));
      }
      const verdict = {
        correct: "Right. It matches the official record.", wrong: `The official record says ${gold}.`,
        missed: `The official record says ${gold}.`, extra: "The official record has nothing here, so this counts as wrong.",
        none: "Right. The official record has nothing here either.",
      }[f.status];
      a.append(el("span", { class: `dx-verdict ${f.status}` }, verdict));
      if (f.status === "wrong" || f.status === "missed") a.append(el("span", { class: "dx-why" }, f.note));
    });
  }

  function addProof(a, f) {
    const found = boxes ? boxes[f.field] : [];
    const value = found.find((b) => b.kind === "value");
    if (!value) {  // nothing to crop on the PDF: show the words the AI quoted
      if (f.evidence) a.append(el("small", {}, "because the report says"), el("span", { class: "dx-quote" }, f.evidence));
      return;
    }
    const mid = (b) => (b[1] + b[3]) / 2;
    const row = found.filter((b) => b.page === value.page && b.kind !== "gold" && Math.abs(mid(b.box) - mid(value.box)) < 0.01);
    const x0 = Math.max(0, Math.min(...row.map((b) => b.box[0])) - 0.03), x1 = Math.min(1, Math.max(...row.map((b) => b.box[2])) + 0.03);
    const crop = el("span", { class: "dx-crop" });
    a.append(el("small", {}, `because page ${value.page + 1} says`), crop);
    const [, pw, ph] = doc.pages.find(([n]) => n === value.page), w = crop.clientWidth, h = crop.clientHeight;
    const W = Math.min(w / (x1 - x0), w * 2.2), H = (W * ph) / pw;  // zoom until the quoted row fills the width
    const left = Math.min(Math.max(0, ((x0 + x1) / 2) * W - w / 2), W - w), top = Math.min(Math.max(0, mid(value.box) * H - h / 2), H - h);
    const [bx0, by0, bx1, by1] = value.box;
    crop.append(el("img", { alt: `Part of page ${value.page + 1}`, src: pageImage(value.page), style: `width:${W}px;height:${H}px;left:${-left}px;top:${-top}px` }),
      el("i", { style: `left:${bx0 * W - left - 3}px;top:${by0 * H - top - 2}px;width:${(bx1 - bx0) * W + 6}px;height:${(by1 - by0) * H + 4}px` }));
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
    for (const f of doc.fields) {
      if (focus && f.field !== focus) continue;
      for (const kind of ["evidence", "value", "gold"]) {
        if (kind === "evidence" && !focus) continue;
        for (const [a, b] of f.spans[kind]) all.push({ a, b, kind, field: f.field });
      }
    }
    // Python counts characters by code point, JavaScript by UTF-16 unit; convert when they differ
    const chars = Array.from(doc.text);
    const plain = chars.length === doc.text.length;
    const cut = (a, b) => (plain ? doc.text.slice(a, b) : chars.slice(a, b).join(""));
    const edges = [...new Set([0, chars.length, ...all.flatMap((s) => [s.a, s.b])])].sort((x, y) => x - y);
    const out = document.createDocumentFragment();
    for (let i = 0; i + 1 < edges.length; i++) {
      const [a, b] = [edges[i], edges[i + 1]];
      const top = all.filter((s) => s.a <= a && s.b >= b).sort((x, y) => rank[y.kind] - rank[x.kind])[0];
      if (!top) { out.append(cut(a, b)); continue; }
      const m = el("mark", { class: top.kind, title: LABELS[top.field] }, cut(a, b));
      m.onclick = () => { if (focus !== top.field) setFocus(top.field); };
      out.append(m);
    }
    $("dxPre").replaceChildren(out);
  }

  function renderPages() {  // only the pages that hold an answer
    if (!doc.pages.length) {
      $("dxPdf").replaceChildren(el("div", { class: "dx-empty" }, "No answer could be placed on this PDF's pages. The text view shows them."));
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
        const b = el("div", { class: `dx-box ${kind}`, "data-field": field, title: `${LABELS[field]}${kind === "gold" ? " (gold)" : ""}`,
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
    if (boxes && view !== "text") {
      const f = focus && doc.fields.find((x) => x.field === focus);
      notice(f && f.raw !== null && !boxes[focus].some((b) => b.kind === "value")
        ? "This PDF's hidden text is too poor to place this answer on the page. The text view shows where it is." : "");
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
    if (focus) scrollToFocus();
  }

  // ---------------------------------------------------------------- start

  // on GitHub Pages (user.github.io/repo) the repository address follows from the page's own address
  const pagesHost = location.hostname.match(/^([^.]+)\.github\.io$/);
  if (pagesHost && $("repoLink").getAttribute("href") === "https://github.com") {
    $("repoLink").href = `https://github.com/${pagesHost[1]}/${location.pathname.split("/")[1] || location.hostname}`;
  }

  TABS.push("documents");
  showTab();
  document.querySelectorAll("#dxViews button").forEach((b) => { b.onclick = () => setView(b.dataset.view); });
  setView("pdf");
  let started = false;
  async function start() {  // the first document (and its PDF) is only loaded once the tab is opened
    if (started || location.hash !== "#documents") return;
    started = true;
    try {
      const data = await get("data/docs.json");
      renderList(data);
      const wanted = new URLSearchParams(location.search).get("doc");
      open(data.docs.some((d) => d.name === wanted) ? wanted : data.docs[0].name);
    } catch (e) {
      started = false;
      notice(`Could not load the documents: ${e.message}`);
    }
  }
  window.addEventListener("hashchange", start);
  start();
})();
