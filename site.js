"use strict";

const termData = [
  ["01-05T22:10", "小寒", "winter"], ["01-20T15:30", "大寒", "winter"],
  ["02-04T09:46", "立春", "spring"], ["02-19T05:33", "雨水", "spring"],
  ["03-06T03:40", "驚蟄", "spring"], ["03-21T04:25", "春分", "spring"],
  ["04-05T08:17", "清明", "spring"], ["04-20T15:18", "穀雨", "spring"],
  ["05-06T01:25", "立夏", "summer"], ["05-21T14:18", "小滿", "summer"],
  ["06-06T05:26", "芒種", "summer"], ["06-21T22:11", "夏至", "summer"],
  ["07-07T15:37", "小暑", "summer"], ["07-23T09:05", "大暑", "summer"],
  ["08-08T01:27", "立秋", "autumn"], ["08-23T16:14", "處暑", "autumn"],
  ["09-08T04:28", "白露", "autumn"], ["09-23T14:02", "秋分", "autumn"],
  ["10-08T20:17", "寒露", "autumn"], ["10-23T23:33", "霜降", "autumn"],
  ["11-07T23:39", "立冬", "winter"], ["11-22T21:16", "小雪", "winter"],
  ["12-07T16:38", "大雪", "winter"], ["12-22T10:42", "冬至", "winter"]
];
const seasonNames = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
const legacyHeroColors = new Set(["#245849", "#174961", "#773b29", "#282e41"]);
const defaultCover = "./sample-taipei-street.jpg";
const taipei = "Asia/Taipei";
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: taipei, year: "numeric", month: "2-digit", day: "2-digit" });
const zhWeekday = new Intl.DateTimeFormat("zh-TW", { timeZone: taipei, weekday: "short" });
const enWeekday = new Intl.DateTimeFormat("en-US", { timeZone: taipei, weekday: "short" });
const enMonth = new Intl.DateTimeFormat("en-US", { timeZone: taipei, month: "short" });
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const $ = id => document.getElementById(id);
const activityData = window.SPARK_ACTIVITY_DATA;
const isPreview = window.parent !== window && location.origin !== "null" &&
  new URLSearchParams(location.search).has("preview");
function deepClone(value) {
  return value && typeof value === "object" ? JSON.parse(JSON.stringify(value)) : value;
}
let current = deepClone(window.SPARK_CONTENT);
let slideTimer;
let seasonPreview = "";
let editSelection = "";
let draggedSection = "";

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return "";
}

function imageSource(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) return "";
  if (/^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml);base64,[A-Za-z0-9+/]+=*$/i.test(trimmed)) return trimmed;
  const driveFile = trimmed.match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i) ||
    trimmed.match(/^https:\/\/drive\.google\.com\/open\?id=([A-Za-z0-9_-]+)/i);
  if (driveFile) return "https://lh3.googleusercontent.com/d/" + driveFile[1];
  const valid = safeUrl(trimmed);
  return valid || "";
}

function link(el, value) {
  el.href = safeUrl(value);
  el.target = "_blank";
  el.rel = "noopener noreferrer";
  return el;
}

function isDarkHex(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
}

function seasonFor(now) {
  const date = localDate.format(now);
  if (date.startsWith("2027-")) {
    const term = termData.findLast(([start]) => now >= new Date("2027-" + start + ":00+08:00"));
    return term ? [term[2], term[1], true] : ["winter", "冬至", true];
  }
  const month = Number(date.slice(5, 7));
  const name = month < 3 || month === 12 ? "winter" : month < 6 ? "spring" : month < 9 ? "summer" : "autumn";
  return [name, seasonNames[name] + "季", false];
}

