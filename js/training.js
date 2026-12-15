import {
  SUBJECTS,
  STORES,
  makeId,
  putRecord,
  putRecords,
  getAllRecords,
  deleteRecord,
  validatePracticeSession,
  calculateSessionMetrics,
  exportBackup,
  importBackup
} from './study-store.js';
import { flattenTopicCatalog } from './topic-catalog.js';

const $ = (id) => document.getElementById(id);
const pageHome = $('homePage');
const pageTraining = $('trainingPage');
const tabButtons = Array.from(document.querySelectorAll('[data-page-target]'));
const form = $('trainingForm');
const message = $('trainingMessage');
const moduleSelect = $('trainingModule');
const categorySelect = $('trainingCategory');
const knowledgeSelect = $('trainingKnowledge');
const dateInput = $('trainingDate');
const recordsList = $('trainingRecords');
const topicManagerList = $('topicTreeList');
let allSessions = [];
let topicRows = [];
let editingId = null;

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

function showTaxonomyMessage(text, kind = 'info') {
  const node = $('taxonomyMessage');
  node.textContent = text;
  node.dataset.kind = kind;
  node.hidden = !text;
}

function switchPage(pageName) {
  const pages = {
    home: pageHome,
    training: pageTraining,
    plan: $('planPage'),
    wrong: $('wrongPage'),
    mine: $('minePage')
  };
  if (!pages[pageName]) return;
  Object.entries(pages).forEach(([name, page]) => {
    page.hidden = name !== pageName;
  });
  tabButtons.forEach((button) => {
    const active = button.dataset.pageTarget === pageName;
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (pageName === 'training') refreshTrainingView();
  window.dispatchEvent(new CustomEvent('app:pagechange', { detail: { pageName } }));
}

function appendTextElement(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

function addOption(select, value, label, selected = false) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  option.selected = selected;
  select.appendChild(option);
  return option;
}

function renderSubjects() {
  const selects = [moduleSelect, $('topicManageModule')];
  selects.forEach((select) => {
    select.replaceChildren();
    addOption(select, '', '请选择模块');
    SUBJECTS.forEach((subject) => addOption(select, subject.id, subject.name));
  });

  const filter = $('trainingFilterModule');
  filter.replaceChildren();
  addOption(filter, '', '全部模块');
  SUBJECTS.forEach((subject) => addOption(filter, subject.id, subject.name));
}

function subjectName(moduleId) {
  return SUBJECTS.find((item) => item.id === moduleId)?.name || '未分类';
}

function activeCategories(moduleId) {
  return topicRows
    .filter(row => row.level === 2 && row.moduleId === moduleId && row.active !== false)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name, 'zh-CN'));
}

function activeKnowledgePoints(categoryId) {
  return topicRows
    .filter(row => row.level === 3 && row.parentId === categoryId && row.active !== false)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name, 'zh-CN'));
}

function topicById(id) {
  return topicRows.find(row => row.id === id) || null;
}

function fillCategorySelect(select, moduleId, placeholder, selectedId = '') {
  select.replaceChildren();
  addOption(select, '', placeholder);
  const rows = activeCategories(moduleId);
  rows.forEach(row => addOption(select, row.id, row.name, row.id === selectedId));
  select.disabled = !moduleId || rows.length === 0;
}

function fillKnowledgeSelect(categoryId, selectedId = '') {
  knowledgeSelect.replaceChildren();
  addOption(knowledgeSelect, '', categoryId ? '不细分到三级知识点' : '先选择二级题型');
  const rows = activeKnowledgePoints(categoryId);
  rows.forEach(row => addOption(knowledgeSelect, row.id, row.name, row.id === selectedId));
  knowledgeSelect.disabled = !categoryId || rows.length === 0;
}

function refreshTrainingTaxonomy(categoryId = '', knowledgeId = '') {
  fillCategorySelect(categorySelect, moduleSelect.value, '请选择二级题型（选填）', categoryId);
  fillKnowledgeSelect(categorySelect.value, knowledgeId);
}

