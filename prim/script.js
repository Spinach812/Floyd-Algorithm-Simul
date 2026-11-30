(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const R = 21;

  /* ---------- Đồ thị mẫu (vô hướng, liên thông) ---------- */
  const GRAPHS = [
    {
      pos: [
        [80, 110],
        [230, 60],
        [430, 70],
        [150, 250],
        [320, 200],
        [260, 350],
        [500, 320],
      ],
      edges: [
        [0, 1, 7],
        [0, 3, 5],
        [1, 2, 8],
        [1, 3, 9],
        [1, 4, 7],
        [2, 4, 5],
        [3, 4, 15],
        [3, 5, 6],
        [4, 5, 8],
        [4, 6, 9],
        [5, 6, 11],
      ],
    },
    {
      pos: [
        [90, 210],
        [240, 90],
        [240, 330],
        [420, 130],
        [490, 310],
      ],
      edges: [
        [0, 1, 4],
        [0, 2, 2],
        [1, 2, 1],
        [1, 3, 5],
        [2, 3, 8],
        [2, 4, 10],
        [3, 4, 2],
      ],
    },
  ];

  const $ = (id) => document.getElementById(id);
  const svg = $("graph");
  const name = (i) => String.fromCharCode(65 + i);
  const eName = (e) => `${name(e.u)}–${name(e.v)}`;

  let graph,
    steps = [],
    cur = 0,
    timer = null,
    nodeEls = [],
    edgeEls = [];

  /* ---------- Tạo các bước của thuật toán ---------- */
  function buildSteps(g, start) {
    const n = g.pos.length;
    const edges = g.edges.map(([u, v, w], id) => ({ id, u, v, w }));
    const inT = Array(n).fill(false);
    inT[start] = true;
    const tree = [];
    let total = 0;

    const snap = (extra) => ({
      inT: inT.slice(),
      tree: tree.slice(),
      total,
      ...extra,
    });
    const out = [
      snap({
        type: "init",
        cands: candidates(edges, inT),
        chosen: null,
        newV: start,
      }),
    ];

    while (inT.filter(Boolean).length < n) {
      const cands = candidates(edges, inT);
      if (!cands.length) break; // đồ thị không liên thông
      const chosen = cands[0];
      const newV = inT[chosen.u] ? chosen.v : chosen.u;
      const before = inT.slice();
      inT[newV] = true;
      tree.push(chosen.id);
      total += chosen.w;
      out.push(snap({ type: "step", cands, chosen, newV, before }));
    }
    out.push(snap({ type: "done", cands: [], chosen: null, newV: null }));
    return out;
  }

  /* Cạnh nối tập T với phần còn lại, sắp xếp theo trọng số tăng dần */
  function candidates(edges, inT) {
    return edges
      .filter((e) => inT[e.u] !== inT[e.v])
      .sort((a, b) => a.w - b.w || a.u - b.u || a.v - b.v);
  }

  /* ---------- Vẽ khung đồ thị ---------- */
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.appendChild(e);
    return e;
  };

  function drawGraph() {
    svg.innerHTML = "";
    edgeEls = graph.edges.map(([u, v, w], id) => {
      const [x1, y1] = graph.pos[u],
        [x2, y2] = graph.pos[v];
      const g = el("g", { class: "edge" }, svg);
      el("line", { x1, y1, x2, y2 }, g);
      el("text", { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, g).textContent = w;
      return g;
    });
    nodeEls = graph.pos.map(([x, y], i) => {
      const g = el(
        "g",
        { class: "node", transform: `translate(${x},${y})` },
        svg,
      );
      el("circle", { r: R }, g);
      el("text", {}, g).textContent = name(i);
      return g;
    });
  }

  /* ---------- Hiển thị một bước ---------- */
  function explanation(s) {
    const set = s.inT
      .map((b, i) => (b ? name(i) : null))
      .filter(Boolean)
      .join(", ");
    if (s.type === "init") {
      return `Khởi tạo: cây chỉ có đỉnh bắt đầu <b>${name(s.newV)}</b>, tức T = {${set}}. Bấm <b>Chạy</b> hoặc <b>▶</b> để thêm từng cạnh.`;
    }
    if (s.type === "done") {
      const list = s.tree
        .map((id) => `${eName(graph.edges.map(([u, v], k) => ({ u, v }))[id])}`)
        .join(", ");
      return `Xong. Cây khung nhỏ nhất gồm các cạnh ${list}, tổng trọng số <span class="good">${s.total}</span>. Các cạnh mờ là cạnh bị loại vì sẽ tạo chu trình.`;
    }
    const c = s.chosen;
    const from = s.before[c.u] ? c.u : c.v;
    const list = s.cands.map((e) => `${eName(e)} (${e.w})`).join(", ");
    return `Có ${s.cands.length} cạnh nối cây với đỉnh ngoài cây: ${list}. Cạnh nhỏ nhất là <b>${eName(c)}</b> (${c.w}). <span class="good">Thêm đỉnh ${name(s.newV)} vào cây qua cạnh từ ${name(from)}.</span>`;
  }

  function renderCode(s) {
    document.querySelectorAll("#code span").forEach((sp) => {
      const ln = +sp.dataset.line;
      sp.className = "";
      if (s.type === "init" && ln === 1) sp.classList.add("hot");
      if (s.type === "step") {
        if (ln === 2) sp.classList.add("soft");
        if (ln === 3) sp.classList.add("hot");
        if (ln === 4) sp.classList.add("done");
      }
    });
  }

  function render() {
    const s = steps[cur];
    const n = graph.pos.length;
    const treeSet = new Set(s.tree);
    const candSet = new Set(s.cands.map((e) => e.id));

    nodeEls.forEach((g, i) => {
      g.classList.toggle("in", s.inT[i] && i !== s.newV);
      g.classList.toggle("new", s.newV === i && s.type !== "done");
    });

    edgeEls.forEach((g, id) => {
      const [u, v] = graph.edges[id];
      const isChosen = s.chosen && s.chosen.id === id;
      g.setAttribute("class", "edge");
      if (isChosen) g.classList.add("chosen");
      else if (treeSet.has(id)) g.classList.add("tree");
      else if (candSet.has(id)) g.classList.add("cand");
      else if (s.inT[u] && s.inT[v]) g.classList.add("dim");
    });

    /* danh sách cạnh ứng viên */
    const ul = $("cands");
    if (s.cands.length) {
      ul.innerHTML = s.cands
        .map(
          (e, k) =>
            `<li class="${k === 0 ? "min" : ""}"><b>${eName(e)}</b><span class="w">${e.w}</span></li>`,
        )
        .join("");
    } else {
      ul.innerHTML = `<li class="empty">${s.type === "done" ? "Không còn cạnh nào nối ra ngoài cây." : ""}</li>`;
    }
    $("tset").textContent =
      "T = {" +
      s.inT
        .map((b, i) => (b ? name(i) : null))
        .filter(Boolean)
        .join(", ") +
      "}";

    renderCode(s);
    $("explain").innerHTML = explanation(s);
    $("v-n").textContent = s.inT.filter(Boolean).length;
    $("v-N").textContent = n;
    $("v-w").textContent = s.total;
    $("count").textContent = `bước ${cur} / ${steps.length - 1}`;
    $("scrub").value = cur;
  }

  /* ---------- Điều khiển ---------- */
  const go = (idx) => {
    cur = Math.max(0, Math.min(steps.length - 1, idx));
    render();
  };

  function stop() {
    clearInterval(timer);
    timer = null;
    $("b-play").textContent = "▶ Chạy";
  }
  function play() {
    if (cur >= steps.length - 1) go(0);
    $("b-play").textContent = "⏸ Dừng";
    const delay = 1900 - $("speed").value * 160;
    timer = setInterval(() => {
      if (cur >= steps.length - 1) return stop();
      go(cur + 1);
    }, delay);
  }
  const toggle = () => (timer ? stop() : play());

  function fillStartOptions() {
    $("start-select").innerHTML = graph.pos
      .map((_, i) => `<option value="${i}">${name(i)}</option>`)
      .join("");
  }

  function rebuild() {
    stop();
    steps = buildSteps(graph, +$("start-select").value);
    $("scrub").max = steps.length - 1;
    go(0);
  }

  function load(idx) {
    graph = GRAPHS[idx];
    fillStartOptions();
    drawGraph();
    rebuild();
  }

  $("b-first").onclick = () => {
    stop();
    go(0);
  };
  $("b-prev").onclick = () => {
    stop();
    go(cur - 1);
  };
  $("b-next").onclick = () => {
    stop();
    go(cur + 1);
  };
  $("b-last").onclick = () => {
    stop();
    go(steps.length - 1);
  };
  $("b-play").onclick = toggle;
  $("scrub").oninput = (e) => {
    stop();
    go(+e.target.value);
  };
  $("speed").oninput = () => {
    if (timer) {
      stop();
      play();
    }
  };
  $("graph-select").onchange = (e) => load(+e.target.value);
  $("start-select").onchange = rebuild;

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "SELECT") return;
    if (e.key === "ArrowRight") {
      stop();
      go(cur + 1);
    } else if (e.key === "ArrowLeft") {
      stop();
      go(cur - 1);
    } else if (e.key === " ") {
      e.preventDefault();
      toggle();
    }
  });

  load(0);
})();