function updateHeader() {
  const now = new Date();
  const iso = localDate.format(now);
  const [year, month, day] = iso.split("-");
  const [autoTheme, term, isSolarTerm] = seasonFor(now);
  const theme = seasonPreview || (current.autoSeason ? autoTheme : "winter");
  const hero = $("hero");
  const appearance = current.themes?.[theme] || { color: "#FFD651", image: "" };
  const rawColor = typeof appearance.color === "string" ? appearance.color.toLowerCase() : "";
  const useCustomColor = /^#[\da-f]{6}$/i.test(rawColor) && !legacyHeroColors.has(rawColor);

  hero.dataset.theme = theme;
  hero.dataset.size = current.bannerSize || "compact";
  hero.classList.toggle("moving", current.motion === true);
  if (useCustomColor) {
    hero.style.setProperty("--hero-bg", rawColor);
    hero.dataset.contrast = isDarkHex(rawColor) ? "dark" : "light";
  } else {
    hero.style.removeProperty("--hero-bg");
    delete hero.dataset.contrast;
  }

  const today = $("today");
  today.dateTime = iso;
  today.replaceChildren(
    document.createTextNode(month + " / " + day),
    element("span", "date-weekday", " " + zhWeekday.format(now))
  );

  const heroDate = $("hero-date");
  heroDate.dateTime = iso;
  heroDate.replaceChildren(
    element("span", "hero-weekday", enWeekday.format(now).toUpperCase() + "  /  "),
    document.createTextNode(enMonth.format(now).toUpperCase() + " " + day)
  );

  const tag = $("season-tag");
  if (seasonPreview) {
    tag.hidden = false;
    $("season-kicker").textContent = "季節預覽";
    $("season").textContent = seasonNames[theme] + "季";
    $("season-meta").textContent = year + "." + month + "." + day + " · " + seasonNames[theme];
    $("season-short").textContent = seasonNames[theme] + "季預覽";
  } else if (current.autoSeason) {
    tag.hidden = false;
    $("season-kicker").textContent = isSolarTerm ? "節氣" : "季節";
    $("season").textContent = term;
    $("season-meta").textContent = year + "." + month + "." + day + " · " + seasonNames[autoTheme];
    $("season-short").textContent = isSolarTerm ? seasonNames[autoTheme] + "季" : year + "." + month + "." + day;
  } else {
    tag.hidden = true;
  }

  const cover = $("cover");
  const uploaded = imageSource(appearance.image);
  const src = uploaded || defaultCover;
  if (cover.getAttribute("src") !== src) {
    cover.hidden = false;
    cover.src = src;
  }
}

function control(label, text, action) {
  const button = element("button", "icon-button", text);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.addEventListener("click", action);
  return button;
}

function appGrid(items, startIndex = 0) {
  const grid = element("div", "app-grid");
  items.forEach((app, index) => {
    if (!app.name.trim() || !safeUrl(app.url)) return;
    const tile = link(element("a", "app-tile"), app.url);
    const mark = element("span", "app-mark");
    mark.dataset.swatch = String((startIndex + index) % 4);
    mark.setAttribute("aria-hidden", "true");
    const source = imageSource(app.logo);
    if (source) {
      mark.classList.add("has-logo");
      const img = element("img");
      img.src = source;
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => {
        mark.classList.remove("has-logo");
        mark.textContent = Array.from(app.name)[0];
      });
      mark.append(img);
    } else {
      mark.textContent = Array.from(app.name)[0];
    }
    const copy = element("span", "app-copy");
    copy.append(element("strong", "", app.name));
    if (app.description.trim()) copy.append(element("small", "", app.description));
    const jump = element("span", "jump", "↗");
    jump.setAttribute("aria-hidden", "true");
    tile.append(mark, copy, jump);
    grid.append(tile);
  });
  return grid;
}

function renderApps(section, top) {
  const apps = current.apps.filter(app => app.name.trim() && safeUrl(app.url));
  if (!apps.length) {
    section.append(element("p", "empty", "App 捷徑會顯示在這裡。"));
    return;
  }
  const pinned = apps.filter(app => app.pinned);
  const initial = (pinned.length ? pinned : apps).slice(0, 6);
  const remaining = apps.filter(app => !initial.includes(app));
  section.append(appGrid(initial, 0));
  if (remaining.length) {
    const more = element("div");
    more.id = "all-apps";
    more.hidden = true;
    more.append(appGrid(remaining, initial.length));
    section.append(more);
    const toggle = element("button", "text-button", "所有 App ↗");
    toggle.type = "button";
    toggle.setAttribute("aria-controls", more.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => {
      more.hidden = !more.hidden;
      toggle.setAttribute("aria-expanded", String(!more.hidden));
      toggle.textContent = more.hidden ? "所有 App ↗" : "收合 App ↑";
    });
    top.append(toggle);
  }
}

function renderShortcuts(section) {
  const row = element("div", "shortcut-row");
  for (const entry of current.shortcuts) {
    if (entry.name.trim() && safeUrl(entry.url)) {
      row.append(link(element("a", "shortcut", entry.name + " ↗"), entry.url));
    }
  }
  if (row.childElementCount) section.append(row);
  else section.append(element("p", "empty", "常用連結會顯示在這裡。"));
}

function renderCustom(section, config) {
  if (config.body.trim()) section.append(element("p", "custom-copy", config.body));
  const row = element("div", "shortcut-row custom-links");
  for (const item of config.items) {
    if (!item.name.trim()) continue;
    if (safeUrl(item.url)) row.append(link(element("a", "shortcut", item.name + " ↗"), item.url));
    else row.append(element("span", "custom-item", item.name));
  }
  if (row.childElementCount) section.append(row);
}

