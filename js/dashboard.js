import { STORES, getAllRecords } from './study-store.js';
const $ = id => document.getElementById(id);
const PREVIEW = location.pathname.includes('/preview/');
const EXAM_KEY = PREVIEW ? 'steady-study-preview-exam-date' : 'steady-study-exam-date';
const DEFAULT_EXAM_DATE = '2027-03-14';
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
function renderExamCountdown() {
  const examDate = localStorage.getItem(EXAM_KEY) || DEFAULT_EXAM_DATE;
  const setting = $('examDateSetting');
  if (setting && !setting.value) setting.value = examDate;
  const target = new Date(`${examDate}T00:00:00`);
  const now = new Date();
  const days = Math.max(0, Math.ceil((target - new Date(now.getFullYear(),now.getMonth(),now.getDate())) / 86400000));
  if ($('examDays')) $('examDays').textContent = String(days);
  if ($('examClock')) $('examClock').textContent = days ? '稳步准备，不必抢跑' : '考试日已到';
}
async function renderOverallProgress() {
  try {
    const [sessions, plans] = await Promise.all([getAllRecords(STORES.sessions),getAllRecords(STORES.plans)]);
    const due = plans.filter(p => p.type === 'task' && p.status !== 'backlog' && p.date && p.date <= todayISO());
    const done = due.filter(p => p.status === 'done').length;
    const rate = due.length ? Math.round(done/due.length*100) : 0;
    const total = sessions.reduce((n,s)=>n+(Number(s.total)||0),0);
    const answered = sessions.reduce((n,s)=>n+(Number(s.correct)||0)+(Number(s.wrong)||0),0);
    const correct = sessions.reduce((n,s)=>n+(Number(s.correct)||0),0);
    const duration = sessions.reduce((n,s)=>n+(Number(s.durationSeconds)||0),0);
    $('overallRate').textContent = due.length ? `${rate}%` : '—';
    $('overallDone').textContent = done;
    $('overallDue').textContent = due.length;
    $('overallQuestions').textContent = total.toLocaleString('zh-CN');
    $('overallAccuracy').textContent = answered ? `${Math.round(correct/answered*100)}%` : '—';
    $('overallSessions').textContent = sessions.length;
    $('overallBar').style.width = `${rate}%`;
    $('overallTrack').setAttribute('aria-valuenow',String(rate));
    const hours = Math.floor(duration/3600), minutes = Math.floor(duration%3600/60);
    if ($('overallStudyTime')) $('overallStudyTime').textContent = hours ? `${hours}h${minutes}m` : `${minutes}m`;
  } catch {
    $('overallRate').textContent = '暂不可用';
  }
}
$('saveExamDateButton')?.addEventListener('click',()=>{
  const value=$('examDateSetting').value;
  if(!value){$('examDateMessage').textContent='请选择考试日期。';$('examDateMessage').hidden=false;return;}
  localStorage.setItem(EXAM_KEY,value);
  $('examDateMessage').textContent='考试日期已保存，首页倒计时已更新。';
  $('examDateMessage').hidden=false;
  renderExamCountdown();
});
$('mineExportButton')?.addEventListener('click',()=>$('exportAllBtn')?.click());
$('mineImportButton')?.addEventListener('click',()=>$('importAllBtn')?.click());
renderExamCountdown();
if($('examDateSetting')) $('examDateSetting').value=localStorage.getItem(EXAM_KEY)||DEFAULT_EXAM_DATE;
renderOverallProgress();
window.addEventListener('app:pagechange',e=>{
  if(e.detail?.pageName==='home') renderOverallProgress();
  if(e.detail?.pageName==='mine') renderExamCountdown();
});
window.addEventListener('study:datachange',renderOverallProgress);