function renderFilterCategories(selectedId = '') {
  const moduleId = $('trainingFilterModule').value;
  fillCategorySelect($('trainingFilterCategory'), moduleId, moduleId ? '全部题型' : '先选择模块', selectedId);
  $('trainingFilterCategory').disabled = !moduleId;
}

function formatDuration(seconds) {
  if (!seconds) return '未填写用时';
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? `${minutes} 分钟` : `${minutes.toFixed(1)} 分钟`;
}

function percentText(value) {
  return value === null ? '—' : `${Math.round(value * 100)}%`;
}

function aggregate(records) {
  const totalQuestions = records.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const answered = records.reduce((sum, item) => sum + Number(item.correct || 0) + Number(item.wrong || 0), 0);
  const correct = records.reduce((sum, item) => sum + Number(item.correct || 0), 0);
  const wrong = records.reduce((sum, item) => sum + Number(item.wrong || 0), 0);
  const timedAnswered = records.reduce((sum, item) =>
    sum + (Number(item.durationSeconds || 0) > 0
      ? Number(item.correct || 0) + Number(item.wrong || 0)
      : 0), 0);
  const duration = records.reduce((sum, item) => sum + Number(item.durationSeconds || 0), 0);
  return {
    sessions: records.length,
    totalQuestions,
    answered,
    correct,
    wrong,
    accuracy: answered ? correct / answered : null,
    completion: totalQuestions ? answered / totalQuestions : null,
    timedAnswered,
    averageSeconds: timedAnswered ? duration / timedAnswered : null
  };
}

function renderSummary(records) {
  const stats = aggregate(records);
  $('trainingSessionCount').textContent = String(stats.sessions);
  $('trainingQuestionCount').textContent = String(stats.totalQuestions);
  $('trainingAccuracy').textContent = percentText(stats.accuracy);
  $('trainingAccuracyHint').textContent = stats.answered
    ? `已答 ${stats.answered} 题 · 完成率 ${percentText(stats.completion)} · ${stats.averageSeconds === null ? '尚无有效用时数据' : `平均 ${stats.averageSeconds.toFixed(1)} 秒/题`}`
    : '录入训练后显示；正确率按已答题数加权计算';
}