function renderNotes(section, top) {
  const notes = current.notes.filter(note => note.title.trim())
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!notes.length) {
    section.append(element("p", "empty", "近期札記會顯示在這裡。"));
    return;
  }
  const body = element("article", "note");
  const list = element("ul", "note-list");
  const pagination = element("span", "pagination");
  const nav = element("div", "note-nav");
  let index = 0;
  let playing = notes.length > 1 && current.autoplay && !reducedMotion.matches && !isPreview;

  function show() {
    const note = notes[index];
    body.replaceChildren();
    if (note.date) {
      const date = element("time", "note-date", note.date.replaceAll("-", "."));
      date.dateTime = note.date;
      body.append(date);
    }
    const heading = element("h3");
    if (safeUrl(note.url)) heading.append(link(element("a", "note-title-link", note.title), note.url));
    else heading.textContent = note.title;
    body.append(heading);
    if (note.excerpt) body.append(element("p", "", note.excerpt));
    if (safeUrl(note.url)) body.append(link(element("a", "read-link", "閱讀全文 ↗"), note.url));
    pagination.textContent = (index + 1) + " / " + notes.length;

    list.replaceChildren();
    if (notes.length > 1) {
      const others = [];
      for (let offset = 1; offset <= Math.min(2, notes.length - 1); offset += 1) {
        others.push((index + offset) % notes.length);
      }
      for (const targetIndex of others) {
        const entry = notes[targetIndex];
        const li = element("li");
        const btn = element("button", "note-list-item");
        btn.type = "button";
        if (entry.date) {
          btn.append(
            element("span", "note-list-date", entry.date.slice(5).replace("-", ".")),
            element("span", "note-list-sep", "/")
          );
        }
        btn.append(element("span", "note-list-title", entry.title));
        btn.addEventListener("click", () => {
          playing = false;
          playState();
          index = targetIndex;
          show();
        });
        li.append(btn);
        list.append(li);
      }
      list.hidden = false;
    } else {
      list.hidden = true;
    }
  }

  function step(amount) {
    index = (index + amount + notes.length) % notes.length;
    show();
  }

  function playState() {
    clearInterval(slideTimer);
    play.textContent = playing ? "Ⅱ" : "▷";
    play.title = playing ? "暫停輪播" : "播放輪播";
    play.setAttribute("aria-label", play.title);
    body.setAttribute("aria-live", playing ? "off" : "polite");
    if (playing) slideTimer = setInterval(() => step(1), 9000);
  }

  const play = control("播放輪播", "▷", () => { playing = !playing; playState(); });

  function manualStep(amount) {
    playing = false;
    playState();
    step(amount);
  }

  if (notes.length > 1) {
    nav.append(
      control("上一篇札記", "‹", () => manualStep(-1)),
      pagination,
      control("下一篇札記", "›", () => manualStep(1)),
      play
    );
    top.append(nav);
    let touchStart;
    body.addEventListener("touchstart", event => {
      touchStart = [event.changedTouches[0].clientX, event.changedTouches[0].clientY];
    }, { passive: true });
    body.addEventListener("touchend", event => {
      if (!touchStart) return;
      const dx = event.changedTouches[0].clientX - touchStart[0];
      const dy = event.changedTouches[0].clientY - touchStart[1];
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) manualStep(dx < 0 ? 1 : -1);
      touchStart = null;
    }, { passive: true });
  }
  section.append(body, list);
  show();
  playState();
}

function computeWeekStatus(startDate, nowMs = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "")) {
    return { state: "unset", label: "尚未設定起始日" };
  }
  const check = new Date(startDate + "T00:00:00Z");
  if (isNaN(check) || check.toISOString().slice(0, 10) !== startDate) {
    return { state: "unset", label: "尚未設定起始日" };
  }
  const todayIso = localDate.format(new Date(nowMs));
  const todayStart = new Date(todayIso + "T00:00:00+08:00").getTime();
  const targetStart = new Date(startDate + "T00:00:00+08:00").getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86400000);
  if (diffDays < 0) {
    return { state: "upcoming", label: "距離開始還有 " + Math.abs(diffDays) + " 天" };
  }
  const weekNum = Math.floor(diffDays / 7) + 1;
  if (weekNum > 12) {
    return { state: "done", label: "12 週已完成 · 可回顧結案" };
  }
  return { state: "active", label: "第 " + weekNum + " / 12 週" };
}

function normalizeGoal12wItem(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    sparkId: src.sparkId, title: typeof src.title === "string" ? src.title : "",
    vision: typeof src.vision === "string" ? src.vision : "",
    goal: typeof src.goal === "string" ? src.goal : "",
    startDate: typeof src.startDate === "string" ? src.startDate : "",
    url: typeof src.url === "string" ? src.url : "",
    keyActions: Array.isArray(src.keyActions)
      ? src.keyActions.map(k => ({ sparkId:k?.sparkId,
          text: typeof k?.text === "string" ? k.text : "",
          cadence: typeof k?.cadence === "string" ? k.cadence : "",
          done: Boolean(k?.done)
        }))
      : [],
    actions: Array.isArray(src.actions)
      ? src.actions.map(a => ({
          text: typeof a?.text === "string" ? a.text : "",
          week: typeof a?.week === "string" ? a.week : "",
          done: Boolean(a?.done)
        }))
      : [],
    review: typeof src.review === "string" ? src.review : ""
  };
}

