/**
 * Motrix 抓取助手 —— MV3 service worker
 *
 * 只做一件事：浏览器开始下载时，把这条下载的
 * 下载链接、Cookie、User-Agent、Referer、Authorization 抓出来，
 * 放进扩展的内存列表。
 *
 * 不写文件、不改下载、不向任何服务器推送。
 *
 * 抓取链路：
 *   1. chrome.webRequest 观察请求头，缓存最近 3 分钟内的
 *      Cookie / UA / Referer / Authorization；
 *   2. chrome.downloads.onCreated 拿到下载链接与文件名；
 *   3. 用 URL 匹配第 1 步缓存的请求头；匹配不到就用 chrome.cookies 拼 Cookie、
 *      用最近一次见到的 UA 兜底（公开下载通常不带 Cookie，也能正常列出 UA / 链接）。
 */

import { addRecord, listRecords, newId } from "./shared/store.js";
import { basename, cookieNameList, guessFilename, normalizeUrl } from "./shared/format.js";

const HEADER_TTL = 3 * 60 * 1000;
const MAX_HEADERS = 500;
const DEDUPE_MS = 5000;

/** @type {Array<{t:number,url:string,type:string,cookie:string,ua:string,referer:string,authorization:string}>} */
const headerLog = [];
let lastUA = "";

/* ------------------------------------------------------------------ */
/* 请求头观察                                                          */
/* ------------------------------------------------------------------ */

function readHeader(headers, name) {
  if (!Array.isArray(headers)) return "";
  const target = name.toLowerCase();
  for (const header of headers) {
    if (header && typeof header.name === "string" && header.name.toLowerCase() === target) {
      return typeof header.value === "string" ? header.value : "";
    }
  }
  return "";
}

function trimHeaderLog(now) {
  while (headerLog.length && now - headerLog[0].t > HEADER_TTL) headerLog.shift();
  while (headerLog.length > MAX_HEADERS) headerLog.shift();
}

function observeRequests() {
  const api = chrome.webRequest;
  if (!api || !api.onBeforeSendHeaders) return;
  try {
    api.onBeforeSendHeaders.addListener(
      (details) => {
        const now = Date.now();
        const headers = details.requestHeaders || [];
        const cookie = readHeader(headers, "cookie");
        const userAgent = readHeader(headers, "user-agent");
        const referer = readHeader(headers, "referer");
        const authorization = readHeader(headers, "authorization");
        if (userAgent) lastUA = userAgent;
        // 只记「可能是一次带凭证的下载」的请求；否则每条普通资源都会把 Referer 存一遍。
        if (!cookie && !authorization && details.type !== "main_frame" && details.type !== "other") {
          return;
        }
        headerLog.push({
          t: now,
          url: details.url,
          type: details.type,
          cookie,
          ua: userAgent,
          referer,
          authorization,
        });
        trimHeaderLog(now);
      },
      { urls: ["<all_urls>"] },
      ["requestHeaders", "extraHeaders"]
    );
  } catch (error) {
    console.warn("[motrix] webRequest 监听注册失败（将退回 cookies API）：", error);
  }
}

/** 先找完全相同的 URL，再找同源同路径（应对查询串/重定向差异）。 */
function findHeader(url) {
  if (!url) return null;
  const now = Date.now();
  trimHeaderLog(now);

  for (let i = headerLog.length - 1; i >= 0; i -= 1) {
    const entry = headerLog[i];
    if (now - entry.t > HEADER_TTL) break;
    if (entry.url === url) return entry;
  }

  let target = null;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  for (let i = headerLog.length - 1; i >= 0; i -= 1) {
    const entry = headerLog[i];
    if (now - entry.t > HEADER_TTL) break;
    try {
      const candidate = new URL(entry.url);
      if (candidate.origin === target.origin && candidate.pathname === target.pathname) return entry;
    } catch {
      /* 忽略非法 URL */
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Cookie                                                              */
/* ------------------------------------------------------------------ */

/** 请求头里没有 Cookie 时，按 URL 从浏览器 Cookie 里拼一份。 */
async function readCookieJar(url) {
  try {
    const list = await chrome.cookies.getAll({ url });
    const best = new Map();
    for (const cookie of list) {
      const previous = best.get(cookie.name);
      if (!previous || (cookie.path || "/").length > (previous.path || "/").length) {
        best.set(cookie.name, cookie);
      }
    }
    const ordered = [...best.values()].sort((a, b) => (b.path || "").length - (a.path || "").length);
    return {
      cookie: ordered.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "),
      names: ordered.map((cookie) => cookie.name),
    };
  } catch (error) {
    console.warn("[motrix] 读取 Cookie 失败：", error);
    return { cookie: "", names: [] };
  }
}

/* ------------------------------------------------------------------ */
/* 记录                                                                */
/* ------------------------------------------------------------------ */

async function buildRecord({ url, download = null }) {
  const cleanUrl = normalizeUrl(url);
  if (!cleanUrl) throw new Error("不是有效的 http/https 下载链接。");

  // 重定向前后的地址都查一遍：请求头是按「实际发出的那个 URL」记的。
  const entry =
    findHeader(cleanUrl) ||
    findHeader(normalizeUrl((download && download.url) || "")) ||
    findHeader(normalizeUrl((download && download.finalUrl) || ""));

  let jar = await readCookieJar(cleanUrl);
  if (!jar.cookie && download && download.url) {
    const original = normalizeUrl(download.url);
    if (original && original !== cleanUrl) jar = await readCookieJar(original);
  }

  const cookie = (entry && entry.cookie) || jar.cookie || "";
  const userAgent =
    (entry && entry.ua) || lastUA || (typeof navigator !== "undefined" ? navigator.userAgent : "");

  // Referer：请求头优先；下载项自带的 referrer 是「点击下载的那个页面」，
  // 正是 Motrix 的 Referer 输入框想要的值。
  const referer = (entry && entry.referer) || (download && download.referrer) || "";
  const authorization = (entry && entry.authorization) || "";

  // download.filename 是本地绝对路径（含用户名），这里只保留文件名本身。
  const filename = basename((download && download.filename) || "") || guessFilename(cleanUrl);

  return {
    id: newId(),
    url: cleanUrl,
    filename,
    mime: (download && download.mime) || "",
    totalBytes: (download && download.totalBytes) || 0,
    cookie,
    cookieNames: cookie ? cookieNameList(cookie) : jar.names,
    cookieSource: entry && entry.cookie ? "request" : jar.cookie ? "jar" : "none",
    ua: userAgent,
    uaSource: entry && entry.ua ? "request" : lastUA ? "recent" : "browser",
    referer,
    authorization,
    createdAt: Date.now(),
  };
}

async function storeRecord(record) {
  const existing = await listRecords();
  const duplicate = existing.find((item) => item.url === record.url && Date.now() - item.createdAt < DEDUPE_MS);
  if (duplicate) return;
  await addRecord(record);
}

async function handleDownload(item) {
  // 优先用重定向后的最终地址：签名直链、CDN 跳转都靠它。
  const url = normalizeUrl(item.finalUrl) || normalizeUrl(item.url);
  if (!url) return;

  try {
    const record = await buildRecord({ url, download: item });
    await storeRecord(record);
  } catch (error) {
    console.warn("[motrix] 抓取下载失败：", error);
  }
}

observeRequests();
chrome.downloads.onCreated.addListener((item) => {
  handleDownload(item);
});