function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}小时${minutes}分` : `${minutes}分钟`;
}

function renderModuleOverview(records) {
  const root = $('trainingModuleOverview');
  root.replaceChildren();
  SUBJECTS.forEach(subject => {
    const stats = aggregate(records.filter(item => item.moduleId === subject.id));
    const card = document.createElement('article');
    card.className = 'module-stat-card';
    appendTextElement(card, 'div', 'module-stat-name', subject.name);
    const main = document.createElement('div');
    main.className = 'module-stat-main';
    appendTextElement(main, 'strong', 'module-stat-accuracy', percentText(stats.accuracy));
    appendTextElement(main, 'span', 'module-stat-sessions', `${stats.sessions} 组训练`);
    card.appendChild(main);
    appendTextElement(card, 'p', 'module-stat-foot', stats.answered
      ? `已答 ${stats.answered} 题 · 对 ${stats.correct} · 错 ${stats.wrong}`
      : '尚无训练记录');
    appendTextElement(card, 'p', 'module-stat-time', stats.sessions
      ? `累计 ${formatDuration(stats.duration)} · ${stats.averageSeconds === null ? '暂无平均速度' : `平均 ${stats.averageSeconds.toFixed(1)} 秒/题`}`
      : '累计用时 —');
    const bar = document.createElement('div');
    bar.className = 'module-stat-track';
    const fill = document.createElement('span');
    fill.style.width = stats.accuracy === null ? '0%' : `${Math.round(stats.accuracy * 100)}%`;
    bar.appendChild(fill);
    card.appendChild(bar);
    root.appendChild(card);
  });
}

function getFilteredSessions() {
  const moduleId = $('trainingFilterModule').value;
  const categoryId = $('trainingFilterCategory').value;
  const from = $('trainingFilterFrom').value;
  const to = $('trainingFilterTo').value;
  return allSessions.filter(record => {
    if (moduleId && record.moduleId !== moduleId) return false;
    if (categoryId && record.categoryId !== categoryId) return false;
    if (from && String(record.date || '') < from) return false;
    if (to && String(record.date || '') > to) return false;
    return true;
  });
}

function renderRecords(records) {
  recordsList.replaceChildren();
  $('trainingFilterCount').textContent = `当前筛选 ${records.length} 组训练`;
  if (!records.length) {
    appendTextElement(recordsList, 'p', 'training-empty',
      allSessions.length ? '没有符合当前筛选条件的记录，试试调整筛选范围。' : '还没有训练记录。完成一组纸质练习后，在上方录入即可。');
    return;
  }

  records
    .slice()
    .sort((a, b) => {
      const dateCompare = String(b.date || '').localeCompare(String(a.date || ''));
      return dateCompare || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    })
    .slice(0, 30)
    .forEach(record => {
      const card = document.createElement('article');
      card.className = 'training-record';
      const header = document.createElement('div');
      header.className = 'training-record-header';
      appendTextElement(header, 'strong', 'training-record-subject', subjectName(record.moduleId));
      appendTextElement(header, 'time', 'training-record-date', record.date || '日期未知');
      card.appendChild(header);

      const category = record.categoryName || topicById(record.categoryId)?.name || '';
      const topic = record.topicName || topicById(record.topicId)?.name || '';
      const topicText = [category, topic].filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(' / ');
      appendTextElement(card, 'div', 'training-record-title',
        `${record.trainingType || '专项练习'}${topicText ? ` · ${topicText}` : ''}`);

      const metrics = calculateSessionMetrics(record);
      const detail = `共 ${record.total} 题 · 对 ${record.correct} · 错 ${record.wrong} · 未答 ${record.unanswered} · 正确率 ${percentText(metrics.accuracy)}`;
      appendTextElement(card, 'p', 'training-record-detail', detail);
      appendTextElement(card, 'p', 'training-record-meta',
        `${record.source || '未注明来源'} · ${formatDuration(record.durationSeconds)}`);
      if (record.topicNote && record.topicNote !== topic) {
        appendTextElement(card, 'p', 'training-record-meta', `补充分类：${record.topicNote}`);
      }
      if (record.notes) appendTextElement(card, 'p', 'training-record-notes', record.notes);

      const actions = document.createElement('div');
      actions.className = 'training-record-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'training-record-action';
      edit.textContent = '修改';
      edit.addEventListener('click', () => beginEdit(record));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'training-record-action danger';
      remove.textContent = '删除';
      remove.addEventListener('click', async () => {
        if (!window.confirm('确定删除这组训练记录吗？删除后无法撤销。')) return;
        try {
          await deleteRecord(STORES.sessions, record.id);
          const linkedPlans = await getAllRecords(STORES.plans);
          for (const plan of linkedPlans.filter(item => item.relatedSessionId === record.id)) {
            await deleteRecord(STORES.plans, plan.id);
          }
          if (editingId === record.id) resetTrainingForm();
          await refreshTrainingView();
          showMessage('训练记录已删除。', 'success');
        } catch (error) {
          showMessage(`删除失败：${error.message || '请重试'}`, 'error');
        }
      });
      actions.append(edit, remove);
      card.appendChild(actions);
      recordsList.appendChild(card);
    });

  if (records.length > 30) {
    appendTextElement(recordsList, 'p', 'training-help', '这里只显示最近 30 组符合条件的记录；全部数据仍保存在本机备份中。');
  }
}

function renderTopicManager() {
  const moduleId = $('topicManageModule').value;
  topicManagerList.replaceChildren();
  if (!moduleId) {
    appendTextElement(topicManagerList, 'p', 'training-empty', '请选择模块查看目录。');
    return;
  }

  const categories = topicRows
    .filter(row => row.moduleId === moduleId && row.level === 2)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name, 'zh-CN'));

  if (!categories.length) {
    appendTextElement(topicManagerList, 'p', 'training-empty', '这个模块还没有二级题型，可以在上方新增。');
    return;
  }

  categories.forEach(category => {
    const group = document.createElement('div');
    group.className = `taxonomy-group${category.active === false ? ' is-inactive' : ''}`;
    const head = document.createElement('div');
    head.className = 'taxonomy-row';
    appendTextElement(head, 'strong', 'taxonomy-name', category.name);
    appendTextElement(head, 'span', 'taxonomy-level', '二级题型');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = '改名';
    edit.className = 'taxonomy-action';
    edit.addEventListener('click', () => renameTopic(category));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = category.active === false ? '启用' : '停用';
    toggle.className = 'taxonomy-action';
    toggle.addEventListener('click', () => toggleTopic(category));
    head.append(edit, toggle);
    group.appendChild(head);

    const children = topicRows
      .filter(row => row.parentId === category.id && row.level === 3)
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name, 'zh-CN'));
    children.forEach(child => {
      const row = document.createElement('div');
      row.className = `taxonomy-row taxonomy-child${child.active === false ? ' is-inactive' : ''}`;
      appendTextElement(row, 'span', 'taxonomy-name', child.name);
      appendTextElement(row, 'span', 'taxonomy-level', '三级');
      const childEdit = document.createElement('button');
      childEdit.type = 'button';
      childEdit.textContent = '改名';
      childEdit.className = 'taxonomy-action';
      childEdit.addEventListener('click', () => renameTopic(child));
      const childToggle = document.createElement('button');
      childToggle.type = 'button';
      childToggle.textContent = child.active === false ? '启用' : '停用';
      childToggle.className = 'taxonomy-action';
      childToggle.addEventListener('click', () => toggleTopic(child));
      row.append(childEdit, childToggle);
      group.appendChild(row);
    });
    topicManagerList.appendChild(group);
  });
}

async function renameTopic(topic) {
  const nextName = window.prompt('修改目录名称', topic.name);
  if (nextName === null) return;
  const name = nextName.trim();
  if (!name) {
    showTaxonomyMessage('名称不能为空。', 'error');
    return;
  }
  const duplicate = topicRows.some(row =>
    row.id !== topic.id && row.moduleId === topic.moduleId &&
    row.parentId === topic.parentId && row.level === topic.level &&
    row.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase() && row.active !== false
  );
  if (duplicate) {
    showTaxonomyMessage('同一层级下已经有同名目录。', 'error');
    return;
  }
  try {
    await putRecord(STORES.topics, { ...topic, name, updatedAt: new Date().toISOString() });
    showTaxonomyMessage('目录名称已更新。', 'success');
    await refreshTrainingView();
  } catch (error) {
    showTaxonomyMessage(`修改失败：${error.message || '请重试'}`, 'error');
  }
}

async function toggleTopic(topic) {
  const isActive = topic.active !== false;
  const verb = isActive ? '停用' : '重新启用';
  if (!window.confirm(`${verb}“${topic.name}”吗？历史训练记录不会被删除。`)) return;
  try {
    await putRecord(STORES.topics, { ...topic, active: !isActive, updatedAt: new Date().toISOString() });
    showTaxonomyMessage(`已${verb}目录项。历史记录保留不变。`, 'success');
    await refreshTrainingView();
  } catch (error) {
    showTaxonomyMessage(`${verb}失败：${error.message || '请重试'}`, 'error');
  }
}

function renderTopicManagerParent() {
  const moduleId = $('topicManageModule').value;
  const parent = $('topicManageParent');
  parent.replaceChildren();
  addOption(parent, '', moduleId ? '请选择所属二级题型' : '请先选择模块');
  activeCategories(moduleId).forEach(row => addOption(parent, row.id, row.name));
  const needsParent = $('topicManageLevel').value === '3';
  parent.disabled = !needsParent || !moduleId;
}

function renderAllFiltered() {
  const filtered = getFilteredSessions();
  renderSummary(filtered);
  renderRecords(filtered);
}

function beginEdit(record) {
  editingId = record.id;
  dateInput.value = record.date || localDateISO();
  moduleSelect.value = record.moduleId || '';
  refreshTrainingTaxonomy(record.categoryId || '', record.topicId || '');
  categorySelect.value = record.categoryId || '';
  fillKnowledgeSelect(record.categoryId || '', record.topicId || '');
  knowledgeSelect.value = record.topicId || '';
  $('trainingTopicNote').value = record.topicNote || (!record.categoryId ? (record.topicName || '') : '');
  $('trainingType').value = record.trainingType || '专项练习';
  $('trainingSource').value = record.source || '纸质题目';
  $('trainingTotal').value = record.total ?? '';
  $('trainingCorrect').value = record.correct ?? '';
  $('trainingHasUnanswered').checked = Number(record.unanswered || 0) > 0;
  $('trainingUnanswered').value = Number(record.unanswered || 0);
  $('trainingUnansweredWrap').hidden = !$('trainingHasUnanswered').checked;
  $('trainingDuration').value = record.durationSeconds ? (record.durationSeconds / 60) : '';
  updateQuickCalculation();
  $('trainingNotes').value = record.notes || '';
  $('trainingSubmitButton').textContent = '保存修改';
  $('cancelTrainingEdit').hidden = false;
  showMessage('正在修改这组训练记录；保存后会更新原记录，不会重复新增。', 'info');
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetTrainingForm() {
  editingId = null;
  form.reset();
  dateInput.value = localDateISO();
  $('trainingDateDetail').value = dateInput.value;
  $('trainingHasUnanswered').checked = false;
  $('trainingUnanswered').value = '0';
  $('trainingUnansweredWrap').hidden = true;
  moduleSelect.value = '';
  refreshTrainingTaxonomy();
  $('trainingSource').value = '纸质题目';
  $('trainingType').value = '专项练习';
  $('trainingSubmitButton').textContent = '保存训练记录';
  updateQuickCalculation();
  $('cancelTrainingEdit').hidden = true;
}

function readInteger(id, label) {
  const value = Number($(id).value);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label}请填写不小于 0 的整数。`);
  }
  return value;
}

