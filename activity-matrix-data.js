(function (root) {
  "use strict";

  const dimensions = [
    ["enjoyment", "享受程度", "我有多享受這個活動？", 35],
    ["interaction", "自然互動", "這個活動有多少自然互動的機會？", 25],
    ["repeatContact", "再次見面", "我有機會和同一群人再次見面嗎？", 25],
    ["comfort", "自在程度", "參加時，我有多自在、放鬆？", 15]
  ];
  const quadrants = { explore: "嘗試探索區", prioritize: "優先投入區", low: "低優先區", recharge: "個人充電區" };
  const categories = [
    "世界好奇心",
    "生活新體驗",
    "人際與社交",
    "觀察與思考",
    "創造與表達",
    "玩心與隨性"
  ];
  const statuses = { interested: "想嘗試", scheduled: "已安排", tried: "已體驗", ongoing: "持續參與", paused: "暫時擱置" };
  const frequencies = { undecided: "尚未決定", weekly: "每週", biweekly: "每兩週", monthly: "每月", occasional: "偶爾", once: "單次" };
  const transformations = [
    ["一個人去圖書館看書", "發起一起看書的活動", "人際與社交"],
    ["一個人去路易莎", "探索新的咖啡廳或參加手沖體驗", "生活新體驗"],
    ["一個人去大湖公園跑步", "嘗試新的運動或加入跑團", "生活新體驗"],
    ["一個人看棒球", "棒球球迷聚會", "人際與社交"],
    ["一個人聽 Podcast", "Podcast 聽友聚會", "人際與社交"],
    ["一個人逛書店", "參加讀書會或拜訪獨立書店", "生活新體驗"],
    ["一個人看日劇或電影", "看完電影後記錄自己的觀點並找人聊聊", "觀察與思考"],
    ["一個人研究設計美感", "嘗試一種陌生的創作方式或設計海報", "創造與表達"],
    ["一個人騎自行車", "小型單車團", "人際與社交"],
    ["一個人學英文", "參加讀書會或語言交流活動", "人際與社交"]
  ];

  // 41 exploration items across 6 directions + 4 non-overlapping existing social gems
  const examples = [
    // 1. 世界好奇心 (6)
    ["聽一場不熟悉領域的講座", "世界好奇心", 8, 6],
    ["了解一個陌生的職業", "世界好奇心", 8, 7],
    ["閱讀一本不同於平常喜好的書", "世界好奇心", 8, 2],
    ["探索不同國家的文化與生活方式", "世界好奇心", 9, 6],
    ["參觀科技或設計展覽", "世界好奇心", 9, 5],
    ["看一部陌生主題的紀錄片", "世界好奇心", 8, 1],

    // 2. 生活新體驗 (8)
    ["隨機選擇一個捷運站探索", "生活新體驗", 8, 4],
    ["拜訪沒去過的獨立書店", "生活新體驗", 9, 3],
    ["探索新的咖啡廳", "生活新體驗", 8, 3],
    ["體驗陶藝或其他手作課程", "生活新體驗", 8, 7],
    ["欣賞音樂會、舞台劇或管風琴演奏", "生活新體驗", 9, 4],
    ["嘗試新的運動", "生活新體驗", 7, 7],
    ["一個人到陌生的城市小旅行", "生活新體驗", 9, 2],
    ["參加市集或藝文活動", "生活新體驗", 8, 6],

    // 3. 人際與社交 (7 new + 4 kept unique existing gems)
    ["參加陌生人的聚會", "人際與社交", 5, 8],
    ["發起一起看書的活動", "人際與社交", 9, 9, "每月找一群人一起閱讀。公園、校園、咖啡廳都可以，實體書和電子書皆可。"],
    ["參加羽球或排球團體", "人際與社交", 9, 9],
    ["參加志工活動", "人際與社交", 7, 8],
    ["認識不同職業或背景的人", "人際與社交", 8, 8],
    ["邀請朋友一起探索新地方", "人際與社交", 9, 8],
    ["參加讀書會或語言交流活動", "人際與社交", 8, 8],
    ["Podcast 聽友聚會", "人際與社交", 9, 8],
    ["小型登山團", "人際與社交", 8, 8],
    ["棒球球迷聚會", "人際與社交", 9, 7],
    ["小型單車團", "人際與社交", 8, 6],

    // 4. 觀察與思考 (6)
    ["看完電影後記錄自己的觀點", "觀察與思考", 9, 2],
    ["記錄一本書帶給自己的啟發", "觀察與思考", 8, 2],
    ["觀察城市中的建築與設計", "觀察與思考", 8, 3],
    ["用照片記錄生活中的有趣細節", "觀察與思考", 9, 2],
    ["思考一個自己感興趣的問題", "觀察與思考", 8, 1],
    ["記錄今天令人意外的事情", "觀察與思考", 8, 1],

    // 5. 創造與表達 (7)
    ["製作一個有趣的小 App", "創造與表達", 9, 4],
    ["設計一張海報", "創造與表達", 8, 3],
    ["拍攝一段生活短片", "創造與表達", 8, 4],
    ["寫一篇生活札記", "創造與表達", 9, 2],
    ["製作自己的 Podcast", "創造與表達", 8, 6],
    ["練習分享一個生活故事", "創造與表達", 8, 7],
    ["嘗試一種陌生的創作方式", "創造與表達", 7, 4],

    // 6. 玩心與隨性 (7)
    ["安排一個完全沒有行程的下午", "玩心與隨性", 9, 1],
    ["隨機選擇一部電影觀看", "玩心與隨性", 8, 2],
    ["到公園草地看書", "玩心與隨性", 9, 2],
    ["尋找城市裡好吃的小點心", "玩心與隨性", 9, 3],
    ["不看地圖，隨意在陌生街區散步", "玩心與隨性", 8, 3],
    ["玩一款沒接觸過的遊戲", "玩心與隨性", 8, 4],
    ["做一件沒有實用目的、純粹覺得好玩的事", "玩心與隨性", 9, 4]
  ];

  const V1_SUPERSEDED_NAMES = new Set([
    "自己發起一起看書活動",
    "固定參加排球團",
    "英語會話交流",
    "固定羽球團",
    "書籍主題討論會",
    "平面設計實作課程",
    "咖啡手沖體驗課",
    "電影映後交流聚會",
    "陌生人聯誼",
    "獨自到咖啡廳閱讀",
    "獨自跑步",
    "沒有興趣的大型購物展"
  ]);
  const V1_KEPT_CATEGORY_MAP = {
    "Podcast 聽友聚會": "人際與社交",
    "小型登山團": "人際與社交",
    "棒球球迷聚會": "人際與社交",
    "小型單車團": "人際與社交"
  };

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
    if (total === null) return "自由探索中";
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

  function buildDefaultExamples() {
    return examples.map((example, index) => {
      const [name, category, enjoyment, interaction, description] = example;
      return {
        id: "activity-explore-" + (index + 1),
        name,
        category,
        description: description || "",
        isExample: true,
        ratings: { enjoyment, interaction },
        frequency: name === "發起一起看書的活動" ? "monthly" : "undecided"
      };
    });
  }

  function isUntouchedV1Example(row) {
    return row.isExample === true &&
      row.experiences.length === 0 &&
      !row.notes &&
      !row.location &&
      !row.url &&
      row.favorite !== true &&
      row.status === "interested" &&
      !row.updatedAt &&
      row.ratings.repeatContact === null &&
      row.ratings.comfort === null;
  }

  function matrix(raw) {
    const input = record(raw);
    const hasActivities = Array.isArray(input.activities);
    const incomingVersion = Number(input.schemaVersion) || (hasActivities ? 1 : 2);
    let rows;

    if (!hasActivities) {
      rows = raw == null ? buildDefaultExamples() : [];
    } else if (incomingVersion < 2) {
      const existing = input.activities
        .map((row, index) => activity(row, "activity-import-" + (index + 1)))
        .filter(row => row.name);
      const kept = [];
      for (const row of existing) {
        if (isUntouchedV1Example(row) && V1_SUPERSEDED_NAMES.has(row.name)) {
          continue;
        }
        if (isUntouchedV1Example(row) && Object.hasOwn(V1_KEPT_CATEGORY_MAP, row.name)) {
          kept.push({ ...row, category: V1_KEPT_CATEGORY_MAP[row.name] });
        } else {
          kept.push(row);
        }
      }
      const existingNames = new Set(kept.map(row => row.name));
      for (const seed of buildDefaultExamples()) {
        if (!existingNames.has(seed.name)) {
          kept.push(seed);
          existingNames.add(seed.name);
        }
      }
      rows = kept;
    } else {
      rows = input.activities;
    }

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
    return { ...input, schemaVersion: 2, activities: normalized };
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
