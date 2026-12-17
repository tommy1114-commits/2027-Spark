(() => {
  const app = window.SPARK_APP,
    M = window.SparkBoards,
    { card, edge, types, palette, now, id } = M;
  if (app.isPreview) return;
  const dlg = document.createElement("dialog");
  dlg.id = "sc";
  dlg.tabIndex = -1;
  document.body.append(dlg);
  const $ = (s) => dlg.querySelector(s),
    clone = structuredClone;
  function el(p, tag, text = "", cls = "") {
    const o = document.createElement(tag);
    o.className = cls;
    o.textContent = text;
    p.append(o);
    return o;
  }
  function btn(p, t, f) {
    const o = el(p, "button", t);
    o.onclick = f;
    return o;
  }
  let b,
    key,
    owner,
    kind,
    list,
    view,
    world,
    panel,
    status,
    svg,
    mode,
    selected,
    undo,
    redo,
    clip,
    base,
    dirty,
    timer,
    active,
    session = 0;
  const all = () => [...b.groups, ...b.nodes],
    find = (i) => all().find((n) => n.id === i),
    group = (n) => n.type === 9;
  const prefix =
    "spark.canvas.1." + location.pathname.replace(/index\.html$/, "") + ".";
  const local = () => JSON.parse(localStorage.getItem(key) || "null");
  function storeCopy() {
    const plans = app
      .getContent()
      .plans.filter((p) => kind !== "plans" || p.sparkId !== owner.sparkId);
    show("複製到想做的事");
    el(panel, "p", "只列出本機還沒有畫布的事項。副本會解除原本的行動連結。");
    for (const p of plans) {
      const target = prefix + "plans." + p.sparkId;
      if (localStorage.getItem(target)) continue;
      btn(panel, p.title, () => {
        if (localStorage.getItem(target)) return;
        const data = clone(b);
        Object.assign(data, {
          canvasId: id(),
          title: p.title,
          ownerType: "plans",
          ownerId: p.sparkId,
          sourceActivityId: p.sourceActivityId || null,
          revision: 0,
          createdAt: now(),
          updatedAt: now(),
        });
        for (const n of data.nodes) {
          for (const r of n.content.rows) delete r.link;
          if (n.type === 8) n.linkedEntityId = p.sparkId;
        }
        try {
          localStorage.setItem(
            target,
            JSON.stringify({ b: data, base: 0, dirty: true, token: id() }),
          );
          say("已複製到 " + p.title);
          panel.hidden = true;
        } catch {
          say("複製失敗，請檢查空間");
        }
      });
    }
  }
  function say(t) {
    status.textContent = t;
  }
  function save() {
    b.revision = base;
    dirty = true;
    b.updatedAt = now();
    try {
      const old = local();
      if (old && old.token !== active) {
        localStorage.setItem(key + ":conflict:" + id(), JSON.stringify(b));
        say("分頁衝突，請匯出");
        return;
      }
      const token = id();
      localStorage.setItem(key, JSON.stringify({ b, base, dirty, token }));
      active = token;
      say(navigator.onLine ? "已存本機" : "離線 · 已存本機");
      clearTimeout(timer);
      timer = setTimeout(() => sync(), 1500);
    } catch {
      say("儲存失敗，請匯出");
    }
  }
  function change(fn) {
    const focus = find(selected[0]);
    undo.push(JSON.stringify(b));
    if (undo.length > 50) undo.shift();
    redo = [];
    fn();
    if (focus) focus.updatedAt = now();
    save();
    render();
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(b));
    b = JSON.parse(from.pop());
    selected = [];
    save();
    render();
  }
  function open(data) {
    b = data;
    selected = [];
    undo = [];
    redo = [];
    mode = "選取";
    list = matchMedia("(max-width:700px)").matches;
    dlg.replaceChildren();
    const h = el(dlg, "header");
    el(h, "em", "S");
    btn(h, "← 返回", () => dlg.close());
    el(h, "strong", b.title);
    status = el(h, "small");
    const switcher = btn(h, "切換檢視", () => {
      list = !list;
      selected = [];
      render();
    });
    switcher.title = "分組清單 ／ 自由畫布";
    btn(h, "更多", menu);
    view = el(dlg, "div", "", "sc-view");
    panel = el(dlg, "aside");
    const tools = el(dlg, "nav");
    for (const t of ["選取", "平移", "連線"])
      btn(tools, t, () => {
        mode = t;
        selected = [];
        render();
      });
    btn(tools, "＋ 便條", () => add(0));
    btn(tools, "＋ 清單", () => add(1));
    btn(tools, "＋ 更多", () => {
      show("新增");
      types.forEach((t, i) => btn(panel, t, () => add(i)));
    });
    btn(tools, "↶", () => history(undo, redo));
    btn(tools, "↷", () => history(redo, undo));
    btn(tools, "−", () => zoom(0.8));
    btn(tools, "＋", () => zoom(1.25));
    btn(tools, "全覽", fit);
    render();
    say(navigator.onLine ? "本機草稿" : "離線");
  }
  function show(title) {
    panel.hidden = false;
    panel.replaceChildren();
    btn(panel, "關閉", () => (panel.hidden = true));
    el(panel, "h3", title);
  }
  async function png() {
    if (!all().length) return;
    const [x, y, w, h] = bounds(),
      scale = Math.min(
        2,
        6000 / (w + 60),
        6000 / (h + 60),
        Math.sqrt(16000000 / ((w + 60) * (h + 60))),
      );
    const canvas = document.createElement("canvas");
    canvas.width = (w + 60) * scale;
    canvas.height = (h + 60) * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.translate(30 - x, 30 - y);
    ctx.fillStyle = "#fff7e9";
    ctx.fillRect(x - 30, y - 30, w + 60, h + 60);
    let missing = false;
    for (const n of all()) {
      if (find(n.groupId)?.fold) continue;
      const o = world.querySelector('[data-node="' + n.id + '"]');
      if (!o) continue;
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.roundRect(0, 0, n.width, n.fold ? 54 : n.height, 7);
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "#1a2138";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(n.title, 15, 32, n.width - 30);
      const inner = o.querySelector(".sc-body");
      if (inner) {
        let top = 60;
        const im = inner.querySelector("img");
        if (im) {
          try {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.referrerPolicy = "no-referrer";
            img.src = im.src;
            await img.decode();
            const height = Math.min(
              300,
              (img.height * (n.width - 30)) / img.width,
            );
            ctx.drawImage(img, 15, 48, n.width - 30, height);
            top += height;
          } catch {
            missing = true;
          }
        }
        ctx.font = "16px sans-serif";
        const temp = inner.cloneNode(true);
        temp
          .querySelectorAll("input")
          .forEach((input) => input.replaceWith(input.checked ? "✓ " : "○ "));
        temp
          .querySelectorAll("label,div,p,small")
          .forEach((p) => p.append("\n"));
        for (const line of temp.textContent.split("\n")) {
          let part = "";
          for (const char of line) {
            if (ctx.measureText(part + char).width > n.width - 32) {
              ctx.fillText(part, 15, top);
              top += 23;
              part = "";
            }
            part += char;
          }
          ctx.fillText(part, 15, top);
          top += 23;
        }
      }
      ctx.restore();
    }
    for (const path of svg.querySelectorAll("path")) {
      ctx.save();
      const m = path.transform.baseVal.consolidate()?.matrix;
      if (m) ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      const shape = new Path2D(path.getAttribute("d"));
      if (path.hasAttribute("stroke")) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = path.getAttribute("stroke");
        ctx.stroke(shape);
      } else {
        ctx.fillStyle = path.getAttribute("fill");
        ctx.fill(shape);
      }
      ctx.restore();
    }
    if (missing)
      alert("部分來源不允許匯出圖片，PNG 會略過這些圖片。可改用列印或 JSON。");
    const a = document.createElement("a");
    a.href = canvas.toDataURL();
    a.download = b.title + ".png";
    a.click();
  }
  function arrange(style) {
    const a = all().filter(
      (n) => selected.includes(n.id) && !selected.includes(n.groupId),
    );
    if (a.length < 2) return alert("請先 Shift 點選或框選多張卡片");
    change(() => {
      let x = a[0].x,
        y = a[0].y;
      for (const n of a) {
        const dx = style === "上對齊" ? 0 : x - n.x,
          dy = style === "左對齊" ? 0 : y - n.y;
        for (const c of [n, ...b.nodes.filter((c) => c.groupId === n.id)]) {
          c.x += dx;
          c.y += dy;
        }
        if (style === "水平排列") x += n.width + 32;
        if (style === "垂直排列") y += n.height + 32;
      }
    });
  }
  function menu() {
    show("Spark Canvas");
    el(
      panel,
      "small",
      "拖曳空白處平移。Shift 點選或框選多張。拖曳卡片邊緣的藍點連線。",
    );
    if (!list) btn(panel, "匯出 PNG 概覽", png);
    if (selected.length > 1)
      for (const style of ["左對齊", "上對齊", "水平排列", "垂直排列"])
        btn(panel, style, () => arrange(style));
    btn(panel, "匯出 JSON", () => download(b));
    btn(panel, "複製到其他事項", storeCopy);
    btn(panel, "複製為 JSON 副本", () => {
      const copy = clone(b);
      copy.canvasId = id();
      copy.title += " 副本";
      copy.revision = 0;
      download(copy);
    });
    btn(panel, "原點", () => {
      Object.assign(b.viewport, { x: 32, y: 32, k: 1 });
      position();
      save();
    });
    btn(panel, "點陣", () =>
      change(() => (b.settings.grid = !b.settings.grid)),
    );
    importButton(panel);
    btn(panel, "雲端同步", () => (auth ? sync(true) : connect(panel)));
    btn(panel, "搜尋", () => {
      const q = prompt("搜尋章節、標題或內文");
      if (q)
        for (const n of all().filter((n) =>
          (n.title + JSON.stringify(n.content)).includes(q),
        ))
          btn(panel, n.title, () => {
            list = false;
            selected = [n.id];
            if (find(n.groupId)) find(n.groupId).fold = false;
            b.viewport = { x: 32 - n.x, y: 32 - n.y, k: 1 };
            render();
          });
    });
    btn(panel, "列印清單", () => {
      const old = list,
        folds = b.groups.map((g) => g.fold);
      b.groups.forEach((g) => (g.fold = false));
      list = true;
      render();
      window.print();
      b.groups.forEach((g, i) => (g.fold = folds[i]));
      list = old;
      render();
    });
    if (localStorage.getItem(key + ":trash"))
      btn(panel, "復原上次備份", () => {
        if (confirm("還原回收區版本？"))
          change(() => (b = JSON.parse(localStorage.getItem(key + ":trash"))));
      });
    btn(panel, "刪除畫布", () => {
      if (confirm("刪除這份畫布？可從入口復原。")) {
        localStorage.setItem(key + ":trash", JSON.stringify(b));
        b.deleted = true;
        save();
        if (auth) sync(true);
        dlg.close();
      }
    });
  }
  function download(data) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    a.download = data.title + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function add(t) {
    const { x, y, k } = b.viewport,
      n = card(
        t,
        types[t],
        (view.clientWidth * 0.38 - x) / k,
        (view.clientHeight * 0.32 - y) / k,
      );
    while (all().some((c) => c.x === n.x && c.y === n.y)) {
      n.x += 32;
      n.y += 32;
    }
    if (group(n))
      Object.assign(n, { width: 420, height: 440, color: palette[4] });
    if (t === 8) n.linkedEntityId = owner.sparkId;
    change(() => {
      (group(n) ? b.groups : b.nodes).push(n);
      b.mobileOrder.push(n.id);
      selected = [n.id];
    });
  }
  function remove() {
    change(() => {
      const ids = new Set(selected);
      b.nodes = b.nodes.filter((n) => !ids.has(n.id));
      b.groups = b.groups.filter((n) => !ids.has(n.id));
      b.nodes.forEach((n) => {
        if (ids.has(n.groupId)) n.groupId = null;
      });
      b.edges = b.edges.filter(
        (e) => !ids.has(e.sourceNodeId) && !ids.has(e.targetNodeId),
      );
      b.mobileOrder = b.mobileOrder.filter((i) => !ids.has(i));
      selected = [];
    });
  }
  function moving() {
    return all().filter(
      (n) => selected.includes(n.id) || selected.includes(n.groupId),
    );
  }
  function copy() {
    clip = clone({ nodes: moving(), edges: b.edges });
  }
  function paste() {
    if (!clip) return;
    const ids = new Map(clip.nodes.map((n) => [n.id, id()]));
    change(() => {
      selected = [...ids.values()];
      for (const n of clone(clip.nodes)) {
        n.id = ids.get(n.id);
        n.groupId = ids.get(n.groupId) || null;
        n.x += 40;
        n.y += 40;
        (group(n) ? b.groups : b.nodes).push(n);
        b.mobileOrder.push(n.id);
      }
      for (const e of clip.edges)
        if (ids.has(e.sourceNodeId) && ids.has(e.targetNodeId))
          b.edges.push({
            ...e,
            id: id(),
            sourceNodeId: ids.get(e.sourceNodeId),
            targetNodeId: ids.get(e.targetNodeId),
          });
    });
  }
  function point(n, i) {
    const h = n.fold ? 54 : n.height;
    return [n.x + [0.5, 1, 0.5, 0][i] * n.width, n.y + [0, 0.5, 1, 0.5][i] * h];
  }
  function lines() {
    svg.replaceChildren();
    function shape(tag, attrs) {
      const s = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
      svg.append(s);
      return s;
    }
    for (const e of b.edges) {
      const a = find(e.sourceNodeId),
        c = find(e.targetNodeId);
      if (!a || !c || find(a.groupId)?.fold || find(c.groupId)?.fold) continue;
      const [x, y] = point(a, e.sourceAnchor),
        [u, v] = point(c, e.targetAnchor),
        m = (x + u) / 2,
        r = (y + v) / 2;
      const bend =
        e.sourceAnchor % 2
          ? [
              [m, y],
              [m, v],
            ]
          : [
              [x, r],
              [u, r],
            ];
      const d =
        "M" +
        [x, y] +
        (e.lineType === "直線"
          ? " L"
          : (e.lineType === "曲線" ? " C" : " L") + bend.join(" ") + " ") +
        [u, v];
      const p = shape("path", {
        d,
        stroke: e.color,
        "stroke-width": 3,
        fill: "none",
        "stroke-dasharray": e.dash ? "7 5" : "none",
      });
      p.style.pointerEvents = "stroke";
      p.onclick = () => editEdge(e);
      function arrow(x, y, [a, b]) {
        shape("path", {
          d: "M0 0 L-14 -6 V6 Z",
          fill: e.color,
          transform:
            "translate(" +
            x +
            " " +
            y +
            ") rotate(" +
            (Math.atan2(y - b, x - a) * 180) / Math.PI +
            ")",
        });
      }
      if (e.arrowType !== "無")
        arrow(u, v, e.lineType === "直線" ? [x, y] : bend[1]);
      if (e.arrowType === "雙向")
        arrow(x, y, e.lineType === "直線" ? [u, v] : bend[0]);
      shape("text", { x: m, y: r - 6, fill: e.color }).textContent = e.label;
    }
  }
  function position() {
    if (list) return;
    const { x, y, k } = b.viewport;
    view.querySelector("canvas")?.refresh?.();
    world.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + k + ")";
    view.style.backgroundPosition = x + "px " + y + "px";
    dlg.querySelector("nav button:last-child").textContent =
      "全覽 " + Math.round(k * 100) + "%";
  }
  function zoom(f, x = view.clientWidth / 2, y = view.clientHeight / 2) {
    const v = b.viewport,
      k = Math.max(0.045, Math.min(4, v.k * f));
    v.x = x - ((x - v.x) * k) / v.k;
    v.y = y - ((y - v.y) * k) / v.k;
    v.k = k;
    position();
  }
  function bounds() {
    const a = all(),
      x = Math.min(...a.map((n) => n.x)),
      y = Math.min(...a.map((n) => n.y));
    return [
      x,
      y,
      Math.max(...a.map((n) => n.x + n.width)) - x,
      Math.max(...a.map((n) => n.y + n.height)) - y,
    ];
  }
  function fit() {
    if (!all().length) return;
    selected = [];
    panel.hidden = true;
    const [x, y, w, h] = bounds(),
      k = Math.min(
        1,
        (view.clientWidth - 50) / w,
        (view.clientHeight - 110) / h,
      );
    b.viewport = { x: 24 - x * k, y: 24 - y * k, k };
    position();
    save();
  }
  function layout(o, n) {
    Object.assign(o.style, {
      left: n.x + "px",
      top: n.y + "px",
      width: n.width + "px",
      height: (n.fold ? 54 : n.height) + "px",
      backgroundColor: n.color,
    });
  }
  function render() {
    if (dlg.open) dlg.focus({ preventScroll: true });
    view.replaceChildren();
    panel.hidden = true;
    dlg.classList.toggle("as-list", list);
    view.className =
      "sc-view" + (list ? " reading" : b.settings.grid ? " dotted" : "");
    for (const t of dlg.querySelectorAll("nav button"))
      t.classList.toggle("chosen", mode === t.textContent);
    world = el(view, "div", "", "sc-world");
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    if (!list) {
      world.append(svg);
      lines();
    }
    function draw(n) {
      const o = el(world, "article", "", group(n) ? "chapter" : "");
      o.dataset.node = n.id;
      layout(o, n);
      const h = btn(
        o,
        (group(n) ? (n.fold ? "＋ " : "− ") : "") + n.title,
        () => {
          if (list && group(n)) change(() => (n.fold = !n.fold));
          else if (list) {
            selected = [n.id];
            inspect(n);
          }
        },
      );
      h.className = "handle";
      h.onkeydown = (e) => {
        if (e.key === "Enter" && !list) {
          selected = [n.id];
          inspect(n);
          panel.querySelector("input")?.focus();
        }
      };
      if (!group(n)) body(el(o, "div", "", "sc-body"), n);
      if (n === b.nodes[0] && n.width >= 600) o.classList.add("cover");
      if (!n.content.note && n.type === 0 && n.height < 100)
        o.classList.add("step");
      if (list)
        btn(o, "編輯", () => {
          selected = [n.id];
          inspect(n);
        });
      else {
        o.classList.toggle("picked", selected.includes(n.id));
        el(o, "i", "", "size");
        for (let i = 0; i < 4; i++)
          el(o, "i", "", "port p" + i).dataset.anchor = i;
      }
    }
    if (list) {
      const order = b.mobileOrder.map(find).filter(Boolean);
      order
        .filter((n) => !n.groupId)
        .forEach((n) => {
          draw(n);
          if (group(n) && !n.fold)
            order.filter((c) => c.groupId === n.id).forEach(draw);
        });
    } else {
      all()
        .filter((n) => !find(n.groupId)?.fold)
        .forEach(draw);
      position();
      if (all().length) {
        const [x, y, w, h] = bounds(),
          map = el(view, "canvas");
        map.width = 148;
        map.height = 86;
        const ctx = map.getContext("2d"),
          s = Math.min(144 / w, 82 / h);
        for (const n of all()) {
          ctx.fillStyle = group(n) ? n.color : "#2542d7";
          ctx.fillRect(
            2 + (n.x - x) * s,
            2 + (n.y - y) * s,
            n.width * s,
            n.height * s,
          );
        }
        const snapshot = ctx.getImageData(0, 0, map.width, map.height);
        function locate() {
          ctx.putImageData(snapshot, 0, 0);
          const v = b.viewport;
          ctx.strokeStyle = "#e8584f";
          ctx.lineWidth = 2;
          ctx.strokeRect(
            2 + (-v.x / v.k - x) * s,
            2 + (-v.y / v.k - y) * s,
            (view.clientWidth / v.k) * s,
            (view.clientHeight / v.k) * s,
          );
        }
        locate();
        map.refresh = locate;
        map.onclick = fit;
      }
    }
    if (!all().length) btn(world, "＋ 寫下第一個想法", () => add(0));
    if (selected.length === 1 && find(selected[0])) inspect(find(selected[0]));
  }
  const touches = new Map();
  // Convert client deltas to world coordinates once per interaction.
  function bind() {
    let drag, pinch, hold;
    const localPoint = (e) => [
      e.clientX - view.getBoundingClientRect().left,
      e.clientY - view.getBoundingClientRect().top,
    ];
    const distance = () =>
      Math.hypot(
        ...[0, 1].map(
          (i) => [...touches.values()][0][i] - [...touches.values()][1][i],
        ),
      );
    let wheelTimer;
    view.onwheel = (e) => {
      if (list) return;
      clearTimeout(wheelTimer);
      const target = b;
      wheelTimer = setTimeout(() => {
        if (target === b) save();
      }, 320);
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.001), ...localPoint(e));
    };
    view.onpointerdown = (e) => {
      if (
        list ||
        e.target.closest("a,input,canvas,path") ||
        e.target.matches("button:not(.handle)")
      )
        return;
      clearTimeout(hold);
      touches.set(e.pointerId, localPoint(e));
      view.setPointerCapture(e.pointerId);
      if (touches.size === 2) {
        if (drag?.before && drag.type !== "pan") {
          b = JSON.parse(drag.before);
          render();
        }
        pinch = distance();
        drag = null;
        return;
      }
      const o = e.target.closest("article"),
        n = find(o?.dataset.node),
        [x, y] = localPoint(e),
        anchor = e.target.dataset.anchor;
      let type =
        mode === "平移" || space
          ? "pan"
          : n
            ? anchor != null || mode === "連線"
              ? "edge"
              : e.target.matches(".size")
                ? "size"
                : "move"
            : e.shiftKey
              ? "box"
              : "pan";
      if (n && type !== "pan") {
        if (e.shiftKey)
          selected = selected.includes(n.id)
            ? selected.filter((i) => i !== n.id)
            : [...selected, n.id];
        else if (!selected.includes(n.id)) selected = [n.id];
      } else selected = [];
      drag = {
        x,
        y,
        n,
        o,
        type,
        anchor: +anchor || 0,
        v: { ...b.viewport },
        before: JSON.stringify(b),
        items: moving().map((c) => [
          c,
          c.x,
          c.y,
          world.querySelector('[data-node="' + c.id + '"]'),
        ]),
      };
      if (n && e.pointerType === "touch")
        hold = setTimeout(() => {
          if (drag) {
            selected = [n.id];
            drag = null;
            inspect(n);
          }
        }, 560);
      if (type === "box") drag.box = el(view, "div", "", "lasso");
    };
    view.onpointermove = (e) => {
      if (!touches.has(e.pointerId)) return;
      const [x, y] = localPoint(e);
      touches.set(e.pointerId, [x, y]);
      if (touches.size === 2) {
        const d = distance();
        if (pinch)
          zoom(
            d / pinch,
            ...[0, 1].map(
              (i) => [...touches.values()].reduce((a, p) => a + p[i], 0) / 2,
            ),
          );
        pinch = d;
        return;
      }
      if (!drag) return;
      const { type, n, o, v, items, box } = drag,
        dx = x - drag.x,
        dy = y - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) clearTimeout(hold);
      if (type === "pan") {
        Object.assign(b.viewport, { x: v.x + dx, y: v.y + dy });
        position();
        return;
      }
      if (type === "box") {
        Object.assign(box.style, {
          left: Math.min(x, drag.x) + "px",
          top: Math.min(y, drag.y) + "px",
          width: Math.abs(dx) + "px",
          height: Math.abs(dy) + "px",
        });
        return;
      }
      if (type === "edge") {
        lines();
        const p = document.createElementNS(svg.namespaceURI, "line"),
          a = point(n, drag.anchor);
        for (const [k, val] of Object.entries({
          x1: a[0],
          y1: a[1],
          x2: (x - v.x) / v.k,
          y2: (y - v.y) / v.k,
          stroke: "#2542d7",
          "stroke-width": 3,
        }))
          p.setAttribute(k, val);
        svg.append(p);
        return;
      }
      if (type === "size") {
        n.width = Math.max(150, (x - v.x) / v.k - n.x);
        n.height = Math.max(80, (y - v.y) / v.k - n.y);
        layout(o, n);
      } else
        for (const [c, a, r, node] of items) {
          c.x = a + dx / v.k;
          c.y = r + dy / v.k;
          if (node) layout(node, c);
        }
      lines();
    };
    view.onpointerup = view.onpointercancel = (e) => {
      clearTimeout(hold);
      if (!touches.delete(e.pointerId)) return;
      const d = drag;
      drag = null;
      if (!d) {
        save();
        return;
      }
      if (d.type === "edge") {
        const target = document.elementFromPoint(e.clientX, e.clientY),
          n = find(target?.closest("article")?.dataset.node);
        if (n && n !== d.n)
          b.edges.push(
            edge(d.n, n, d.anchor, Number(target.dataset.anchor ?? 3)),
          );
      }
      if (d.type === "box") {
        const r = d.box.getBoundingClientRect();
        selected = [...world.querySelectorAll("article")]
          .filter((o) => {
            const a = o.getBoundingClientRect();
            return (
              a.left < r.right &&
              a.right > r.left &&
              a.top < r.bottom &&
              a.bottom > r.top
            );
          })
          .map((o) => o.dataset.node);
      }
      if (
        d.type === "move" &&
        d.n &&
        !group(d.n) &&
        d.before !== JSON.stringify(b)
      ) {
        for (const [c] of d.items)
          if (!group(c) && !selected.includes(c.groupId)) {
            const parent = b.groups.find(
              (g) =>
                !g.fold &&
                c.x + c.width / 2 > g.x &&
                c.x + c.width / 2 < g.x + g.width &&
                c.y + 24 > g.y &&
                c.y + 24 < g.y + g.height,
            );
            c.groupId = parent?.id || null;
          }
      }
      if (d.before !== JSON.stringify(b)) {
        if (d.type !== "pan") {
          undo.push(d.before);
          if (undo.length > 50) undo.shift();
          redo = [];
        }
        save();
      }
      render();
    };
  }
  let space = false;
  dlg.onkeyup = (e) => {
    if (e.code === "Space") space = false;
  };
  dlg.onkeydown = (e) => {
    if (!view?.isConnected || e.target.matches("input,textarea,select")) return;
    if (e.code === "Space") {
      space = true;
      e.preventDefault();
    }
    if (e.key === "Escape" && (!panel.hidden || selected.length)) {
      e.preventDefault();
      selected = [];
      render();
    }
    if (e.key === "Delete") remove();
    if (e.ctrlKey || e.metaKey) {
      const fn = {
        c: copy,
        v: paste,
        d: () => {
          copy();
          paste();
        },
        z: () => (e.shiftKey ? history(redo, undo) : history(undo, redo)),
      }[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    }
  };
  function field(obj, k, title, opts) {
    const label = el(panel, "label", title),
      o = el(
        label,
        Array.isArray(opts) ? "select" : opts === "long" ? "textarea" : "input",
      );
    if (Array.isArray(opts))
      for (const a of opts)
        o.add(Array.isArray(a) ? new Option(a[1], a[0]) : new Option(a, a));
    else if (opts && opts !== "long") o.type = opts;
    o.value = obj[k] ?? "";
    o.checked = !!obj[k];
    if (o.type === "text" || o.type === "textarea" || o.type === "number") {
      let fresh = true;
      o.oninput = () => {
        if (fresh) {
          undo.push(JSON.stringify(b));
          if (undo.length > 50) undo.shift();
          redo = [];
          fresh = false;
        }
        obj[k] = opts === "number" ? Number(o.value) : o.value;
        const n = find(selected[0]);
        if (n) {
          n.updatedAt = now();
          const item = world.querySelector('[data-node="' + n.id + '"]');
          if (item) {
            if (k === "title")
              item.querySelector(".handle").textContent = n.title;
            const inner = item.querySelector(".sc-body");
            if (inner) {
              inner.replaceChildren();
              body(inner, n);
            }
          }
        }
        if (b.edges.includes(obj)) lines();
        save();
      };
      o.onblur = () => (fresh = true);
      return;
    }
    o.onchange = () => {
      const scroll = panel.scrollTop;
      change(() => {
        obj[k] =
          opts === "checkbox"
            ? o.checked
            : opts === "number"
              ? Number(o.value)
              : o.value;
        if (obj.groupId === "") obj.groupId = null;
      });
      if (b.edges.includes(obj)) editEdge(obj);
      panel.scrollTop = scroll;
    };
  }
  function editEdge(e) {
    show("流程連線");
    field(e, "lineType", "線條", ["直線", "曲線", "折線"]);
    field(e, "arrowType", "箭頭", ["單向", "雙向", "無"]);
    field(e, "dash", "虛線", "checkbox");
    field(e, "color", "色彩", "color");
    field(e, "label", "標籤");
    btn(panel, "刪除連線", () =>
      change(() => b.edges.splice(b.edges.indexOf(e), 1)),
    );
  }
  function inspect(n) {
    show(types[n.type]);
    field(n, "title", "標題");
    field(n, "color", "紙色", "color");
    if (group(n)) {
      const order = b.mobileOrder,
        idx = order.indexOf(n.id);
      const other = order
        .slice(0, idx)
        .reverse()
        .find((i) => group(find(i)));
      if (other)
        btn(panel, "手機順序往前", () =>
          change(() => {
            const j = order.indexOf(other);
            order[j] = n.id;
            order[idx] = other;
          }),
        );
    }
    if (group(n))
      btn(panel, n.fold ? "展開" : "收合", () =>
        change(() => (n.fold = !n.fold)),
      );
    else
      field(n, "groupId", "章節", [
        ["", "未分組"],
        ...b.groups.map((g) => [g.id, g.title]),
      ]);
    properties(n);
    btn(panel, "複製卡片", () => {
      copy();
      paste();
    });
    btn(panel, group(n) ? "解除群組" : "刪除卡片", remove);
    for (const e of b.edges)
      if ([e.sourceNodeId, e.targetNodeId].includes(n.id))
        btn(panel, "連線 · " + (e.label || find(e.targetNodeId)?.title), () =>
          editEdge(e),
        );
  }
  const specs = {
    1: ["備註", "日期", "優先順序", "裝備狀態"],
    4: ["日期", "時間", "地點", "備註", "網址"],
    5: ["預估", "實際", "分類", "備註"],
  };
  // Linked checkboxes read the current plan, never a snapshot of its completion state.
  const action = (r) =>
    app
      .getContent()
      .plans.find((p) => p.sparkId === b.ownerId)
      ?.keyActions.find((k) => k.sparkId === r.link);
  function safe(s) {
    try {
      const u = new URL(s);
      if (/^https?:$/.test(u.protocol) && !u.username && !u.password)
        return u.href;
    } catch {}
  }
  function link(o, url, text) {
    if (!safe(url)) return;
    const a = el(o, "a", text);
    a.href = safe(url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  async function photo(file, node) {
    if (
      !file ||
      !/^image\/(jpeg|png|gif|webp)$/.test(file.type) ||
      file.size > 10000000
    )
      return alert("請選用 10 MB 內的 JPG、PNG、GIF 或 WebP");
    const token = id(),
      target = b;
    try {
      const cache = await caches.open("spark-photos");
      await cache.put("./photo-" + token, new Response(file));
      if (b !== target) return;
      if (!node) {
        add(2);
        node = find(selected[0]);
      }
      change(() => (node.content.photo = token));
    } catch {
      alert("本機圖片儲存失敗");
    }
  }
  dlg.ondragover = (e) => e.preventDefault();
  dlg.ondrop = (e) => {
    e.preventDefault();
    if (view?.isConnected && e.dataTransfer.files.length)
      photo(e.dataTransfer.files[0]);
  };
  dlg.onpaste = (e) => {
    if (view?.isConnected && e.clipboardData.files.length) {
      e.preventDefault();
      photo(e.clipboardData.files[0]);
    }
  };
  function properties(n) {
    const c = n.content,
      t = n.type;
    if (t === 8 && kind === "goals12w")
      field(c, "reference", "顯示資料", [
        "全部",
        "願景",
        "量化目標",
        "每週行動",
        "階段進度",
        "週回顧",
      ]);
    if (t === 0) {
      field(c, "size", "字級", "number");
      field(c, "align", "對齊", ["left", "center", "right"]);
      field(c, "bold", "粗體", "checkbox");
    }
    if ([2, 3, 7].includes(t)) {
      field(c, "image", "圖片網址");
      el(panel, "small", "本機照片只留在這個瀏覽器，JSON 和雲端僅保存識別碼。");
      const input = el(panel, "input");
      input.setAttribute("aria-label", "選取本機圖片");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = () => photo(input.files[0], n);
      if (c.photo)
        btn(panel, "移除本機圖片", () => change(() => delete c.photo));
      field(c, "url", "來源網址");
    }
    if (t === 3) field(c, "site", "網站名稱");
    if (t === 7) {
      for (const k of [
        "日期",
        "一句話故事",
        "最喜歡的瞬間",
        "意料之外的發現",
        "下次想嘗試",
      ])
        field(c, k, k, k === "日期" ? "date" : "long");
      btn(panel, "記下心情", () =>
        window.SPARK_MOOD.open(c.日期, false, b.sourceActivityId || b.ownerId),
      );
    }
    if ([0, 2, 3, 7].includes(t)) {
      field(c, "note", "內文", "long");
      const notes = app.getContent().notes || [];
      if (notes.length) {
        const s = el(panel, "select");
        s.add(new Option("收藏最近札記", ""));
        notes.forEach((r, i) => s.add(new Option(r.title, i)));
        s.onchange = () => {
          if (s.value !== "") {
            const { title, date, url } = notes[s.value];
            change(() => (c.journal = { title, date, url }));
          }
        };
      }
    }
    if (t === 5) {
      field(c, "currency", "幣別");
      field(c, "people", "人數", "number");
    }
    if (t === 6) {
      btn(panel, "＋ 比較欄位", () => {
        const k = prompt("欄位名稱");
        if (
          k &&
          /^[\p{L}\p{N} ]{1,32}$/u.test(k) &&
          !["name", "link", "done", "constructor"].includes(k) &&
          !c.fields.includes(k)
        )
          change(() => c.fields.push(k));
      });
      c.fields.forEach((k, i) => {
        btn(panel, k + " ×", () => change(() => c.fields.splice(i, 1)));
        if (i)
          btn(panel, "←", () =>
            change(() => c.fields.splice(i - 1, 0, ...c.fields.splice(i, 1))),
          );
      });
    }
    if (specs[t] || t === 6) {
      btn(panel, "＋ 新增項目", () => change(() => c.rows.push({ name: "" })));
      let from;
      c.rows.forEach((r, i) => {
        const bar = el(panel, "div", "⋮⋮  " + (i + 1));
        bar.draggable = true;
        bar.ondragstart = () => (from = i);
        bar.ondrop = (e) => {
          if (from != null) {
            e.preventDefault();
            change(() => c.rows.splice(i, 0, ...c.rows.splice(from, 1)));
          }
        };
        if (i)
          btn(bar, "↑", () =>
            change(() => c.rows.splice(i - 1, 0, ...c.rows.splice(i, 1))),
          );
        btn(bar, "移除", () => change(() => c.rows.splice(i, 1)));
        if (t === 1 && kind === "plans")
          field(r, "link", "首頁關鍵行動", [
            ["", "僅畫布"],
            ...owner.keyActions.map((a) => [a.sparkId, a.text]),
          ]);
        if (!r.link) field(r, "name", "名稱");
        for (const k of specs[t] || c.fields)
          field(
            r,
            k,
            k,
            k === "日期"
              ? "date"
              : k === "時間"
                ? "time"
                : ["預估", "實際"].includes(k)
                  ? "number"
                  : k === "裝備狀態"
                    ? ["", "已有", "需要購買", "需要租借", "已準備完成"]
                    : undefined,
          );
        if (t === 5 || t === 6)
          field(r, "done", t === 5 ? "已付款" : "選定", "checkbox");
      });
    }
  }
  function body(o, n) {
    const c = n.content,
      t = n.type;
    if (t === 0) {
      o.style.fontSize = Math.max(12, Math.min(64, +c.size || 17)) + "px";
      o.style.fontWeight = c.bold ? "700" : "400";
      o.style.textAlign = c.align || "left";
    }
    if (t === 8) {
      el(o, "small", "關聯 · " + owner.title);
      const actions = [...(owner.keyActions || []), ...(owner.actions || [])];
      const values = {
        願景: owner.vision,
        量化目標: owner.goal,
        階段進度: actions.filter((a) => a.done).length + " / " + actions.length,
        每週行動: actions
          .map(
            (a) =>
              (a.done ? "✓ " : "○ ") +
              (a.week || a.cadence || "") +
              " " +
              a.text,
          )
          .join("\n"),
        週回顧: owner.review,
      };
      for (const [label, text] of Object.entries(values))
        if (
          text &&
          (!c.reference || c.reference === "全部" || c.reference === label)
        ) {
          el(o, "div", label, "ref-title");
          el(o, "div", text);
        }
      return;
    }
    if (c.photo && window.caches) {
      const img = el(o, "img");
      img.alt = "本機照片 · 其他裝置請重新選取";
      caches.match("./photo-" + c.photo).then(async (res) => {
        if (res && img.isConnected) {
          img.src = URL.createObjectURL(await res.blob());
          img.onload = () => URL.revokeObjectURL(img.src);
        }
      });
    } else if (safe(c.image)) {
      const img = el(o, "img");
      img.alt = n.title;
      img.referrerPolicy = "no-referrer";
      img.src = safe(c.image);
    }
    link(o, c.url, c.site || "開啟來源 ↗");
    for (const k of [
      "日期",
      "一句話故事",
      "最喜歡的瞬間",
      "意料之外的發現",
      "下次想嘗試",
      "note",
    ])
      if (c[k]) el(o, "div", c[k]);
    if (c.journal)
      link(o, c.journal.url, (c.journal.date || "") + " " + c.journal.title);
    if (t === 1)
      el(
        o,
        "small",
        c.rows.filter((r) => (r.link ? action(r)?.done : r.done)).length +
          " / " +
          c.rows.length +
          "  已準備",
      );
    if (t === 5) {
      const total = (k) => c.rows.reduce((a, r) => a + (Number(r[k]) || 0), 0),
        a = total("預估"),
        v = total("實際");
      el(
        o,
        "small",
        c.currency +
          " · 預估 " +
          a +
          " / 實際 " +
          v +
          "\n結餘 " +
          (a - v) +
          " · 每人 " +
          (v / Math.max(1, c.people || 1)).toFixed(2),
      );
    }
    for (const r of c.rows) {
      const row = el(o, "label"),
        a = r.link ? action(r) : null;
      if (t === 1) {
        const cb = el(row, "input");
        cb.type = "checkbox";
        cb.checked = !!(r.link ? a?.done : r.done);
        cb.disabled = !!r.link && !a;
        cb.onchange = async () => {
          if (!a) {
            change(() => (r.done = cb.checked));
            return;
          }
          a.done = cb.checked;
          render();
          const res = await app.saveContentAuto(app.getContent());
          say(res.syncedCloud ? "行動已同步" : "行動存於本機");
        };
      }
      row.append(
        (r.link ? "↗ " + (a?.text || "關聯已移除") : r.name || "未命名") +
          (r.done && t === 6 ? " ★" : r.done && t === 5 ? " 已付" : ""),
      );
      for (const k of specs[t] || c.fields)
        if (r[k] != null && r[k] !== "") {
          if (k === "網址") link(row, r[k], " ↗");
          else row.append(" · " + ([5, 6].includes(t) ? k + " " : "") + r[k]);
        }
    }
  }
  // Validate untrusted imports and remote revisions before replacing a draft.
  function validate(data) {
    const check = (ok) => {
      if (!ok) throw Error("格式或版本不符");
    };
    check(
      data.schemaVersion === 1 &&
        typeof data.title === "string" &&
        Array.isArray(data.nodes) &&
        Array.isArray(data.groups) &&
        Array.isArray(data.edges) &&
        data.settings &&
        data.viewport &&
        Array.isArray(data.mobileOrder),
    );
    const ids = new Set(),
      color = (s) => /^#[0-9a-f]{6}$/i.test(s);
    check(
      [data.viewport.x, data.viewport.y, data.viewport.k].every(
        Number.isFinite,
      ) && data.viewport.k > 0,
    );
    for (const n of [...data.groups, ...data.nodes]) {
      check(
        typeof n.id === "string" &&
          /^[a-z0-9-]{1,80}$/i.test(n.id) &&
          !ids.has(n.id) &&
          Number.isInteger(n.type) &&
          types[n.type] &&
          group(n) === data.groups.includes(n) &&
          color(n.color),
      );
      ids.add(n.id);
      check(
        [n.x, n.y, n.width, n.height].every(Number.isFinite) &&
          typeof n.title === "string",
      );
      const c = n.content;
      check(
        c &&
          Array.isArray(c.rows) &&
          c.rows.every((r) => r && typeof r === "object") &&
          Array.isArray(c.fields) &&
          c.fields.every(
            (k) =>
              typeof k === "string" &&
              !["__proto__", "constructor", "prototype"].includes(k),
          ),
      );
      check(!c.photo || /^[a-f0-9-]{36}$/.test(c.photo));
    }
    for (const e of data.edges)
      check(
        ids.has(e.sourceNodeId) &&
          ids.has(e.targetNodeId) &&
          color(e.color) &&
          [e.sourceAnchor, e.targetAnchor].every((i) =>
            [0, 1, 2, 3].includes(i),
          ),
      );
    check(
      data.nodes.every(
        (n) => !n.groupId || data.groups.some((g) => g.id === n.groupId),
      ) && data.groups.every((g) => !g.groupId),
    );
    check(
      data.mobileOrder.length === ids.size &&
        new Set(data.mobileOrder).size === ids.size &&
        data.mobileOrder.every((i) => ids.has(i)),
    );
    return data;
  }
  function importButton(p) {
    const input = el(p, "input");
    input.type = "file";
    input.accept = ".json";
    input.hidden = true;
    btn(p, "匯入 JSON", () => input.click());
    input.onchange = async () => {
      const current = session;
      try {
        const data = validate(JSON.parse(await input.files[0].text()));
        if (session !== current || !dlg.open) return;
        if (local() && !confirm("將現有版本備份到回收區並匯入？")) return;
        if (local())
          localStorage.setItem(key + ":trash", JSON.stringify(local().b));
        if (data.ownerId !== owner.sparkId || data.ownerType !== kind) {
          for (const n of data.nodes) {
            for (const r of n.content.rows) delete r.link;
            if (n.type === 8) n.linkedEntityId = owner.sparkId;
          }
        }
        Object.assign(data, {
          canvasId: id(),
          ownerType: kind,
          ownerId: owner.sparkId,
          sourceActivityId: owner.sourceActivityId || null,
          revision: base,
          deleted: false,
        });
        open(data);
        bind();
        save();
      } catch {
        alert("匯入失敗，請檢查 JSON 與本機容量");
      }
    };
  }
  // Session password stays in memory. A write only advances its own revision.
  let auth,
    busy = false;
  function connect(p) {
    const url = app.getApiUrl();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      alert("請先設定 Apps Script 網址");
      return;
    }
    el(
      p,
      "p",
      "確認這是自己的部署，輸入編輯密碼以啟用本次畫布同步。",
    ).style.overflowWrap = "anywhere";
    el(p, "small", url).style.overflowWrap = "anywhere";
    const pass = el(p, "input");
    pass.type = "password";
    pass.placeholder = "編輯密碼";
    btn(p, "連線", () => {
      if (pass.value) {
        auth = { url, password: pass.value };
        pass.value = "";
        sync(true);
      }
    });
  }
  async function sync(manual = false) {
    if (!auth || busy) return;
    if (!navigator.onLine) {
      say("離線");
      return;
    }
    if (!dirty && !manual) return;
    const current = session,
      token = active,
      writing = dirty;
    busy = true;
    say("同步中…");
    try {
      const res = await fetch(auth.url, {
        method: "POST",
        body: JSON.stringify({
          action: "canvasV1",
          key: kind + "." + owner.sparkId,
          password: auth.password,
          base,
          board: writing ? b : null,
        }),
      });
      const r = await res.json();
      if (current !== session || (!writing && !dlg.open)) return;
      if (!r.ok || !Number.isInteger(r.revision)) {
        auth = null;
        throw Error();
      }
      if (active !== local()?.token) {
        say("其他分頁已修改，請重新開啟");
        auth = null;
        return;
      }
      if (r.conflict || (!writing && token !== active)) {
        auth = null;
        say("版本衝突 · 本機保留");
        if (r.board) {
          const remote = validate(r.board);
          if (remote.ownerType !== kind || remote.ownerId !== owner.sparkId)
            throw Error();
          show("版本衝突");
          el(
            panel,
            "p",
            "本機與雲端都已保留。選用雲端版前，請先下載本機草稿。",
          );
          btn(panel, "下載本機草稿", () => download(b));
          btn(panel, "下載雲端版", () => download(remote));
          btn(panel, "改用雲端版", () => {
            if (!confirm("將本機版本移至回收區，載入雲端版？")) return;
            if (local()?.token !== active) return say("其他分頁已修改");
            const token = id();
            localStorage.setItem(key + ":trash", JSON.stringify(b));
            localStorage.setItem(
              key,
              JSON.stringify({
                b: remote,
                base: r.revision,
                dirty: false,
                token,
              }),
            );
            active = token;
            base = r.revision;
            dirty = false;
            b = remote;
            if (remote.deleted) dlg.close();
            else {
              open(b);
              bind();
            }
          });
        }
        return;
      }
      if (!writing) {
        if (!r.board) {
          say("雲端尚無畫布");
          auth = null;
          return;
        }
        if (r.revision < base) {
          auth = null;
          say("雲端版本較舊，已停止同步");
          return;
        }
        const data = validate(r.board);
        if (data.ownerId !== owner.sparkId || data.ownerType !== kind)
          throw Error();
        if (local())
          localStorage.setItem(key + ":trash", JSON.stringify(local().b));
        b = data;
        if (!b.deleted) {
          open(b);
          bind();
        } else dlg.close();
      }
      base = b.revision = r.revision;
      dirty = token !== active;
      const next = id();
      localStorage.setItem(
        key,
        JSON.stringify({ b, base, dirty, token: next }),
      );
      active = next;
      say(dirty ? "待同步" : "已同步 · v" + base);
    } catch {
      if (current === session) say("同步失敗 · 請重試");
    } finally {
      busy = false;
      if (current === session && token !== active && dirty && auth)
        setTimeout(() => sync(), 1600);
    }
  }
  window.addEventListener("online", () => sync());
  window.addEventListener("offline", () => {
    if (status) say("離線");
  });
  dlg.addEventListener("close", () => {
    if (dlg.open) return;
    clearTimeout(timer);
    if (auth && dirty && !busy && navigator.onLine) sync();
    auth = null;
    dlg
      .querySelectorAll("input[type=password]")
      .forEach((input) => (input.value = ""));
  });
  window.sparkCanvas = (type, row) => {
    clearTimeout(timer);
    auth = null;
    touches.clear();
    space = false;
    owner = row;
    kind = type;
    key = prefix + kind + "." + row.sparkId;
    session++;
    let record;
    try {
      record = local();
      if (record) validate(record.b);
    } catch {
      alert("草稿無法讀取，已停止以保留原始資料。");
      return;
    }
    active = record?.token;
    base = record?.base || 0;
    dirty = record?.dirty || false;
    dlg.replaceChildren();
    dlg.showModal();
    const start = (data) => {
      auth = null;
      session++;
      open(data);
      bind();
    };
    if (record && !record.b.deleted) {
      start(record.b);
      return;
    }
    const picker = el(dlg, "div", "", "picker");
    el(picker, "small", "SPARK   /   CANVAS");
    el(picker, "h2", row.title);
    for (const [name, build] of Object.entries(M.templates))
      btn(picker, name, () => {
        const data = M.empty(type, row, name);
        build(data);
        start(data);
        save();
      });
    const trash = localStorage.getItem(key + ":trash");
    if (trash)
      btn(picker, "復原刪除", () => {
        start(JSON.parse(trash));
        save();
      });
    importButton(picker);
    status = el(picker, "small");
    btn(picker, "從雲端開啟", () => {
      b = record?.b;
      dirty = false;
      connect(picker);
    });
    btn(picker, "取消", () => dlg.close());
  };
})();