function updateQuickCalculation() {
  const totalRaw = $('trainingTotal').value;
  const correctRaw = $('trainingCorrect').value;
  const hasUnanswered = $('trainingHasUnanswered').checked;
  $('trainingUnansweredWrap').hidden = !hasUnanswered;
  const unansweredRaw = hasUnanswered ? $('trainingUnanswered').value : '0';
  if (totalRaw === '' || correctRaw === '') {
    $('trainingCalculation').textContent = '填写题数后，系统自动计算错题数和正确率。';
    $('trainingCalculation').dataset.kind = 'info';
    return;
  }
  const total = Number(totalRaw), correct = Number(correctRaw), unanswered = Number(unansweredRaw || 0);
  const wrong = total - correct - unanswered;
  if (!Number.isInteger(total) || !Number.isInteger(correct) || !Number.isInteger(unanswered) ||
      total < 1 || correct < 0 || unanswered < 0 || wrong < 0) {
    $('trainingCalculation').textContent = '请检查题数：答对数与未答数不能超过总题数。';
    $('trainingCalculation').dataset.kind = 'error';
    return;
  }
  const answered = total - unanswered;
  const accuracy = answered ? Math.round(correct / answered * 100) : null;
  $('trainingCalculation').dataset.kind = 'success';
  $('trainingCalculation').textContent = `自动计算：错题 ${wrong} 道 · 未答 ${unanswered} 道 · 正确率 ${accuracy === null ? '—' : accuracy + '%'}`;
}

