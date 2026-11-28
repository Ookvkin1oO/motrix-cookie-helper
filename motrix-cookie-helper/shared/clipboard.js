/** 复制到剪贴板：优先用异步剪贴板 API，失败时退回 textarea + execCommand。 */
export async function copyText(text) {
  const value = String(text == null ? "" : text);
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    /* 某些扩展页面在无焦点时会拒绝，走兜底 */
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** 按钮短暂变成「已复制」，给用户反馈。 */
export function flashLabel(button, label = "已复制", duration = 1200) {
  if (!button) return;
  if (!button.dataset.originalLabel) button.dataset.originalLabel = button.textContent;
  button.textContent = label;
  clearTimeout(Number(button.dataset.flashTimer));
  const timer = setTimeout(() => {
    button.textContent = button.dataset.originalLabel;
    button.dataset.flashTimer = "";
  }, duration);
  button.dataset.flashTimer = String(timer);
}
