import {
  SUBJECTS,
  STORES,
  makeId,
  putRecord,
  getAllRecords,
  validatePracticeSession,
  calculateSessionMetrics,
  exportBackup,
  importBackup
} from './study-store.js';

const $ = (id) => document.getElementById(id);
const pageHome = $('homePage');
const pageTraining = $('trainingPage');
const tabButtons = Array.from(document.querySelectorAll('[data-page-target]'));
const form = $('trainingForm');
const message = $('trainingMessage');
const moduleSelect = $('trainingModule');
const dateInput = $('trainingDate');
const recordsList = $('trainingRecords');

function localDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function showMessage(text, kind = 'info') {
  message.textContent = text;
  message.dataset.kind = kind;
  message.hidden = !text;
}

function switchPage(pageName) {
  const isTraining = pageName === 'training';
  pageHome.hidden = isTraining;
  pageTraining.hidden = !isTraining;
  tabButtons.forEach((button) => {
    const active = button.dataset.pageTarget === pageName;
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (isTraining) refreshTrainingView();
}

function appendTextElement(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

function renderSubjects() {
  moduleSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '请选择模块';
  placeholder.disabled = true;
  placeholder.selected = true;
  moduleSelect.appendChild(placeholder);

  SUBJECTS.forEach((subject) => {
    const option = document.createElement('option');
    option.value = subject.id;
    option.textContent = subject.name;
    moduleSelect.appendChild(option);
  });
}

function subjectName(moduleId) {
  return SUBJECTS.find((item) => item.id === moduleId)?.name || '未分类';
}

function formatDuration(seconds) {
  if (!seconds) return '未填写用时';
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? `${minutes} 分钟` : `${minutes.toFixed(1)} 分钟`;
}

function renderSummary(records) {
  const totalQuestions = records.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const totalAnswered = records.reduce((sum, item) => sum + Number(item.correct || 0) + Number(item.wrong || 0), 0);
  const totalCorrect = records.reduce((sum, item) => sum + Number(item.correct || 0), 0);
  const accuracy = totalAnswered ? Math.round(totalCorrect / totalAnswered * 100) : null;

  $('trainingSessionCount').textContent = String(records.length);
  $('trainingQuestionCount').textContent = String(totalQuestions);
  $('trainingAccuracy').textContent = accuracy === null ? '—' : `${accuracy}%`;
  $('trainingAccuracyHint').textContent = totalAnswered
    ? `按已答 ${totalAnswered} 题加权计算，未答不计入`
    : '录入训练后显示';
}

function renderRecords(records) {
  recordsList.replaceChildren();
  if (!records.length) {
    appendTextElement(recordsList, 'p', 'training-empty', '还没有训练记录。完成一组纸质练习后，在上方录入即可。');
    return;
  }

  records
    .slice()
    .sort((a, b) => {
      const dateCompare = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCompare) return dateCompare;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    })
    .slice(0, 12)
    .forEach((record) => {
      const card = document.createElement('article');
      card.className = 'training-record';

      const header = document.createElement('div');
      header.className = 'training-record-header';
      appendTextElement(header, 'strong', 'training-record-subject', subjectName(record.moduleId));
      appendTextElement(header, 'time', 'training-record-date', record.date || '日期未知');
      card.appendChild(header);

      const topic = record.topicName ? ` · ${record.topicName}` : '';
      appendTextElement(card, 'div', 'training-record-title', `${record.trainingType || '专项练习'}${topic}`);

      const answered = Number(record.correct || 0) + Number(record.wrong || 0);
      const metrics = calculateSessionMetrics(record);
      const accuracy = metrics.accuracy === null ? '—' : `${Math.round(metrics.accuracy * 100)}%`;
      const detail = `共 ${record.total} 题 · 对 ${record.correct} · 错 ${record.wrong} · 未答 ${record.unanswered} · 正确率 ${accuracy}`;
      appendTextElement(card, 'p', 'training-record-detail', detail);
      appendTextElement(card, 'p', 'training-record-meta', `${record.source || '未注明来源'} · 已答 ${answered} 题 · ${formatDuration(record.durationSeconds)}`);

      if (record.notes) appendTextElement(card, 'p', 'training-record-notes', record.notes);
      recordsList.appendChild(card);
    });
}

async function refreshTrainingView() {
  try {
    const records = await getAllRecords(STORES.sessions);
    renderSummary(records);
    renderRecords(records);
  } catch (error) {
    showMessage(`暂时无法读取本机学习数据：${error.message || '数据库不可用'}`, 'error');
  }
}

function readInteger(id, label) {
  const value = Number($(id).value);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label}请填写不小于 0 的整数。`);
  }
  return value;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('');

  try {
    const moduleId = moduleSelect.value;
    if (!moduleId) throw new Error('请先选择行测模块。');

    const total = readInteger('trainingTotal', '总题数');
    const correct = readInteger('trainingCorrect', '正确数');
    const wrong = readInteger('trainingWrong', '错误数');
    const durationMinutes = Number($('trainingDuration').value || 0);

    if (total <= 0) throw new Error('总题数至少为 1。');
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      throw new Error('用时请填写不小于 0 的分钟数。');
    }

    const unanswered = total - correct - wrong;
    if (unanswered < 0) throw new Error('正确数与错误数之和不能超过总题数。');

    const topicName = $('trainingTopic').value.trim();
    const record = {
      id: makeId('session'),
      date: dateInput.value,
      moduleId,
      moduleName: subjectName(moduleId),
      topicId: topicName || null,
      topicName,
      trainingType: $('trainingType').value,
      source: $('trainingSource').value,
      total,
      correct,
      wrong,
      unanswered,
      durationSeconds: Math.round(durationMinutes * 60),
      notes: $('trainingNotes').value.trim(),
      createdAt: new Date().toISOString()
    };

    validatePracticeSession(record);
    await putRecord(STORES.sessions, record);
    form.reset();
    dateInput.value = localDateISO();
    $('trainingSource').value = '纸质题目';
    showMessage('这组训练已保存到当前设备。复盘时间也别忘了留出来。', 'success');
    await refreshTrainingView();
  } catch (error) {
    showMessage(error.message || '保存失败，请检查填写内容后重试。', 'error');
  }
});

tabButtons.forEach((button) => {
  button.addEventListener('click', () => switchPage(button.dataset.pageTarget));
});

$('exportAllBtn').addEventListener('click', async () => {
  try {
    const payload = await exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `稳稳向前-完整备份-${localDateISO()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showMessage('完整备份已导出，记得保存到其他位置。', 'success');
  } catch (error) {
    showMessage(`导出失败：${error.message || '请稍后重试'}`, 'error');
  }
});

$('importAllBtn').addEventListener('click', () => $('importAllFile').click());
$('importAllFile').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    if (!window.confirm('导入会合并备份中的数据。同一条记录不会重复导入，已有记录不会被覆盖。继续吗？')) return;
    await importBackup(payload);
    showMessage('完整备份已合并。页面即将刷新，以重新载入每日记录。', 'success');
    window.setTimeout(() => window.location.reload(), 800);
  } catch (error) {
    showMessage(`导入失败，未完成恢复：${error.message || '文件格式错误'}`, 'error');
  } finally {
    event.target.value = '';
  }
});

if (location.pathname.includes('/preview/')) {
  $('previewFlag').hidden = false;
  document.title = '稳稳向前 · 预览版';
}

renderSubjects();
dateInput.value = localDateISO();
$('trainingSource').value = '纸质题目';
refreshTrainingView();