async function upsertImmediateReview(session) {
  const existingPlans = await getAllRecords(STORES.plans);
  const previous = existingPlans.find(item =>
    item.type === 'task' && item.relatedSessionId === session.id
  );
  const topic = [session.categoryName, session.topicName]
    .filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(' / ');
  const label = [subjectName(session.moduleId), topic].filter(Boolean).join(' · ');
  const reminder = {
    id: previous?.id || makeId('plan'),
    type: 'task',
    date: session.date,
    title: `即时复盘：${label}`,
    minutes: 10,
    moduleId: session.moduleId,
    kind: 'review',
    status: previous?.status === 'done' ? 'done' : 'planned',
    source: 'training-session',
    relatedSessionId: session.id,
    createdAt: previous?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await putRecord(STORES.plans, reminder);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('');

  try {
    const moduleId = moduleSelect.value;
    if (!moduleId) throw new Error('请先选择行测模块。');

    const total = readInteger('trainingTotal', '总题数');
    const correct = readInteger('trainingCorrect', '正确数');
    const unanswered = $('trainingHasUnanswered').checked
      ? readInteger('trainingUnanswered', '未答数')
      : 0;
    const wrong = total - correct - unanswered;
    const durationRaw = $('trainingDuration').value.trim();
    const durationMinutes = durationRaw === '' ? 0 : Number(durationRaw);

    if (total <= 0) throw new Error('总题数至少为 1。');
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      throw new Error('用时请填写不小于 0 的分钟数。');
    }
    if (wrong < 0) throw new Error('答对数与未答数之和不能超过总题数。');
    const category = topicById(categorySelect.value);
    const knowledge = topicById(knowledgeSelect.value);
    const freeTopic = $('trainingTopicNote').value.trim();
    const topicName = knowledge?.name || category?.name || freeTopic;

    const previous = editingId ? allSessions.find(item => item.id === editingId) : null;
    const record = {
      ...(previous || {}),
      id: editingId || makeId('session'),
      date: dateInput.value,
      moduleId,
      moduleName: subjectName(moduleId),
      categoryId: category?.id || null,
      categoryName: category?.name || '',
      topicId: knowledge?.id || null,
      topicName,
      topicNote: freeTopic,
      trainingType: $('trainingType').value,
      source: $('trainingSource').value,
      total,
      correct,
      wrong,
      unanswered,
      durationSeconds: Math.round(durationMinutes * 60),
      notes: $('trainingNotes').value.trim(),
      createdAt: previous?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    validatePracticeSession(record);
    await putRecord(STORES.sessions, record);
    window.dispatchEvent(new CustomEvent('study:datachange'));
    let reminderSaved = true;
    try {
      await upsertImmediateReview(record);
    } catch {
      reminderSaved = false;
    }
    resetTrainingForm();
    showMessage(
      !reminderSaved
        ? '训练记录已保存，但即时复盘提醒没有成功创建；请到「计划复盘」里手动补一项。'
        : previous
          ? '这组训练已更新，即时复盘提醒也已同步。'
          : '这组训练已保存，并自动安排了 10 分钟即时复盘。',
      reminderSaved ? 'success' : 'error'
    );
    await refreshTrainingView();
  } catch (error) {
    showMessage(error.message || '保存失败，请检查填写内容后重试。', 'error');
  }
});

