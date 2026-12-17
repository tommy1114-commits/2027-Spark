"use strict";

(() => {
  const app = window.SPARK_APP;
  if (!app || app.isPreview) return;

  const PASS_KEY = "spark-cloud-password";
  const NOTION_KEY = "spark-notion-url";
  const DEFAULT_NOTION = "https://sugary-sing-2c0.notion.site/355e70d2864b806aa948d6fd3096f011?v=355e70d2864b81a5be8d000c162bf4e4";
  const TABS = [
    ["cloud", "雲端"],
    ["notes", "札記"],
    ["goals12w", "12 週目標"],
    ["plans", "想做的事"],
    ["apps", "App"],
    ["shortcuts", "捷徑"],
    ["banner", "橫幅"],
    ["layout", "版面"]
  ];
  const SEASONS = { spring: "春季", summer: "夏季", autumn: "秋季", winter: "冬季" };
  const TONES = [["paper", "紙白／預設"], ["warm", "亮彩強調"], ["cool", "清爽淺底"]];
  const WIDTHS = [["auto", "依預設"], ["half", "半欄"], ["full", "整欄"]];
  const PLAN_STATUSES = [["", "自動（依勾選）"], ["todo", "準備中"], ["doing", "進行中"], ["done", "已完成"]];

  let drawer;
  let backdrop;
  let tabsEl;
  let bodyEl;
  let statusEl;
  let saveBtn;
  let activeTab = "notes";
  let editingSeason = "winter";
  let notionLimit = "20";
  let draft = null;
  let snapshot = null;
  let dirty = false;
  let busy = false;
  const openItems = new WeakSet();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getPassword() {
    try { return localStorage.getItem(PASS_KEY) || ""; } catch { return ""; }
  }
  function setPassword(val) {
    try {
      if (val) localStorage.setItem(PASS_KEY, val);
      else localStorage.removeItem(PASS_KEY);
    } catch {}
  }
  function getNotionUrl() {
    try { return localStorage.getItem(NOTION_KEY) || DEFAULT_NOTION; } catch { return DEFAULT_NOTION; }
  }
  function setNotionUrl(val) {
    try { localStorage.setItem(NOTION_KEY, val); } catch {}
  }

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.error = String(Boolean(isError));
  }

  function markDirty() {
    dirty = true;
    app.setContent(draft);
    refreshButtons();
    if (!busy) setStatus("有尚未同步到 Google 試算表的變更");
  }

  function refreshButtons() {
    if (!saveBtn) return;
    saveBtn.textContent = app.getApiUrl() ? "儲存到 Google 試算表" : "暫存於本機（未設定試算表）";
    saveBtn.disabled = busy || !dirty;
  }

  function btn(text, onClick, className = "ce-btn") {
    const b = el("button", className, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function selectOpts(select, options, currentVal) {
    for (const [val, label] of options) {
      const opt = el("option", "", label);
      opt.value = val;
      select.append(opt);
    }
    select.value = currentVal;
  }

  function addField(container, caption, obj, key, opts = {}) {
    const type = opts.type || "text";
    const label = el("label", "ce-field" + (type === "checkbox" ? " ce-check" : ""));
    const input = el(type === "select" || type === "textarea" ? type : "input");
    if (input.tagName === "INPUT") input.type = type;
    if (type === "select") selectOpts(input, opts.items, obj[key] ?? opts.fallback ?? "");
    else if (type === "checkbox") input.checked = Boolean(obj[key]);
    else input.value = obj[key] || "";
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.max) input.maxLength = opts.max;
    const span = el("span", "", caption);
    if (type === "checkbox") label.append(input, span);
    else label.append(span, input);
    input.addEventListener(type === "select" || type === "checkbox" ? "change" : "input", () => {
      obj[key] = type === "checkbox" ? input.checked : input.value;
      opts.onEdit?.(obj[key]);
      markDirty();
    });
    container.append(label);
    return input;
  }

  function addImageField(container, caption, obj, key, hintText) {
    addField(container, caption + "（圖片網址或 Google Drive 分享連結）", obj, key, {
      type: "url",
      placeholder: "https://..."
    });
    const row = el("div", "ce-img-row");
    const fileInput = el("input", "ce-file-input");
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";
    const pickLabel = el("label", "ce-btn ce-btn-sm", "或上傳小圖（≤ 120KB）");
    pickLabel.append(fileInput);
    const clearBtn = btn("清除圖片", () => {
      obj[key] = "";
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-sm");
    clearBtn.hidden = !obj[key];
    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (file.size > 120 * 1024) {
        setStatus("雲端試算表建議圖片 ≤ 120 KB，大圖請改貼圖片網址或 Google Drive 連結。", true);
        fileInput.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        obj[key] = reader.result;
        markDirty();
        renderTab();
      };
      reader.readAsDataURL(file);
    });
    row.append(pickLabel, clearBtn);
    container.append(row);
    if (hintText) container.append(el("p", "ce-hint", hintText));
  }

  function makeGroup(rows, row, index, title, { sortable = true, removable = true } = {}) {
    const details = el("details", "ce-group");
    const summary = el("summary", "", title);
    details.append(summary);
    details.open = openItems.has(row);
    details.addEventListener("toggle", () => {
      if (details.open) openItems.add(row);
      else openItems.delete(row);
    });
    const actions = el("div", "ce-group-actions");
    if (sortable) {
      const up = btn("↑ 上移", () => moveRow(rows, index, index - 1), "ce-btn ce-btn-sm");
      const down = btn("↓ 下移", () => moveRow(rows, index, index + 1), "ce-btn ce-btn-sm");
      up.disabled = index === 0;
      down.disabled = index === rows.length - 1;
      actions.append(up, down);
    }
    if (removable) {
      actions.append(btn("移除", () => {
        rows.splice(index, 1);
        markDirty();
        renderTab();
      }, "ce-btn ce-btn-sm ce-btn-danger"));
    }
    details.append(actions);
    bodyEl.append(details);
    return { details, summary };
  }

  function moveRow(rows, from, to) {
    if (to < 0 || to >= rows.length || from === to) return;
    const [item] = rows.splice(from, 1);
    rows.splice(to, 0, item);
    markDirty();
    renderTab();
  }

  async function callGas(payload) {
    const apiUrl = app.getApiUrl();
    if (!apiUrl) throw new Error("尚未設定 Google Apps Script 網址，請先到「雲端」分頁填寫。");
    const password = getPassword();
    if (!password) throw new Error("請先到「雲端」分頁輸入編輯密碼。");
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, password })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "雲端操作失敗。");
    return data;
  }

  function cleanDraftForSave(src) {
    const copy = clone(src);
    for(const row of [...(copy.plans||[]),...(copy.goals12w||[])]) row.sparkId ||= crypto.randomUUID();
    for(const row of copy.plans||[]) for(const k of row.keyActions||[]) if(k && typeof k==="object") k.sparkId ||= crypto.randomUUID();
    const out = app.ensureSchema(copy);
    out.plans = (out.plans || []).map(p => ({
      ...p,
      keyActions: (p.keyActions || []).filter(k => (k?.text || "").trim())
    }));
    out.goals12w = (out.goals12w || []).map(g => ({
      ...g,
      keyActions: (g.keyActions || []).filter(k => (k?.text || "").trim()),
      actions: (g.actions || []).filter(a => (a?.text || "").trim())
    }));
    return out;
  }

  function preserveOpenIndices(beforeList, afterList) {
    if (!Array.isArray(beforeList) || !Array.isArray(afterList)) return;
    beforeList.forEach((item, idx) => {
      if (openItems.has(item) && afterList[idx]) openItems.add(afterList[idx]);
    });
  }

  function replaceDraftKeepingOpen(nextDraft) {
    const prev = draft;
    draft = clone(nextDraft);
    if (prev) {
      for (const key of ["notes", "goals12w", "plans", "apps", "shortcuts", "sections"]) {
        preserveOpenIndices(prev[key], draft[key]);
      }
    }
  }

  async function saveToCloud() {
    busy = true;
    refreshButtons();
    const cleaned = cleanDraftForSave(draft);
    if (!app.getApiUrl()) {
      try {
        const result = await app.saveContentAuto(cleaned);
        if (result.ok) {
          replaceDraftKeepingOpen(cleaned);
          dirty = false;
          snapshot = clone(draft);
          renderTab();
        }
        setStatus(result.message, !result.ok);
      } finally {
        busy = false;
        refreshButtons();
      }
      return;
    }
    setStatus("正在儲存到 Google 試算表…");
    try {
      const data = await callGas({ action: "save", content: cleaned });
      replaceDraftKeepingOpen(cleaned);
      dirty = false;
      snapshot = clone(draft);
      app.setContent(draft, { cache: true, updatedAt: data.updatedAt || new Date().toISOString() });
      renderTab();
      setStatus("已儲存到 Google 試算表！其他裝置重整即可同步。");
    } catch (err) {
      setStatus(err.message || "儲存失敗，請檢查網路與雲端設定。", true);
    } finally {
      busy = false;
      refreshButtons();
    }
  }

  function renderCloudTab() {
    bodyEl.append(el("h3", "ce-section-title", "Google 試算表雲端同步"));
    const apiLabel = el("label", "ce-field");
    const apiInput = el("input");
    apiInput.type = "url";
    apiInput.placeholder = "https://script.google.com/macros/s/.../exec";
    apiInput.value = app.getApiUrl();
    apiInput.addEventListener("change", () => {
      app.setApiUrl(apiInput.value);
      setStatus(apiInput.value.trim() ? "已記住雲端網址（存於本機瀏覽器）。" : "已清除自訂雲端網址。");
    });
    apiLabel.append(el("span", "", "Apps Script 部署網址（/exec）"), apiInput);

    const passLabel = el("label", "ce-field");
    const passWrap = el("div", "ce-notion-row");
    const passInput = el("input");
    passInput.type = "password";
    passInput.placeholder = "輸入你在 Code.gs 設定的 EDIT_PASSWORD";
    passInput.autocomplete = "off";
    passInput.autocapitalize = "off";
    passInput.autocorrect = "off";
    passInput.spellcheck = false;
    passInput.value = getPassword();
    passInput.addEventListener("input", () => {
      setPassword(passInput.value);
    });
    const togglePassBtn = btn("顯示", () => {
      const showing = passInput.type === "text";
      passInput.type = showing ? "password" : "text";
      togglePassBtn.textContent = showing ? "顯示" : "隱藏";
    }, "ce-btn ce-btn-sm");
    passWrap.append(passInput, togglePassBtn);
    passLabel.append(el("span", "", "編輯密碼（只存在這台裝置，不會公開）"), passWrap);

    const row = el("div", "ce-btn-row");
    const reloadBtn = btn("從試算表重新載入", async () => {
      app.setApiUrl(apiInput.value);
      busy = true;
      refreshButtons();
      setStatus("正在從 Google 試算表讀取…");
      try {
        const res = await app.syncFromCloud();
        if (res.unconfigured) {
          setStatus("請先貼上 Apps Script /exec 網址。", true);
        } else if (res.pending) {
          setStatus("此裝置有尚待同步的內容。請先用「儲存到 Google 試算表」送出目前版本。", true);
        } else if (!res.hasData) {
          setStatus("連線成功！試算表目前是空的，按下方「儲存到 Google 試算表」即可寫入目前內容。");
          dirty = true;
        } else {
          draft = clone(app.getContent());
          snapshot = clone(draft);
          dirty = false;
          setStatus("已從 Google 試算表載入最新內容！");
        }
      } catch (err) {
        setStatus(err.message || "讀取失敗，請檢查部署權限是否設為「所有人」。", true);
      } finally {
        busy = false;
        refreshButtons();
      }
    });

    const shareBtn = btn("複製手機一鍵設定連結", async () => {
      const api = app.setApiUrl(apiInput.value);
      if (!api) {
        setStatus("請先填寫 Apps Script /exec 網址。", true);
        return;
      }
      const magicUrl = location.origin + location.pathname + "?api=" + encodeURIComponent(api);
      try {
        await navigator.clipboard.writeText(magicUrl);
        setStatus("已複製一鍵設定連結！傳到手機點開即可自動連上試算表。");
      } catch {
        prompt("請複製以下連結到手機開啟：", magicUrl);
      }
    });

    row.append(reloadBtn, shareBtn);
    bodyEl.append(apiLabel, passLabel, row);

    const updated = app.getUpdatedAt();
    if (updated) {
      const d = new Date(updated);
      const label = isNaN(d) ? updated : d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei" });
      bodyEl.append(el("p", "ce-hint", "上次雲端同步時間：" + label));
    }
    bodyEl.append(el("p", "ce-hint", "設定好網址與密碼後，往後只要改札記、待辦、App 都可以直接在這裡按「儲存到 Google 試算表」，不用再上傳 GitHub。詳細設定步驟請見專案裡的「雲端同步設定指南.md」。"));
  }

  function renderNotesTab() {
    bodyEl.append(el("h3", "ce-section-title", "最近札記"));
    addField(bodyEl, "打開首頁時自動輪播", draft, "autoplay", { type: "checkbox" });

    // Notion scanner box (powered by GAS UrlFetchApp!)
    const box = el("div", "ce-notion-box");
    box.append(el("strong", "ce-notion-title", "從 Notion 公開網頁掃描帶入"));
    const urlLabel = el("label", "ce-field");
    const urlInput = el("input");
    urlInput.type = "url";
    urlInput.value = getNotionUrl();
    urlInput.placeholder = "https://xxx.notion.site/...";
    urlInput.addEventListener("input", () => setNotionUrl(urlInput.value.trim()));
    urlLabel.append(el("span", "", "Notion 資料庫網址"), urlInput);

    const nRow = el("div", "ce-notion-row");
    const countSel = el("select");
    selectOpts(countSel, [["10", "最新 10 篇"], ["20", "最新 20 篇"], ["50", "最新 50 篇"], ["150", "全部（最多 150 篇）"]], notionLimit);
    countSel.addEventListener("change", () => { notionLimit = countSel.value; });

    const scanBtn = btn("掃描並帶入", async () => {
      const targetUrl = urlInput.value.trim();
      if (!targetUrl) return setStatus("請先填寫 Notion 網址。", true);
      busy = true;
      scanBtn.disabled = true;
      scanBtn.textContent = "掃描中…";
      setStatus("正在透過雲端掃描 Notion 札記…");
      try {
        const res = await callGas({ action: "importNotion", url: targetUrl, limit: Number(countSel.value) });
        const imported = res.notes || [];
        if (!imported.length) {
          setStatus("沒有在這個 Notion 網頁找到可帶入的標題。", true);
          return;
        }
        draft.notes = (draft.notes || []).filter(n => !(n.title === "2027 Spark" && !n.date && !n.url));
        const byUrl = new Map(draft.notes.filter(n => n.url).map(n => [n.url, n]));
        let added = 0;
        for (const item of imported) {
          const existing = byUrl.get(item.url);
          if (existing) {
            existing.title = item.title;
            if (!existing.date && item.date) existing.date = item.date;
          } else if (draft.notes.length < 150) {
            draft.notes.push(item);
            byUrl.set(item.url, item);
            added += 1;
          }
        }
        draft.notes.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        markDirty();
        renderTab();
        setStatus(`已從「${res.collectionTitle}」帶入 ${imported.length} 篇（新增 ${added} 篇），確認後請按儲存！`);
      } catch (err) {
        setStatus(err.message || "掃描 Notion 失敗。", true);
      } finally {
        busy = false;
        scanBtn.disabled = false;
        scanBtn.textContent = "掃描並帶入";
        refreshButtons();
      }
    }, "ce-btn ce-btn-accent");
    nRow.append(countSel, scanBtn);
    box.append(urlLabel, nRow, el("p", "ce-hint", "會帶入標題、日期與各篇超連結（不含內文）。"));
    bodyEl.append(box);

    draft.notes ||= [];
    draft.notes.forEach((row, index) => {
      const { details, summary } = makeGroup(draft.notes, row, index, row.title || "未命名札記", { sortable: false });
      addField(details, "標題", row, "title", { max: 100, onEdit: v => { summary.textContent = v || "未命名札記"; } });
      addField(details, "日期", row, "date", { type: "date" });
      addField(details, "摘要", row, "excerpt", { type: "textarea", max: 1400 });
      if (window.SPARK_MOOD) details.append(btn("記下這天的心情", () => window.SPARK_MOOD.open(row.date)));
      addField(details, "全文網址", row, "url", { type: "url", placeholder: "https://" });
    });

    bodyEl.append(btn("+ 新增札記", () => {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format();
      const row = { title: "", date: today, excerpt: "", url: "" };
      draft.notes.unshift(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full"));
  }

  function renderGoals12wTab() {
    bodyEl.append(el("h3", "ce-section-title", "12 週一年目標"));
    bodyEl.append(el("p", "ce-hint", "每個目標都有各自獨立的 12 週起始日與執行率。詳細的關鍵行動、W1–W12 拆解與週回顧，可在首頁點卡片或點下方按鈕開啟專屬視窗編輯。"));
    draft.goals12w ||= [];
    draft.goals12w.forEach((row, index) => {
      const { details, summary } = makeGroup(draft.goals12w, row, index, row.title || "未命名 12 週目標");
      addField(details, "目標名稱", row, "title", { max: 100, onEdit: v => { summary.textContent = v || "未命名 12 週目標"; } });
      addField(details, "12 週起始日（此目標獨立計算）", row, "startDate", { type: "date" });
      addField(details, "12 週量化目標", row, "goal", { max: 200, placeholder: "12 週後要達成的具體成果" });
      addField(details, "願景", row, "vision", { max: 200 });
      addField(details, "相關網址", row, "url", { type: "url", placeholder: "https://" });

      const keysCount = Array.isArray(row.keyActions) ? row.keyActions.filter(k => (k?.text || "").trim()).length : 0;
      const actsCount = Array.isArray(row.actions) ? row.actions.filter(a => (a?.text || "").trim()).length : 0;
      details.append(el("p", "ce-hint", `目前拆解：關鍵行動 ${keysCount} 項 · 所有行動 ${actsCount} 項`));
      details.append(btn("開啟完整 12 週拆解視窗 →", () => {
        if (dirty) {
          if (!confirm("目前抽屜有尚未同步的變更，要先套用並切換到 12 週拆解視窗嗎？（稍後在視窗按儲存會一併同步）")) return;
          app.setContent(draft, { cache: true });
          snapshot = clone(draft);
          dirty = false;
        }
        closeDrawer();
        window.dispatchEvent(new CustomEvent("spark-open-goal12w", { detail: { index } }));
      }, "ce-btn ce-btn-sm ce-btn-accent"));
    });

    const addBtn = btn("+ 新增 12 週目標", () => {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format();
      const row = { title: "", vision: "", goal: "", startDate: today, url: "", keyActions: [], actions: [], review: "" };
      draft.goals12w.push(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full");
    addBtn.disabled = draft.goals12w.length >= 20;
    bodyEl.append(addBtn);
  }

  function renderPlansTab() {
    bodyEl.append(el("h3", "ce-section-title", "想做的事"));
    bodyEl.append(el("p", "ce-hint", "每件事可填預計執行時間與多個關鍵行動；勾選可在首頁直接打勾並同步。"));
    draft.plans ||= [];
    draft.plans.forEach((row, index) => {
      row.keyActions ||= [];
      const { details, summary } = makeGroup(draft.plans, row, index, row.title || "未命名事項");
      addField(details, "想做的事", row, "title", { max: 100, onEdit: v => { summary.textContent = v || "未命名事項"; } });
      addField(details, "預計執行時間", row, "timeframe", { max: 40, placeholder: "例如：本週末、2027 Q1、3月底前" });
      addField(details, "狀態", row, "status", { type: "select", items: PLAN_STATUSES, fallback: "" });
      addField(details, "簡短備註（選填）", row, "note", { max: 250 });
      addField(details, "相關網址（選填）", row, "url", { type: "url", placeholder: "https://" });

      details.append(el("div", "ce-field", ""));
      const kaHeading = el("span", "", "關鍵行動（可多項）");
      kaHeading.style.fontWeight = "700";
      kaHeading.style.fontSize = ".82rem";
      kaHeading.style.display = "block";
      kaHeading.style.marginBottom = "4px";
      details.append(kaHeading);

      const kaList = el("div", "ce-action-list");
      row.keyActions.forEach((action, aIdx) => {
        const aRow = el("div", "ce-action-row");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = Boolean(action.done);
        cb.setAttribute("aria-label", "已完成");
        cb.addEventListener("change", () => {
          action.done = cb.checked;
          markDirty();
        });
        const input = el("input");
        input.type = "text";
        input.maxLength = 120;
        input.placeholder = "輸入關鍵行動…";
        input.value = action.text || "";
        input.addEventListener("input", () => {
          action.text = input.value;
          markDirty();
        });
        const delBtn = btn("✕", () => {
          row.keyActions.splice(aIdx, 1);
          markDirty();
          renderTab();
        }, "ce-btn ce-btn-sm ce-btn-danger");
        delBtn.style.marginLeft = "0";
        aRow.append(cb, input, delBtn);
        kaList.append(aRow);
      });
      details.append(kaList);

      const addKaBtn = btn("+ 新增關鍵行動", () => {
        row.keyActions.push({ text: "", done: false });
        markDirty();
        renderTab();
      }, "ce-btn ce-btn-sm");
      addKaBtn.disabled = row.keyActions.length >= 20;
      details.append(addKaBtn);
    });

    const addBtn = btn("+ 新增一件事", () => {
      const row = { title: "", timeframe: "", status: "", note: "", url: "", keyActions: [{ text: "", done: false }] };
      draft.plans.push(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full");
    addBtn.disabled = draft.plans.length >= 30;
    bodyEl.append(addBtn);
  }

  function renderAppsTab() {
    bodyEl.append(el("h3", "ce-section-title", "我的 App"));
    bodyEl.append(el("p", "ce-hint", "首頁先顯示前 6 個 App，其餘可點「所有 App ↗」展開。"));
    draft.apps ||= [];
    draft.apps.forEach((row, index) => {
      const { details, summary } = makeGroup(draft.apps, row, index, row.name || "未命名 App");
      addField(details, "名稱", row, "name", { max: 55, onEdit: v => { summary.textContent = v || "未命名 App"; } });
      addField(details, "網址", row, "url", { type: "url", placeholder: "https://" });
      addField(details, "簡短說明", row, "description", { max: 100 });
      addField(details, "釘在首頁前面", row, "pinned", { type: "checkbox" });
      addImageField(details, "App Logo", row, "logo");
    });
    bodyEl.append(btn("+ 新增 App", () => {
      const row = { name: "", url: "", description: "", pinned: true, logo: "" };
      draft.apps.push(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full"));
  }

  function renderShortcutsTab() {
    bodyEl.append(el("h3", "ce-section-title", "常用捷徑"));
    draft.shortcuts ||= [];
    draft.shortcuts.forEach((row, index) => {
      const { details, summary } = makeGroup(draft.shortcuts, row, index, row.name || "未命名捷徑");
      addField(details, "名稱", row, "name", { max: 55, onEdit: v => { summary.textContent = v || "未命名捷徑"; } });
      addField(details, "網址", row, "url", { type: "url", placeholder: "https://" });
    });
    bodyEl.append(btn("+ 新增捷徑", () => {
      const row = { name: "", url: "" };
      draft.shortcuts.push(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full"));
  }

  function renderBannerTab() {
    bodyEl.append(el("h3", "ce-section-title", "節氣橫幅"));
    addField(bodyEl, "副標", draft, "subtitle", { max: 160 });
    addField(bodyEl, "橫幅高度", draft, "bannerSize", { type: "select", items: [["compact", "精簡"], ["large", "加高"]], fallback: "compact" });
    addField(bodyEl, "依節氣套用季節橫幅", draft, "autoSeason", { type: "checkbox" });
    addField(bodyEl, "進站時播放輕微放大動畫", draft, "motion", { type: "checkbox" });

    const sLabel = el("label", "ce-field");
    const sSel = el("select");
    selectOpts(sSel, Object.entries(SEASONS), editingSeason);
    sSel.addEventListener("change", () => {
      editingSeason = sSel.value;
      app.setSeasonPreview(editingSeason);
      renderTab();
    });
    sLabel.append(el("span", "", "要編輯的季節"), sSel);
    bodyEl.append(sLabel);

    draft.themes ||= {};
    draft.themes[editingSeason] ||= { color: "#FFD651", image: "" };
    addField(bodyEl, "橫幅底色", draft.themes[editingSeason], "color", { type: "color" });
    addImageField(bodyEl, "季節街拍照片", draft.themes[editingSeason], "image", "留空時會顯示預設台北街拍圖。");
  }

  function renderLayoutTab() {
    bodyEl.append(el("h3", "ce-section-title", "版面與區塊"));
    addField(bodyEl, "站名", draft, "title", { max: 65 });
    addField(bodyEl, "桌面區塊排列", draft, "layout", { type: "select", items: [["columns", "雙欄拼貼"], ["stack", "垂直堆疊"]], fallback: "columns" });
    draft.sections ||= [];
    draft.sections.forEach((sec, index) => {
      const isCustom = sec.kind === "links";
      const { details, summary } = makeGroup(draft.sections, sec, index, sec.title || "自訂區塊", { removable: isCustom });
      addField(details, "區塊名稱", sec, "title", { max: 35, onEdit: v => { summary.textContent = v || "區塊"; } });
      addField(details, "在首頁顯示", sec, "visible", { type: "checkbox" });
      addField(details, "區塊底色", sec, "tone", { type: "select", items: TONES, fallback: "paper" });
      addField(details, "桌面區塊寬度", sec, "width", { type: "select", items: WIDTHS, fallback: "auto" });
      if (isCustom) {
        addField(details, "內文", sec, "body", { type: "textarea", max: 1800 });
        sec.items ||= [];
        sec.items.forEach((item, i) => {
          const itemBox = el("div", "ce-subitem");
          addField(itemBox, "項目 " + (i + 1) + " 文字", item, "name", { max: 80 });
          addField(itemBox, "項目 " + (i + 1) + " 網址", item, "url", { type: "url", placeholder: "https://" });
          itemBox.append(btn("刪除此項", () => {
            sec.items.splice(i, 1);
            markDirty();
            renderTab();
          }, "ce-btn ce-btn-sm ce-btn-danger"));
          details.append(itemBox);
        });
        details.append(btn("+ 新增連結項目", () => {
          sec.items.push({ name: "", url: "" });
          markDirty();
          renderTab();
        }, "ce-btn ce-btn-sm"));
      }
    });
    bodyEl.append(btn("+ 新增自訂區塊", () => {
      const id = "custom-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(16));
      const row = { id, kind: "links", title: "自訂區塊", tone: "paper", width: "full", visible: true, body: "", items: [] };
      draft.sections.push(row);
      openItems.add(row);
      markDirty();
      renderTab();
    }, "ce-btn ce-btn-full"));
  }

  function renderTab() {
    if (!bodyEl || !draft) return;
    bodyEl.replaceChildren();
    for (const b of tabsEl.querySelectorAll("button")) {
      b.setAttribute("aria-current", b.dataset.tab === activeTab ? "page" : "false");
    }
    if (activeTab !== "banner") app.setSeasonPreview("");
    if (activeTab === "cloud") renderCloudTab();
    else if (activeTab === "notes") renderNotesTab();
    else if (activeTab === "goals12w") renderGoals12wTab();
    else if (activeTab === "plans") renderPlansTab();
    else if (activeTab === "apps") renderAppsTab();
    else if (activeTab === "shortcuts") renderShortcutsTab();
    else if (activeTab === "banner") renderBannerTab();
    else if (activeTab === "layout") renderLayoutTab();
  }

  function buildDrawer() {
    backdrop = el("div", "ce-backdrop");
    backdrop.hidden = true;
    backdrop.addEventListener("click", closeDrawer);

    drawer = el("aside", "ce-drawer");
    drawer.hidden = true;
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-label", "2027 Spark 雲端編輯");

    const head = el("div", "ce-head");
    head.append(el("strong", "", "2027 Spark 雲端編輯"), btn("關閉 ✕", closeDrawer, "ce-btn ce-btn-sm"));

    tabsEl = el("nav", "ce-tabs");
    for (const [id, label] of TABS) {
      const t = el("button", "ce-tab", label);
      t.type = "button";
      t.dataset.tab = id;
      t.addEventListener("click", () => {
        activeTab = id;
        renderTab();
      });
      tabsEl.append(t);
    }

    bodyEl = el("div", "ce-body");

    const foot = el("div", "ce-foot");
    statusEl = el("p", "ce-status", "");
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    saveBtn = btn("儲存到 Google 試算表", saveToCloud, "ce-btn ce-btn-primary");
    saveBtn.disabled = true;
    foot.append(statusEl, saveBtn);

    drawer.append(head, tabsEl, bodyEl, foot);
    document.body.append(backdrop, drawer);
  }

  function syncViewportHeight() {
    if (!drawer || drawer.hidden || !window.visualViewport) return;
    drawer.style.height = Math.round(window.visualViewport.height) + "px";
    drawer.style.top = Math.round(window.visualViewport.offsetTop) + "px";
  }

  function openDrawer(preferredTab = "") {
    if (!drawer) {
      buildDrawer();
      window.visualViewport?.addEventListener("resize", syncViewportHeight);
      window.visualViewport?.addEventListener("scroll", syncViewportHeight);
    }
    snapshot = app.ensureSchema(clone(app.getContent()));
    draft = clone(snapshot);
    dirty = false;
    const validTab = TABS.some(([id]) => id === preferredTab);
    activeTab = validTab ? preferredTab : (app.getApiUrl() && getPassword() ? "notes" : "cloud");
    backdrop.hidden = false;
    drawer.hidden = false;
    document.body.classList.add("modal-open");
    syncViewportHeight();
    setStatus(app.getApiUrl() ? "修改會即時預覽，確認後按下方按鈕儲存到 Google 試算表。" : "請先貼上 Google Apps Script 部署網址與編輯密碼（未設定前修改仍可預覽）。");
    refreshButtons();
    renderTab();
  }

  function closeDrawer() {
    if (dirty && !confirm("有尚未儲存到 Google 試算表的變更，確定要放棄並關閉嗎？")) return;
    if (dirty && snapshot) {
      app.setContent(snapshot);
    }
    dirty = false;
    app.setSeasonPreview("");
    if (drawer) {
      drawer.hidden = true;
      drawer.style.removeProperty("height");
      drawer.style.removeProperty("top");
    }
    if (backdrop) backdrop.hidden = true;
    if (!document.querySelector(".p12-overlay:not([hidden])")) {
      document.body.classList.remove("modal-open");
    }
  }

  document.getElementById("open-cloud-editor")?.addEventListener("click", () => openDrawer());
  document.getElementById("foot-cloud-editor")?.addEventListener("click", () => openDrawer());
  window.addEventListener("spark-open-cloud-editor", event => {
    openDrawer(event.detail?.tab || "");
  });
})();