function normalizePlanItem(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  let keyActions = [];
  if (Array.isArray(src.keyActions)) {
    keyActions = src.keyActions.map(k => ({ sparkId:k?.sparkId,
      text: typeof k?.text === "string" ? k.text : (typeof k === "string" ? k : ""),
      done: Boolean(k?.done)
    }));
  } else if (typeof src.next === "string" && src.next.trim()) {
    keyActions = [{ text: src.next.trim(), done: false }];
  }
  const validStatuses = new Set(["", "todo", "doing", "done"]);
  return {
    sparkId: src.sparkId, title: typeof src.title === "string" ? src.title : "",
    timeframe: typeof src.timeframe === "string" ? src.timeframe : "",
    status: validStatuses.has(src.status) ? src.status : "",
    note: typeof src.note === "string" ? src.note : "",
    url: typeof src.url === "string" ? src.url : "",
    keyActions,
    ...(activityData.id(src.sourceActivityId) ? { sourceActivityId: activityData.id(src.sourceActivityId) } : {})
  };
}

function hasLegacyPlan12w(plan12w) {
  if (!plan12w || typeof plan12w !== "object") return false;
  return Boolean(
    (plan12w.vision || "").trim() ||
    (plan12w.goal || "").trim() ||
    (plan12w.startDate || "").trim() ||
    (plan12w.review || "").trim() ||
    (Array.isArray(plan12w.keyActions) && plan12w.keyActions.some(k => (k?.text || "").trim())) ||
    (Array.isArray(plan12w.actions) && plan12w.actions.some(a => (a?.text || "").trim()))
  );
}

function ensureContentSchema(raw) {
  if (!raw || typeof raw !== "object") return raw;
  const hadGoalsKey = Array.isArray(raw.goals12w);
  raw.goals12w = hadGoalsKey ? raw.goals12w.map(normalizeGoal12wItem) : [];

  if (!hadGoalsKey && Array.isArray(raw.plans)) {
    for (const plan of raw.plans) {
      if (hasLegacyPlan12w(plan?.plan12w)) {
        raw.goals12w.push(normalizeGoal12wItem({
          ...plan.plan12w,
          title: (plan.title || "").trim() || (plan.plan12w.goal || "").trim() || "12 週目標",
          url: plan.url || ""
        }));
      }
    }
  }

  raw.plans = Array.isArray(raw.plans) ? raw.plans.map(normalizePlanItem) : [];
  window.identifySparkRows(raw);
  raw.sections = Array.isArray(raw.sections) ? raw.sections : [];
  if (!raw.sections.some(sec => sec && sec.id === "goals12w")) {
    const entry = {
      id: "goals12w",
      title: "12 週一年目標",
      visible: true,
      tone: "paper",
      width: "full"
    };
    const plansIdx = raw.sections.findIndex(sec => sec && sec.id === "plans");
    if (plansIdx >= 0) raw.sections.splice(plansIdx, 0, entry);
    else raw.sections.push(entry);
  }
  return activityData.upgrade(raw);
}

function countGoal12w(goal) {
  const keys = (Array.isArray(goal?.keyActions) ? goal.keyActions : []).filter(k => (k?.text || "").trim());
  const acts = (Array.isArray(goal?.actions) ? goal.actions : []).filter(a => (a?.text || "").trim());
  const keysDone = keys.filter(i => i.done).length;
  const actsDone = acts.filter(i => i.done).length;
  const total = keys.length + acts.length;
  const done = keysDone + actsDone;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { keys, keysTotal: keys.length, keysDone, actsTotal: acts.length, actsDone, total, done, pct };
}

