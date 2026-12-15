import {
  SUBJECTS,
  STORES,
  makeId,
  getAllRecords,
  putRecord,
  putRecords,
  deleteRecord
} from './study-store.js';
import { flattenTopicCatalog } from './topic-catalog.js';

const $ = (id) => document.getElementById(id);
const planDateInput = $('planDate');
const planList = $('planTaskList');
const backlogList = $('planBacklogList');
const wrongList = $('wrongQuestionList');

let plans = [];
let wrongQuestions = [];
let topics = [];

function localDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateFromISO(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

function shiftDate(iso, days) {
  const date = dateFromISO(iso);
  date.setDate(date.getDate() + days);
  return localDateISO(date);
}

function weekdayOf(iso) {
  return dateFromISO(iso).getDay();
}

function isFinalsWeek(iso) {
  return iso >= '2026-12-28' && iso <= '2027-01-03';
}

function subjectName(moduleId) {
  return SUBJECTS.find(subject => subject.id === moduleId)?.name || '综合 / 未指定模块';
}

function appendText(parent, tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = content;
  parent.appendChild(el);
  return el;
}

function addOption(select, value, label) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  select.appendChild(option);
}

function fillModuleSelect(select, includeAll = false) {
  select.replaceChildren();
  addOption(select, '', includeAll ? '全部模块' : '不指定模块');
  SUBJECTS.forEach(subject => addOption(select, subject.id, subject.name));
}

function setMessage(id, message, kind = 'info') {
  const node = $(id);
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = !message;
}

function activeCategories(moduleId) {
  return topics
    .filter(topic => topic.level === 2 && topic.moduleId === moduleId && topic.active !== false)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
}

function activeKnowledge(categoryId) {
  return topics
    .filter(topic => topic.level === 3 && topic.parentId === categoryId && topic.active !== false)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
}

function fillTopicSelects(moduleId, categoryId, categorySelect, knowledgeSelect) {
  categorySelect.replaceChildren();
  addOption(categorySelect, '', moduleId ? '不指定二级题型' : '先选择模块');
  const categories = activeCategories(moduleId);
  categories.forEach(topic => addOption(categorySelect, topic.id, topic.name));
  categorySelect.disabled = !moduleId || categories.length === 0;

  knowledgeSelect.replaceChildren();
  addOption(knowledgeSelect, '', categoryId ? '不细分到三级知识点' : '先选二级题型');
  const knowledge = activeKnowledge(categoryId);
  knowledge.forEach(topic => addOption(knowledgeSelect, topic.id, topic.name));
  knowledgeSelect.disabled = !categoryId || knowledge.length === 0;
}

function topicById(id) {
  return topics.find(topic => topic.id === id) || null;
}

function getDayMode(date) {
  return plans.find(item => item.type === 'dayMode' && item.date === date)?.mode || 'normal';
}

