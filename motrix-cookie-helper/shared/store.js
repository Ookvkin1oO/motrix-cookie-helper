/**
 * 记录存储：只放 chrome.storage.session（内存，关浏览器即清空），
 * 不写 storage.local、不落盘。
 */

const RECORDS_KEY = "records";

/** 内存中最多保留的记录条数，超出丢弃最旧的。 */
export const MAX_RECORDS = 30;

const area = chrome.storage.session;

let tail = Promise.resolve();

/** 串行化读-改-写，避免两次抓取并发时互相覆盖。 */
function serial(task) {
  const run = tail.then(task, task);
  tail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function newId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function listRecords() {
  const stored = await area.get(RECORDS_KEY);
  const records = stored[RECORDS_KEY];
  return Array.isArray(records) ? records : [];
}

export function addRecord(record) {
  return serial(async () => {
    const records = await listRecords();
    const next = [record, ...records].slice(0, MAX_RECORDS);
    await area.set({ [RECORDS_KEY]: next });
    return next;
  });
}

export function removeRecord(id) {
  return serial(async () => {
    const records = await listRecords();
    const next = records.filter((record) => record.id !== id);
    await area.set({ [RECORDS_KEY]: next });
    return next;
  });
}

export function clearRecords() {
  return serial(async () => {
    await area.set({ [RECORDS_KEY]: [] });
    return [];
  });
}
