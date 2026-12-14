(function (root) {
  "use strict";

  const dimensions = [
    ["enjoyment", "享受程度", "我有多享受這個活動？", 35],
    ["interaction", "自然互動", "這個活動有多少自然互動的機會？", 25],
    ["repeatContact", "再次見面", "我有機會和同一群人再次見面嗎？", 25],
    ["comfort", "自在程度", "參加時，我有多自在、放鬆？", 15]
  ];
  const quadrants = { explore: "嘗試探索區", prioritize: "優先投入區", low: "低優先區", recharge: "個人充電區" };
  const categories = ["閱讀", "運動", "戶外", "Podcast", "語言學習", "藝文", "咖啡與美食", "設計與創作", "社交", "其他"];
  const statuses = { interested: "想嘗試", scheduled: "已安排", tried: "已體驗", ongoing: "持續參與", paused: "暫時擱置" };
  const frequencies = { undecided: "尚未決定", weekly: "每週", biweekly: "每兩週", monthly: "每月", occasional: "偶爾", once: "單次" };
  const transformations = [
    ["一個人去圖書館看書", "發起一起閱讀聚會", "閱讀"],
    ["一個人去路易莎", "咖啡交流、手沖課程", "咖啡與美食"],
    ["一個人去大湖公園跑步", "參加固定跑團", "運動"],
    ["一個人看棒球", "球迷揪團進場", "運動"],
    ["一個人聽 Podcast", "參加聽友聚會", "Podcast"],
    ["一個人逛書店", "書店讀書會、新書分享會", "閱讀"],
    ["一個人看日劇或電影", "電影欣賞與映後交流", "藝文"],
    ["一個人研究設計美感", "小型設計工作坊", "設計與創作"],
    ["一個人騎自行車", "假日單車團", "戶外"],
    ["一個人學英文", "英語會話小組", "語言學習"]
  ];
  const examples = [
    ["自己發起一起看書活動", "閱讀", 9, 9, "每月找一群人一起閱讀。公園、校園、咖啡廳都可以，實體書和電子書皆可。"],
    ["固定參加排球團", "運動", 10, 9],
    ["Podcast 聽友聚會", "Podcast", 9, 8],
    ["小型登山團", "戶外", 8, 8],
    ["英語會話交流", "語言學習", 8, 8],
    ["固定羽球團", "運動", 8, 8],
    ["書籍主題討論會", "閱讀", 9, 7],
    ["棒球球迷聚會", "運動", 9, 7],
    ["平面設計實作課程", "設計與創作", 8, 7],
    ["咖啡手沖體驗課", "咖啡與美食", 8, 7],
    ["電影映後交流聚會", "藝文", 8, 7],
    ["小型單車團", "戶外", 8, 6],
    ["陌生人聯誼", "社交", 4, 8],
    ["獨自到咖啡廳閱讀", "閱讀", 9, 2],
    ["獨自跑步", "運動", 8, 1],
    ["沒有興趣的大型購物展", "其他", 3, 2]
  ];

  const record = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const str = (value, length) => typeof value === "string" ? value.trim().slice(0, length) : "";
  const id = value => str(value, 120);
  const score = value => Number.isInteger(value) && value >= 0 && value <= 10 ? value : null;
  const option = (value, choices, fallback) => Object.hasOwn(choices, value) ? value : fallback;

  function httpUrl(value) {
    const input = str(value, 2048);
    try {
      return ["https:", "http:"].includes(new URL(input).protocol) ? input : "";
    } catch {
      return "";
    }
  }

  function ratings(value) {
    const input = record(value);
    return { ...input, ...Object.fromEntries(dimensions.map(([key]) => [key, score(input[key])])) };
  }

  function result(value) {
    const r = ratings(value);
    const x = r.enjoyment;
    const y = r.interaction;
    const quadrant = x === null || y === null ? "" : y >= 5
      ? (x >= 5 ? "prioritize" : "explore")
      : (x >= 5 ? "recharge" : "low");
    const total = dimensions.some(([key]) => r[key] === null) ? null :
      Math.round(r.enjoyment * 3.5 + r.interaction * 2.5 + r.repeatContact * 2.5 + r.comfort * 1.5);
    return { x, y, quadrant, total, label: interpretation(total) };
  }

  function interpretation(total) {
    if (total === null) return "待完成評估";
    if (total >= 80) return "非常值得優先投入";
    if (total >= 65) return "值得嘗試看看";
    if (total >= 45) return "偶爾參加即可";
    return "不必勉強自己";
  }

  function experience(raw) {
    const row = record(raw);
    return {
      ...row,
      id: id(row.id),
      date: str(row.date, 10),
      ratings: ratings(row.ratings),
      again: ["yes", "maybe", "no"].includes(row.again) ? row.again : "",
      notes: str(row.notes, 2000)
    };
  }

  function activity(raw, fallbackId = "") {
    const row = record(raw);
    return {
      ...row,
      id: id(row.id) || fallbackId,
      name: str(row.name, 100),
      category: str(row.category, 40) || "其他",
      description: str(row.description, 1000),
      location: str(row.location, 120),
      url: httpUrl(row.url),
      ratings: ratings(row.ratings),
      status: option(row.status, statuses, "interested"),
      frequency: option(row.frequency, frequencies, "undecided"),
      favorite: row.favorite === true,
      sourceActivityId: id(row.sourceActivityId) || null,
      isExample: row.isExample === true,
      notes: str(row.notes, 2000),
      createdAt: str(row.createdAt, 40),
      updatedAt: str(row.updatedAt, 40),
      experiences: Array.isArray(row.experiences) ? row.experiences.filter(item => item && typeof item === "object").map(experience) : []
    };
  }

  function matrix(raw) {
    const input = record(raw);
    const rows = Array.isArray(input.activities) ? input.activities : raw == null ? examples.map((example, index) => {
      const [name, category, enjoyment, interaction, description] = example;
      return {
        id: "activity-example-" + (index + 1), name, category, description, isExample: true,
        ratings: { enjoyment, interaction }, frequency: index === 0 ? "monthly" : "undecided"
      };
    }) : [];
    const normalized = rows.map((row, index) => activity(row, "activity-import-" + (index + 1))).filter(row => row.name);
    const reserved = new Set(normalized.map(row => row.id));
    const seen = new Set();
    normalized.forEach((row, index) => {
      if (seen.has(row.id)) {
        let suffix = index + 1;
        while (reserved.has("activity-import-" + suffix)) suffix++;
        row.id = "activity-import-" + suffix;
        reserved.add(row.id);
      }
      seen.add(row.id);
    });
    return { ...input, schemaVersion: input.schemaVersion || 1, activities: normalized };
  }

  function upgrade(content) {
    content.activityMatrix = matrix(content.activityMatrix);
    if (!Array.isArray(content.sections)) content.sections = [];
    if (!content.sections.some(section => section?.id === "activityMatrix")) {
      const entry = { id: "activityMatrix", title: "活動選擇矩陣", tone: "paper", width: "full", visible: true };
      const index = content.sections.findIndex(section => section?.id === "plans");
      content.sections.splice(index < 0 ? content.sections.length : index + 1, 0, entry);
    }
    return content;
  }

  const api = { dimensions, quadrants, categories, statuses, frequencies, transformations, activity, experience, ratings, result, interpretation, matrix, upgrade, id, httpUrl };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SPARK_ACTIVITY_DATA = api;
})(globalThis);
