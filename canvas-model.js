window.SparkBoards = (() => {
  const id = () => crypto.randomUUID(),
    now = () => new Date().toISOString();
  const types = [
    "便條",
    "清單",
    "圖片",
    "網址",
    "行程",
    "預算",
    "比較",
    "回憶",
    "關聯",
    "群組",
  ];
  const palette = [
    "#fffdf9",
    "#ffdf68",
    "#cbdcff",
    "#ffb6aa",
    "#cee5cf",
    "#e1d5ff",
  ];
  function card(type, title, x, y, groupId = null, items = "") {
    const rows = items ? items.split(" ").map((name) => ({ name })) : [];
    return {
      id: id(),
      type,
      title,
      x,
      y,
      width: 310,
      height: Math.min(440, 160 + rows.length * 36),
      color: type === 0 ? palette[1] : palette[0],
      groupId,
      zIndex: 1,
      content: {
        rows,
        currency: "TWD",
        fields: ["價格", "優點", "缺點", "評價", "網址"],
      },
      linkedEntityId: null,
      createdAt: now(),
      updatedAt: now(),
    };
  }
  function edge(a, b, s = 1, t = 3) {
    return {
      id: id(),
      sourceNodeId: a.id,
      targetNodeId: b.id,
      sourceAnchor: s,
      targetAnchor: t,
      lineType: "曲線",
      arrowType: "單向",
      color: "#2542d7",
      label: "",
    };
  }
  function empty(ownerType, owner, templateId) {
    return {
      canvasId: id(),
      schemaVersion: 1,
      title: owner.title,
      ownerType,
      ownerId: owner.sparkId,
      sourceActivityId: owner.sourceActivityId || null,
      templateId,
      createdAt: now(),
      updatedAt: now(),
      revision: 0,
      viewport: { x: 36, y: 42, k: 1 },
      nodes: [],
      groups: [],
      edges: [],
      mobileOrder: [],
      settings: { grid: true },
      collectionId: null,
    };
  }
  return {
    types,
    palette,
    card,
    edge,
    empty,
    id,
    now,
    templates: { 空白自由畫布: () => {} },
  };
})();
(() => {
  const { templates, card, edge, palette } = SparkBoards;
  function compose(b, title, note, sections) {
    function push(n) {
      (n.type === 9 ? b.groups : b.nodes).push(n);
      b.mobileOrder.push(n.id);
      return n;
    }
    const cover = push(card(0, title, 0, 0));
    cover.width = 650;
    cover.height = 158;
    cover.content.note = note;
    let prev;
    sections.forEach(([name, ...items], i) => {
      const x = 392 * i,
        g = push(card(9, name, x, 202));
      g.color = palette[1 + (i % 5)];
      g.width = 358;
      let y = 262;
      items.forEach(([type, label, text = "", extra], j) => {
        const n = push(
          card(type, label, x + 19, y, g.id, type === 0 ? "" : text),
        );
        n.width = 320;
        n.color = "#fffdf9";
        if (type === 0) n.content.note = text;
        if (type === 6 && extra) n.content.fields.push(...extra);
        if (type === 8) n.linkedEntityId = b.ownerId;
        if (type === 2) n.height = 208;
        if (type === 1 || type === 4)
          n.height = 106 + 38 * n.content.rows.length;
        if (type === 6) n.height = 205;
        if (type === 8) n.height = 320;
        y += n.height + 16;
      });
      g.height = y - g.y;
      if (prev) b.edges.push(edge(prev, g));
      prev = g;
    });
  }
  templates["自駕露營企劃"] = (b) => {
    compose(
      b,
      "開著休旅車，去山裡住兩晚。",
      "不趕行程，煮咖啡，看看星星。\n預計日期＿＿　3 天 2 夜　人數＿＿　目的地＿＿\n預算上限＿＿　車宿 ／ 搭帳篷",
      [
        [
          "A  /  行前規劃",
          [
            1,
            "先決定這幾件事",
            "確認日期與人數 車宿或搭帳篷 山區或海邊 設定預算",
          ],
          [0, "最期待的體驗", "醒來時，帳篷外還有一點霧。"],
          [2, "喜歡的露營風格"],
        ],
        [
          "B  /  租車準備",
          [6, "車型選擇", "RAV4 CR-V", ["後車廂容量", "後座放平"]],
          [
            6,
            "租車公司",
            "方案一 方案二",
            ["保險與自負額", "里程限制", "取還車時間", "車宿許可"],
          ],
          [1, "預訂與取車", "確認租金 預訂休旅車 檢查外觀與油量"],
        ],
        [
          "C  /  營地選擇",
          [
            6,
            "候選營地",
            "林間 草地",
            [
              "營位大小",
              "車停營位旁",
              "衛浴與供電",
              "海拔與氣溫",
              "進出道路",
              "預訂狀態",
            ],
          ],
          [2, "營地照片"],
          [3, "營地官網"],
          [1, "訂位", "確認營位費用 完成預訂"],
        ],
        [
          "D  /  露營裝備",
          [1, "睡眠", "帳篷 地布 睡墊 睡袋 枕頭 保暖用品"],
          [1, "炊事", "卡式爐 瓦斯罐 鍋具 餐具 桌椅 冰桶"],
          [1, "生活", "露營燈 行動電源 盥洗用品 垃圾袋 換洗衣物"],
          [1, "安全", "急救包 雨具 手電筒 防蚊用品 離線地圖"],
        ],
        [
          "E  /  三天兩夜",
          [
            4,
            "DAY 1｜出發與搭營",
            "取車 採買食材 前往營地 搭設帳篷 準備晚餐 夜間休閒",
          ],
          [
            4,
            "DAY 2｜享受戶外",
            "早餐及咖啡 散步 附近景點 自由活動 戶外料理 觀星",
          ],
          [
            4,
            "DAY 3｜慢慢回家",
            "早餐 撤收裝備 整理環境 離開營地 加油 歸還車輛",
          ],
        ],
        [
          "F  /  預算規劃",
          [
            5,
            "旅行帳本",
            "租車費用 營地費用 裝備費用 食材及餐飲 油資 停車及過路費 預備金",
          ],
        ],
        [
          "G  /  出發前確認",
          [
            1,
            "準備出發",
            "天氣預報 低溫及降雨備案 租車預訂確認 營地預訂確認 裝備清單確認 緊急聯絡資訊 替代住宿方案",
          ],
        ],
        ["H  /  旅行回憶", [7, "帶回來的故事"], [2, "最喜歡的照片"]],
      ],
    );
    const g = b.groups;
    b.edges = [edge(g[0], g[1]), edge(g[3], g[4]), edge(g[6], g[7])];
    const flow = [
      "日期確認",
      "租車與營地預訂",
      "裝備與行程確認",
      "出發",
      "旅行回憶",
    ];
    flow.forEach((title, i) => {
      const n = card(0, title, 760 + i * 435, 36);
      n.width = 310;
      n.height = 88;
      n.color = palette[i + 1];
      b.mobileOrder.push(n.id);
      b.nodes.push(n);
      if (i) b.edges.push(edge(b.nodes.at(-2), n));
    });
  };
  templates["旅行行程規劃"] = (b) =>
    compose(
      b,
      "下一站，去哪裡？",
      "留一段時間給迷路。",
      [1, 2, 3].map((i) => [
        "DAY 0" + i,
        [4, "散步路線", "早餐 午後 黃昏"],
        [3, "想去的地方"],
      ]),
    );
  templates["生活新體驗"] = (b) =>
    compose(b, "第一次的練習", "我為什麼好奇？", [
      ["出發前", [0, "想像中的樣子"], [1, "準備", "找時間 約朋友"]],
      ["回來後", [7, "第一次的故事"]],
    ]);
  templates["活動籌備"] = (b) =>
    compose(b, "把大家聚在一起", "日期 ／ 地點 ／ 人數", [
      ["邀請", [1, "準備", "名單 場地 通知"]],
      ["當日", [4, "流程", "報到 開場 交流"]],
      ["支出", [5, "費用", "場租 餐點"]],
    ]);
  templates["個人創作與 App 開發"] = (b) =>
    compose(b, "把點子做出來", "想為誰解決什麼問題？", [
      ["構想", [0, "使用情境"], [3, "參考"]],
      ["原型", [1, "試做", "草圖 互動 測試"]],
      ["推出", [1, "發佈", "回饋 改版"]],
    ]);
  templates["12 週目標策略"] = (b) =>
    compose(b, "接下來的 12 週", "每週留下一件值得記得的事。", [
      ["願景", [8, "目標、行動與回顧"]],
      ["策略", [0, "為什麼"], [1, "里程碑", "W1–4 W5–8 W9–12"]],
      ["調整", [0, "阻礙與解法"], [7, "階段成果"]],
    ]);
  templates["12 週培養街頭攝影習慣"] = (b) =>
    compose(
      b,
      "12 週培養街頭攝影習慣",
      "成為一個更善於觀察生活的人。\n透過攝影重新認識每天經過的街道，培養觀察力及美感。",
      [
        [
          "A  /  建立習慣",
          [
            1,
            "12 週目標",
            "完成12次街頭攝影散步 整理30張喜歡的照片 完成一本個人攝影小誌",
          ],
          [0, "W1–W4｜開始探索", "每週挑一條熟悉的小路。"],
          [8, "我的行動與週回顧"],
        ],
        [
          "B  /  提升觀察能力",
          [0, "W5–W8｜形成自己的觀察方式", "這週只拍光影。"],
          [2, "攝影靈感"],
          [3, "參考攝影師"],
        ],
        [
          "C  /  作品整理與創作",
          [0, "W9–W12｜整理作品與故事"],
          [0, "可能遇到的阻礙", "沒空出門"],
          [0, "解決方案", "從通勤的十分鐘開始。"],
          [7, "階段成果與週回顧"],
        ],
      ],
    );
  templates["靈感拼貼板"] = (b) =>
    compose(b, "收集一點喜歡", "色彩、形狀、零碎的句子。", [
      ["看見", [2, "照片"], [3, "收藏"]],
      ["想到", [0, "一句話"], [2, "色票"]],
    ]);
})();