function renderGoals12w(section, top) {
  const addBtn = element("button", "text-button", "+ 新增目標");
  addBtn.type = "button";
  addBtn.addEventListener("click", () => {
    if (isPreview) notifyEditor("spark-select", { id: "goals12w" });
    else window.dispatchEvent(new CustomEvent("spark-open-goal12w", { detail: { index: -1 } }));
  });
  top.append(addBtn);

  const goals = (current.goals12w || []).filter(g => (g.title || "").trim());
  if (!goals.length) {
    const emptyWrap = element("div", "goal12w-empty");
    emptyWrap.append(element("p", "empty", "把今年最重要的 1–3 個目標獨立拆成 12 週計畫，各自追蹤週次與執行率。"));
    const cta = element("button", "goal12w-empty-cta", "+ 建立第一個 12 週目標");
    cta.type = "button";
    cta.addEventListener("click", () => {
      if (isPreview) notifyEditor("spark-select", { id: "goals12w" });
      else window.dispatchEvent(new CustomEvent("spark-open-goal12w", { detail: { index: -1 } }));
    });
    emptyWrap.append(cta);
    section.append(emptyWrap);
    return;
  }

  const grid = element("div", "goal12w-grid");
  goals.forEach(goal => {
    const goalIndex = current.goals12w.indexOf(goal);
    const stats = countGoal12w(goal);
    const week = computeWeekStatus(goal.startDate);

    const card = element("article", "goal12w-card");
    card.dataset.state = week.state;

    const topRow = element("div", "goal12w-card-top");
    const badge = element("span", "goal12w-week-badge", week.label);
    badge.dataset.state = week.state;
    const pctEl = element("span", "goal12w-pct", stats.total ? stats.pct + "%" : "未拆解");
    topRow.append(badge, pctEl);

    const head = element("div", "goal12w-card-head");
    const titleBtn = element("button", "goal12w-title-btn", goal.title);
    titleBtn.type = "button";
    titleBtn.setAttribute("aria-label", "開啟「" + goal.title + "」的 12 週計畫");
    titleBtn.addEventListener("click", () => {
      if (isPreview) notifyEditor("spark-select", { id: "goals12w" });
      else window.dispatchEvent(new CustomEvent("spark-open-goal12w", { detail: { index: goalIndex } }));
    });
    head.append(titleBtn);
    if (safeUrl(goal.url)) {
      const ext = link(element("a", "plan-ext-link", "↗"), goal.url);
      ext.title = "開啟相關網址";
      ext.setAttribute("aria-label", "開啟「" + goal.title + "」的相關網址");
      head.append(ext);
    }

    card.append(topRow, head);
    if ((goal.goal || "").trim()) {
      card.append(element("p", "goal12w-summary", goal.goal));
    }

    const track = element("div", "goal12w-track");
    const fill = element("div", "goal12w-fill");
    fill.style.width = stats.pct + "%";
    track.append(fill);
    card.append(track);

    if (stats.keys.length) {
      const previewList = element("ul", "goal12w-key-preview");
      stats.keys.slice(0, 3).forEach(item => {
        const li = element("li", item.done ? "is-done" : "");
        li.append(
          element("span", "goal12w-check-mark", item.done ? "☑" : "☐"),
          element("span", "goal12w-key-text", item.text)
        );
        if ((item.cadence || "").trim()) {
          li.append(element("span", "goal12w-cadence", item.cadence));
        }
        previewList.append(li);
      });
      card.append(previewList);
    }

    const foot = element("div", "goal12w-card-foot");
    const statText = stats.total
      ? `關鍵 ${stats.keysDone}/${stats.keysTotal} · 行動 ${stats.actsDone}/${stats.actsTotal}`
      : "點擊開始拆解關鍵行動與 W1–W12";
    foot.append(element("span", "goal12w-stat", statText));
    const openChip = element("button", "goal12w-open-chip", "開啟 12 週計畫 →");
    openChip.type = "button";
    openChip.addEventListener("click", () => {
      if (isPreview) notifyEditor("spark-select", { id: "goals12w" });
      else window.dispatchEvent(new CustomEvent("spark-open-goal12w", { detail: { index: goalIndex } }));
    });
    foot.append(openChip);
    card.append(foot);

    grid.append(card);
  });
  section.append(grid);
}

const PLAN_STATUS_LABELS = { todo: "準備中", doing: "進行中", done: "已完成" };

