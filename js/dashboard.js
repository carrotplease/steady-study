import { STORES, getAllRecords } from './study-store.js';
const $ = id => document.getElementById(id);
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
async function renderOverallProgress() {
  try {
    const [sessions, plans] = await Promise.all([
      getAllRecords(STORES.sessions), getAllRecords(STORES.plans)
    ]);
    const due = plans.filter(p => p.type === 'task' && p.status !== 'backlog' && p.date && p.date <= todayISO());
    const done = due.filter(p => p.status === 'done').length;
    const rate = due.length ? Math.round(done / due.length * 100) : 0;
    const total = sessions.reduce((n,s) => n + (Number(s.total)||0), 0);
    const answered = sessions.reduce((n,s) => n + (Number(s.correct)||0) + (Number(s.wrong)||0), 0);
    const correct = sessions.reduce((n,s) => n + (Number(s.correct)||0), 0);
    $('overallRate').textContent = due.length ? `${rate}%` : '—';
    $('overallDone').textContent = done;
    $('overallDue').textContent = due.length;
    $('overallQuestions').textContent = total.toLocaleString('zh-CN');
    $('overallAccuracy').textContent = answered ? `${Math.round(correct/answered*100)}%` : '—';
    $('overallSessions').textContent = sessions.length;
    $('overallBar').style.width = `${rate}%`;
    $('overallTrack').setAttribute('aria-valuenow',String(rate));
  } catch {
    $('overallRate').textContent = '暂不可用';
  }
}
renderOverallProgress();
window.addEventListener('app:pagechange',e => { if(e.detail?.pageName === 'home') renderOverallProgress(); });
window.addEventListener('study:datachange',renderOverallProgress);
