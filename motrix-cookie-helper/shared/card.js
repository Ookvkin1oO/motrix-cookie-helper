/**
 * 记录卡片：显示一条下载的 URL / Cookie / User-Agent，
 * 以及请求确实带过的 Referer 与 Authorization，每个字段可单独复制。
 *
 * 所有文本都用 textContent 写入，避免把文件名或 URL 当成 HTML 解析。
 */

import { formatBytes, formatClock, hostOf, truncateMiddle } from "./format.js";
import { copyText, flashLabel } from "./clipboard.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** 把实际存在的字段拼成一段可读文本，方便一次性粘到别处。 */
export function recordToText(record) {
  const lines = [`URL: ${record.url}`];
  if (record.cookie) lines.push(`Cookie: ${record.cookie}`);
  if (record.ua) lines.push(`User-Agent: ${record.ua}`);
  if (record.referer) lines.push(`Referer: ${record.referer}`);
  if (record.authorization) lines.push(`Authorization: ${record.authorization}`);
  return lines.join("\n");
}

function cookieSourceLabel(source) {
  if (source === "request") return "来自请求头";
  if (source === "jar") return "来自浏览器 Cookie";
  return "";
}

/**
 * @param {object} record 抓取记录
 * @param {{onRemove?: (record: object) => any}} options
 */
export function createRecordCard(record, options = {}) {
  const card = el("div", "card");
  card.dataset.id = record.id;

  /* 头部：文件名 + 时间 ------------------------------------------------ */
  const head = el("div", "card-head");
  const name = el("div", "name", truncateMiddle(record.filename || hostOf(record.url), 42));
  name.title = record.filename || record.url;
  head.append(name, el("span", "time", formatClock(record.createdAt)));
  card.append(head);

  /* 三个字段 ----------------------------------------------------------- */
  const body = el("div", "card-body");

  const addField = (label, value, emptyHint, optional = false) => {
    // 可选字段（Referer / Authorization）没有就整行不出现，不占位置。
    if (optional && !value) return;

    const row = el("div", "field");
    row.append(el("div", "label", label));

    const valueNode = el("div", "value");
    if (value) {
      valueNode.textContent = truncateMiddle(value, 160);
      valueNode.title = value;
    } else {
      valueNode.textContent = emptyHint;
      valueNode.classList.add("muted");
    }
    row.append(valueNode);

    const actions = el("div", "actions");
    if (value) {
      const copyButton = el("button", "tiny ghost", "复制");
      copyButton.type = "button";
      copyButton.title = `复制${label}（原样，不加前缀）`;
      copyButton.addEventListener("click", async () => {
        const ok = await copyText(value);
        flashLabel(copyButton, ok ? "已复制" : "复制失败");
      });
      actions.append(copyButton);
    }
    row.append(actions);
    body.append(row);
  };

  addField("链接", record.url, "（无）");
  addField("Cookie", record.cookie, "（无，公开下载通常不带 Cookie）");
  addField("UA", record.ua, "（无）");
  addField("Referer", record.referer, "", true);
  addField("Authorization", record.authorization, "", true);

  /* 元信息 ------------------------------------------------------------- */
  const meta = [];
  if (record.cookieNames && record.cookieNames.length) {
    const names = record.cookieNames;
    meta.push(`Cookie ${names.length} 项：${names.slice(0, 6).join("、")}${names.length > 6 ? "…" : ""}`);
  }
  const source = cookieSourceLabel(record.cookieSource);
  if (source) meta.push(source);
  if (record.totalBytes) meta.push(formatBytes(record.totalBytes));
  if (meta.length) {
    const metaNode = el("div", "hint", meta.join(" · "));
    metaNode.classList.add("meta");
    body.append(metaNode);
  }

  card.append(body);

  /* 底部：复制全部 / 删除 ---------------------------------------------- */
  const foot = el("div", "card-foot");

  const copyAll = el("button", "tiny", "复制全部");
  copyAll.type = "button";
  copyAll.title = "按实际存在的字段复制：URL / Cookie / User-Agent / Referer / Authorization";
  copyAll.addEventListener("click", async () => {
    const ok = await copyText(recordToText(record));
    flashLabel(copyAll, ok ? "已复制" : "复制失败");
  });

  foot.append(el("span", "status"), copyAll);

  if (typeof options.onRemove === "function") {
    const remove = el("button", "tiny ghost", "删除");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      await options.onRemove(record);
      card.remove();
    });
    foot.append(remove);
  }

  card.append(foot);
  return card;
}