function renderPlans(section, top) {
  const rightWrap = element("div", "plan-top-actions");
  const syncHint = element("span", "plan-sync-hint", "");
  syncHint.setAttribute("role", "status");
  syncHint.setAttribute("aria-live", "polite");
  const manageBtn = element("button", "text-button", "+ 新增事項");
  manageBtn.type = "button";
  manageBtn.addEventListener("click", () => {
    if (isPreview) notifyEditor("spark-select", { id: "plans" });
    else window.dispatchEvent(new CustomEvent("spark-open-cloud-editor", { detail: { tab: "plans" } }));
  });
  rightWrap.append(syncHint, manageBtn);
  top.append(rightWrap);

  const plans = (current.plans || []).filter(plan => (plan.title || "").trim());
  if (!plans.length) {
    section.append(element("p", "empty", "想做的事、預計執行時間和關鍵行動會顯示在這裡。"));
    return;
  }

  let hintTimer;
  function flashSyncHint(text, isError = false) {
    clearTimeout(hintTimer);
    syncHint.textContent = text;
    syncHint.dataset.error = String(Boolean(isError));
    if (!isError && text) {
      hintTimer = setTimeout(() => { syncHint.textContent = ""; }, 3200);
    }
  }

  const list = element("ul", "plan-list");
  plans.forEach(plan => {
    const actions = (Array.isArray(plan.keyActions) ? plan.keyActions : []).filter(a => (a?.text || "").trim());
    const doneCount = actions.filter(a => a.done).length;
    const allDone = actions.length > 0 && doneCount === actions.length;
    const effectiveStatus = plan.status || (allDone ? "done" : "");

    const row = element("li", "plan-item" + (effectiveStatus === "done" ? " is-complete" : ""));
    const head = element("div", "plan-head");
    if (safeUrl(plan.url)) {
      head.append(link(element("a", "plan-title-link", plan.title), plan.url));
      const ext = link(element("a", "plan-ext-link", "↗"), plan.url);
      ext.title = "開啟相關網址";
      ext.setAttribute("aria-label", "開啟「" + plan.title + "」的相關網址");
      head.append(ext);
    } else {
      head.append(element("strong", "plan-title", plan.title));
    }
    row.append(head);

    const meta = element("div", "plan-meta");
    if ((plan.timeframe || "").trim()) {
      meta.append(element("span", "plan-timeframe", "預計 · " + plan.timeframe.trim()));
    }
    const statusChip = element("span", "plan-status-pill");
    function updateStatusChip() {
      const d = actions.filter(a => a.done).length;
      const doneAll = actions.length > 0 && d === actions.length;
      const eff = plan.status || (doneAll ? "done" : "");
      row.classList.toggle("is-complete", eff === "done");
      statusChip.dataset.status = eff || "progress";
      const label = PLAN_STATUS_LABELS[eff] || "";
      if (label && actions.length) statusChip.textContent = `${label} · ${d}/${actions.length}`;
      else if (label) statusChip.textContent = label;
      else if (actions.length) statusChip.textContent = `行動 ${d}/${actions.length}`;
      else statusChip.textContent = "";
      statusChip.hidden = !statusChip.textContent;
    }
    updateStatusChip();
    if (!statusChip.hidden || meta.childElementCount) {
      meta.append(statusChip);
      row.append(meta);
    }

    if ((plan.note || "").trim()) {
      row.append(element("p", "plan-note", plan.note));
    }
    const source = current.activityMatrix.activities.find(activity => activity.id === plan.sourceActivityId);
    if (source && !isPreview) {
      const sourceLink = element("button", "text-button am-plan-source", "來源活動 · " + source.name);
      sourceLink.type = "button";
      sourceLink.addEventListener("click", () => window.SPARK_ACTIVITY_UI.open(source.id));
      row.append(sourceLink);
    }

    if (!isPreview) {
      const open=element("button","text-button sc-entry","◇ 企劃畫布");
      open.onclick=()=>window.sparkCanvas("plans",plan);
      row.append(open);
    }
    if (actions.length) {
      const actionList = element("ul", "plan-actions-list");
      actions.forEach(action => {
        const li = element("li", "plan-action-row" + (action.done ? " is-done" : ""));
        const label = element("label", "plan-action-label");
        const cb = element("input");
        cb.type = "checkbox";
        cb.checked = Boolean(action.done);
        cb.disabled = isPreview;
        cb.addEventListener("change", async () => {
          action.done = cb.checked;
          li.classList.toggle("is-done", action.done);
          updateStatusChip();
          if (isPreview) return;
          flashSyncHint("儲存中…");
          const res = await saveContentAuto(current, { rerender: false });
          flashSyncHint(res.syncedCloud ? "已同步 ✓" : res.ok ? "已存本機" : "本機已更新（雲端同步失敗）", !res.ok);
        });
        label.append(cb, element("span", "plan-action-text", action.text));
        li.append(label);
        actionList.append(li);
      });
      row.append(actionList);
    } else {
      row.append(element("p", "plan-no-action", "尚未填寫關鍵行動"));
    }

    list.append(row);
  });
  section.append(list);
}

function render() {
  clearInterval(slideTimer);
  const siteTitle = current.title || "2027 Spark";
  document.title = siteTitle;
  $("title").textContent = siteTitle;
  $("foot-title").textContent = siteTitle;
  $("brand").textContent = siteTitle.replace(/^2027\s+/i, "") || siteTitle;
  $("subtitle").textContent = current.subtitle || "";
  updateHeader();

  const nav = $("quick-nav");
  nav.replaceChildren();
  const container = $("sections");
  container.dataset.layout = current.layout || "columns";
  container.replaceChildren();

  const renderers = {
    apps: renderApps, shortcuts: renderShortcuts, notes: renderNotes, goals12w: renderGoals12w,
    plans: renderPlans,
    activityMatrix: panel => window.SPARK_ACTIVITY_UI.renderSummary(panel, current.activityMatrix, isPreview)
  };
  for (const section of current.sections) {
    if (!section.visible) continue;
    if (section.kind !== "links" && !renderers[section.id]) continue;
    const panel = element("section", "panel " + (section.kind === "links" ? "panel-custom" : "panel-" + section.id));
    panel.dataset.tone = section.tone || "paper";
    panel.dataset.width = section.width || "auto";
    panel.dataset.section = section.id;
    const top = element("div", "panel-heading");
    const heading = element("h2", "", section.title);
    heading.id = "section-" + section.id;
    panel.setAttribute("aria-labelledby", heading.id);
    top.append(heading);
    panel.append(top);
    if (section.kind === "links") renderCustom(panel, section);
    else renderers[section.id](panel, top);
    container.append(panel);

    if (section.id !== "shortcuts" && nav.childElementCount < 4) {
      const jumpLink = element("a", "", section.title);
      jumpLink.href = "#" + heading.id;
      nav.append(jumpLink);
    }

    if (isPreview) editSection(panel, top, section.id);
  }
  if (isPreview) {
    $("hero").classList.toggle("edit-selected", editSelection === "banner");
  }
}

