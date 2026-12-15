import { SUBJECTS, STORES, getAllRecords } from './study-store.js';
const $ = id => document.getElementById(id);
const PREVIEW = location.pathname.includes('/preview/');
const KEY = PREVIEW ? 'steady-study-preview-practice-timer-v1' : 'steady-study-practice-timer-v1';
let state = load();
let tick = null;
function load(){
  try { const value=JSON.parse(localStorage.getItem(KEY)||'null'); return value&&typeof value==='object'?value:{moduleId:'quantitative',elapsed:0,startedAt:null,status:'idle'}; }
  catch { return {moduleId:'quantitative',elapsed:0,startedAt:null,status:'idle'}; }
}
function persist(){localStorage.setItem(KEY,JSON.stringify(state));}
function elapsed(){
  return Math.max(0,Number(state.elapsed)||0)+(state.startedAt?Math.floor((Date.now()-state.startedAt)/1000):0);
}
function fmt(seconds){
  const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
  return [h,m,s].map(v=>String(v).padStart(2,'0')).join(':');
}
async function todayModuleSeconds(moduleId) {
  try {
    const rows = await getAllRecords(STORES.sessions);
    const today = new Date(); const date = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    return rows.filter(row=>row.date===date&&row.moduleId===moduleId).reduce((sum,row)=>sum+Number(row.durationSeconds||0),0);
  } catch { return 0; }
}
let todayTotalCache = 0;
let lastTodayRefresh = 0;
async function refreshTodayTotal(){
  const now=Date.now();
  if(now-lastTodayRefresh<15000)return;
  lastTodayRefresh=now;
  todayTotalCache=await todayModuleSeconds(state.moduleId);
  const node=$('timerTodayTotal');
  if(node)node.textContent=\`${Math.floor(todayTotalCache/60)} 分钟\`;
}
function render(){
  const seconds=elapsed();
  $('practiceTimerDisplay').textContent=fmt(seconds);
  const subject=SUBJECTS.find(item=>item.id===state.moduleId);
  $('timerModuleName').textContent=subject?.name||'选择练习模块';
  $('timerStatus').textContent=state.status==='running'?'正在计时':state.status==='paused'?'已暂停':state.status==='finished'?'本次已结束':'尚未开始';
  $('timerStartButton').textContent=state.status==='paused'?'继续计时':'开始计时';
  $('timerPauseButton').disabled=state.status!=='running';
  $('timerFinishButton').disabled=!['running','paused'].includes(state.status);
  $('timerModuleSelect').disabled=['running','paused'].includes(state.status);
  $('timerModuleSelect').value=state.moduleId||'quantitative';
  $('timerHint').textContent=state.status==='finished'?'本次用时已带入训练记录；填写题量并保存后会计入模块统计。':'计时保存在本机；切换页面、锁屏或刷新后不会清零。';
  $('timerSessionState').textContent=state.status==='running'?'专注进行中':state.status==='paused'?'已暂停':state.status==='finished'?'待保存':'等待开始';
  todayModuleSeconds(state.moduleId).then(value=>$('timerTodayTotal').textContent=`${Math.floor(value/60)} 分钟`);
}
function start(){
  if(state.status==='running')return;
  if(state.status==='idle'||state.status==='finished'){
    state.moduleId=$('timerModuleSelect').value;
    state.elapsed=0;
  }
  $('trainingModule').value=state.moduleId;
  $('trainingModule').dispatchEvent(new Event('change',{bubbles:true}));
  state.startedAt=Date.now();state.status='running';persist();render();
  if(tick)clearInterval(tick);tick=setInterval(render,250);
}
function pause(){
  if(state.status!=='running')return;
  state.elapsed=elapsed();state.startedAt=null;state.status='paused';persist();render();
  if(tick){clearInterval(tick);tick=null;}
}
function finish(){
  if(!['running','paused'].includes(state.status))return;
  state.elapsed=elapsed();state.startedAt=null;state.status='finished';persist();render();
  if(tick){clearInterval(tick);tick=null;}
  $('trainingModule').value=state.moduleId;
  $('trainingModule').dispatchEvent(new Event('change',{bubbles:true}));
  $('trainingMoreDetails')?.setAttribute('open','');
  $('trainingDuration').value=(state.elapsed/60).toFixed(2);
  $('trainingDuration').dispatchEvent(new Event('input',{bubbles:true}));
  $('trainingTotal').focus({preventScroll:true});
}
$('timerModuleSelect').addEventListener('change',()=>{
  if(['running','paused'].includes(state.status))return;
  state.moduleId=$('timerModuleSelect').value;state.elapsed=0;state.status='idle';persist();render();
});
$('timerStartButton').addEventListener('click',start);
document.addEventListener('click',event=>{
  const action=event.target.closest('[data-focus-module]');
  if(!action)return;
  const moduleId=action.dataset.focusModule;
  if(['running','paused'].includes(state.status)&&state.moduleId!==moduleId){
    pause();
  }
  $('timerModuleSelect').value=moduleId;
  $('timerModuleSelect').dispatchEvent(new Event('change',{bubbles:true}));
  start();
  $('practiceTimerDisplay').scrollIntoView({behavior:'smooth',block:'center'});
});
$('timerPauseButton').addEventListener('click',pause);
$('timerFinishButton').addEventListener('click',finish);
window.addEventListener('pagehide',persist);
window.addEventListener('beforeunload',persist);
if(state.status==='running'&&!state.startedAt){state.status='paused';}
render();
if(state.status==='running')tick=setInterval(render,250);
