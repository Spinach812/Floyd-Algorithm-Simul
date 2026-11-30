(() => {
  "use strict";

  const INF = Infinity;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const R = 21; // bán kính đỉnh

  /* ---------- Dữ liệu đồ thị mẫu ---------- */
  const GRAPHS = [
    {
      n: 5,
      edges: [
        [0, 1, 3],
        [0, 2, 8],
        [1, 3, 1],
        [2, 1, 4],
        [3, 2, 2],
        [3, 4, 6],
        [4, 0, 2],
        [2, 4, 5],
      ],
    },
    {
      n: 4,
      edges: [
        [0, 1, 5],
        [0, 3, 10],
        [1, 2, 3],
        [2, 3, 1],
        [3, 1, -2],
      ],
    },
  ];

  const $ = (id) => document.getElementById(id);
  const svg = $("graph");
  const fmt = (v) => (v === INF ? "∞" : String(v));

  let graph,
    pos,
    steps = [],
    cur = 0,
    timer = null;

  /* ---------- Tạo danh sách các bước ---------- */
  function buildSteps(g) {
    const n = g.n;
    const D = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
    );
    g.edges.forEach(([u, v, w]) => {
      D[u][v] = w;
    });
    const clone = (m) => m.map((r) => r.slice());

    const out = [{ type: "init", mat: clone(D) }];
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j || i === k || j === k) continue; // các trường hợp này không thể cải thiện
          const a = D[i][k],
            b = D[k][j],
            old = D[i][j];
          const cand = a + b;
          const updated = a !== INF && b !== INF && cand < old;
          if (updated) D[i][j] = cand;
          out.push({
            type: "step",
            k,
            i,
            j,
            a,
            b,
            old,
            cand,
            updated,
            mat: clone(D),
          });
        }
      }
    }
    out.push({ type: "done", mat: clone(D) });
    return out;
  }

  /* ---------- Bố cục đồ thị (các đỉnh nằm trên đường tròn) ---------- */
  function layout(n) {
    const cx = 300,
      cy = 205,
      rad = n === 4 ? 135 : 150;
    return Array.from({ length: n }, (_, i) => {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return { x: cx + rad * Math.cos(ang), y: cy + rad * Math.sin(ang) };
    });
  }

  const el = (name, attrs = {}, parent) => {
    const e = document.createElementNS(SVG_NS, name);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.appendChild(e);
    return e;
  };

  /* Đường cong bậc 2 từ u đến v, lệch off px, cắt bớt theo bán kính đỉnh */
  function curve(u, v, off) {
    const P0 = pos[u],
      P1 = pos[v];
    const dx = P1.x - P0.x,
      dy = P1.y - P0.y,
      len = Math.hypot(dx, dy);
    const nx = -dy / len,
      ny = dx / len;
    const C = {
      x: (P0.x + P1.x) / 2 + nx * off * 2,
      y: (P0.y + P1.y) / 2 + ny * off * 2,
    };
    const shorten = (P, Q) => {
      const ex = Q.x - P.x,
        ey = Q.y - P.y,
        l = Math.hypot(ex, ey);
      return { x: P.x + (ex / l) * (R + 3), y: P.y + (ey / l) * (R + 3) };
    };
    const A = shorten(P0, C),
      B = shorten(P1, C);
    return {
      d: `M${A.x},${A.y} Q${C.x},${C.y} ${B.x},${B.y}`,
      mid: {
        x: 0.25 * A.x + 0.5 * C.x + 0.25 * B.x,
        y: 0.25 * A.y + 0.5 * C.y + 0.25 * B.y,
      },
    };
  }

  /* ---------- Vẽ khung đồ thị (chạy một lần cho mỗi đồ thị) ---------- */
  let nodeEls = [],
    edgeEls = [],
    virtLayer;

  function drawGraph() {
    svg.innerHTML = "";
    const defs = el("defs", {}, svg);
    const mk = el(
      "marker",
      {
        id: "arrow",
        viewBox: "0 0 10 10",
        refX: "8",
        refY: "5",
        markerWidth: "7",
        markerHeight: "7",
        orient: "auto-start-reverse",
      },
      defs,
    );
    el("path", { d: "M0,0 L10,5 L0,10 z", fill: "#8c9bb0" }, mk);

    const has = new Set(graph.edges.map(([u, v]) => u + "-" + v));
    edgeEls = graph.edges.map(([u, v, w]) => {
      const g = el("g", { class: "edge" }, svg);
      const c = curve(u, v, has.has(v + "-" + u) ? 14 : 0);
      const p = el("path", { d: c.d, "marker-end": "url(#arrow)" }, g);
      const t = el("text", { x: c.mid.x, y: c.mid.y }, g);
      t.textContent = w;
      return { u, v, g };
    });

    virtLayer = el("g", {}, svg);

    nodeEls = pos.map((p, i) => {
      const g = el(
        "g",
        { class: "node", transform: `translate(${p.x},${p.y})` },
        svg,
      );
      el("circle", { r: R }, g);
      el("text", {}, g).textContent = i;
      return g;
    });
  }

  /* Đường đứt nét i→k và k→j kèm giá trị D tương ứng */
  function drawVirtual(s) {
    virtLayer.innerHTML = "";
    if (s.type !== "step") return;
    [
      [s.i, s.k, s.a],
      [s.k, s.j, s.b],
    ].forEach(([u, v, val]) => {
      const g = el("g", { class: "virt" }, virtLayer);
      const c = curve(u, v, 0);
      el("path", { d: c.d }, g);
      const dx = pos[v].x - pos[u].x,
        dy = pos[v].y - pos[u].y,
        l = Math.hypot(dx, dy);
      const t = el(
        "text",
        { x: c.mid.x - (dy / l) * 16, y: c.mid.y + (dx / l) * 16 },
        g,
      );
      t.textContent = fmt(val);
    });
  }

  /* ---------- Ma trận ---------- */
  function renderMatrix(s) {
    const n = graph.n;
    const isStep = s.type === "step";
    let html = "<tr><th></th>";
    for (let j = 0; j < n; j++) {
      const cls = isStep ? (j === s.k ? "hk" : j === s.j ? "hj" : "") : "";
      html += `<th class="${cls}">${j}</th>`;
    }
    html += "</tr>";
    for (let i = 0; i < n; i++) {
      const rc = isStep ? (i === s.k ? "hk" : i === s.i ? "hi" : "") : "";
      html += `<tr><th class="${rc}">${i}</th>`;
      for (let j = 0; j < n; j++) {
        const v = s.mat[i][j];
        const c = [];
        if (v === INF) c.push("inf");
        if (isStep) {
          if (i === s.k || j === s.k) c.push("band");
          if ((i === s.i && j === s.k) || (i === s.k && j === s.j))
            c.push("src");
          if (i === s.i && j === s.j) c.push(s.updated ? "upd" : "target");
        }
        html += `<td class="${c.join(" ")}">${fmt(v)}</td>`;
      }
      html += "</tr>";
    }
    $("matrix").innerHTML = html;
  }

  /* ---------- Lời giải thích ---------- */
  function explanation(s) {
    if (s.type === "init") {
      return "Khởi tạo: D[i][i] = 0, D[i][j] bằng trọng số cạnh i → j nếu có cạnh, ngược lại là <code>∞</code>. Bấm <b>Chạy</b> hoặc <b>▶</b> để bắt đầu.";
    }
    if (s.type === "done") {
      const neg = graph.n && s.mat.some((r, i) => r[i] < 0);
      return neg
        ? "Xong. Có D[i][i] &lt; 0 nên đồ thị chứa chu trình âm."
        : "Xong. Mọi giá trị trong D là độ dài đường đi ngắn nhất giữa từng cặp đỉnh (<code>∞</code> nghĩa là không có đường đi).";
    }
    const { k, i, j, a, b, old, cand, updated } = s;
    const head = `Thử đi từ <b>${i}</b> đến <b>${j}</b> qua <b>${k}</b>: <code>D[${i}][${k}] = ${fmt(a)}</code>, <code>D[${k}][${j}] = ${fmt(b)}</code>.`;
    if (a === INF || b === INF)
      return `${head} Chưa có đường ${a === INF ? `${i} → ${k}` : `${k} → ${j}`}, nên bỏ qua.`;
    if (updated)
      return `${head} Tổng ${a} + ${b} = <b>${cand}</b> nhỏ hơn D[${i}][${j}] = ${fmt(old)}. <span class="good">Cập nhật D[${i}][${j}] = ${cand}.</span>`;
    return `${head} Tổng ${a} + ${b} = ${cand} không nhỏ hơn D[${i}][${j}] = ${fmt(old)}. Giữ nguyên.`;
  }

  function renderCode(s) {
    document.querySelectorAll("#code span").forEach((sp) => {
      const ln = +sp.dataset.line;
      sp.className = "";
      if (s.type === "step") {
        if (ln <= 3) sp.classList.add("soft");
        if (ln === 4) sp.classList.add(s.updated ? "soft" : "hot");
        if (ln === 4 && s.updated) sp.classList.add("hot");
        if (ln === 5 && s.updated) sp.classList.add("done");
      }
    });
  }

  /* ---------- Hiển thị một bước ---------- */
  let flashTimer = null;
  function render() {
    const s = steps[cur];
    const isStep = s.type === "step";

    nodeEls.forEach((g, idx) => {
      g.classList.toggle("k", isStep && idx === s.k);
      g.classList.toggle("i", isStep && idx === s.i);
      g.classList.toggle("j", isStep && idx === s.j);
    });
    edgeEls.forEach((e) => e.g.classList.remove("flash"));
    if (isStep && s.updated) {
      edgeEls
        .filter((e) => e.u === s.i && e.v === s.j)
        .forEach((e) => e.g.classList.add("flash"));
    }
    drawVirtual(s);
    renderMatrix(s);
    renderCode(s);

    $("explain").innerHTML = explanation(s);
    $("v-k").textContent = isStep ? s.k : "–";
    $("v-i").textContent = isStep ? s.i : "–";
    $("v-j").textContent = isStep ? s.j : "–";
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
    const delay = 1150 - $("speed").value * 100;
    timer = setInterval(() => {
      if (cur >= steps.length - 1) return stop();
      go(cur + 1);
    }, delay);
  }
  const toggle = () => (timer ? stop() : play());

  function load(idx) {
    stop();
    graph = GRAPHS[idx];
    pos = layout(graph.n);
    steps = buildSteps(graph);
    $("scrub").max = steps.length - 1;
    drawGraph();
    go(0);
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
