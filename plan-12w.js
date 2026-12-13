"use strict";

(() => {
  const app = window.SPARK_APP;
  if (!app || app.isPreview) return;

  const PASS_KEY = "spark-cloud-password";
  const WEEKS = ["", "W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10", "W11", "W12"];

  let overlay;
  let modal;
  let titleEl;
  let weekBadgeEl;
  let progressLabelEl;
  let progressFillEl;
  let bodyEl;
  let statusEl;
  let saveBtn;

  let activeIndex = -1;
  let draft12w = null;
  let dirty = false;
  let saving = false;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function normalize12w(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      vision: typeof src.vision === "string" ? src.vision : "",
      goal: typeof src.goal === "string" ? src.goal : "",
      startDate: typeof src.startDate === "string" ? src.startDate : "",
      keyActions: Array.isArray(src.keyActions)
        ? src.keyActions.map(k => ({
            text: typeof k?.text === "string" ? k.text : "",
            cadence: typeof k?.cadence === "string" ? k.cadence : "",
            done: Boolean(k?.done)
          })).filter(k => k.text.trim())
        : [],
      actions: Array.isArray(src.actions)
        ? src.actions.map(a => ({
            text: typeof a?.text === "string" ? a.text : "",
            week: typeof a?.week === "string" ? a.week : "",
            done: Boolean(a?.done)
          })).filter(a => a.text.trim())
        : [],
      review: typeof src.review === "string" ? src.review : ""
    };
  }

  function computeWeekBadge(startDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "")) return "12 週一年計畫";
    const start = new Date(startDate + "T00:00:00+08:00");
    if (isNaN(start)) return "12 週一年計畫";
    const diffDays = Math.floor((Date.now() - start.getTime()) / 86400000);
    if (diffDays < 0) return `距離開始還有 ${Math.abs(diffDays)} 天`;
    const weekNum = Math.floor(diffDays / 7) + 1;
    if (weekNum > 12) return "12 週已完成 · 可回顧結案";
    return `第 ${weekNum} / 12 週`;
  }

  function setStatus(msg, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.dataset.error = String(Boolean(isError));
  }

  function updateSummaryBar() {
    if (!draft12w) return;
    weekBadgeEl.textContent = computeWeekBadge(draft12w.startDate);
    const total = draft12w.keyActions.length + draft12w.actions.length;
    const done = draft12w.keyActions.filter(i => i.done).length + draft12w.actions.filter(i => i.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    progressLabelEl.textContent = total ? `執行率 ${pct}%（已完成 ${done} / ${total} 項）` : "尚未新增行動，從下方開始拆解";
    progressFillEl.style.width = pct + "%";
    saveBtn.disabled = saving || !dirty;
  }

  function markDirty() {
    dirty = true;
    updateSummaryBar();
    if (!saving) setStatus("有尚未儲存的變更");
  }

  function getPassword() {
    try { return localStorage.getItem(PASS_KEY) || ""; } catch { return ""; }
  }

  async function savePlan() {
    if (activeIndex < 0 || !draft12w) return;
    const content = app.getContent();
    if (!content?.plans?.[activeIndex]) return;

    saving = true;
    saveBtn.disabled = true;
    content.plans[activeIndex].plan12w = normalize12w(draft12w);

    const apiUrl = app.getApiUrl();
    const password = getPassword();

    if (apiUrl && password) {
      setStatus("正在同步到 Google 試算表…");
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "save", password, content })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || "雲端寫入失敗");
        app.setContent(content, { cache: true, updatedAt: data.updatedAt || new Date().toISOString() });
        dirty = false;
        setStatus("已儲存並同步到 Google 試算表！");
      } catch (err) {
        app.setContent(content, { cache: true });
        setStatus("本機已更新，但雲端同步失敗：" + (err.message || "請檢查設定"), true);
      }
    } else {
      app.setContent(content, { cache: true });
      dirty = false;
      setStatus("已儲存於本機瀏覽器（設定右上角「雲端編輯」即可同步 Google 試算表）");
    }

    saving = false;
    updateSummaryBar();
  }

  function renderBody() {
    bodyEl.replaceChildren();
    if (!draft12w) return;

    // 1. 目標與願景
    const goalSec = el("section", "p12-card");
    goalSec.append(el("h3", "p12-card-title", "01 / 12 週目標與願景"));

    const goalField = el("label", "p12-field");
    const goalInput = el("input");
    goalInput.type = "text";
    goalInput.placeholder = "12 週後要達成的具體量化成果（例如：完成 12 次街拍並整理成作品集）";
    goalInput.value = draft12w.goal;
    goalInput.maxLength = 200;
    goalInput.addEventListener("input", () => { draft12w.goal = goalInput.value; markDirty(); });
    goalField.append(el("span", "", "12 週目標（Goal）"), goalInput);

    const metaRow = el("div", "p12-two-col");
    const visionField = el("label", "p12-field");
    const visionInput = el("input");
    visionInput.type = "text";
    visionInput.placeholder = "為什麼這件事對我很重要？";
    visionInput.value = draft12w.vision;
    visionInput.maxLength = 200;
    visionInput.addEventListener("input", () => { draft12w.vision = visionInput.value; markDirty(); });
    visionField.append(el("span", "", "願景（Vision）"), visionInput);

    const startField = el("label", "p12-field");
    const startInput = el("input");
    startInput.type = "date";
    startInput.value = draft12w.startDate;
    startInput.addEventListener("change", () => { draft12w.startDate = startInput.value; markDirty(); });
    startField.append(el("span", "", "12 週起始日"), startInput);

    metaRow.append(visionField, startField);
    goalSec.append(goalField, metaRow);
    bodyEl.append(goalSec);

    // 2. 關鍵行動 (Key Actions / Lead Indicators)
    const keySec = el("section", "p12-card p12-card-key");
    keySec.append(
      el("h3", "p12-card-title", "02 / 關鍵行動（Key Actions · 每週領先指標）"),
      el("p", "p12-subhint", "只挑 1–3 個每週一定要做到、最能推動目標的核心習慣或高槓桿行動。")
    );

    const keyList = el("ul", "p12-list");
    if (!draft12w.keyActions.length) {
      keyList.append(el("li", "p12-empty", "尚未加入關鍵行動，從下方新增第一項。"));
    } else {
      draft12w.keyActions.forEach((item, idx) => {
        const li = el("li", "p12-row" + (item.done ? " is-done" : ""));
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = item.done;
        cb.setAttribute("aria-label", "完成關鍵行動：" + item.text);
        cb.addEventListener("change", () => {
          item.done = cb.checked;
          li.classList.toggle("is-done", item.done);
          markDirty();
        });
        const textWrap = el("div", "p12-row-text");
        textWrap.append(el("span", "p12-item-name", item.text));
        if (item.cadence) textWrap.append(el("span", "p12-tag", item.cadence));
        const del = el("button", "p12-del", "✕");
        del.type = "button";
        del.setAttribute("aria-label", "移除");
        del.addEventListener("click", () => {
          draft12w.keyActions.splice(idx, 1);
          markDirty();
          renderBody();
        });
        li.append(cb, textWrap, del);
        keyList.append(li);
      });
    }

    const keyForm = el("form", "p12-add-form");
    const keyInput = el("input");
    keyInput.type = "text";
    keyInput.placeholder = "新增關鍵行動（例如：每週六外出街拍 1 小時）";
    keyInput.maxLength = 120;
    const cadenceInput = el("input", "p12-cadence-input");
    cadenceInput.type = "text";
    cadenceInput.placeholder = "頻率（如 每週3次）";
    cadenceInput.maxLength = 24;
    const keyAddBtn = el("button", "p12-add-btn", "+ 加入");
    keyAddBtn.type = "submit";
    keyForm.addEventListener("submit", e => {
      e.preventDefault();
      const val = keyInput.value.trim();
      if (!val) return;
      draft12w.keyActions.push({ text: val, cadence: cadenceInput.value.trim(), done: false });
      markDirty();
      renderBody();
    });
    keyForm.append(keyInput, cadenceInput, keyAddBtn);
    keySec.append(keyList, keyForm);
    bodyEl.append(keySec);

    // 3. 所有行動 (All Actions / Tactics)
    const actSec = el("section", "p12-card");
    actSec.append(
      el("h3", "p12-card-title", "03 / 所有行動（All Actions · 步驟拆解）"),
      el("p", "p12-subhint", "把達成目標需要完成的所有具體步驟列出來，並安排到 W1–W12。")
    );

    const actList = el("ul", "p12-list");
    if (!draft12w.actions.length) {
      actList.append(el("li", "p12-empty", "尚未拆解具體行動，從下方新增步驟。"));
    } else {
      draft12w.actions.forEach((item, idx) => {
        const li = el("li", "p12-row" + (item.done ? " is-done" : ""));
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = item.done;
        cb.setAttribute("aria-label", "完成行動：" + item.text);
        cb.addEventListener("change", () => {
          item.done = cb.checked;
          li.classList.toggle("is-done", item.done);
          markDirty();
        });
        const textWrap = el("div", "p12-row-text");
        if (item.week) textWrap.append(el("span", "p12-week-pill", item.week));
        textWrap.append(el("span", "p12-item-name", item.text));
        const del = el("button", "p12-del", "✕");
        del.type = "button";
        del.setAttribute("aria-label", "移除");
        del.addEventListener("click", () => {
          draft12w.actions.splice(idx, 1);
          markDirty();
          renderBody();
        });
        li.append(cb, textWrap, del);
        actList.append(li);
      });
    }

    const actForm = el("form", "p12-add-form");
    const weekSel = el("select", "p12-week-select");
    for (const w of WEEKS) {
      const opt = el("option", "", w || "週次");
      opt.value = w;
      weekSel.append(opt);
    }
    const actInput = el("input");
    actInput.type = "text";
    actInput.placeholder = "新增一個具體行動步驟…";
    actInput.maxLength = 140;
    const actAddBtn = el("button", "p12-add-btn", "+ 加入");
    actAddBtn.type = "submit";
    actForm.addEventListener("submit", e => {
      e.preventDefault();
      const val = actInput.value.trim();
      if (!val) return;
      draft12w.actions.push({ text: val, week: weekSel.value, done: false });
      markDirty();
      renderBody();
    });
    actForm.append(weekSel, actInput, actAddBtn);
    actSec.append(actList, actForm);
    bodyEl.append(actSec);

    // 4. 週回顧 (Weekly Review)
    const revSec = el("section", "p12-card");
    revSec.append(el("h3", "p12-card-title", "04 / 週回顧備忘（Weekly Review）"));
    const revInput = el("textarea", "p12-review");
    revInput.placeholder = "記下這週做得好的地方、卡關原因，以及下週要微調的一件事…";
    revInput.value = draft12w.review;
    revInput.maxLength = 1000;
    revInput.addEventListener("input", () => { draft12w.review = revInput.value; markDirty(); });
    revSec.append(revInput);
    bodyEl.append(revSec);
  }

  function buildModal() {
    overlay = el("div", "p12-overlay");
    overlay.hidden = true;
    overlay.addEventListener("click", e => {
      if (e.target === overlay) closeModal();
    });

    modal = el("div", "p12-modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "p12-title");

    const head = el("div", "p12-head");
    const headLeft = el("div", "p12-head-left");
    weekBadgeEl = el("span", "p12-week-badge", "12 週一年計畫");
    titleEl = el("h2", "p12-title", "");
    titleEl.id = "p12-title";
    headLeft.append(weekBadgeEl, titleEl);

    const closeBtn = el("button", "p12-close", "關閉 ✕");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", closeModal);
    head.append(headLeft, closeBtn);

    const progressBarWrap = el("div", "p12-progress-wrap");
    progressLabelEl = el("span", "p12-progress-label", "");
    const track = el("div", "p12-progress-track");
    progressFillEl = el("div", "p12-progress-fill");
    track.append(progressFillEl);
    progressBarWrap.append(progressLabelEl, track);

    bodyEl = el("div", "p12-body");

    const foot = el("div", "p12-foot");
    statusEl = el("p", "p12-status", "");
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    saveBtn = el("button", "p12-save-btn", "儲存 12 週計畫");
    saveBtn.type = "button";
    saveBtn.disabled = true;
    saveBtn.addEventListener("click", savePlan);
    foot.append(statusEl, saveBtn);

    modal.append(head, progressBarWrap, bodyEl, foot);
    overlay.append(modal);
    document.body.append(overlay);

    addEventListener("keydown", e => {
      if (e.key === "Escape" && overlay && !overlay.hidden) closeModal();
    });
  }

  function syncViewportHeight() {
    if (!overlay || overlay.hidden || !window.visualViewport) return;
    if (window.matchMedia("(max-width: 700px)").matches) {
      overlay.style.height = Math.round(window.visualViewport.height) + "px";
      overlay.style.top = Math.round(window.visualViewport.offsetTop) + "px";
      modal.style.height = Math.round(window.visualViewport.height) + "px";
    } else {
      overlay.style.removeProperty("height");
      overlay.style.removeProperty("top");
      modal.style.removeProperty("height");
    }
  }

  function openModal(index) {
    const content = app.getContent();
    const plan = content?.plans?.[index];
    if (!plan) return;
    if (!overlay) {
      buildModal();
      window.visualViewport?.addEventListener("resize", syncViewportHeight);
      window.visualViewport?.addEventListener("scroll", syncViewportHeight);
    }
    activeIndex = index;
    draft12w = normalize12w(plan.plan12w);
    dirty = false;
    titleEl.textContent = plan.title;
    setStatus("可直接勾選或新增行動，完成後按右側按鈕儲存。");
    renderBody();
    updateSummaryBar();
    overlay.hidden = false;
    document.body.classList.add("modal-open");
    syncViewportHeight();
  }

  function closeModal() {
    if (dirty && !confirm("這份 12 週計畫有尚未儲存的變更，確定要放棄並關閉嗎？")) return;
    dirty = false;
    activeIndex = -1;
    if (overlay) {
      overlay.hidden = true;
      overlay.style.removeProperty("height");
      overlay.style.removeProperty("top");
      modal.style.removeProperty("height");
    }
    if (!document.querySelector(".ce-drawer:not([hidden])")) {
      document.body.classList.remove("modal-open");
    }
  }

  window.addEventListener("spark-open-plan", event => {
    const idx = event.detail?.index;
    if (typeof idx === "number") openModal(idx);
  });
})();