moduleSelect.addEventListener('change', () => {
  refreshTrainingTaxonomy();
});
categorySelect.addEventListener('change', () => fillKnowledgeSelect(categorySelect.value));
['trainingTotal', 'trainingCorrect', 'trainingUnanswered'].forEach(id => {
  $(id).addEventListener('input', updateQuickCalculation);
});
$('trainingHasUnanswered').addEventListener('change', updateQuickCalculation);
$('trainingDateDetail').addEventListener('change', () => {
  if ($('trainingDateDetail').value) dateInput.value = $('trainingDateDetail').value;
});

$('trainingFilterModule').addEventListener('change', () => {
  renderFilterCategories();
  renderAllFiltered();
});
$('trainingFilterCategory').addEventListener('change', renderAllFiltered);
$('trainingFilterFrom').addEventListener('change', renderAllFiltered);
$('trainingFilterTo').addEventListener('change', renderAllFiltered);
$('resetTrainingFilters').addEventListener('click', () => {
  $('trainingFilterModule').value = '';
  $('trainingFilterFrom').value = '';
  $('trainingFilterTo').value = '';
  renderFilterCategories();
  renderAllFiltered();
});

$('topicManageModule').addEventListener('change', () => {
  renderTopicManagerParent();
  renderTopicManager();
});
$('topicManageLevel').addEventListener('change', renderTopicManagerParent);

