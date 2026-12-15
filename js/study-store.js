/**
 * 稳稳向前 · 学习数据层
 * Browser-only IndexedDB store. No network calls and no user data is written to the repository.
 * The legacy localStorage key is intentionally read-only here.
 */
const IS_PREVIEW_PATH = Boolean(globalThis.location?.pathname.includes('/preview/'));
export const LEGACY_DAILY_KEY = IS_PREVIEW_PATH ? 'steady-forward-preview-records-v1' : 'steady-forward-records-v1';
export const DB_NAME = IS_PREVIEW_PATH ? 'steady-study-preview-db' : 'steady-study-db';
export const DB_VERSION = 1;
export const BACKUP_SCHEMA_VERSION = 1;
export const APP_VERSION = '0.3.0';

export const STORES = Object.freeze({
  sessions: 'practiceSessions',
  wrongQuestions: 'wrongQuestions',
  plans: 'plans',
  topics: 'topics',
  meta: 'meta'
});

const STORE_NAMES = Object.values(STORES);

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 请求失败'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB 事务已中止'));
    transaction.onerror = () => reject(transaction.error || new Error('IndexedDB 事务失败'));
  });
}

export function openStudyDB() {
  if (!('indexedDB' in globalThis)) {
    return Promise.reject(new Error('当前浏览器不支持 IndexedDB'));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.sessions)) {
        const store = db.createObjectStore(STORES.sessions, { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('moduleId', 'moduleId', { unique: false });
        store.createIndex('topicId', 'topicId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.wrongQuestions)) {
        const store = db.createObjectStore(STORES.wrongQuestions, { keyPath: 'id' });
        store.createIndex('sessionId', 'sessionId', { unique: false });
        store.createIndex('nextReviewAt', 'nextReviewAt', { unique: false });
        store.createIndex('topicId', 'topicId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.plans)) {
        const store = db.createObjectStore(STORES.plans, { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.topics)) {
        const store = db.createObjectStore(STORES.topics, { keyPath: 'id' });
        store.createIndex('parentId', 'parentId', { unique: false });
        store.createIndex('moduleId', 'moduleId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('无法打开学习数据库'));
    request.onblocked = () => reject(new Error('学习数据库升级被其他页面阻塞，请关闭旧页面后重试'));
  });
}

export async function putRecord(storeName, record) {
  if (!STORE_NAMES.includes(storeName)) throw new Error('未知的数据表');
  if (!record || typeof record !== 'object' || !record.id) throw new Error('记录必须包含稳定的 id');
  const db = await openStudyDB();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    await transactionDone(tx);
    return record;
  } finally {
    db.close();
  }
}

export async function putRecords(storeName, records) {
  if (!STORE_NAMES.includes(storeName)) throw new Error('未知的数据表');
  if (!Array.isArray(records) || records.some(record => !record || typeof record !== 'object' || !record.id)) {
    throw new Error('批量写入的数据格式不正确');
  }
  if (!records.length) return [];
  const db = await openStudyDB();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    const done = transactionDone(tx);
    const objectStore = tx.objectStore(storeName);
    records.forEach(record => objectStore.put(record));
    await done;
    return records;
  } finally {
    db.close();
  }
}

export async function getRecord(storeName, id) {
  if (!STORE_NAMES.includes(storeName)) throw new Error('未知的数据表');
  const db = await openStudyDB();
  try {
    const tx = db.transaction(storeName, 'readonly');
    const result = await requestResult(tx.objectStore(storeName).get(id));
    await transactionDone(tx);
    return result ?? null;
  } finally {
    db.close();
  }
}

export async function getAllRecords(storeName) {
  if (!STORE_NAMES.includes(storeName)) throw new Error('未知的数据表');
  const db = await openStudyDB();
  try {
    const tx = db.transaction(storeName, 'readonly');
    const result = await requestResult(tx.objectStore(storeName).getAll());
    await transactionDone(tx);
    return result;
  } finally {
    db.close();
  }
}

export async function deleteRecord(storeName, id) {
  if (!STORE_NAMES.includes(storeName)) throw new Error('未知的数据表');
  const db = await openStudyDB();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

/**
 * Keep this taxonomy deliberately small: users can add their actual textbook/question-bank
 * categories. Do not pretend this starter list is a complete or authoritative syllabus.
 */
export const SUBJECTS = Object.freeze([
  { id: 'data-analysis', name: '资料分析' },
  { id: 'quantitative', name: '数量关系' },
  { id: 'verbal', name: '言语理解' },
  { id: 'logic', name: '判断推理' },
  { id: 'politics', name: '政治理论' },
  { id: 'general-knowledge', name: '常识判断' }
]);

export function makeId(prefix = 'rec') {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function validatePracticeSession(input) {
  const required = ['date', 'moduleId', 'total', 'correct', 'wrong', 'unanswered', 'durationSeconds'];
  for (const key of required) {
    if (!(key in input)) throw new Error(`缺少训练记录字段：${key}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('日期格式应为 YYYY-MM-DD');
  if (!SUBJECTS.some(subject => subject.id === input.moduleId)) throw new Error('请选择有效的行测模块');
  for (const key of ['total', 'correct', 'wrong', 'unanswered', 'durationSeconds']) {
    if (!Number.isInteger(input[key]) || input[key] < 0) throw new Error(`${key} 必须是非负整数`);
  }
  if (input.correct + input.wrong + input.unanswered !== input.total) {
    throw new Error('正确数 + 错误数 + 未答数必须等于总题数');
  }
  return true;
}

export function calculateSessionMetrics(session) {
  const answered = session.correct + session.wrong;
  return {
    answered,
    accuracy: answered ? session.correct / answered : null,
    completion: session.total ? answered / session.total : null,
    averageSecondsPerAnswered: answered ? session.durationSeconds / answered : null
  };
}

export function readLegacyDailyRecords() {
  try {
    const raw = localStorage.getItem(LEGACY_DAILY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function exportBackup() {
  const collections = {};
  for (const storeName of STORE_NAMES) {
    collections[storeName] = await getAllRecords(storeName);
  }
  return {
    app: '稳稳向前',
    app_version: APP_VERSION,
    schema_version: BACKUP_SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    legacy_daily_records: readLegacyDailyRecords(),
    collections
  };
}

export function validateBackup(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('备份文件不是有效对象');
  }
  if (payload.app !== '稳稳向前' || payload.schema_version !== BACKUP_SCHEMA_VERSION) {
    throw new Error('备份版本不兼容，未导入任何数据');
  }
  if (!payload.collections || typeof payload.collections !== 'object') {
    throw new Error('备份缺少数据集合');
  }
  for (const storeName of STORE_NAMES) {
    const rows = payload.collections[storeName] ?? [];
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || !row.id)) {
      throw new Error(`备份中的 ${storeName} 数据格式不正确`);
    }
  }
  if (payload.legacy_daily_records != null &&
      (typeof payload.legacy_daily_records !== 'object' || Array.isArray(payload.legacy_daily_records))) {
    throw new Error('旧版每日记录格式不正确');
  }
  return true;
}

/**
 * Merge-only import: existing IDs win, so importing a backup cannot silently overwrite
 * current records. Legacy daily records are also merged by date without replacing existing days.
 */
export async function importBackup(payload) {
  validateBackup(payload);
  const db = await openStudyDB();
  try {
    const tx = db.transaction(STORE_NAMES, 'readwrite');
    const done = transactionDone(tx);
    for (const storeName of STORE_NAMES) {
      const store = tx.objectStore(storeName);
      const rows = payload.collections[storeName] ?? [];
      const keysRequest = store.getAllKeys();
      keysRequest.onsuccess = () => {
        const existing = new Set(keysRequest.result);
        for (const row of rows) {
          if (!existing.has(row.id)) {
            store.add(row);
            existing.add(row.id);
          }
        }
      };
      keysRequest.onerror = () => tx.abort();
    }
    await done;
  } finally {
    db.close();
  }

  const legacy = payload.legacy_daily_records;
  if (legacy && typeof localStorage !== 'undefined') {
    const current = readLegacyDailyRecords();
    let changed = false;
    for (const [date, record] of Object.entries(legacy)) {
      if (!(date in current)) {
        current[date] = record;
        changed = true;
      }
    }
    if (changed) localStorage.setItem(LEGACY_DAILY_KEY, JSON.stringify(current));
  }
  return true;
}
