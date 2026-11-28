/**
 * 纯逻辑冒烟测试：只覆盖不依赖 chrome.* 的部分。
 * 运行：node tools/smoke_test.mjs
 */

import assert from "node:assert/strict";
import { cookieNameList, basename, guessFilename, formatBytes, normalizeUrl } from "../shared/format.js";
import { recordToText } from "../shared/card.js";

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}\n    ${error.message}`);
    process.exitCode = 1;
  }
}

check("normalizeUrl 补全裸域名", () => {
  assert.equal(normalizeUrl("example.com/a.zip"), "https://example.com/a.zip");
});

check("normalizeUrl 保留 http/https", () => {
  assert.equal(normalizeUrl("http://x.test/f.iso"), "http://x.test/f.iso");
  assert.equal(normalizeUrl("https://x.test/f.iso"), "https://x.test/f.iso");
});

check("normalizeUrl 拒绝 blob/data/javascript", () => {
  assert.equal(normalizeUrl("blob:https://x.test/123"), "");
  assert.equal(normalizeUrl("data:text/plain,hi"), "");
  assert.equal(normalizeUrl("javascript:alert(1)"), "");
  assert.equal(normalizeUrl(""), "");
});

check("basename 处理 Windows 绝对路径", () => {
  assert.equal(basename("C:\\Users\\KoNya233\\Downloads\\demo.zip"), "demo.zip");
  assert.equal(basename("/home/u/demo.zip"), "demo.zip");
  assert.equal(basename(""), "");
});

check("guessFilename 解码路径并忽略查询串", () => {
  assert.equal(guessFilename("https://x.test/a/b%E6%B5%8B%E8%AF%95.zip?token=1"), "b测试.zip");
  assert.equal(guessFilename("https://x.test/"), "");
});

check("cookieNameList 提取名字并去重", () => {
  assert.deepEqual(cookieNameList("sid=1; uid=2; sid=3"), ["sid", "uid"]);
  assert.deepEqual(cookieNameList(""), []);
});

check("formatBytes 小于 1KB 时保留 B", () => {
  assert.equal(formatBytes(0), "");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
});

check("recordToText 按固定顺序拼接且不输出空字段", () => {
  const text = recordToText({
    url: "https://x.test/a.zip",
    cookie: "sid=1",
    ua: "Mozilla/5.0",
    referer: "https://x.test/page",
    authorization: "Bearer abc",
  });
  assert.equal(
    text,
    [
      "URL: https://x.test/a.zip",
      "Cookie: sid=1",
      "User-Agent: Mozilla/5.0",
      "Referer: https://x.test/page",
      "Authorization: Bearer abc",
    ].join("\n")
  );
});

check("recordToText 没有 Cookie / Referer / Authorization 时只留 URL", () => {
  const text = recordToText({ url: "https://x.test/a.zip", ua: "Mozilla/5.0" });
  assert.equal(text, ["URL: https://x.test/a.zip", "User-Agent: Mozilla/5.0"].join("\n"));
});

check("recordToText 复制的是原始值（服务端已存在的前缀照抄）", () => {
  const text = recordToText({ url: "https://x.test/a.zip", authorization: "Basic dTpw" });
  assert.ok(text.includes("Authorization: Basic dTpw"));
});

console.log(`\n${passed} 项通过${process.exitCode ? "（有失败）" : ""}`);