function plannedTemplates(date, focusModules = ['quantitative', 'data-analysis']) {
  const day = weekdayOf(date);
  const [focusA, focusB] = focusModules;
  if (day === 1) return [];

  if (isFinalsWeek(date)) {
    const moduleId = day === 3 || day === 6 ? focusB : focusA;
    return [
      { title: `期末周轻量复习：${subjectName(moduleId)}基础题 / 知识点回顾`, minutes: 25, moduleId, kind: 'study' },
      { title: '当天简单收尾与记录', minutes: 5, kind: 'wrap' }
    ];
  }

  const weekly = {
    2: [
      { title: `${subjectName(focusA)}：已学题型基础巩固`, minutes: 45, moduleId: focusA, kind: 'study' },
      { title: '政治理论：短时记忆与巩固（保温）', minutes: 20, moduleId: 'politics', kind: 'study' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ],
    3: [
      { title: `${subjectName(focusB)}：基础题与方法训练`, minutes: 45, moduleId: focusB, kind: 'study' },
      { title: '言语理解：成语 / 片段阅读维护', minutes: 20, moduleId: 'verbal', kind: 'study' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ],
    4: [
      { title: `${subjectName(focusA)}：巩固与变式练习`, minutes: 45, moduleId: focusA, kind: 'study' },
      { title: '政治理论：短时记忆与巩固（保温）', minutes: 20, moduleId: 'politics', kind: 'study' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ],
    5: [
      { title: '言语理解：专项练习', minutes: 25, moduleId: 'verbal', kind: 'study' },
      { title: '政治理论：短时记忆与巩固', minutes: 20, moduleId: 'politics', kind: 'study' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ],
    6: [
      { title: `${subjectName(focusB)}：基础训练与速度巩固`, minutes: 45, moduleId: focusB, kind: 'study' },
      { title: '本周薄弱知识点回顾', minutes: 20, kind: 'review' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ],
    0: [
      { title: `本周测验：${subjectName(focusA)} + ${subjectName(focusB)}限时练习`, minutes: 35, moduleId: focusA, kind: 'exam' },
      { title: '本周深度复盘：错因、方法与下周调整', minutes: 35, kind: 'review' },
      { title: '每日收尾复盘', minutes: 10, kind: 'wrap' }
    ]
  };
  return weekly[day] || [];
}

async function getWeeklyFocus(date) {
  const monday = weekStartISO(date);
  const key = `weekly-focus-${monday}`;
  const metaRows = await getAllRecords(STORES.meta);
  const saved = metaRows.find(row => row.id === key);
  if (saved?.modules?.length === 2) return saved;

  const sessions = await getAllRecords(STORES.sessions);
  const cutoff = shiftDate(monday, -14);
  const recent = sessions.filter(row => row.date >= cutoff && row.date < monday);
  const candidates = ['quantitative', 'logic', 'data-analysis', 'verbal'];
  const stats = candidates.map(moduleId => {
    const rows = recent.filter(row => row.moduleId === moduleId);
    const answered = rows.reduce((n,row) => n + Number(row.correct||0) + Number(row.wrong||0),0);
    const correct = rows.reduce((n,row) => n + Number(row.correct||0),0);
    const timed = rows.filter(row => Number(row.durationSeconds||0)>0);
    const timedAnswered = timed.reduce((n,row)=>n+Number(row.correct||0)+Number(row.wrong||0),0);
    const seconds = timed.reduce((n,row)=>n+Number(row.durationSeconds||0),0);
    return { moduleId, sessions: rows.length, answered, accuracy: answered ? correct/answered : null, speed: timedAnswered ? seconds/timedAnswered : null };
  });
  const qualified = stats.filter(row => row.sessions >= 2 && row.answered >= 20);
  let modules = ['quantitative', 'data-analysis'];
  let reason = '当前阶段默认重点：数量关系 + 资料分析；样本不足时不凭少量记录随意换模块。';
  if (qualified.length >= 2) {
    const maxSpeed = Math.max(...qualified.map(row => row.speed || 0), 1);
    const ranked = qualified.map(row => ({
      ...row,
      risk: (1 - row.accuracy) * 0.65 + ((row.speed || 0) / maxSpeed) * 0.2 + (1 / Math.max(row.answered,1)) * 3 * 0.15
    })).sort((a,b) => b.risk-a.risk);
    modules = ranked.slice(0,2).map(row => row.moduleId);
    reason = '根据最近两周的正确率、平均耗时和训练量，选出当前最值得投入的两个模块。';
  } else if (qualified.length === 1) {
    const first = qualified[0].moduleId;
    modules = [first, candidates.find(id => id !== first && ['quantitative','data-analysis'].includes(id)) || 'data-analysis'];
    reason = '目前只有一个模块达到有效样本量，暂时保留另一个阶段重点；继续积累数据后再调整。';
  }
  const row = { id:key, type:'weeklyFocus', weekStart:monday, modules, reason, sampleCount:recent.length, updatedAt:new Date().toISOString() };
  await putRecord(STORES.meta,row);
  return row;
}

function dayNotice(date) {
  const mode = getDayMode(date);
  if (mode === 'low-energy') {
    return '低能量模式：今天只保留最低可行任务。原计划已放入待安排队列，不会自动挤到明天。';
  }
  if (weekdayOf(date) === 1) {
    return '周一是固定休息日。今天不安排主任务；可选 5–10 分钟轻回顾，完全可以跳过。';
  }
  if (isFinalsWeek(date)) {
    return '学校期末周：建议每天只保持 20–40 分钟轻量接触，不追赶进度，不把未完成任务堆到下一天。';
  }
  return '按每周节奏给出建议任务。每组训练后的 5–10 分钟复盘会单独加入；每日收尾也已安排。';
}

function tasksForDate(date) {
  return plans.filter(item => item.type === 'task' && item.date === date && item.status !== 'backlog');
}

function backlogTasks() {
  return plans.filter(item => item.type === 'task' && item.status === 'backlog')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

async function refreshAllData() {
  const [planRows, wrongRows, topicRows] = await Promise.all([
    getAllRecords(STORES.plans),
    getAllRecords(STORES.wrongQuestions),
    getAllRecords(STORES.topics)
  ]);
  plans = planRows;
  wrongQuestions = wrongRows;
  topics = topicRows;
}

function weekStartISO(iso) {
  const date = dateFromISO(iso);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return localDateISO(date);
}

function shortWeekday(iso) {
  return ['日', '一', '二', '三', '四', '五', '六'][weekdayOf(iso)];
}

function renderWeekCalendar() {
  const selected = planDateInput.value || localDateISO();
  const monday = weekStartISO(selected);
  const today = localDateISO();
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(monday, index));
  const first = dateFromISO(monday);
  const last = dateFromISO(days[6]);
  const formatMonthDay = date => `${date.getMonth() + 1}月${date.getDate()}日`;
  $('planWeekLabel').textContent = `${formatMonthDay(first)} — ${formatMonthDay(last)}`;

  const root = $('planWeekCalendar');
  root.replaceChildren();
  days.forEach(date => {
    const dayTasks = tasksForDate(date);
    const complete = dayTasks.filter(task => task.status === 'done').length;
    const isRest = weekdayOf(date) === 1;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = [
      'planner-day',
      date === selected ? 'is-selected' : '',
      date === today ? 'is-today' : '',
      isRest ? 'is-rest' : '',
      dayTasks.length && complete === dayTasks.length ? 'is-complete' : ''
    ].filter(Boolean).join(' ');
    appendText(button, 'span', 'planner-day-weekday', `周${shortWeekday(date)}`);
    appendText(button, 'strong', 'planner-day-date', String(Number(date.slice(-2))));
    const footer = isRest
      ? '休息'
      : dayTasks.length ? `${complete}/${dayTasks.length}项` : '未安排';
    appendText(button, 'span', 'planner-day-foot', footer);
    const marker = document.createElement('span');
    marker.className = 'planner-day-marker';
    marker.textContent = isRest ? '·' : dayTasks.length ? (complete === dayTasks.length ? '✓' : '•') : '';
    button.appendChild(marker);
    button.addEventListener('click', () => {
      planDateInput.value = date;
      refreshWorkspace();
    });
    root.appendChild(button);
  });
}

function renderWeeklyFocus(focus) {
  const root = $('weeklyFocusModules');
  if (!root) return;
  root.replaceChildren();
  (focus?.modules || ['quantitative','data-analysis']).forEach((moduleId,index) => {
    const pill = document.createElement('span');
    pill.className = index === 0 ? 'focus-pill focus-primary' : 'focus-pill';
    pill.textContent = subjectName(moduleId);
    root.appendChild(pill);
  });
  $('weeklyFocusHint').textContent = focus?.reason || '本周按当前阶段重点安排。';
  const homeRoot = $('homeWeeklyFocusModules');
  if (homeRoot) {
    homeRoot.replaceChildren();
    (focus?.modules || ['quantitative','data-analysis']).forEach((moduleId,index) => {
      const card=document.createElement('article');
      card.className='home-focus-module';
      const title=document.createElement('strong');
      title.textContent=subjectName(moduleId);
      const label=document.createElement('small');
      label.textContent=index===0?'本周重点一':'本周重点二';
      const action=document.createElement('button');
      action.type='button';
      action.className='home-focus-start';
      action.dataset.focusModule=moduleId;
      action.textContent='开始本模块计时';
      card.append(label,title,action);
      homeRoot.appendChild(card);
    });
  }
  if ($('homeWeeklyFocusHint')) $('homeWeeklyFocusHint').textContent = focus?.reason || '本周重点模块会根据训练表现定期调整。';
}

function renderPlan() {
  const date = planDateInput.value || localDateISO();
  const tasks = tasksForDate(date);
  const selectedDate = dateFromISO(date);
  $('planSelectedDateTitle').textContent =
    `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日 · 周${shortWeekday(date)}`;
  const done = tasks.filter(task => task.status === 'done').length;
  const minutes = tasks.reduce((sum, task) => sum + Number(task.minutes || 0), 0);
  $('planTaskCount').textContent = String(tasks.length);
  $('planDoneCount').textContent = String(done);
  $('planMinutes').textContent = String(minutes);
  const progress = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  $('planSummaryHint').textContent = tasks.length
    ? `完成进度 ${progress}% · 复盘已计入当日安排`
    : '暂无任务；可以生成建议或自行添加。';
  $('planProgressBar').style.width = `${progress}%`;
  $('planDayNotice').textContent = dayNotice(date);
  renderWeekCalendar();

  planList.replaceChildren();
  if (!tasks.length) {
    appendText(planList, 'p', 'training-empty',
      weekdayOf(date) === 1
        ? '今天是休息日。没有必须完成的主任务。'
        : '这一天还没有安排。可以先点「生成当日建议」，再按实际课程和精力调整。');
  } else {
    tasks.sort((a, b) => {
      const order = { study: 0, review: 1, wrap: 2, other: 3 };
      return (order[a.kind] ?? 4) - (order[b.kind] ?? 4) ||
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    }).forEach(task => {
      const card = document.createElement('article');
      card.className = `plan-task-card${task.status === 'done' ? ' is-done' : ''}`;
      const top = document.createElement('div');
      top.className = 'plan-task-top';
      appendText(top, 'strong', 'plan-task-title', task.title);
      appendText(top, 'span', 'plan-task-time', `${task.minutes || 0} 分钟`);
      card.appendChild(top);
      const metaParts = [];
      if (task.moduleId) metaParts.push(subjectName(task.moduleId));
      metaParts.push(task.kind === 'review' ? '复盘' : task.kind === 'wrap' ? '每日收尾' : task.kind === 'study' ? '学习 / 练习' : '其他');
      appendText(card, 'p', 'plan-task-meta', metaParts.join(' · '));
      if (task.status === 'done') {
        appendText(card, 'p', 'plan-task-complete', '已完成');
      }
      const actions = document.createElement('div');
      actions.className = 'plan-task-actions';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'plan-action';
      if (task.source === 'wrong-review') {
        toggle.textContent = '到错题页反馈结果';
        toggle.addEventListener('click', () => {
          document.querySelector('[data-page-target="wrong"]')?.click();
        });
      } else {
        toggle.textContent = task.status === 'done' ? '撤销完成' : '标记完成';
        toggle.addEventListener('click', () => updateTask(task, task.status === 'done'
          ? { status: 'planned', doneAt: null }
          : { status: 'done', doneAt: new Date().toISOString() }));
      }
      actions.appendChild(toggle);

      if (task.status !== 'done') {
        const defer = document.createElement('button');
        defer.type = 'button';
        defer.className = 'plan-action';
        defer.textContent = '放入待安排';
        defer.addEventListener('click', () => updateTask(task, {
          status: 'backlog',
          originDate: task.originDate || task.date
        }));
        actions.appendChild(defer);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'plan-action danger';
      remove.textContent = '删除';
      remove.addEventListener('click', async () => {
        if (!window.confirm('确定删除这项任务吗？')) return;
        await deleteRecord(STORES.plans, task.id);
        await refreshWorkspace();
      });
      actions.appendChild(remove);
      card.appendChild(actions);
      planList.appendChild(card);
    });
  }

  renderBacklog();
}

function renderBacklog() {
  const rows = backlogTasks();
  backlogList.replaceChildren();
  if (!rows.length) {
    appendText(backlogList, 'p', 'training-empty', '暂无待安排任务。没有完成的任务不会自动追到明天。');
    return;
  }
  rows.forEach(task => {
    const card = document.createElement('article');
    card.className = 'plan-task-card backlog-card';
    appendText(card, 'strong', 'plan-task-title', task.title);
    appendText(card, 'p', 'plan-task-meta',
      `原计划：${task.originDate || task.date} · ${task.minutes || 0} 分钟${task.moduleId ? ` · ${subjectName(task.moduleId)}` : ''}`);
    const actions = document.createElement('div');
    actions.className = 'plan-task-actions';
    const assign = document.createElement('button');
    assign.type = 'button';
    assign.className = 'plan-action';
    assign.textContent = `安排到 ${planDateInput.value}`;
    assign.addEventListener('click', async () => {
      await updateTask(task, { date: planDateInput.value, status: 'planned', rescheduledAt: new Date().toISOString() });
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'plan-action danger';
    remove.textContent = '删除';
    remove.addEventListener('click', async () => {
      if (!window.confirm('确定从待安排队列中删除这项任务吗？')) return;
      await deleteRecord(STORES.plans, task.id);
      await refreshWorkspace();
    });
    actions.append(assign, remove);
    card.appendChild(actions);
    backlogList.appendChild(card);
  });
}

async function updateTask(task, patch) {
  await putRecord(STORES.plans, { ...task, ...patch, updatedAt: new Date().toISOString() });
  await refreshWorkspace();
}

async function upsertWrongReviewReminder(record) {
  const allPlans = await getAllRecords(STORES.plans);
  const previous = allPlans.find(item =>
    item.type === 'task' && item.relatedWrongQuestionId === record.id
  );
  if (record.status === 'mastered' || record.status === 'archived') {
    if (previous) await deleteRecord(STORES.plans, previous.id);
    return;
  }
  const date = record.nextReviewAt || localDateISO();
  const topic = [record.categoryName, record.topicName]
    .filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(' / ');
  const label = record.questionTitle || topic || subjectName(record.moduleId);
  const reminder = {
    id: previous?.id || makeId('plan'),
    type: 'task',
    date,
    title: `重点错题复习：${label}`,
    minutes: 10,
    moduleId: record.moduleId,
    kind: 'review',
    status: previous?.date === date ? previous.status : 'planned',
    source: 'wrong-review',
    relatedWrongQuestionId: record.id,
    createdAt: previous?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await putRecord(STORES.plans, reminder);
}

async function deleteWrongReviewReminder(wrongId) {
  const allPlans = await getAllRecords(STORES.plans);
  for (const plan of allPlans.filter(item => item.relatedWrongQuestionId === wrongId)) {
    await deleteRecord(STORES.plans, plan.id);
  }
}

async function createTemplateForDate(date) {
  if (weekdayOf(date) === 1) {
    setMessage('planMessage', '周一是休息日，没有自动生成主任务。你可以按需添加 5–10 分钟轻回顾。');
    return;
  }
  const currentTemplate = plans.filter(item =>
    item.type === 'task' && item.date === date && item.source === 'weekly-template'
  );
  if (currentTemplate.length) {
    setMessage('planMessage', '这一天的建议任务已经生成过了，不会重复创建。你可以直接修改完成状态或添加新任务。');
    return;
  }
  const focus = await getWeeklyFocus(date);
  renderWeeklyFocus(focus);
  const template = plannedTemplates(date, focus.modules);
  const now = new Date().toISOString();
  const rows = template.map(item => ({
    id: makeId('plan'),
    type: 'task',
    date,
    title: item.title,
    minutes: item.minutes,
    moduleId: item.moduleId || null,
    kind: item.kind,
    status: 'planned',
    source: 'weekly-template',
    createdAt: now
  }));
  await putRecords(STORES.plans, rows);
  setMessage('当日建议已生成。可以根据课程安排调整；没有完成的任务请主动放入待安排。', 'success');
  await refreshWorkspace();
}

async function setLowEnergyMode() {
  const date = planDateInput.value;
  const existing = plans.find(item => item.type === 'dayMode' && item.date === date);
  if (existing?.mode === 'low-energy') {
    setMessage('今天已经是低能量模式。');
    return;
  }
  const currentTasks = tasksForDate(date);
  for (const task of currentTasks.filter(item => item.status !== 'done')) {
    await putRecord(STORES.plans, {
      ...task,
      status: 'backlog',
      originDate: task.originDate || task.date,
      updatedAt: new Date().toISOString()
    });
  }
  const modeRow = {
    id: existing?.id || `daymode_${date}`,
    type: 'dayMode',
    date,
    mode: 'low-energy',
    updatedAt: new Date().toISOString()
  };
  await putRecord(STORES.plans, modeRow);
  const lowEnergyTask = plans.find(item =>
    item.type === 'task' && item.date === date && item.source === 'low-energy-template'
  );
  await putRecord(STORES.plans, {
    ...(lowEnergyTask || {}),
    id: lowEnergyTask?.id || makeId('plan'),
    type: 'task',
    date,
    title: '最低可行学习：5 道基础题 + 即时复盘',
    minutes: 20,
    moduleId: null,
    kind: 'review',
    status: 'planned',
    source: 'low-energy-template',
    createdAt: lowEnergyTask?.createdAt || new Date().toISOString()
  });
  setMessage('已切换为低能量日。原计划已放进待安排队列，不会自动转移到明天。', 'success');
  await refreshWorkspace();
}

async function restoreNormalMode() {
  const date = planDateInput.value;
  const mode = plans.find(item => item.type === 'dayMode' && item.date === date);
  if (mode) await deleteRecord(STORES.plans, mode.id);

  const lowTasks = plans.filter(item =>
    item.type === 'task' && item.date === date &&
    item.source === 'low-energy-template' && item.status !== 'done'
  );
  for (const task of lowTasks) {
    await putRecord(STORES.plans, { ...task, status: 'backlog', originDate: date });
  }

  const parkedTemplateTasks = plans.filter(item =>
    item.type === 'task' && item.date === date &&
    item.source === 'weekly-template' && item.status === 'backlog'
  );
  for (const task of parkedTemplateTasks) {
    await putRecord(STORES.plans, { ...task, status: 'planned', updatedAt: new Date().toISOString() });
  }

  await refreshAllData();
  const hasTemplate = plans.some(item =>
    item.type === 'task' && item.date === date && item.source === 'weekly-template'
  );
  if (!hasTemplate) await createTemplateForDate(date);
  else {
    await refreshWorkspace();
    setMessage('planMessage', '已恢复普通安排。此前放入待安排队列的任务仍保留，不会自动塞回今天。', 'success');
  }
}

$('generatePlanButton').addEventListener('click', () => createTemplateForDate(planDateInput.value));
$('planTodayButton').addEventListener('click', () => {
  planDateInput.value = localDateISO();
  refreshWorkspace();
});
$('planPrevWeekButton').addEventListener('click', () => {
  planDateInput.value = shiftDate(planDateInput.value || localDateISO(), -7);
  refreshWorkspace();
});
$('planNextWeekButton').addEventListener('click', () => {
  planDateInput.value = shiftDate(planDateInput.value || localDateISO(), 7);
  refreshWorkspace();
});
planDateInput.addEventListener('change', refreshWorkspace);
$('lowEnergyButton').addEventListener('click', setLowEnergyMode);
$('clearPlanModeButton').addEventListener('click', restoreNormalMode);

$('addPlanTaskButton').addEventListener('click', async () => {
  const title = $('planTaskTitle').value.trim();
  const minutes = Number($('planTaskMinutes').value);
  if (!title) {
    setMessage('planMessage', '先写下具体要做的任务。', 'error');
    return;
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 300) {
    setMessage('planMessage', '预计分钟数请填写 1–300 的整数。', 'error');
    return;
  }
  const moduleId = $('planTaskModule').value || null;
  const row = {
    id: makeId('plan'),
    type: 'task',
    date: planDateInput.value,
    title,
    minutes,
    moduleId,
    kind: $('planTaskKind').value,
    status: 'planned',
    source: 'manual',
    createdAt: new Date().toISOString()
  };
  await putRecord(STORES.plans, row);
  $('planTaskTitle').value = '';
  setMessage('已添加到所选日期。', 'success');
  await refreshWorkspace();
});

function renderWrongSummary() {
  const active = wrongQuestions.filter(item => item.status !== 'mastered' && item.status !== 'archived');
  const due = active.filter(item => String(item.nextReviewAt || '') <= localDateISO());
  const mastered = wrongQuestions.filter(item => item.status === 'mastered');
  $('wrongTotalCount').textContent = String(active.length);
  $('wrongDueCount').textContent = String(due.length);
  $('wrongMasteredCount').textContent = String(mastered.length);
}

function wrongFilterRows() {
  const moduleId = $('wrongFilterModule').value;
  const status = $('wrongFilterStatus').value;
  const today = localDateISO();
  return wrongQuestions.filter(item => {
    if (moduleId && item.moduleId !== moduleId) return false;
    if (status === 'active' && (item.status === 'mastered' || item.status === 'archived')) return false;
    if (status === 'due' && (item.status === 'mastered' || item.status === 'archived' || String(item.nextReviewAt || '') > today)) return false;
    if (status === 'mastered' && item.status !== 'mastered') return false;
    return true;
  }).sort((a, b) => {
    const dateOrder = String(a.nextReviewAt || '').localeCompare(String(b.nextReviewAt || ''));
    return dateOrder || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

function hasTwoSeparatedSuccesses(record) {
  const successes = (record.reviewHistory || [])
    .filter(row => row.result === 'success')
    .map(row => row.date)
    .filter(Boolean)
    .sort();
  return successes.some((date, index) => index > 0 && date !== successes[index - 1]);
}

function renderWrongList() {
  wrongList.replaceChildren();
  const rows = wrongFilterRows();
  if (!rows.length) {
    appendText(wrongList, 'p', 'training-empty', '这里暂时没有符合条件的错题。重点收录反复错、方法不清楚或值得再验证的题目即可。');
    return;
  }

  rows.forEach(record => {
    const card = document.createElement('article');
    card.className = `wrong-card${record.status === 'mastered' ? ' is-mastered' : ''}`;
    const header = document.createElement('div');
    header.className = 'wrong-card-header';
    appendText(header, 'strong', 'wrong-card-subject', subjectName(record.moduleId));
    appendText(header, 'span', 'wrong-card-date', record.date || '');
    card.appendChild(header);

    const topicName = [record.categoryName, record.topicName].filter(Boolean).filter((value, index, arr) => arr.indexOf(value) === index).join(' / ');
    appendText(card, 'div', 'wrong-card-title', record.questionTitle || topicName || '未命名错题');
    if (topicName && record.questionTitle) appendText(card, 'p', 'wrong-card-topic', topicName);
    appendText(card, 'span', 'wrong-reason-pill', record.errorReason || '未分类错因');
    if (record.errorCause) {
      appendText(card, 'p', 'wrong-card-label', '卡点');
      appendText(card, 'p', 'wrong-card-copy', record.errorCause);
    }
    if (record.correctApproach) {
      appendText(card, 'p', 'wrong-card-label', '正确思路');
      appendText(card, 'p', 'wrong-card-copy', record.correctApproach);
    }
    const history = record.reviewHistory || [];
    const successCount = history.filter(row => row.result === 'success').length;
    appendText(card, 'p', 'wrong-card-meta',
      record.status === 'mastered'
        ? `已标记掌握 · 成功复述 ${successCount} 次`
        : `下次复习：${record.nextReviewAt || '未安排'} · 已回顾 ${history.length} 次 · 成功复述 ${successCount} 次`);

    const actions = document.createElement('div');
    actions.className = 'wrong-card-actions';
    if (record.status !== 'mastered') {
      const success = document.createElement('button');
      success.type = 'button';
      success.className = 'plan-action';
      success.textContent = '复述成功 · 7天后复查';
      success.addEventListener('click', () => recordReview(record, 'success'));
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'plan-action';
      retry.textContent = '仍不熟 · 明天再看';
      retry.addEventListener('click', () => recordReview(record, 'retry'));
      actions.append(success, retry);
      if (hasTwoSeparatedSuccesses(record)) {
        const mastered = document.createElement('button');
        mastered.type = 'button';
        mastered.className = 'plan-action';
        mastered.textContent = '标记已掌握';
        mastered.addEventListener('click', () => markMastered(record));
        actions.appendChild(mastered);
      }
    } else {
      const reopen = document.createElement('button');
      reopen.type = 'button';
      reopen.className = 'plan-action';
      reopen.textContent = '重新加入复习';
      reopen.addEventListener('click', async () => {
        const reopened = {
          ...record, status: 'active', nextReviewAt: shiftDate(localDateISO(), 1),
          updatedAt: new Date().toISOString()
        };
        await putRecord(STORES.wrongQuestions, reopened);
        await upsertWrongReviewReminder(reopened);
        await refreshWorkspace();
      });
      actions.appendChild(reopen);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'plan-action danger';
    remove.textContent = '删除';
    remove.addEventListener('click', async () => {
      if (!window.confirm('确定删除这条重点错题及其复习记录吗？')) return;
      await deleteRecord(STORES.wrongQuestions, record.id);
      await deleteWrongReviewReminder(record.id);
      await refreshWorkspace();
    });
    actions.appendChild(remove);
    card.appendChild(actions);
    wrongList.appendChild(card);
  });
}

async function recordReview(record, result) {
  const today = localDateISO();
  const history = [...(record.reviewHistory || []), {
    date: today,
    result,
    reviewedAt: new Date().toISOString()
  }];
  const updated = {
    ...record,
    reviewHistory: history,
    reviewCount: history.length,
    lastReviewedAt: new Date().toISOString(),
    nextReviewAt: shiftDate(today, result === 'success' ? 7 : 1),
    updatedAt: new Date().toISOString()
  };
  await putRecord(STORES.wrongQuestions, updated);
  await upsertWrongReviewReminder(updated);
  await refreshWorkspace();
}

async function markMastered(record) {
  if (!hasTwoSeparatedSuccesses(record)) return;
  if (!window.confirm('这条错题已有至少两次不同日期的成功复述记录。确认标记为已掌握吗？如果还没有做过变式题，也可以继续保留在待复习列表。')) return;
  const updated = {
    ...record,
    status: 'mastered',
    masteredAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await putRecord(STORES.wrongQuestions, updated);
  await deleteWrongReviewReminder(record.id);
  await refreshWorkspace();
}

$('wrongModule').addEventListener('change', () => {
  fillTopicSelects($('wrongModule').value, '', $('wrongCategory'), $('wrongKnowledge'));
});
$('wrongCategory').addEventListener('change', () => {
  const categoryId = $('wrongCategory').value;
  const select = $('wrongKnowledge');
  select.replaceChildren();
  addOption(select, '', categoryId ? '不细分到三级知识点' : '先选二级题型');
  activeKnowledge(categoryId).forEach(topic => addOption(select, topic.id, topic.name));
  select.disabled = !categoryId;
});
$('wrongFilterModule').addEventListener('change', renderWrongList);
$('wrongFilterStatus').addEventListener('change', () => {
  document.querySelectorAll('[data-wrong-status]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.wrongStatus === $('wrongFilterStatus').value);
  });
  renderWrongList();
});
document.querySelectorAll('[data-wrong-status]').forEach(button => {
  button.addEventListener('click', () => {
    $('wrongFilterStatus').value = button.dataset.wrongStatus;
    document.querySelectorAll('[data-wrong-status]').forEach(item => {
      item.classList.toggle('is-active', item === button);
    });
    renderWrongList();
  });
});

$('wrongForm').addEventListener('submit', async event => {
  event.preventDefault();
  const moduleId = $('wrongModule').value;
  const questionTitle = $('wrongTitleInput').value.trim();
  const errorCause = $('wrongCause').value.trim();
  const correctApproach = $('wrongSolution').value.trim();
  if (!moduleId) {
    setMessage('wrongMessage', '请选择行测模块。', 'error');
    return;
  }
  if (!questionTitle && !errorCause && !correctApproach) {
    setMessage('wrongMessage', '至少填写题目关键词、具体卡点或正确思路中的一项。', 'error');
    return;
  }
  const category = topicById($('wrongCategory').value);
  const knowledge = topicById($('wrongKnowledge').value);
  const record = {
    id: makeId('wrong'),
    date: $('wrongDate').value,
    moduleId,
    moduleName: subjectName(moduleId),
    categoryId: category?.id || null,
    categoryName: category?.name || '',
    topicId: knowledge?.id || null,
    topicName: knowledge?.name || '',
    questionTitle,
    errorReason: $('wrongReason').value,
    errorCause,
    correctApproach,
    source: $('wrongSource').value,
    status: 'active',
    nextReviewAt: $('wrongNextReview').value,
    reviewHistory: [],
    reviewCount: 0,
    createdAt: new Date().toISOString()
  };
  if (!record.date || !record.nextReviewAt) {
    setMessage('wrongMessage', '请填写做题日期和下次复习日期。', 'error');
    return;
  }
  try {
    await putRecord(STORES.wrongQuestions, record);
    await upsertWrongReviewReminder(record);
    $('wrongForm').reset();
    $('wrongDate').value = localDateISO();
    $('wrongNextReview').value = shiftDate(localDateISO(), 1);
    $('wrongDateDetail').value = $('wrongDate').value;
    $('wrongReviewDateDetail').value = $('wrongNextReview').value;
    $('wrongSource').value = '纸质题目';
    fillTopicSelects('', '', $('wrongCategory'), $('wrongKnowledge'));
    setMessage('wrongMessage', '已保存。到复习日期时，这条错题会出现在待复习清单里。', 'success');
    await refreshWorkspace();
  } catch (error) {
    setMessage('wrongMessage', `保存失败：${error.message || '请重试'}`, 'error');
  }
});

async function refreshWorkspace() {
  try {
    await refreshAllData();
    renderPlan();
    getWeeklyFocus(planDateInput.value || localDateISO()).then(renderWeeklyFocus).catch(()=>{});
    renderWrongSummary();
    renderWrongList();
    window.dispatchEvent(new CustomEvent('study:datachange'));
  } catch (error) {
    setMessage('planMessage', `读取本机计划数据失败：${error.message || '请刷新后重试'}`, 'error');
  }
}

async function ensureTopics() {
  const seeds = flattenTopicCatalog();
  const existing = await getAllRecords(STORES.topics);
  const known = new Set(existing.map(row => row.id));
  const missing = seeds.filter(row => !known.has(row.id)).map(row => ({
    ...row, createdAt: new Date().toISOString()
  }));
  if (missing.length) await putRecords(STORES.topics, missing);
}

function initialize() {
  fillModuleSelect($('planTaskModule'));
  fillModuleSelect($('wrongModule'));
  fillModuleSelect($('wrongFilterModule'), true);
  fillTopicSelects('', '', $('wrongCategory'), $('wrongKnowledge'));

  planDateInput.value = localDateISO();
  $('wrongDate').value = localDateISO();
  $('wrongNextReview').value = shiftDate(localDateISO(), 1);
  $('wrongDateDetail').value = $('wrongDate').value;
  $('wrongReviewDateDetail').value = $('wrongNextReview').value;

  $('wrongDateDetail').addEventListener('change', () => {
    if ($('wrongDateDetail').value) $('wrongDate').value = $('wrongDateDetail').value;
  });
  $('wrongReviewDateDetail').addEventListener('change', () => {
    if ($('wrongReviewDateDetail').value) $('wrongNextReview').value = $('wrongReviewDateDetail').value;
  });

  ensureTopics().then(refreshWorkspace).catch(error => {
    setMessage('planMessage', `初始化失败：${error.message || '请刷新后重试'}`, 'error');
  });
}

window.addEventListener('app:pagechange', event => {
  if (['plan', 'wrong'].includes(event.detail?.pageName)) refreshWorkspace();
});

initialize();
