(function () {
  "use strict";

  const data = window.SPARK_ACTIVITY_DATA;
  const $app = () => window.SPARK_APP;
  const activities = () => $app().getContent().activityMatrix.activities;
  const evaluate = row => data.result(row.ratings);
  const quadrantName = key => data.quadrants[key] || "待評估";
  const id = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("-");
  const localDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());
  const byId = key => activities().find(row => row.id === key);
  const chosen = new Set();
  const filters = { query: "", category: "", quadrant: "", status: "", sort: "total" };
  const chartObservers = [];
  let dialog, main, heading, nav, feedback, retry, closeButton, opener, viewportBefore;
  let activeTab = "matrix";
  let workspaceScroll = 0;
  let dirty = false;
  let busy = false;
  let failure = false;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(label, action, className = "am-button") {
    const node = el("button", className, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function badge(text, key = "") {
    const node = el("span", "am-badge", text);
    if (key) node.dataset.quadrant = key;
    return node;
  }

  function chart(rows, { mode = "interactive", pick, filter, move } = {}) {
    const figure = el("figure", "am-chart am-chart-" + mode);
    figure.setAttribute("aria-label", "四象限圖，橫軸享受程度，縱軸自然互動，兩軸皆為 0 到 10 分");
    const area = el("div", "am-plot");
    const groups = new Map();
    for (const row of rows) {
      const { x, y, quadrant } = evaluate(row);
      if (!quadrant) continue;
      const key = x + "," + y;
      if (!groups.has(key)) groups.set(key, { x, y, rows: [] });
      groups.get(key).rows.push(row);
    }
    for (const [key, label] of Object.entries(data.quadrants)) {
      const tile = filter ? button(label, () => filter(key), "am-quadrant") : el("div", "am-quadrant", label);
      tile.dataset.quadrant = key;
      area.append(tile);
    }

    const coordinates = el("div", "am-coordinates");
    const names = el("div", "am-point-names");
    const plotted = [];
    const position = el("output", "am-drag-position");
    position.setAttribute("aria-live", "polite");
    for (const point of groups.values()) {
      const label = point.rows.map(row => row.name).join("、") + "，享受 " + point.x + "，互動 " + point.y;
      const count = point.rows.length > 1 ? String(point.rows.length) : "";
      const selectPoint = () => { if (!busy) pick(point.rows, point.x, point.y); };
      const dot = pick ? button("", selectPoint, "am-point") : el("span", "am-point");
      dot.append(el("span", "am-dot", count));
      positionPoint(dot, point.x, point.y);
      dot.title = label;
      if (pick) dot.setAttribute("aria-label", label);
      else dot.setAttribute("aria-hidden", "true");
      coordinates.append(dot);
      if (mode === "interactive") {
        const caption = point.rows[0].name + (count ? " +" + (point.rows.length - 1) : "");
        const name = el("span", "am-point-name", caption);
        name.title = label;
        const leader = el("span", "am-point-leader");
        names.append(leader, name);
        plotted.push({ point, name, leader });
        name.addEventListener("click", selectPoint);
        if (move) {
          for (const handle of [dot, name]) {
            bindPointDrag(handle, coordinates, position, point, move);
          }
        }
      }
    }
    area.append(names, coordinates);
    const ticks = el("div", "am-ticks");
    const values = mode === "preview" ? [0, 5, 10] : Array.from({ length: 11 }, (_, value) => value);
    for (const value of values) {
      const tick = el("span", "", value);
      tick.style.setProperty("--tick", (value * 10) + "%");
      ticks.append(tick);
    }
    ticks.setAttribute("aria-hidden", "true");
    const yTicks = ticks.cloneNode(true);
    yTicks.className = "am-y-ticks";
    const wrap = el("div", "am-plot-wrap");
    wrap.append(area, yTicks, ticks);
    figure.append(el("span", "am-y-label", "自然互動 ↑"), wrap);
    if (move) figure.append(position);
    figure.append(el("figcaption", "am-x-label", "享受程度 →"));
    if (plotted.length) requestAnimationFrame(() => {
      if (!figure.isConnected || !dialog?.open) return;
      const overflow = el("div", "am-name-overflow");
      figure.insertBefore(overflow, figure.lastElementChild);
      const layout = () => layoutPointNames(area, coordinates, plotted, overflow, pick);
      layout();
      const observer = new ResizeObserver(layout);
      observer.observe(area);
      chartObservers.push(observer);
    });
    return figure;
  }

  function positionPoint(node, x, y) {
    node.style.setProperty("--x", (x * 10) + "%");
    node.style.setProperty("--y", (100 - y * 10) + "%");
  }

  function layoutPointNames(area, coordinates, plotted, overflow, pick) {
    const panel = area.getBoundingClientRect();
    const plot = coordinates.getBoundingClientRect();
    const points = plotted.map(({ point }) => ({
      x: plot.left - panel.left + point.x * plot.width / 10,
      y: plot.top - panel.top + (10 - point.y) * plot.height / 10
    }));
    const occupied = points.map(({ x, y }) => ({ x: x - 8, y: y - 8, w: 16, h: 16 }));
    for (const tile of area.querySelectorAll(".am-quadrant")) {
      const bounds = tile.getBoundingClientRect();
      const center = (bounds.left + bounds.right) / 2 - panel.left;
      occupied.push({ x: center - 42, y: bounds.top - panel.top + 4, w: 84, h: 21 });
    }
    overflow.replaceChildren();
    plotted.forEach(({ point, name, leader }, index) => {
      name.hidden = false;
      const w = name.offsetWidth;
      const h = name.offsetHeight;
      const { x, y } = points[index];
      const clamp = (value, size, limit) => Math.max(3, Math.min(value, limit - size - 4));
      let box;
      for (const distance of [12, 20, 31, 44, 61, 81, 107]) {
        const shifts = [[distance, -h / 2], [-distance - w, -h / 2], [-w / 2, -distance - h], [-w / 2, distance],
          [distance, -distance - h / 2], [-distance - w, -distance - h / 2], [distance, distance - h / 2], [-distance - w, distance - h / 2]];
        box = shifts.map(([dx, dy]) => ({ x: clamp(x + dx, w, panel.width), y: clamp(y + dy, h, panel.height), w, h }))
          .find(next => occupied.every(rect =>
            next.x + w + 2 <= rect.x || next.x >= rect.x + rect.w + 2 ||
            next.y + h + 2 <= rect.y || next.y >= rect.y + rect.h + 2
          ));
        if (box) break;
      }
      name.hidden = leader.hidden = !box;
      if (!box) {
        overflow.append(button(name.textContent, () => { if (!busy) pick(point.rows, point.x, point.y); }, "am-button"));
        return;
      }
      occupied.push(box);
      name.style.left = box.x + "px";
      name.style.top = box.y + "px";
      const dx = Math.max(box.x, Math.min(x, box.x + w)) - x;
      const dy = Math.max(box.y, Math.min(y, box.y + h)) - y;
      leader.style.left = x + "px";
      leader.style.top = y + "px";
      leader.style.width = Math.hypot(dx, dy) + "px";
      leader.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
    });
    overflow.hidden = !overflow.childElementCount;
  }

  function bindPointDrag(handle, coordinates, position, point, move) {
    let drag;
    let blockClick = false;
    handle.dataset.draggable = "";
    handle.addEventListener("click", event => {
      if (!blockClick || !event.detail) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);
    handle.addEventListener("pointerdown", event => {
      if (busy || !event.isPrimary || event.button !== 0) return;
      blockClick = false;
      drag = { pointer: event.pointerId, left: event.clientX, top: event.clientY, x: point.x, y: point.y };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (drag?.pointer !== event.pointerId) return;
      const dx = event.clientX - drag.left;
      const dy = event.clientY - drag.top;
      if (!drag.marker && Math.hypot(dx, dy) < 5) return;
      if (!drag.marker) {
        drag.marker = el("span", "am-point am-drag-marker");
        drag.marker.append(el("span", "am-dot"));
        coordinates.append(drag.marker);
        blockClick = true;
      }
      const { width, height } = coordinates.getBoundingClientRect();
      const snap = value => Math.max(0, Math.min(10, Math.round(value)));
      drag.x = snap(point.x + dx * 10 / width);
      drag.y = snap(point.y - dy * 10 / height);
      positionPoint(drag.marker, drag.x, drag.y);
      const message = "享受 " + drag.x + " · 互動 " + drag.y;
      if (position.textContent !== message) position.textContent = message;
    });
    const finish = event => {
      if (drag?.pointer !== event.pointerId) return;
      const current = drag;
      drag = null;
      current.marker?.remove();
      position.textContent = "";
      if (event.type === "pointerup" && current.marker && (current.x !== point.x || current.y !== point.y)) {
        move(point, current.x, current.y);
      }
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, finish);
  }

  function pickRandomActivity(category = "") {
    const all = activities().filter(row => row.status !== "paused");
    const pool = category ? all.filter(row => row.category === category) : all;
    const candidates = pool.length ? pool : activities();
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function renderSummary(panel, matrix, preview) {
    const rows = matrix.activities;
    const ranked = rows.map(row => ({ row, result: evaluate(row) }));
    const priority = ranked.filter(item => item.result.quadrant === "prioritize");
    const explored = rows.filter(row => row.status === "tried" || row.status === "ongoing" || row.experiences.length > 0).length;
    const recommended = priority.filter(item => item.result.total !== null && item.row.status !== "paused")
      .sort((a, b) => b.result.total - a.result.total).slice(0, 3);
    const body = el("div", "am-summary");
    const summaryText = el("div", "am-summary-text");
    summaryText.append(el("p", "am-subtitle", "Activity Selection Matrix"));
    const metrics = el("dl", "am-metrics");
    for (const [label, value] of [["探索活動", rows.length], ["優先投入", priority.length], ["已體驗", explored]]) {
      const metric = el("div");
      metric.append(el("dt", "", label), el("dd", "", value));
      metrics.append(metric);
    }
    summaryText.append(metrics);
    const recommendations = el("div", "am-recommendations");
    if (recommended.length) {
      recommendations.append(el("h3", "", "優先推薦"));
      const list = el("ul");
      recommended.forEach(({ row, result }) => {
        const item = el("li");
        item.append(
          preview ? el("span", "", row.name) : button(row.name, () => open(row.id), "am-name-button"),
          badge(result.total + " 分")
        );
        list.append(item);
      });
      recommendations.append(list);
    } else {
      recommendations.append(el("p", "am-muted", rows.length ? "替有興趣的活動加上感覺分數，或隨機抽一個打破生活慣性。" : "新增一項想探索的生活活動，開始建立靈感矩陣。"));
    }
    summaryText.append(recommendations);
    const actions = el("div", "am-actions");
    const add = button("新增活動", () => open(null, true), "am-button am-primary");
    const randomBtn = button("隨機抽靈感", () => {
      const picked = pickRandomActivity();
      if (picked) open(picked.id);
      else open();
    });
    const view = button("查看完整矩陣", () => open());
    add.disabled = randomBtn.disabled = view.disabled = preview;
    actions.append(add, randomBtn, view);
    summaryText.append(actions);
    body.append(summaryText, chart(rows, { mode: "summary" }));
    panel.append(body);
  }

  function updateViewport() {
    if (!dialog?.open) return;
    const viewport = window.visualViewport;
    dialog.style.setProperty("--am-viewport", Math.round(viewport?.height || innerHeight) + "px");
    dialog.style.setProperty("--am-offset", Math.round(viewport?.offsetTop || 0) + "px");
  }

  function buildDialog() {
    dialog = el("dialog", "am-dialog");
    const head = el("header", "am-header");
    const title = el("div");
    title.append(el("span", "am-subtitle", "Activity Selection Matrix"));
    heading = el("h2", "", "活動選擇矩陣");
    heading.id = "am-heading";
    heading.tabIndex = -1;
    title.append(heading);
    closeButton = button("關閉", requestClose);
    head.append(title, closeButton);
    dialog.setAttribute("aria-labelledby", heading.id);
    nav = el("nav", "am-nav");
    nav.setAttribute("aria-label", "矩陣功能");
    const notice = el("div", "am-notice");
    feedback = el("p");
    feedback.setAttribute("role", "status");
    retry = button("重試同步", () => persist(structuredClone($app().getContent()), () => {}));
    notice.append(feedback, retry);
    main = el("div", "am-body");
    dialog.append(head, nav, notice, main);
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      requestClose();
    });
    document.body.append(dialog);
    window.visualViewport?.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
  }

  function showStatus(message = "", error = false) {
    feedback.textContent = message;
    feedback.parentElement.hidden = !message;
    feedback.parentElement.dataset.error = String(error);
    retry.hidden = !$app().hasPendingSync();
    retry.disabled = busy;
  }

  function open(activityId, create = false) {
    if (!$app() || $app().isPreview) return;
    if (!dialog) buildDialog();
    if (!dialog.open) {
      opener = document.activeElement;
      viewportBefore = scrollY;
      document.body.classList.add("am-open");
      dialog.showModal();
      updateViewport();
    }
    failure = false;
    showStatus($app().hasPendingSync() ? "此裝置有尚待同步的變更。" : "", $app().hasPendingSync());
    if (create) return editActivity();
    if (activityId && byId(activityId)) return detail(activityId);
    return workspace("matrix");
  }

  function leave() {
    return !busy && (!dirty || confirm("要放棄尚未儲存的變更嗎？"));
  }

  function requestClose() {
    if (!leave()) return;
    dirty = false;
    chartObservers.splice(0).forEach(observer => observer.disconnect());
    dialog.close();
    document.body.classList.remove("am-open");
    const fallback = document.querySelector("#section-activityMatrix")?.closest("section")?.querySelector(".am-actions button:last-child");
    (opener?.isConnected ? opener : fallback)?.focus({ preventScroll: true });
    scrollTo({ top: viewportBefore, behavior: "instant" });
  }

  function page(title, tabs = false) {
    dirty = false;
    chartObservers.splice(0).forEach(observer => observer.disconnect());
    heading.textContent = title;
    nav.hidden = !tabs;
    nav.replaceChildren();
    main.replaceChildren();
    main.scrollTop = 0;
    heading.focus({ preventScroll: true });
    if (!failure && !$app().hasPendingSync()) showStatus();
    return main;
  }

  function back(label, action) {
    return button(label, () => { if (leave()) action(); }, "am-button am-back");
  }

  function workspace(tab = activeTab, restore = false) {
    activeTab = tab;
    const body = page("活動選擇矩陣", true);
    for (const [key, label] of [["matrix", "四象限"], ["list", "活動清單"], ["compare", "比較"], ["ideas", "興趣轉化"]]) {
      const count = key === "compare" && chosen.size ? " (" + chosen.size + ")" : "";
      const item = button(label + count, () => workspace(key), "am-nav-button");
      item.dataset.tab = key;
      if (key === tab) item.setAttribute("aria-current", "page");
      nav.append(item);
    }
    if (tab === "compare") renderComparison(body);
    else if (tab === "ideas") renderIdeas(body);
    else {
      const intro = el("div", "am-intro");
      const introActions = el("div", "am-intro-actions");
      const randomBtn = button("隨機抽一個靈感", () => {
        const picked = pickRandomActivity(filters.category);
        if (!picked) {
          showStatus("目前沒有可抽選的活動，先新增一項吧。", true);
          return;
        }
        workspaceScroll = main.scrollTop;
        detail(picked.id, () => workspace(activeTab, true));
      });
      introActions.append(
        randomBtn,
        button("新增活動", () => { workspaceScroll = main.scrollTop; editActivity(); }, "am-button am-primary")
      );
      intro.append(el("p", "", "探索生活、打破慣性，讓好奇心、故事與玩心自然發生。"), introActions);
      body.append(intro);
      if (tab === "matrix") {
        const allRows = activities();
        const counts = new Map();
        for (const row of allRows) counts.set(row.category, (counts.get(row.category) || 0) + 1);
        const pillCats = [...new Set([...data.categories, ...allRows.map(row => row.category)])];
        const pills = el("div", "am-cat-pills");
        pills.setAttribute("role", "group");
        pills.setAttribute("aria-label", "依探索方向篩選四象限");
        const allPill = button("全部 (" + allRows.length + ")", () => {
          filters.category = "";
          workspace("matrix");
        }, "am-cat-pill");
        allPill.setAttribute("aria-pressed", String(!filters.category));
        pills.append(allPill);
        for (const cat of pillCats) {
          const n = counts.get(cat) || 0;
          if (!n && !data.categories.includes(cat)) continue;
          const pill = button(cat + " (" + n + ")", () => {
            filters.category = filters.category === cat ? "" : cat;
            workspace("matrix");
          }, "am-cat-pill");
          pill.setAttribute("aria-pressed", String(filters.category === cat));
          pills.append(pill);
        }
        body.append(pills);

        const chartRows = filters.category ? allRows.filter(row => row.category === filters.category) : allRows;
        body.append(chart(chartRows, {
          pick: (rows, x, y) => {
            workspaceScroll = main.scrollTop;
            if (rows.length === 1) detail(rows[0].id);
            else showGroup(rows.map(row => row.id), x, y);
          },
          move: (point, x, y) => {
            workspaceScroll = main.scrollTop;
            if (point.rows.length === 1) return moveActivity(point.rows[0].id, x, y);
            chooseActivityToMove(point, x, y);
          },
          filter: key => {
            Object.assign(filters, { query: "", quadrant: key, status: "" });
            workspace("list");
          }
        }));
        body.append(el("p", "am-muted", "拖曳圓點可依當下感覺微調位置，點選可查看、編輯或刪除活動。"));
      }
      renderList(body, tab === "matrix");
    }
    if (restore) main.scrollTop = workspaceScroll;
  }

  function showGroup(ids, x, y) {
    const body = page("同座標的活動");
    body.append(back("返回四象限", () => workspace("matrix", true)),
      el("p", "am-muted", "享受 " + x + " 分 · 自然互動 " + y + " 分"));
    const rows = el("div", "am-list");
    ids.map(byId).filter(Boolean).forEach(row => rows.append(listRow(row, () => showGroup(ids, x, y))));
    body.append(rows);
  }

  function chooseActivityToMove(point, x, y) {
    const body = page("選擇要移動的活動");
    body.append(back("取消移動", () => workspace("matrix", true)),
      el("p", "", "新位置 · 享受 " + x + " 分 · 自然互動 " + y + " 分"));
    const options = el("div", "am-move-options");
    for (const row of point.rows) {
      options.append(button(row.name, () => moveActivity(row.id, x, y)));
    }
    body.append(options);
  }

  async function moveActivity(key, x, y) {
    if (busy) return;
    const next = structuredClone($app().getContent());
    const row = next.activityMatrix.activities.find(activity => activity.id === key);
    if (!row) {
      showStatus("這項活動已不存在。", true);
      return;
    }
    row.ratings.enjoyment = x;
    row.ratings.interaction = y;
    row.updatedAt = new Date().toISOString();
    const total = evaluate(row).total;
    const message = row.name + " · 享受 " + x + " · 自然互動 " + y + " · " + (total === null ? "待完成評估" : total + " 分") + "。";
    await persist(next, () => workspace("matrix", true), message);
  }

  function field(label, control) {
    const wrapper = el("label", "am-field");
    const title = el("span", "", label);
    title.id = "am-label-" + id();
    control.setAttribute("aria-labelledby", title.id);
    wrapper.append(title, control);
    return wrapper;
  }

  function input(value = "", type = "text", max = 100) {
    const node = el("input");
    node.type = type;
    node.value = value;
    node.maxLength = max;
    return node;
  }

  function select(value, options) {
    const node = el("select");
    for (const [key, label] of options) {
      const option = el("option", "", label);
      option.value = key;
      node.append(option);
    }
    node.value = value;
    return node;
  }

  function textarea(value, max = 2000) {
    const node = el("textarea");
    node.rows = 3;
    node.maxLength = max;
    node.value = value;
    return node;
  }

  function group(...children) {
    const node = el("div", "am-fields");
    node.append(...children);
    return node;
  }

  function renderList(body, syncChartOnCategory = false) {
    const tool = el("div", "am-filters");
    const search = input(filters.query, "search");
    search.placeholder = "搜尋活動名稱";
    const categoryOptions = [...new Set([...data.categories, ...activities().map(row => row.category)])];
    const fields = [
      ["query", "搜尋", search],
      ["category", "探索方向", select(filters.category, [["", "所有探索方向"], ...categoryOptions.map(name => [name, name])])],
      ["quadrant", "象限", select(filters.quadrant, [["", "所有象限"], ...Object.entries(data.quadrants), ["unrated", "尚未定位"]])],
      ["status", "狀態", select(filters.status, [["", "所有狀態"], ...Object.entries(data.statuses)])],
      ["sort", "排序", select(filters.sort, [["total", "綜合感覺"], ["enjoyment", "享受程度"], ["interaction", "自然互動"], ["updated", "最近更新"]])]
    ];
    const list = el("div", "am-list");
    const count = el("p", "am-muted am-list-count");
    count.setAttribute("aria-live", "polite");
    const refresh = () => {
      const query = filters.query.trim().toLocaleLowerCase();
      const shown = activities().map(row => ({ row, result: evaluate(row) })).filter(({ row, result }) =>
        row.name.toLocaleLowerCase().includes(query) &&
        (!filters.category || row.category === filters.category) &&
        (!filters.quadrant || (result.quadrant || "unrated") === filters.quadrant) &&
        (!filters.status || row.status === filters.status)
      );
      const sortValue = item => filters.sort === "total" ? item.result.total : item.row.ratings[filters.sort];
      shown.sort((a, b) => {
        const byDate = b.row.updatedAt.localeCompare(a.row.updatedAt);
        if (filters.sort === "updated") return byDate;
        return (sortValue(b) ?? -1) - (sortValue(a) ?? -1) || byDate;
      });
      count.textContent = shown.length + " 項活動";
      list.replaceChildren(...shown.map(({ row }) => listRow(row)));
      if (!shown.length) list.append(el("p", "am-muted am-empty", activities().length ? "沒有符合條件的活動。" : "目前沒有活動。用「新增活動」加入第一項。"));
    };
    for (const [key, label, control] of fields) {
      control.addEventListener(key === "query" ? "input" : "change", () => {
        filters[key] = control.value;
        if (syncChartOnCategory && key === "category") {
          workspaceScroll = main.scrollTop;
          workspace("matrix", true);
          return;
        }
        refresh();
      });
      tool.append(field(label, control));
    }
    body.append(tool, count, list);
    refresh();
  }

  function listRow(row, returnTo) {
    const result = evaluate(row);
    const item = el("article", "am-list-row");
    const copy = el("div", "am-list-copy");
    const name = button(row.name, () => {
      if (!returnTo) workspaceScroll = main.scrollTop;
      detail(row.id, returnTo);
    }, "am-name-button");
    const tags = el("div", "am-tags");
    tags.append(badge(row.category), badge(quadrantName(result.quadrant), result.quadrant), badge(data.statuses[row.status]));
    if (row.isExample) tags.append(badge("預設靈感"));
    if (row.favorite) tags.append(badge("優先關注"));
    copy.append(name, tags, el("p", "am-muted", "享受 " + (result.x ?? "未評") + " · 互動 " + (result.y ?? "未評") + " · " + (result.total === null ? result.label : result.total + " 分")));
    const compare = button("比較", () => {
      if (chosen.has(row.id)) chosen.delete(row.id);
      else if (chosen.size < 3) chosen.add(row.id);
      else {
        showStatus("最多選擇 3 個活動，請先取消一項。", true);
        return;
      }
      showStatus(chosen.size ? "已選 " + chosen.size + " 項，可在「比較」查看。" : "");
      compare.setAttribute("aria-pressed", String(chosen.has(row.id)));
      const tab = nav.querySelector('[data-tab="compare"]');
      if (tab) tab.textContent = "比較" + (chosen.size ? " (" + chosen.size + ")" : "");
    });
    compare.setAttribute("aria-pressed", String(chosen.has(row.id)));
    compare.setAttribute("aria-label", "比較 " + row.name);
    item.append(copy, compare);
    return item;
  }

  function renderComparison(body) {
    for (const key of chosen) if (!byId(key)) chosen.delete(key);
    const rows = [...chosen].map(byId);
    const bar = el("div", "am-intro");
    bar.append(el("p", "", "在活動清單選擇 2–3 項，對照四個維度與所屬象限。"),
      button("前往活動清單", () => workspace("list")));
    body.append(bar);
    if (!rows.length) return;
    const grid = el("div", "am-compare");
    for (const row of rows) {
      const result = evaluate(row);
      const card = el("article", "am-compare-card");
      card.append(el("h3", "", row.name), badge(quadrantName(result.quadrant), result.quadrant),
        el("p", "am-compare-score", result.total === null ? result.label : result.total + " 分 · " + result.label));
      const scores = el("dl", "am-score-list");
      for (const [key, label] of data.dimensions) {
        scores.append(el("dt", "", label), el("dd", "", row.ratings[key] ?? "未評"));
      }
      card.append(scores, button("取消比較", () => { chosen.delete(row.id); workspace("compare"); }));
      grid.append(card);
    }
    body.append(grid);
  }

  function renderIdeas(body) {
    body.append(el("h3", "", "把喜歡的事變成共同活動"), el("p", "am-muted", "可從下列點子建立新活動，也可從個人充電區的活動明細開始。"));
    const list = el("div", "am-list");
    for (const [original, idea, category] of data.transformations) {
      const row = el("div", "am-list-row");
      const copy = el("div");
      copy.append(el("strong", "", idea), el("p", "am-muted", original));
      row.append(copy, button("建立活動", () => editActivity(null, { name: idea, category })));
      list.append(row);
    }
    const strategy = el("section", "am-strategy");
    strategy.append(el("h3", "", "每月生活活動策略"), el("p", "am-muted", "這是可彈性調整的安排建議。"));
    const allocation = el("div", "am-allocation");
    for (const [ratio, label, key] of [["50%", "共同興趣與社交", "prioritize"], ["35%", "獨處與自我充電", "recharge"], ["15%", "探索陌生活動", "explore"]]) {
      const tile = el("div");
      tile.dataset.quadrant = key;
      tile.append(el("strong", "", ratio), el("span", "", label));
      allocation.append(tile);
    }
    strategy.append(allocation, el("p", "", "可在第一週辦閱讀聚會，第二週打排球，第三週參加 Podcast 聚會或英語交流，第四週試試登山或設計工作坊。"));
    body.append(list, strategy);
  }

  function detail(key, returnTo = () => workspace(activeTab, true)) {
    const row = byId(key);
    if (!row) return returnTo();
    const body = page(row.name);
    const result = evaluate(row);
    const tags = el("div", "am-tags");
    tags.append(badge(row.category), badge(quadrantName(result.quadrant), result.quadrant), badge(data.statuses[row.status]), badge(data.frequencies[row.frequency]));
    if (row.isExample) tags.append(badge("預設靈感 · 可自由修改"));
    if (row.favorite) tags.append(badge("優先關注"));
    body.append(back("返回活動", returnTo), tags);
    body.append(el("p", "am-detail-score", result.total === null ? result.label : result.total + " 分 · " + result.label));
    if (result.quadrant === "recharge") body.append(el("p", "am-muted", "這是留給自己的充電時間，也可以探索適合一起參加的版本。"));
    const scores = el("dl", "am-score-list am-detail-scores");
    for (const [rating, label] of data.dimensions) {
      scores.append(el("dt", "", label), el("dd", "", row.ratings[rating] === null ? "未評分" : row.ratings[rating] + " / 10"));
    }
    body.append(scores);
    for (const value of [row.description, row.location && "地點 · " + row.location, row.notes]) {
      if (value) body.append(el("p", "am-readable", value));
    }
    if (row.url) {
      const link = el("a", "am-external", "開啟活動網址 ↗");
      link.href = row.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      body.append(link);
    }
    const source = byId(row.sourceActivityId);
    if (source) body.append(button("原本的活動 · " + source.name, () => detail(source.id, () => detail(key, returnTo)), "am-button am-back"));
    const actions = el("div", "am-actions");
    actions.append(
      button("編輯活動", () => editActivity(key, {}, returnTo)),
      button("加入想做的事", () => addPlan(row, returnTo), "am-button am-primary"),
      button("記錄參加心得", () => recordExperience(row, returnTo))
    );
    if (result.quadrant === "recharge") {
      actions.append(button("探索社交版本", () => editActivity(null, {
        category: row.category, description: row.description, sourceActivityId: row.id
      }, () => detail(key, returnTo))));
    }
    actions.append(button("刪除活動", async () => {
      if (busy || !confirm("要刪除「" + row.name + "」和它的參加心得嗎？已建立的計畫會保留。")) return;
      const next = structuredClone($app().getContent());
      next.activityMatrix.activities = next.activityMatrix.activities.filter(item => item.id !== key);
      await persist(next, () => { chosen.delete(key); returnTo(); });
    }, "am-button am-danger"));
    body.append(actions);
    const history = el("section", "am-history");
    history.append(el("h3", "", "參加紀錄"));
    if (!row.experiences.length) history.append(el("p", "am-muted", "參加後可以記下哪些部分讓你享受、哪些互動讓你自在。"));
    for (const item of [...row.experiences].sort((a, b) => b.date.localeCompare(a.date))) {
      const note = el("article", "am-experience");
      const again = { yes: "願意再參加", maybe: "可能再參加", no: "暫時不考慮" };
      note.append(el("strong", "", item.date || "未填日期"));
      if (again[item.again]) note.append(badge(again[item.again]));
      note.append(el("p", "am-muted", data.dimensions.map(([rating, label]) => label + " " + (item.ratings[rating] ?? "未評")).join(" · ")));
      if (item.notes) note.append(el("p", "am-readable", item.notes));
      history.append(note);
    }
    body.append(history);
  }

  function ratingFields(values, refresh) {
    const wrapper = el("fieldset", "am-rating-fields");
    wrapper.append(el("legend", "", "四項評分"));
    for (const [key, label, prompt, weight] of data.dimensions) {
      const row = el("div", "am-rating");
      const range = input(values[key] ?? 5, "range");
      range.min = "0";
      range.max = "10";
      range.step = "1";
      range.id = "am-rating-" + key;
      range.setAttribute("aria-label", label + "，" + prompt);
      const name = el("label", "", label + " · " + weight + "%");
      name.htmlFor = range.id;
      const hint = el("p", "am-muted", prompt);
      const value = el("output", "", values[key] ?? "未評");
      value.htmlFor = range.id;
      const activate = button("評分", () => set(5));
      const clear = button("清除", () => set(null));
      const sync = () => {
        const unrated = values[key] === null;
        value.textContent = unrated ? "未評" : values[key];
        range.hidden = clear.hidden = unrated;
        activate.hidden = !unrated;
        range.value = values[key] ?? 5;
      };
      function set(next) {
        values[key] = next;
        dirty = true;
        sync();
        if (next === null) activate.focus();
        else if (document.activeElement !== range) range.focus();
        refresh();
      }
      range.addEventListener("input", () => set(Number(range.value)));
      const controls = el("div", "am-rating-controls");
      controls.append(activate, range, value, clear);
      row.append(name, hint, controls);
      wrapper.append(row);
      sync();
    }
    return wrapper;
  }

  function form(body, label, onCancel, submit) {
    const node = el("form", "am-form");
    const controls = el("div", "am-form-footer");
    const save = el("button", "am-button am-primary", label);
    save.type = "submit";
    const cancel = back("取消", onCancel);
    controls.append(cancel, save);
    node.addEventListener("input", () => { dirty = true; });
    node.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy) return;
      save.disabled = true;
      try {
        await submit();
      } finally {
        save.disabled = false;
      }
    });
    body.append(node);
    return { node, controls };
  }

  function validateLink(control) {
    control.setCustomValidity(control.value.trim() && !data.httpUrl(control.value) ? "請輸入以 http:// 或 https:// 開頭的網址。" : "");
    return control.reportValidity();
  }

  function editActivity(key, preset = {}, returnTo) {
    const previous = key ? byId(key) : null;
    const body = page(previous ? "編輯活動" : preset.sourceActivityId ? "探索社交版本" : "新增活動");
    const draft = data.activity(previous ? structuredClone(previous) : { ...preset, id: id() });
    const cancel = () => previous ? detail(key, returnTo) : (returnTo || (() => workspace(activeTab, true)))();
    const name = input(draft.name);
    name.required = true;
    const category = input(draft.category === "其他" ? "" : draft.category, "text", 40);
    const suggestions = el("datalist");
    suggestions.id = "am-categories";
    category.setAttribute("list", suggestions.id);
    for (const value of [...new Set([...data.categories, ...activities().map(row => row.category)])]) {
      const option = el("option");
      option.value = value;
      suggestions.append(option);
    }
    const description = textarea(draft.description, 1000);
    const notes = textarea(draft.notes);
    const location = input(draft.location, "text", 120);
    const url = input(draft.url, "url", 2048);
    url.addEventListener("input", () => url.setCustomValidity(""));
    const status = select(draft.status, Object.entries(data.statuses));
    const frequency = select(draft.frequency, Object.entries(data.frequencies));
    const favorite = input("", "checkbox");
    favorite.checked = draft.favorite;
    const { node, controls } = form(body, "儲存活動", cancel, async () => {
      if (!name.value.trim()) {
        name.setCustomValidity("請填寫活動名稱。");
        name.reportValidity();
        return;
      }
      if (!validateLink(url)) return;
      const now = new Date().toISOString();
      const next = structuredClone($app().getContent());
      const index = next.activityMatrix.activities.findIndex(row => row.id === draft.id);
      if (previous && index === -1) {
        showStatus("這項活動已不存在。可返回清單確認。", true);
        return;
      }
      const latest = next.activityMatrix.activities[index];
      const saved = data.activity({
        ...latest, ...draft, name: name.value, category: category.value, description: description.value, notes: notes.value,
        location: location.value, url: url.value, status: status.value, frequency: frequency.value, favorite: favorite.checked,
        createdAt: draft.createdAt || now, updatedAt: now, experiences: latest?.experiences || draft.experiences
      });
      if (index < 0) next.activityMatrix.activities.push(saved);
      else next.activityMatrix.activities[index] = saved;
      await persist(next, () => detail(saved.id, previous ? returnTo : () => workspace(activeTab, true)));
    });
    name.addEventListener("input", () => name.setCustomValidity(""));
    const preview = el("div", "am-score-preview");
    const score = el("p", "am-detail-score");
    score.setAttribute("aria-live", "polite");
    const plot = el("div");
    preview.append(score, plot);
    function refresh() {
      const result = evaluate(draft);
      score.textContent = (result.total === null ? result.label : result.total + " 分 · " + result.label) + " · " + quadrantName(result.quadrant);
      plot.replaceChildren(chart([{ ...draft, name: name.value || "目前活動" }], { mode: "preview" }));
    }
    const extras = el("details", "am-extras");
    extras.append(el("summary", "", "補充活動資料"), group(field("狀態", status), field("參加頻率", frequency), field("地點", location), field("網址", url)),
      field("簡介", description), field("備註", notes), field("優先關注", favorite));
    url.addEventListener("invalid", () => { extras.open = true; });
    if (previous) extras.open = Boolean(draft.location || draft.url || draft.description || draft.notes);
    const source = byId(preset.sourceActivityId);
    if (source) node.append(el("p", "am-muted", "從「" + source.name + "」建立另一個活動，請重新評估。"));
    node.append(group(field("活動名稱", name), field("探索方向", category)), suggestions, ratingFields(draft.ratings, refresh), preview, extras, controls);
    name.addEventListener("input", refresh);
    refresh();
  }

  function addPlan(row, returnTo) {
    const body = page("加入想做的事");
    const title = input(row.name);
    title.required = true;
    const date = input("", "date");
    const location = input(row.location, "text", 120);
    const url = input(row.url, "url", 2048);
    const note = textarea(row.description.slice(0, 250), 250);
    const cancel = () => detail(row.id, returnTo);
    const { node, controls } = form(body, "新增事項", cancel, async () => {
      if (!title.value.trim()) {
        title.setCustomValidity("請填寫事項名稱。");
        title.reportValidity();
        return;
      }
      if (!validateLink(url)) return;
      const next = structuredClone($app().getContent());
      const plan = {
        title: title.value.trim(), timeframe: date.value, status: date.value ? "todo" : "",
        note: [location.value.trim() && "地點 · " + location.value.trim(), note.value.trim()].filter(Boolean).join("\n").slice(0, 250),
        url: data.httpUrl(url.value), sparkId: crypto.randomUUID(), keyActions: [], sourceActivityId: row.id
      };
      if (next.plans.some(item => item.sourceActivityId === plan.sourceActivityId &&
        item.title === plan.title && item.timeframe === plan.timeframe && item.url === plan.url && item.note === plan.note)) {
        showStatus("「想做的事」已有相同的事項。可更改日期或名稱後另存。", true);
        return;
      }
      if (next.plans.length >= 30) {
        showStatus("「想做的事」已達 30 筆上限。", true);
        return;
      }
      next.plans.push(plan);
      await persist(next, cancel, "已加入「想做的事」。");
    });
    title.addEventListener("input", () => title.setCustomValidity(""));
    url.addEventListener("input", () => url.setCustomValidity(""));
    node.append(el("p", "am-muted", "來源活動 · " + row.name), group(field("事項名稱", title), field("預計日期", date), field("地點", location), field("相關網址", url)), field("備註", note), controls);
  }

  function recordExperience(row, returnTo) {
    const body = page("記錄參加心得");
    const date = input(localDay(), "date");
    date.required = true;
    const ratings = data.ratings();
    const again = select("", [["", "尚未決定"], ["yes", "願意"], ["maybe", "可能"], ["no", "暫時不考慮"]]);
    const notes = textarea("");
    notes.placeholder = "哪些部分讓我享受？以後還想參加嗎？";
    const apply = input("", "checkbox");
    const cancel = () => detail(row.id, returnTo);
    const { node, controls } = form(body, "儲存心得", cancel, async () => {
      const next = structuredClone($app().getContent());
      const target = next.activityMatrix.activities.find(item => item.id === row.id);
      if (!target) {
        showStatus("這項活動已不存在。", true);
        return;
      }
      const record = data.experience({ id: id(), date: date.value, ratings, again: again.value, notes: notes.value });
      if (apply.checked) {
        for (const [key] of data.dimensions) if (ratings[key] !== null) target.ratings[key] = ratings[key];
      }
      target.experiences.push(record);
      target.updatedAt = new Date().toISOString();
      await persist(next, cancel, "已記錄參加心得。");
    });
    node.append(el("p", "am-muted", row.name), group(field("參加日期", date), field("願意再次參加嗎？", again)),
      ratingFields(ratings, () => {}), field("心得", notes), field("將本次已填的評分套用至矩陣", apply), controls);
  }

  async function persist(next, after, message = "") {
    if (busy) return;
    busy = true;
    failure = true;
    closeButton.disabled = true;
    showStatus("儲存中…");
    try {
      const result = await $app().saveContentAuto(next);
      const retained = result.ok || result.cached;
      busy = false;
      if (retained) {
        dirty = false;
        after();
      }
      showStatus((retained && message ? message + " " : "") + result.message, !result.ok || Boolean(result.pending));
    } catch {
      showStatus("儲存失敗。請保留這個視窗並再次嘗試。", true);
    } finally {
      busy = false;
      closeButton.disabled = false;
      retry.disabled = false;
    }
  }

  window.SPARK_ACTIVITY_UI = { renderSummary, open };
})();
