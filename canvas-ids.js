// One-time migration shared by the static site and Windows editor.
(function () {
  function identifySparkRows(raw) {
    for (const type of ["plans", "goals12w"]) {
      const seen = new Set();
      function identify(row, seed) {
        if (
          !/^[a-z0-9-]{5,80}$/i.test(row.sparkId || "") ||
          seen.has(row.sparkId)
        ) {
          let hash = 2166136261;
          for (const c of seed)
            hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
          row.sparkId = "legacy-" + (hash >>> 0);
          if (seen.has(row.sparkId)) row.sparkId = crypto.randomUUID();
        }
        seen.add(row.sparkId);
      }
      (raw[type] || []).forEach((row, i) => {
        identify(row, type + i + row.title);
        if (type === "plans" && Array.isArray(row.keyActions))
          row.keyActions.forEach((k, j) => {
            if (k && typeof k === "object")
              identify(k, row.sparkId + j + k.text);
          });
      });
    }

    return raw;
  }
  if (typeof module !== "undefined") module.exports = identifySparkRows;
  else window.identifySparkRows = identifySparkRows;
})();
