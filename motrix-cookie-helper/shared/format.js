/** 纯格式化工具，不依赖 chrome API，可被后台与页面共用。 */

export function normalizeUrl(raw) {
  if (!raw) return "";
  let value = String(raw).trim();
  if (!value) return "";
  if (/^(blob:|data:|filesystem:|chrome:|about:)/i.test(value)) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = "https://" + value;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url || "");
  }
}

export function basename(path) {
  if (!path) return "";
  const noQuery = String(path).split(/[?#]/)[0];
  const parts = noQuery.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

export function guessFilename(url) {
  try {
    const urlObj = new URL(url);
    const last = urlObj.pathname.split("/").filter(Boolean).pop();
    if (!last) return "";
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  } catch {
    return "";
  }
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = value;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  const text = index === 0 || size >= 100 ? Math.round(size).toString() : size.toFixed(1);
  return `${text} ${units[index]}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

export function formatClock(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const now = new Date();
  const hhmm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.toDateString() === now.toDateString()) return hhmm;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${hhmm}`;
}

export function truncateMiddle(text, max = 60) {
  const value = String(text || "");
  if (value.length <= max) return value;
  const half = Math.floor((max - 1) / 2);
  return `${value.slice(0, half)}…${value.slice(-half)}`;
}

export function cookieNameList(cookie) {
  const names = [];
  for (const part of String(cookie || "").split(";")) {
    const name = part.trim().split("=")[0];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}