function notifyEditor(type, payload) {
  window.parent.postMessage({ type, ...payload }, location.origin);
}

function editSection(panel, top, id) {
  panel.classList.toggle("edit-selected", editSelection === id);
  const edit = element("button", "preview-edit", "編輯");
  edit.type = "button";
  edit.setAttribute("aria-label", "編輯" + top.querySelector("h2").textContent);
  edit.title = "點擊編輯，拖曳調整區塊順序";
  edit.draggable = true;
  edit.addEventListener("click", () => notifyEditor("spark-select", { id }));
  edit.addEventListener("dragstart", event => {
    draggedSection = id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  });
  edit.addEventListener("dragend", () => {
    draggedSection = "";
    document.querySelectorAll(".drop-zone").forEach(node => node.classList.remove("drop-zone"));
  });
  panel.addEventListener("dragover", event => {
    if (!draggedSection || draggedSection === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    panel.classList.add("drop-zone");
  });
  panel.addEventListener("dragleave", event => {
    if (!panel.contains(event.relatedTarget)) panel.classList.remove("drop-zone");
  });
  panel.addEventListener("drop", event => {
    if (!draggedSection || draggedSection === id) return;
    event.preventDefault();
    panel.classList.remove("drop-zone");
    notifyEditor("spark-move", { from: draggedSection, to: id });
    draggedSection = "";
  });
  top.append(edit);
}

$("cover").addEventListener("error", () => {
  const cover = $("cover");
  if (cover.getAttribute("src") !== defaultCover) {
    cover.src = defaultCover;
  } else {
    cover.hidden = true;
  }
});

if (isPreview) {
  document.body.classList.add("editing");
  const bannerEdit = element("button", "preview-edit hero-edit", "編輯橫幅");
  bannerEdit.type = "button";
  bannerEdit.addEventListener("click", () => notifyEditor("spark-select", { id: "banner" }));
  $("hero").append(bannerEdit);
}

const CLOUD_API_KEY = "spark-cloud-api";
const CLOUD_CACHE_KEY = "spark-cloud-cache";
const CLOUD_UPDATED_KEY = "spark-cloud-updated";
const CLOUD_PASS_KEY = "spark-cloud-password";

function computeStaticFingerprint(raw) {
  try {
    if (!raw) return "";
    return [
      raw.title || "",
      (raw.sections || []).map(s => s.id).join(","),
      (raw.apps || []).length,
      (raw.notes || []).length,
      (raw.goals12w || []).length,
      (raw.plans || []).length
    ].join("|");
  } catch {
    return "";
  }
}
const STATIC_FINGERPRINT = computeStaticFingerprint(window.SPARK_CONTENT);

function getCloudApiUrl() {
  try {
    const saved = localStorage.getItem(CLOUD_API_KEY);
    if (saved) return saved;
  } catch {}
  return safeUrl(window.SPARK_CONTENT?.cloudApiUrl || "");
}

function setCloudApiUrl(value) {
  const clean = safeUrl((value || "").trim());
  try {
    if (clean) localStorage.setItem(CLOUD_API_KEY, clean);
    else localStorage.removeItem(CLOUD_API_KEY);
  } catch {}
  return clean;
}

function getCloudPassword() {
  try { return localStorage.getItem(CLOUD_PASS_KEY) || ""; } catch { return ""; }
}

function saveCloudCache(apiUrl, data, updatedAt, pending = false) {
  try {
    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify({
      apiUrl: apiUrl || "",
      staticFp: STATIC_FINGERPRINT,
      content: data,
      pending
    }));
    if (updatedAt) localStorage.setItem(CLOUD_UPDATED_KEY, updatedAt);
    return true;
  } catch {
    return false;
  }
}

function readCloudCache(apiUrl) {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUD_CACHE_KEY) || "null");
    if (!parsed || !parsed.content || !Array.isArray(parsed.content.sections)) return null;
    if (apiUrl) {
      return parsed.apiUrl === apiUrl ? parsed : null;
    }
    if (!parsed.apiUrl && parsed.staticFp === STATIC_FINGERPRINT) {
      return parsed;
    }
  } catch {}
  return null;
}

let contentWrite = Promise.resolve();
let contentSaveVersion = 0;