$('addTopicButton').addEventListener('click', async () => {
  const moduleId = $('topicManageModule').value;
  const level = Number($('topicManageLevel').value);
  const name = $('topicManageName').value.trim();
  const parentId = level === 3 ? $('topicManageParent').value : null;
  if (!moduleId || !name) {
    showTaxonomyMessage('请先选择所属模块，并填写目录名称。', 'error');
    return;
  }
  if (level === 3 && !parentId) {
    showTaxonomyMessage('新增三级知识点时，需要选择所属二级题型。', 'error');
    return;
  }
  const duplicate = topicRows.some(row =>
    row.moduleId === moduleId && row.level === level && row.parentId === parentId &&
    row.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase() && row.active !== false
  );
  if (duplicate) {
    showTaxonomyMessage('同一层级下已经存在同名目录。', 'error');
    return;
  }
  const siblings = topicRows.filter(row => row.moduleId === moduleId && row.level === level && row.parentId === parentId);
  const record = {
    id: makeId('topic'),
    moduleId,
    parentId,
    level,
    name,
    active: true,
    isDefault: false,
    sortOrder: siblings.length,
    createdAt: new Date().toISOString()
  };
  try {
    await putRecord(STORES.topics, record);
    $('topicManageName').value = '';
    showTaxonomyMessage('已添加目录项。训练记录表单现在可以选择它。', 'success');
    await refreshTrainingView();
    $('topicManageModule').value = moduleId;
    renderTopicManagerParent();
    renderTopicManager();
  } catch (error) {
    showTaxonomyMessage(`添加失败：${error.message || '请重试'}`, 'error');
  }
});

document.addEventListener('click', event => {
  const button = event.target.closest('[data-page-target]');
  if (!button || !document.querySelector('.app-tabs')?.contains(button)) return;
  event.preventDefault();
  switchPage(button.dataset.pageTarget);
}, true);

$('cancelTrainingEdit').addEventListener('click', () => {
  resetTrainingForm();
  showMessage('已取消修改。', 'info');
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
$('importAllFile').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    if (!window.confirm('导入会合并备份中的数据。同一条记录不会重复导入，已有记录不会被覆盖。继续吗？')) return;
    await importBackup(payload);
    window.dispatchEvent(new CustomEvent('study:datachange'));
    showMessage('完整备份已合并。页面即将刷新，以重新载入每日记录。', 'success');
    window.setTimeout(() => window.location.reload(), 800);
  } catch (error) {
    showMessage(`导入失败，未完成恢复：${error.message || '文件格式错误'}`, 'error');
  } finally {
    event.target.value = '';
  }
});

async function ensureDefaultTopics() {
  const seeded = flattenTopicCatalog();
  const existing = await getAllRecords(STORES.topics);
  const known = new Set(existing.map(row => row.id));
  const missing = seeded.filter(row => !known.has(row.id)).map(row => ({
    ...row,
    createdAt: new Date().toISOString()
  }));
  if (missing.length) await putRecords(STORES.topics, missing);
}

async function refreshTrainingView() {
  try {
    const [sessions, topics] = await Promise.all([
      getAllRecords(STORES.sessions),
      getAllRecords(STORES.topics)
    ]);
    allSessions = sessions;
    topicRows = topics;
    if (!moduleSelect.value) moduleSelect.value = '';
    refreshTrainingTaxonomy(categorySelect.value, knowledgeSelect.value);
    renderFilterCategories($('trainingFilterCategory').value);
    renderSummary(getFilteredSessions());
    renderModuleOverview(allSessions);
    renderRecords(getFilteredSessions());
    renderTopicManager();
  } catch (error) {
    showMessage(`暂时无法读取本机学习数据：${error.message || '数据库不可用'}`, 'error');
  }
}

async function initialize() {
  if (location.pathname.includes('/preview/')) {
    $('previewFlag').hidden = false;
    document.title = '稳稳向前 · 预览版';
  }

  renderSubjects();
  dateInput.value = localDateISO();
  $('trainingDateDetail').value = dateInput.value;
  $('trainingUnanswered').value = '0';
  $('trainingUnansweredWrap').hidden = true;
  $('trainingSource').value = '纸质题目';
  updateQuickCalculation();
  renderFilterCategories();
  renderTopicManagerParent();

  try {
    await ensureDefaultTopics();
    await refreshTrainingView();
  } catch (error) {
    showMessage(`初始化知识点目录失败：${error.message || '请刷新后重试'}`, 'error');
  }
}

initialize();
