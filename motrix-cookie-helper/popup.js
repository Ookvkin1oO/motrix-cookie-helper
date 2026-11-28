import { clearRecords, listRecords, removeRecord } from "./shared/store.js";
import { createRecordCard } from "./shared/card.js";

const listEl = document.getElementById("list");
const clearAllButton = document.getElementById("clearAll");
const footHint = document.getElementById("footHint");

const DEFAULT_HINT = "记录只在本次浏览器会话的内存里，关闭浏览器即清空；最多保留 30 条。";

function renderEmpty() {
  const box = document.createElement("div");
  box.className = "empty";
  const line1 = document.createElement("div");
  line1.textContent = "还没有抓到下载";
  const line2 = document.createElement("div");
  line2.textContent = "在浏览器里开始一个下载，这里就会出现它的链接、Cookie 和 UA";
  box.append(line1, line2);
  listEl.append(box);
}

function render(records) {
  listEl.textContent = "";
  if (!records || !records.length) {
    renderEmpty();
    return;
  }
  for (const record of records) {
    listEl.append(createRecordCard(record, { onRemove: (item) => removeRecord(item.id) }));
  }
}

async function refresh() {
  render(await listRecords());
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.records) refresh();
});

clearAllButton.addEventListener("click", async () => {
  if (!confirm("清空所有抓取记录？")) return;
  await clearRecords();
  await refresh();
  footHint.textContent = "已清空";
  setTimeout(() => {
    footHint.textContent = DEFAULT_HINT;
  }, 2000);
});

refresh();