function saveContentAuto(nextContent, options) {
  const source = deepClone(nextContent);
  contentSaveVersion++;
  const job = contentWrite.then(() => writeContentAuto(source, options));
  contentWrite = job.catch(() => {});
  return job;
}

async function writeContentAuto(source, { rerender = true } = {}) {
  const content = ensureContentSchema(source);
  function updateView() {
    if (!rerender) return;
    current = content;
    render();
  }
  const apiUrl = getCloudApiUrl();
  const password = getCloudPassword();

  if (apiUrl && password) {
    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "save", password, content })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "雲端寫入失敗");
      saveCloudCache(apiUrl, content, data.updatedAt || new Date().toISOString());
      updateView();
      return { ok: true, syncedCloud: true, message: "已儲存並同步到 Google 試算表！" };
    } catch (err) {
      const cached = saveCloudCache(apiUrl, content, "", true);
      if (cached) updateView();
      return { ok: false, cached, syncedCloud: false, message: (cached ? "已保存在此裝置，雲端同步失敗。" : "雲端與瀏覽器皆未儲存。") + (err.message || "請檢查設定") };
    }
  }

  const cached = saveCloudCache(apiUrl, content, "", Boolean(apiUrl));
  if (!cached) return { ok: false, cached, syncedCloud: false, message: "無法寫入瀏覽器。請確認瀏覽器允許儲存資料且有足夠空間。" };
  updateView();
  if (apiUrl) return { ok: true, cached, pending: true, syncedCloud: false, message: "已儲存於此裝置。請在「雲端編輯」設定密碼後重試同步。" };
  return { ok: true, cached, syncedCloud: false, message: "已儲存於此裝置。" };
}

async function syncFromCloud() {
  const apiUrl = getCloudApiUrl();
  if (!apiUrl) return { ok: false, unconfigured: true };
  if (readCloudCache(apiUrl)?.pending) return { ok: false, pending: true };
  const saveVersion = contentSaveVersion;
  const sep = apiUrl.includes("?") ? "&" : "?";
  const response = await fetch(apiUrl + sep + "action=get&t=" + Date.now(), { cache: "no-store" });
  const data = await response.json();
  if (!data.ok) throw new Error(data.error || "無法讀取雲端資料");
  if (saveVersion !== contentSaveVersion || apiUrl !== getCloudApiUrl() || readCloudCache(apiUrl)?.pending) {
    return { ok: false, pending: true };
  }
  if (data.hasData && data.content && Array.isArray(data.content.sections)) {
    current = ensureContentSchema(data.content);
    saveCloudCache(apiUrl, current, data.updatedAt || "");
    render();
  }
  return data;
}

if (!isPreview) {
  const params = new URLSearchParams(location.search);
  const apiParam = params.get("api");
  if (apiParam && safeUrl(apiParam)) {
    setCloudApiUrl(apiParam);
    params.delete("api");
    const nextUrl = location.pathname + (params.toString() ? "?" + params.toString() : "") + location.hash;
    try { history.replaceState(null, "", nextUrl); } catch {}
  }
  const activeApi = getCloudApiUrl();
  const cached = readCloudCache(activeApi);
  if (cached) current = cached.content;
}

current = ensureContentSchema(current);

window.SPARK_APP = {
  isPreview,
  ensureSchema: ensureContentSchema,
  computeWeekStatus,
  saveContentAuto,
  hasPendingSync: () => Boolean(readCloudCache(getCloudApiUrl())?.pending),
  getContent: () => current,
  setContent: (next, { cache = false, updatedAt = "" } = {}) => {
    current = ensureContentSchema(deepClone(next));
    if (cache) {
      contentSaveVersion++;
      saveCloudCache(getCloudApiUrl(), current, updatedAt);
    }
    render();
  },
  setSeasonPreview: season => {
    seasonPreview = season || "";
    updateHeader();
  },
  getApiUrl: getCloudApiUrl,
  setApiUrl: setCloudApiUrl,
  getUpdatedAt: () => { try { return localStorage.getItem(CLOUD_UPDATED_KEY) || ""; } catch { return ""; } },
  syncFromCloud
};

render();
if (!isPreview && getCloudApiUrl()) {
  syncFromCloud().catch(() => {});
}
setInterval(updateHeader, 30000);
reducedMotion.addEventListener("change", render);

if (isPreview) {
  addEventListener("message", event => {
    if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== "spark-preview") return;
    current = ensureContentSchema(event.data.content);
    seasonPreview = event.data.season;
    editSelection = event.data.selection;
    render();
  });
  addEventListener("click", event => {
    const anchor = event.target.closest("a:not(.skip)");
    if (anchor) event.preventDefault();
    if (event.target.closest("button, input, label, .skip")) return;
    const section = event.target.closest("[data-section]");
    if (section) notifyEditor("spark-select", { id: section.dataset.section });
    else if (event.target.closest("#hero")) notifyEditor("spark-select", { id: "banner" });
  });
}
