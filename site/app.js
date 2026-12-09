// LeadGen CRM — ეტაპი 1
// ===== კავშირი Supabase-თან (საჯარო publishable key; მონაცემებს ბაზის წესები იცავს) =====
const SUPABASE_URL = 'https://xvbfxmxrjruacbwgefkz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_sG0kQONzPvxvv8Gc0lMdgA_9qf2aWLc';

// ===== ცნობარები =====
const STAGES = [
  {k:'new',l:'ახალი ლიდი',c:'#8a93a6'},
  {k:'contacted',l:'დაკავშირება განხორციელდა',c:'#4f7cff'},
  {k:'interested',l:'დაინტერესებულია',c:'#2f6bff'},
  {k:'meeting_set',l:'შეხვედრა დაგეგმილია',c:'#7a5cff'},
  {k:'meeting_done',l:'შეხვედრა ჩატარდა',c:'#9b5cff'},
  {k:'negotiation',l:'მოლაპარაკება',c:'#c056d6'},
  {k:'compliance',l:'დოკუმენტაცია / Compliance',c:'#e08a1e'},
  {k:'onboarding',l:'ონბორდინგი',c:'#f29b1f'},
  {k:'first_tx',l:'პირველი ტრანზაქცია',c:'#18a873'},
  {k:'active',l:'აქტიური კლიენტი',c:'#11804a'},
  {k:'lost',l:'დაკარგული კლიენტი',c:'#e5483e'}];
const SM = Object.fromEntries(STAGES.map(s=>[s.k,s]));
const DEAL = ['interested','meeting_set','meeting_done','negotiation','compliance','onboarding'];
const WON = ['first_tx','active'];
const STATUS = [
  {k:'new',l:'ახალი',st:['new']},{k:'contacted',l:'დაკავშირებული',st:['contacted']},
  {k:'interested',l:'დაინტერესებული',st:['interested','meeting_set','meeting_done']},
  {k:'negotiation',l:'მოლაპარაკება',st:['negotiation','compliance']},{k:'onboarding',l:'ონბორდინგი',st:['onboarding']},
  {k:'active',l:'აქტიური',st:['first_tx','active']},{k:'inactive',l:'არააქტიური',st:[]},{k:'lost',l:'დაკარგული',st:['lost']}];
const PRIO = {high:'High',medium:'Medium',low:'Low'};
const PRIO_ORDER = {high:0,medium:1,low:2};
const ACT = {call:'სატელეფონო ზარი',meeting:'შეხვედრა',email:'ელფოსტა',whatsapp:'WhatsApp',telegram:'Telegram',offer:'გაგზავნილი შეთავაზება',feedback:'კლიენტის უკუკავშირი',internal:'შიდა კომენტარი',compliance:'Compliance-ის განახლება',onboarding:'ონბორდინგის პროგრესი',transaction:'ტრანზაქცია'};
const TT = {call:'სატელეფონო ზარი',email:'ელფოსტა',whatsapp:'WhatsApp',telegram:'Telegram',meeting:'შეხვედრა',offer:'შეთავაზების გაგზავნა',followup:'Follow-up',docs:'დოკუმენტაცია',other:'სხვა'};
const TP = {high:'მაღალი',medium:'საშუალო',low:'დაბალი'};
const TS = {open:'ღია',waiting:'პასუხის მოლოდინში',done:'დასრულებული',cancelled:'გაუქმებული'};
const SECTORS = ['კრიპტო / Web3','ფინანსები და ინვესტიციები','იმპორტი / ექსპორტი','საბითუმო ვაჭრობა','საცალო ვაჭრობა','სამშენებლო','წარმოება','ლოჯისტიკა','IT და ტექნოლოგიები','გეიმინგი','უძრავი ქონება','სასტუმრო და რესტორანი','სხვა'];
const DAY = 864e5;

// ===== დამხმარეები =====
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt = (v,l,sel) => `<option value="${esc(v)}"${sel?' selected':''}>${esc(l)}</option>`;
const sum = (a,f) => a.reduce((s,x)=>s+(Number(f(x))||0),0);
const startOfDay = d => { const x=new Date(d); x.setHours(0,0,0,0); return x; };
const ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const fDate = v => { if(!v) return ''; const d=new Date(v); return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear(); };
const fTime = v => { const d=new Date(v); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); };
const fDT = v => v ? fDate(v)+' '+fTime(v) : '';
const toLocalInput = v => { const d=v?new Date(v):new Date(); return ymd(d)+'T'+fTime(d); };
const daysSince = v => v ? Math.floor((Date.now()-new Date(v).getTime())/DAY) : null;
const dLabel = n => n===0 ? 'დღეს' : n+' დღე';
const leadTitle = l => l.company || l.name || 'უსახელო';
const digits = s => String(s||'').replace(/\D/g,'');

function toast(t){ const el=$('toast'); el.textContent=t; el.hidden=false; clearTimeout(toast._t); toast._t=setTimeout(()=>el.hidden=true,3500); }
function showErr(t){ const el=$('errbar'); el.textContent=t||''; el.hidden=!t; }

// ===== მდგომარეობა =====
let sb=null, me=null, meEmail='', started=false, chan=null;
let team={}, settings={stale_days:14,stuck_days:21,meeting_reminder_hours:2,task_due_hours:24,show_team_ranking:false,auto_followup:true,auto_followup_days:2}, leads=[], tasks=[], notes=[], hist=[], audit=[], notifs=[];
let view='dashboard', period='month', editing=null, taskTab='today', leadSort={k:'next',dir:1};
const isAdmin = () => !!(team[me] && team[me].role==='admin' && team[me].active);
const nameOf = uid => uid ? ((team[uid] && team[uid].name) || 'უცნობი') : 'სისტემა';
const canEdit = l => !!l && (isAdmin() || l.owner===me);
const canEditTask = t => isAdmin() || t.assignee===me;
const activeMembers = () => Object.values(team).filter(m=>m.active).sort((a,b)=>a.name.localeCompare(b.name,'ka'));
const staleDays = () => Number(settings.stale_days)||14;
const openTasksOf = id => tasks.filter(t=>t.lead_id===id && (t.status==='open'||t.status==='waiting')).sort((a,b)=>a.due_at.localeCompare(b.due_at));
const nextStep = l => openTasksOf(l.id)[0] || null;
const lastTouch = l => [l.last_activity_at,l.stage_changed_at,l.created_at].filter(Boolean).sort().pop();
const isStale = l => l.stage!=='lost' && daysSince(lastTouch(l)) >= staleDays();
const statusOf = l => { if(WON.includes(l.stage) && isStale(l)) return 'inactive'; const s=STATUS.find(s=>s.st.includes(l.stage)); return s?s.k:'new'; };
const statusLabel = k => (STATUS.find(s=>s.k===k)||{}).l || k;
const leadById = id => leads.find(l=>l.id===id);

// ===== ავტორიზაცია =====
const hashType = new URLSearchParams(location.hash.slice(1)).get('type');
let needPassword = hashType==='invite' || hashType==='recovery';
function show(v){ for(const id of ['loginView','pwView','appView','noTeamView']) $(id).hidden = id!==v; }

$('loginForm').addEventListener('submit', async e=>{
  e.preventDefault(); $('loginMsg').textContent=''; $('loginBtn').disabled=true;
  const {error} = await sb.auth.signInWithPassword({email:$('lEmail').value.trim(), password:$('lPass').value});
  $('loginBtn').disabled=false; if(error) $('loginMsg').textContent='ელფოსტა ან პაროლი არასწორია.';
});
$('forgotBtn').addEventListener('click', async ()=>{
  const email=$('lEmail').value.trim(); if(!email){ $('loginMsg').textContent='ჯერ ჩაწერე ელფოსტა.'; return; }
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  $('loginMsg').textContent = error ? 'ბმული ვერ გაიგზავნა, სცადე მოგვიანებით.' : 'თუ ეს ელფოსტა სისტემაშია, აღდგენის ბმული გაიგზავნა.';
});
$('pwForm').addEventListener('submit', async e=>{
  e.preventDefault(); const p=$('pNew').value;
  if(p.length<8){ $('pwMsg').textContent='მინიმუმ 8 სიმბოლო.'; return; }
  if(p!==$('pNew2').value){ $('pwMsg').textContent='პაროლები არ ემთხვევა.'; return; }
  $('pwBtn').disabled=true; const {error}=await sb.auth.updateUser({password:p}); $('pwBtn').disabled=false;
  if(error){ $('pwMsg').textContent='ვერ შეიცვალა: '+error.message; return; }
  needPassword=false; history.replaceState(null,'',location.pathname+'#dashboard'); toast('პაროლი შეიცვალა'); startApp();
});
$('pwCancel').addEventListener('click',()=>{ needPassword=false; startApp(); });
$('changePwBtn').addEventListener('click',()=>{ needPassword=true; $('pwCancel').hidden=false; show('pwView'); });
$('logoutBtn').addEventListener('click',()=>sb.auth.signOut());
$('noTeamLogout').addEventListener('click',()=>sb.auth.signOut());

// ===== თემა და მენიუ =====
try{ const t=localStorage.getItem('lg-theme'); if(t) document.documentElement.dataset.theme=t; }catch(e){}
$('themeBtn').addEventListener('click',()=>{
  const cur=document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  const nx=cur==='dark'?'light':'dark'; document.documentElement.dataset.theme=nx; try{localStorage.setItem('lg-theme',nx)}catch(e){}
});
$('menuBtn').addEventListener('click',()=>$('side').classList.toggle('open'));
$('nav').addEventListener('click',e=>{ if(e.target.closest('a[data-v]')) $('side').classList.remove('open'); });

// ===== მონაცემები =====
async function q(p){ const {data,error}=await p; if(error) throw error; return data; }
async function loadTable(t){
  if(t==='team'){ team=Object.fromEntries((await q(sb.from('team').select('user_id,name,role,active'))).map(r=>[r.user_id,r])); }
  else if(t==='settings'){ for(const r of await q(sb.from('settings').select('key,value'))) settings[r.key]=r.value; }
  else if(t==='leads'){ leads=await q(sb.from('leads').select('*')); }
  else if(t==='tasks'){ tasks=await q(sb.from('tasks').select('*').order('due_at')); }
  else if(t==='notes'){ notes=await q(sb.from('notes').select('*').order('created_at',{ascending:false}).limit(3000)); }
  else if(t==='stage_history'){ hist=await q(sb.from('stage_history').select('*').order('changed_at',{ascending:false}).limit(5000)); }
  else if(t==='audit_log'){ audit=await q(sb.from('audit_log').select('*').order('at',{ascending:false}).limit(3000)); }
  else if(t==='notifications'){ notifs=await q(sb.from('notifications').select('*').eq('user_id',me).order('created_at',{ascending:false}).limit(200)); }
}
const TABLES=['team','settings','leads','tasks','notes','stage_history','audit_log','notifications'];
const pending=new Set(); let pendTimer=null;
function queueReload(t){ pending.add(t); clearTimeout(pendTimer); pendTimer=setTimeout(async()=>{
  const ts=[...pending]; pending.clear();
  try{ await Promise.all(ts.map(loadTable)); showErr(''); }catch(e){ showErr('მონაცემები ვერ განახლდა: '+(e.message||e)); }
  renderAll(true);
},250); }

async function startApp(){
  if(needPassword){ $('pwCancel').hidden = hashType==='recovery'||hashType==='invite'; show('pwView'); return; }
  if(started){ show(team[me]&&team[me].active?'appView':'noTeamView'); return; }
  started=true;
  try{ await loadTable('team'); }catch(e){ show('appView'); showErr('მონაცემები ვერ ჩაიტვირთა: '+(e.message||e)); return; }
  if(!team[me] || !team[me].active){ $('noTeamEmail').textContent=meEmail; show('noTeamView'); started=false; return; }
  show('appView'); $('loadbar').hidden=false;
  try{ await Promise.all(TABLES.filter(t=>t!=='team').map(loadTable)); }
  catch(e){ showErr('მონაცემები ვერ ჩაიტვირთა: '+(e.message||e)); }
  $('loadbar').hidden=true;
  chan=sb.channel('crm');
  for(const t of TABLES) chan.on('postgres_changes',{event:'*',schema:'public',table:t},p=>{ if(t==='notifications'&&p.eventType==='INSERT') browserNotify(p.new); queueReload(t); });
  chan.subscribe();
  route();
}
function stopApp(){ started=false; if(chan){ sb.removeChannel(chan); chan=null; } leads=[];tasks=[];notes=[];hist=[];audit=[];notifs=[];team={}; closeDrawer(); $('npanel').hidden=true; }

// ===== ნავიგაცია =====
const VIEWS=['dashboard','leads','pipeline','tasks','team','activity','reports','settings'];
const TITLES={dashboard:'Dashboard',leads:'ლიდები და კლიენტები',pipeline:'გაყიდვების პროცესი',tasks:'დავალებები',team:'გუნდის შედეგები',activity:'აქტივობების ისტორია',reports:'ანგარიშები',settings:'პარამეტრები'};
function route(){
  let v=location.hash.slice(1).split('?')[0]; if(!VIEWS.includes(v)) v='dashboard';
  if(v==='settings' && !isAdmin()) v='dashboard';
  view=v; for(const x of VIEWS) $('v-'+x).hidden = x!==v;
  document.querySelectorAll('#nav a[data-v]').forEach(a=>a.classList.toggle('on',a.dataset.v===v));
  $('topTitle').textContent=TITLES[v]; renderAll();
}
addEventListener('hashchange',()=>{ if(started) route(); });

function renderAll(fromRealtime){
  if(!started) return;
  $('meName').textContent=nameOf(me); $('meRole').textContent=isAdmin()?'ადმინისტრატორი':'გაყიდვების მენეჯერი';
  $('navSettings').hidden=!isAdmin();
  const mine=tasks.filter(t=>t.assignee===me&&(t.status==='open'||t.status==='waiting')&&new Date(t.due_at)<startOfDay(Date.now()+DAY));
  $('taskBadge').textContent=mine.length; $('taskBadge').hidden=!mine.length;
  fillSelects();
  renderBell();
  ({dashboard:renderDashboard,leads:renderLeads,pipeline:renderPipeline,tasks:renderTasks,team:renderTeam,activity:renderActivity,reports:renderReports,settings:renderSettings})[view]();
  if(editing && !$('drawer').hidden){ const fresh=editing.id&&leadById(editing.id); if(editing.id && !fresh){ closeDrawer(); toast('ეს კლიენტი წაიშალა'); } else { if(fresh) editing=fresh; fillMeta(); renderSide(); } }
}

function fillSelects(){
  const members=activeMembers();
  const ownerOpts=(cur,first)=>opt('',first,!cur)+members.map(m=>opt(m.user_id,m.name,m.user_id===cur)).join('');
  for(const [id,first] of [['fOwner','ყველა მენეჯერი'],['kOwner','ყველა მენეჯერი'],['dOwner','ყველა თანამშრომელი']]) if($(id)) $(id).innerHTML=ownerOpts($(id).value,first);
  const keep=(id,html)=>{ const v=$(id).value; $(id).innerHTML=html; $(id).value=v; if($(id).value!==v) $(id).value=''; };
  keep('fStage',opt('','ყველა ეტაპი')+STAGES.map(s=>opt(s.k,s.l)).join(''));
  keep('fStatus',opt('','ყველა სტატუსი')+STATUS.map(s=>opt(s.k,s.l)).join(''));
  const secs=[...new Set(leads.map(l=>(l.sector||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ka'));
  keep('fSector',opt('','ყველა სფერო')+secs.map(s=>opt(s,s)).join(''));
  $('dlSectors').innerHTML=[...new Set([...SECTORS,...secs])].map(s=>`<option value="${esc(s)}">`).join('');
  for(const id of ['fPriority','kPriority']) keep(id,opt('','ყველა პრიორიტეტი')+Object.entries(PRIO).map(([k,l])=>opt(k,l)).join(''));
  for(const id of ['fSegment','kSegment']) keep(id,opt('','B2B / VIP')+['B2B','VIP'].map(s=>opt(s,s)).join(''));
  const tw=$('tWho').value||'me';
  $('tWho').innerHTML=opt('me','ჩემი',tw==='me')+opt('all','ყველა თანამშრომელი',tw==='all')+members.filter(m=>m.user_id!==me).map(m=>opt(m.user_id,m.name,tw===m.user_id)).join('');
}

// ===== პერიოდები =====
function periodRange(){
  const now=new Date(); let a,b;
  if(period==='today'){ a=startOfDay(now); b=new Date(a.getTime()+DAY); }
  else if(period==='week'){ a=startOfDay(now); a.setDate(a.getDate()-((a.getDay()+6)%7)); b=new Date(a); b.setDate(b.getDate()+7); }
  else if(period==='month'){ a=new Date(now.getFullYear(),now.getMonth(),1); b=new Date(now.getFullYear(),now.getMonth()+1,1); }
  else if(period==='quarter'){ const qm=Math.floor(now.getMonth()/3)*3; a=new Date(now.getFullYear(),qm,1); b=new Date(now.getFullYear(),qm+3,1); }
  else { a=$('pFrom').value?new Date($('pFrom').value+'T00:00'):new Date(2000,0,1); b=$('pTo').value?new Date(new Date($('pTo').value+'T00:00').getTime()+DAY):new Date(2100,0,1); }
  return [a,b];
}
const inR = (v,[a,b]) => { if(!v) return false; const t=new Date(v); return t>=a && t<b; };
$('period').addEventListener('click',e=>{ const b=e.target.closest('button[data-p]'); if(!b) return; period=b.dataset.p;
  document.querySelectorAll('#period button').forEach(x=>x.classList.toggle('on',x===b)); $('pFrom').value=''; $('pTo').value=''; renderDashboard(); });
for(const id of ['pFrom','pTo']) $(id).addEventListener('change',()=>{ period='custom'; document.querySelectorAll('#period button').forEach(x=>x.classList.remove('on')); renderDashboard(); });

// ლიდები, რომლებიც პერიოდში „მოიგო“ / „დაიკარგა“ (ეტაპების ისტორიიდან)
function wonIn(r,owner){ return new Set(hist.filter(h=>WON.includes(h.to_stage)&&!WON.includes(h.from_stage||'')&&inR(h.changed_at,r)).map(h=>h.lead_id).filter(id=>{const l=leadById(id);return l&&(!owner||l.owner===owner);})); }
function lostIn(r,owner){ return new Set(hist.filter(h=>h.to_stage==='lost'&&inR(h.changed_at,r)).map(h=>h.lead_id).filter(id=>{const l=leadById(id);return l&&(!owner||l.owner===owner);})); }

// ===== DASHBOARD =====
function ensureDashOwner(){
  if($('dOwner')) return;
  const s=document.createElement('select'); s.id='dOwner'; s.setAttribute('aria-label','თანამშრომელი'); s.style.width='auto';
  $('period').after(s); s.addEventListener('change',renderDashboard); fillSelects();
}
function renderDashboard(){
  ensureDashOwner();
  const r=periodRange(), owner=$('dOwner').value, now=new Date(), t0=startOfDay(now), t1=new Date(t0.getTime()+DAY);
  const L=leads.filter(l=>!owner||l.owner===owner), T=tasks.filter(t=>!owner||t.assignee===owner);
  const openT=T.filter(t=>t.status==='open'||t.status==='waiting');
  const won=wonIn(r,owner), lost=lostIn(r,owner), closed=won.size+lost.size;
  const notLost=L.filter(l=>l.stage!=='lost');
  const lbl={today:'დღეს',week:'მიმდინარე კვირა',month:'მიმდინარე თვე',quarter:'მიმდინარე კვარტალი',custom:'არჩეული პერიოდი'}[period];
  $('dashSub').textContent=lbl+' · '+fDate(r[0])+' – '+fDate(new Date(r[1]-1))+(owner?' · '+nameOf(owner):' · მთელი გუნდი');
  const K=[
    ['ლიდები სულ',L.length,'აქედან დაკარგული: '+L.filter(l=>l.stage==='lost').length,'','leads'],
    ['ახალი ლიდები',L.filter(l=>inR(l.created_at,r)).length,lbl,'',''],
    ['აქტიური კლიენტები',L.filter(l=>WON.includes(l.stage)&&!isStale(l)).length,'ეტაპი: პირველი ტრანზაქცია / აქტიური','good','leads?status=active'],
    ['მიმდინარე გარიგებები',L.filter(l=>DEAL.includes(l.stage)).length,'დაინტერესებულიდან ონბორდინგამდე','','pipeline'],
    ['დაგეგმილი შეხვედრები',openT.filter(t=>t.type==='meeting'&&new Date(t.due_at)>=now).length,'მომავალი, ღია','', 'tasks?upcoming'],
    ['დღევანდელი Follow-up-ები',openT.filter(t=>new Date(t.due_at)>=t0&&new Date(t.due_at)<t1).length,'ღია დავალებები დღეს','','tasks?today'],
    ['ვადაგადაცილებული',openT.filter(t=>new Date(t.due_at)<now).length,'ღია დავალებები',openT.some(t=>new Date(t.due_at)<now)?'bad':'','tasks?overdue'],
    ['მოგებული გარიგებები',won.size,lbl+' · გადავიდა ტრანზაქციაზე','good',''],
    ['დაკარგული გარიგებები',lost.size,lbl,lost.size?'warn':'',''],
    ['მოგების წილი',closed?Math.round(won.size/closed*100)+'%':'—','მოგებული ÷ (მოგებული + დაკარგული), '+lbl,'',''],
    ['High პრიორიტეტის ლიდები',notLost.filter(l=>l.priority==='high').length,'არადაკარგული, პრიორიტეტი High','','leads?prio=high'],
    ['შემდეგი ნაბიჯის გარეშე',notLost.filter(l=>!nextStep(l)).length,'არადაკარგული ლიდები',notLost.some(l=>!nextStep(l))?'warn':'','tasks?nonext'],
  ];
  $('kpis').innerHTML=K.map(([a,b,c,cls,go])=>`<div class="kpi ${cls}"${go?` data-go="${go}" role="link" tabindex="0"`:''} title="${esc(c)}"><span>${esc(a)}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('');

  // ეტაპები
  const max=Math.max(1,...STAGES.map(s=>L.filter(l=>l.stage===s.k).length));
  $('dPipe').innerHTML='<div class="bars">'+STAGES.map(s=>{ const ls=L.filter(l=>l.stage===s.k); return `<div class="bar"><span>${esc(s.l)}</span><div class="tr"><div class="fl" style="width:${ls.length/max*100}%;background:${s.c}"></div></div><span class="n num">${ls.length}</span><span></span></div>`; }).join('')+'</div>';

  // გუნდი
  $('dTeamPeriod').textContent='· '+lbl;
  const rows=activeMembers().filter(m=>!owner||m.user_id===owner).map(m=>{ const ml=leads.filter(l=>l.owner===m.user_id), mt=tasks.filter(t=>t.assignee===m.user_id&&(t.status==='open'||t.status==='waiting'));
    return `<tr><td class="t">${esc(m.name)}</td><td class="num">${ml.length}</td><td class="num">${ml.filter(l=>inR(l.created_at,r)).length}</td><td class="num">${ml.filter(l=>DEAL.includes(l.stage)).length}</td><td class="num">${ml.filter(l=>WON.includes(l.stage)).length}</td><td class="num">${wonIn(r,m.user_id).size}</td><td class="num">${lostIn(r,m.user_id).size}</td><td class="num ${mt.some(t=>new Date(t.due_at)<now)?'late':''}">${mt.filter(t=>new Date(t.due_at)<now).length}</td></tr>`; }).join('');
  $('dTeam').innerHTML='<thead><tr><th>თანამშრომელი</th><th class="num">ლიდები</th><th class="num">ახალი</th><th class="num">გარიგებები</th><th class="num">აქტ. კლიენტები</th><th class="num">მოგებული</th><th class="num">დაკარგული</th><th class="num">ვადაგადაც.</th></tr></thead><tbody>'+rows+'</tbody>';

  const li=(id,title,sub,right,cls='')=>`<div class="li" data-lead="${esc(id)}"><div><div class="t">${esc(title)}</div><div class="s">${esc(sub)}</div></div><div class="r ${cls}">${esc(right)}</div></div>`;
  const empty=t=>`<div class="empty">${esc(t)}</div>`;
  // საჭიროებს ყურადღებას
  const attn=[];
  for(const l of notLost){ const reasons=[]; const ov=openTasksOf(l.id).filter(t=>new Date(t.due_at)<now);
    if(!nextStep(l)) reasons.push('შემდეგი ნაბიჯი არ არის'); if(ov.length) reasons.push(ov.length+' ვადაგადაც. დავალება'); if(l.priority==='high'&&isStale(l)) reasons.push('High ლიდი უმოძრაოდ');
    if(reasons.length) attn.push([l,reasons]); }
  attn.sort((a,b)=>b[1].length-a[1].length||PRIO_ORDER[a[0].priority]-PRIO_ORDER[b[0].priority]);
  $('dAttn').innerHTML=attn.slice(0,8).map(([l,rs])=>li(l.id,leadTitle(l),nameOf(l.owner)+' · '+SM[l.stage].l,rs.join(', '),'warn')).join('')||empty('ყველაფერი წესრიგშია.');
  const ov=openT.filter(t=>new Date(t.due_at)<now).sort((a,b)=>a.due_at.localeCompare(b.due_at));
  $('dOver').innerHTML=ov.slice(0,8).map(t=>{const l=leadById(t.lead_id);return li(t.lead_id||'',t.description,(l?leadTitle(l)+' · ':'')+nameOf(t.assignee),fDT(t.due_at),'late');}).join('')||empty('ვადაგადაცილებული დავალება არ არის.');
  const mt=openT.filter(t=>t.type==='meeting'&&new Date(t.due_at)>=now).slice(0,8);
  $('dMeet').innerHTML=mt.map(t=>{const l=leadById(t.lead_id);return li(t.lead_id||'',l?leadTitle(l):t.description,t.description+' · '+nameOf(t.assignee),fDT(t.due_at));}).join('')||empty('დაგეგმილი შეხვედრა არ არის.');
  const hot=notLost.filter(l=>l.priority==='high'&&!WON.includes(l.stage)).sort((a,b)=>STAGES.findIndex(s=>s.k===b.stage)-STAGES.findIndex(s=>s.k===a.stage)).slice(0,6);
  $('dHot').innerHTML=hot.map(l=>li(l.id,leadTitle(l),SM[l.stage].l+' · '+nameOf(l.owner),dLabel(daysSince(l.stage_changed_at))+' ეტაპზე')).join('')||empty('High პრიორიტეტის ლიდები ჯერ არ არის.');
  const st=notLost.filter(isStale).sort((a,b)=>daysSince(lastTouch(b))-daysSince(lastTouch(a))).slice(0,8);
  $('dStale').innerHTML=st.map(l=>li(l.id,leadTitle(l),SM[l.stage].l+' · '+nameOf(l.owner),daysSince(lastTouch(l))+' დღე აქტივობის გარეშე','warn')).join('')||empty(`ყველა ლიდზე აქტივობა იყო ბოლო ${staleDays()} დღეში.`);
  const ev=[...notes.map(n=>({id:n.lead_id,at:n.created_at,by:n.owner,txt:ACT[n.type]+': '+n.text})),...hist.filter(h=>h.from_stage).map(h=>({id:h.lead_id,at:h.changed_at,by:h.changed_by,txt:'ეტაპი → '+(SM[h.to_stage]||{}).l}))]
    .filter(e=>{const l=leadById(e.id);return l&&(!owner||l.owner===owner);}).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,10);
  $('dRecent').innerHTML=ev.map(e=>li(e.id,leadTitle(leadById(e.id)),e.txt.slice(0,90),nameOf(e.by)+' · '+fDT(e.at))).join('')||empty('აქტივობები ჯერ არ არის.');
}
$('kpis').addEventListener('click',e=>{ const k=e.target.closest('[data-go]'); if(!k) return; const [v,arg]=k.dataset.go.split('?');
  if(v==='tasks'&&arg){ taskTab=arg; } if(v==='leads'&&arg&&arg.startsWith('status=')){ $('fStatus').value=arg.slice(7); } if(v==='leads'&&arg&&arg.startsWith('prio=')){ fillSelects(); $('fPriority').value=arg.slice(5); } location.hash=v; });
$('kpis').addEventListener('keydown',e=>{ if(e.key==='Enter') e.target.click(); });
for(const id of ['dAttn','dOver','dMeet','dHot','dStale','dRecent']) $(id).addEventListener('click',e=>{ const r=e.target.closest('[data-lead]'); if(r&&r.dataset.lead) openLead(r.dataset.lead); });

// ===== ლიდები =====
function filteredLeads(){
  const qv=$('fQ').value.trim().toLowerCase(), qd=digits(qv);
  const f={o:$('fOwner').value,s:$('fStage').value,st:$('fStatus').value,sec:$('fSector').value,p:$('fPriority').value,seg:$('fSegment').value};
  return leads.filter(l=>(!f.o||l.owner===f.o)&&(!f.s||l.stage===f.s)&&(!f.st||statusOf(l)===f.st)&&(!f.sec||(l.sector||'').trim()===f.sec)&&(!f.p||l.priority===f.p)&&(!f.seg||l.segment===f.seg)
    &&advPass(l)&&(!qv||[l.company,l.name,l.email,l.telegram,l.id_code,l.city,l.country].some(v=>String(v||'').toLowerCase().includes(qv))||(qd.length>=4&&[l.phone,l.whatsapp].some(v=>digits(v).includes(qd)))));
}
const SORTS={
  company:(a,b)=>leadTitle(a).localeCompare(leadTitle(b),'ka'),
  stage:(a,b)=>STAGES.findIndex(s=>s.k===a.stage)-STAGES.findIndex(s=>s.k===b.stage),
  prio:(a,b)=>PRIO_ORDER[a.priority]-PRIO_ORDER[b.priority],
  owner:(a,b)=>nameOf(a.owner).localeCompare(nameOf(b.owner),'ka'),
  next:(a,b)=>{const x=nextStep(a),y=nextStep(b);return (x?x.due_at:'9999').localeCompare(y?y.due_at:'9999');},
  act:(a,b)=>String(lastTouch(a)).localeCompare(String(lastTouch(b))),
};
function renderLeads(){
  fillAdvSelects(); applyRestored();
  const list=filteredLeads().sort((a,b)=>SORTS[leadSort.k](a,b)*leadSort.dir);
  $('leadsCount').textContent=list.length+' / '+leads.length+' ჩანაწერი';
  const now=new Date(), t1=startOfDay(Date.now()+DAY);
  const th=(k,l,cls='')=>`<th class="${cls}" data-sort="${k}" style="cursor:pointer">${esc(l)}${leadSort.k===k?(leadSort.dir>0?' ↑':' ↓'):''}</th>`;
  $('leadsTbl').innerHTML='<thead><tr>'+th('company','კომპანია / კონტაქტი')+th('stage','ეტაპი')+'<th>სტატუსი</th>'+th('prio','პრიორიტეტი')+th('owner','პასუხისმგებელი')+th('next','შემდეგი ნაბიჯი')+th('act','ბოლო აქტივობა')+'</tr></thead><tbody>'+
  list.map(l=>{ const s=SM[l.stage], n=nextStep(l), st=statusOf(l), late=n&&new Date(n.due_at)<now, tod=n&&!late&&new Date(n.due_at)<t1;
    return `<tr data-id="${esc(l.id)}" tabindex="0"><td><div class="t">${esc(leadTitle(l))} <span class="tag">${esc(l.segment)}</span></div><div class="s">${esc([l.company?l.name:'',l.position,l.sector].filter(Boolean).join(' · '))}</div></td>
    <td><span class="pill" style="--c:${s.c}">${esc(s.l)}</span><div class="s">${dLabel(daysSince(l.stage_changed_at))} ამ ეტაპზე</div></td>
    <td>${st==='inactive'?'<span class="warn">არააქტიური</span>':esc(statusLabel(st))}</td>
    <td><span class="dot prio-${l.priority}"></span>${PRIO[l.priority]}</td>
    <td>${esc(nameOf(l.owner))}</td>
    <td>${n?`<div class="${late?'late':tod?'today':''}">${late?'ვადაგადაც. · ':''}${fDT(n.due_at)}</div><div class="s">${esc(TT[n.type])}: ${esc(n.description.slice(0,50))}</div>`:(l.stage==='lost'?'<span class="s">—</span>':'<span class="warn">⚠ არ არის</span>')}</td>
    <td>${isStale(l)?'<span class="warn">':''}${dLabel(daysSince(lastTouch(l)))}${isStale(l)?'</span>':''}</td></tr>`; }).join('')+'</tbody>';
  const e=$('leadsEmpty'); e.hidden=!!list.length; e.textContent=leads.length?'ამ ფილტრით ჩანაწერი ვერ მოიძებნა.':'ლიდები ჯერ არ არის. დაამატე პირველი ღილაკით „+ ახალი ლიდი“.';
}
$('leadsTbl').addEventListener('click',e=>{ const h=e.target.closest('th[data-sort]'); if(h){ const k=h.dataset.sort; leadSort = leadSort.k===k?{k,dir:-leadSort.dir}:{k,dir:1}; renderLeads(); return; } const tr=e.target.closest('tr[data-id]'); if(tr) openLead(tr.dataset.id); });
$('leadsTbl').addEventListener('keydown',e=>{ if(e.key==='Enter'){ const tr=e.target.closest('tr[data-id]'); if(tr) openLead(tr.dataset.id); } });
for(const id of ['fQ','fOwner','fStage','fStatus','fSector','fPriority','fSegment']) $(id).addEventListener('input',renderLeads);
$('fReset').addEventListener('click',()=>{ for(const id of ['fQ','fOwner','fStage','fStatus','fSector','fPriority','fSegment',...ADV]) { $(id).value=''; delete $(id).dataset.restore; } saveFilters(); renderLeads(); });
$('newLeadBtn').addEventListener('click',()=>openLead(null));

// ===== Kanban =====
function renderPipeline(){
  const o=$('kOwner').value, seg=$('kSegment').value, p=$('kPriority').value, now=new Date();
  const L=leads.filter(l=>(!o||l.owner===o)&&(!seg||l.segment===seg)&&(!p||l.priority===p));
  $('kanban').innerHTML=STAGES.map(s=>{ const ls=L.filter(l=>l.stage===s.k).sort((a,b)=>PRIO_ORDER[a.priority]-PRIO_ORDER[b.priority]||String(a.stage_changed_at).localeCompare(String(b.stage_changed_at)));
    return `<div class="col" data-stage="${s.k}"><div class="colh" style="--c:${s.c}"><b>${esc(s.l)}</b><span class="num">${ls.length}</span></div>`+
    ls.map(l=>{ const n=nextStep(l), stale=isStale(l), late=n&&new Date(n.due_at)<now, ed=canEdit(l);
      return `<div class="kc${stale?' stale':''}" data-id="${esc(l.id)}" draggable="${ed}" tabindex="0">
        <div class="t"><span class="dot prio-${l.priority}" title="${PRIO[l.priority]}"></span>${esc(leadTitle(l))}</div>
        <div class="m"><span>${esc(nameOf(l.owner))}</span><span class="tag">${esc(l.segment)}</span></div>
        <div class="m"><span>${dLabel(daysSince(l.stage_changed_at))} ეტაპზე</span>${stale?`<span class="warn">${daysSince(lastTouch(l))} დღე უმოძრაოდ</span>`:''}</div>
        <div class="m">${s.k==='lost'?`<span>${esc(l.lost_reason||'')}</span>`:n?`<span class="${late?'late':''}">${late?'⚠ ':''}${esc(TT[n.type])} · ${fDT(n.due_at)}</span>`:'<span class="warn">⚠ შემდეგი ნაბიჯი არ არის</span>'}</div>
        ${ed?'<button class="btn sm stg" type="button" data-move>ეტაპი</button>':''}</div>`; }).join('')+'</div>'; }).join('');
}
for(const id of ['kOwner','kSegment','kPriority']) $(id).addEventListener('input',renderPipeline);
let dragId=null;
$('kanban').addEventListener('dragstart',e=>{ const c=e.target.closest('.kc'); if(!c) return; dragId=c.dataset.id; c.classList.add('drag'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain',dragId);}catch(x){} });
$('kanban').addEventListener('dragend',e=>{ const c=e.target.closest('.kc'); if(c) c.classList.remove('drag'); document.querySelectorAll('.col.over').forEach(x=>x.classList.remove('over')); });
$('kanban').addEventListener('dragover',e=>{ const col=e.target.closest('.col'); if(!col||!dragId) return; e.preventDefault(); document.querySelectorAll('.col.over').forEach(x=>x!==col&&x.classList.remove('over')); col.classList.add('over'); });
$('kanban').addEventListener('drop',e=>{ const col=e.target.closest('.col'); if(!col||!dragId) return; e.preventDefault(); col.classList.remove('over');
  const l=leadById(dragId); dragId=null; if(l&&l.stage!==col.dataset.stage) openStageModal(l,col.dataset.stage); });
$('kanban').addEventListener('click',e=>{ const c=e.target.closest('.kc'); if(!c) return; const l=leadById(c.dataset.id); if(!l) return; if(e.target.closest('[data-move]')) openStageModal(l); else openLead(l.id); });
$('kanban').addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.classList.contains('kc')) openLead(e.target.dataset.id); });

// ===== ეტაპის შეცვლა =====
let stageLead=null;
function openStageModal(l,preset){
  if(!canEdit(l)){ toast('ამ კლიენტის ეტაპის შეცვლა მხოლოდ '+nameOf(l.owner)+'-ს და ადმინისტრატორს შეუძლია'); return; }
  stageLead=l; $('msLead').textContent=leadTitle(l)+' · ახლა: '+SM[l.stage].l;
  $('msStage').innerHTML=STAGES.map(s=>opt(s.k,s.l,s.k===(preset||l.stage))).join('');
  $('msLost').value=''; $('msComment').value=''; $('msMsg').textContent=''; syncLost(); $('mStage').hidden=false; $(preset?'msComment':'msStage').focus();
}
const syncLost=()=>{ $('msLostWrap').hidden=$('msStage').value!=='lost'; };
$('msStage').addEventListener('change',syncLost);
$('mStageForm').addEventListener('submit',async e=>{
  e.preventDefault(); const l=stageLead, to=$('msStage').value, reason=$('msLost').value.trim();
  if(to===l.stage){ $('mStage').hidden=true; return; }
  if(to==='lost'&&reason.length<3){ $('msMsg').textContent='დაკარგვის მიზეზის მითითება სავალდებულოა.'; $('msLost').focus(); return; }
  const btn=e.submitter; if(btn) btn.disabled=true;
  const {data,error}=await sb.rpc('move_stage',{p_lead:l.id,p_stage:to,p_comment:$('msComment').value.trim()||null,p_lost_reason:to==='lost'?reason:null});
  if(btn) btn.disabled=false;
  if(error){ $('msMsg').textContent='ვერ შეიცვალა: '+error.message; return; }
  $('mStage').hidden=true; const i=leads.findIndex(x=>x.id===l.id); if(i>=0&&data) leads[i]=data;
  await Promise.all([loadTable('stage_history'),loadTable('tasks')]).catch(()=>{}); renderAll(); toast('ეტაპი: '+SM[to].l);
  const lead=leadById(l.id); if(lead&&to!=='lost'&&!nextStep(lead)) openTask(null,{lead:lead.id,hint:'ამ კლიენტს შემდეგი ნაბიჯი არ აქვს. დაამატე Follow-up.'});
});

// ===== დავალებები =====
function renderTasks(){
  const who=$('tWho').value||'me', now=new Date(), t0=startOfDay(now), t1=new Date(t0.getTime()+DAY);
  const mineT=tasks.filter(t=>who==='all'||t.assignee===(who==='me'?me:who));
  const mineL=leads.filter(l=>l.stage!=='lost'&&(who==='all'||l.owner===(who==='me'?me:who)));
  const open=mineT.filter(t=>t.status==='open'||t.status==='waiting');
  const sets={
    overdue:open.filter(t=>new Date(t.due_at)<now),
    today:open.filter(t=>new Date(t.due_at)>=t0&&new Date(t.due_at)<t1),
    meet:open.filter(t=>t.type==='meeting'&&new Date(t.due_at)>=t0&&new Date(t.due_at)<t1),
    upcoming:open.filter(t=>new Date(t.due_at)>=t1),
    waiting:mineT.filter(t=>t.status==='waiting'),
    done:mineT.filter(t=>t.status==='done'&&daysSince(t.completed_at)<=30).sort((a,b)=>String(b.completed_at).localeCompare(String(a.completed_at))),
    silent:mineL.filter(isStale).sort((a,b)=>daysSince(lastTouch(b))-daysSince(lastTouch(a))),
    nonext:mineL.filter(l=>!nextStep(l)),
  };
  document.querySelectorAll('#tTabs button').forEach(b=>{ b.classList.toggle('on',b.dataset.t===taskTab); b.querySelector('span').textContent=sets[b.dataset.t].length; });
  $('tasksSub').textContent=(who==='me'?nameOf(me):who==='all'?'მთელი გუნდი':nameOf(who))+' · ვადაგადაცილებული: '+sets.overdue.length+' · დღეს: '+sets.today.length;
  const items=sets[taskTab];
  if(taskTab==='silent'||taskTab==='nonext'){
    $('tasksList').innerHTML=items.map(l=>`<div class="task"><span></span><div><div class="t lk" data-lead="${esc(l.id)}">${esc(leadTitle(l))}</div><div class="s"><span>${esc(SM[l.stage].l)}</span><span>${esc(nameOf(l.owner))}</span><span>${taskTab==='silent'?daysSince(lastTouch(l))+' დღე აქტივობის გარეშე':'შემდეგი ნაბიჯი არ არის'}</span></div></div><div class="r">${canEdit(l)?`<button class="btn sm" data-newfor="${esc(l.id)}" type="button">+ ნაბიჯი</button>`:''}</div></div>`).join('')||`<div class="empty">${taskTab==='silent'?'ყველა კლიენტთან იყო კომუნიკაცია ბოლო '+staleDays()+' დღეში.':'ყველა აქტიურ ლიდს აქვს შემდეგი ნაბიჯი.'}</div>`;
    return;
  }
  items.sort((a,b)=>taskTab==='done'?0:a.due_at.localeCompare(b.due_at));
  $('tasksList').innerHTML=items.map(t=>{ const l=leadById(t.lead_id), late=(t.status==='open'||t.status==='waiting')&&new Date(t.due_at)<now, ed=canEditTask(t);
    return `<div class="task${t.status==='done'?' done':''}"><input type="checkbox" data-done="${esc(t.id)}" ${t.status==='done'?'checked':''} ${ed?'':'disabled'} aria-label="დასრულება">
      <div><div class="t lk" data-task="${esc(t.id)}">${esc(t.description)}</div><div class="s"><span>${esc(TT[t.type])}</span>${l?`<span class="lk" data-lead="${esc(l.id)}">${esc(leadTitle(l))}</span>`:''}<span>${esc(nameOf(t.assignee))}</span><span>პრიორიტეტი: ${TP[t.priority]}</span>${t.status==='waiting'?'<span class="warn">პასუხის მოლოდინში</span>':''}${t.completed_at?`<span>დასრულდა ${fDT(t.completed_at)}</span>`:''}</div></div>
      <div class="r ${late?'late':''}">${fDT(t.due_at)}</div></div>`; }).join('')||'<div class="empty">აქ დავალებები არ არის.</div>';
}
$('tTabs').addEventListener('click',e=>{ const b=e.target.closest('button[data-t]'); if(b){ taskTab=b.dataset.t; renderTasks(); } });
$('tWho').addEventListener('input',renderTasks);
$('newTaskBtn').addEventListener('click',()=>openTask(null,{}));
$('tasksList').addEventListener('click',e=>{
  const c=e.target.closest('[data-done]'); if(c){ toggleDone(c.dataset.done,c.checked); return; }
  const lt=e.target.closest('[data-lead]'); if(lt){ openLead(lt.dataset.lead); return; }
  const tk=e.target.closest('[data-task]'); if(tk){ openTask(tasks.find(t=>t.id===tk.dataset.task),{}); return; }
  const nf=e.target.closest('[data-newfor]'); if(nf) openTask(null,{lead:nf.dataset.newfor});
});
async function toggleDone(id,done){
  const t=tasks.find(x=>x.id===id); if(!t) return;
  const {data,error}=await sb.from('tasks').update({status:done?'done':'open'}).eq('id',id).select();
  if(error||!data.length){ toast('ვერ განახლდა: '+(error?error.message:'უფლება არ გაქვს')); renderAll(); return; }
  Object.assign(t,data[0]); renderAll(); if(!done) return;
  toast('დავალება დასრულდა');
  const l=leadById(t.lead_id); if(l&&l.stage!=='lost'&&!nextStep(l)&&canEdit(l)) openTask(null,{lead:l.id,hint:'„'+leadTitle(l)+'“-ს აღარ აქვს შემდეგი ნაბიჯი. დაამატე შემდეგი Follow-up.'});
}

let taskEditing=null;
function openTask(t,{lead,hint}){
  taskEditing=t||null; const ro=t&&!canEditTask(t);
  $('mtTitle').textContent=t?'დავალება':'ახალი დავალება'; $('mtMsg').textContent=hint||'';
  $('mtMsg').style.color=hint?'var(--acc)':'';
  const leadId=t?t.lead_id:(lead||'');
  const avail=leads.filter(l=>l.id===leadId||(l.stage!=='lost'&&canEdit(l))).sort((a,b)=>leadTitle(a).localeCompare(leadTitle(b),'ka'));
  $('mtLead').innerHTML=opt('','— კლიენტის გარეშე —',!leadId)+avail.map(l=>opt(l.id,leadTitle(l)+' · '+nameOf(l.owner),l.id===leadId)).join('');
  const who=t?t.assignee:(leadId&&isAdmin()?(leadById(leadId)||{}).owner||me:me);
  $('mtWho').innerHTML=(isAdmin()?activeMembers():[team[me]]).map(m=>opt(m.user_id,m.name,m.user_id===who)).join('');
  $('mtWho').disabled=!isAdmin();
  $('mtType').innerHTML=Object.entries(TT).map(([k,l])=>opt(k,l,k===(t?t.type:'followup'))).join('');
  $('mtPrio').value=t?t.priority:'medium'; $('mtStatus').value=t?t.status:'open';
  const def=new Date(Date.now()+DAY); def.setHours(11,0,0,0);
  $('mtDue').value=toLocalInput(t?t.due_at:def); $('mtDesc').value=t?t.description:'';
  for(const id of ['mtLead','mtType','mtPrio','mtStatus','mtDue','mtDesc']) $(id).disabled=ro;
  $('mTaskForm').querySelector('.btn.primary').hidden=ro;
  $('mtDelete').hidden=!t||!(isAdmin()||t.created_by===me);
  $('mTask').hidden=false; $(ro?'mtDesc':'mtDesc').focus();
}
$('mTaskForm').addEventListener('submit',async e=>{
  e.preventDefault(); const desc=$('mtDesc').value.trim(); if(!desc){ $('mtMsg').textContent='აღწერა აუცილებელია.'; return; }
  if(!$('mtDue').value){ $('mtMsg').textContent='მიუთითე თარიღი.'; return; }
  const row={lead_id:$('mtLead').value||null,assignee:$('mtWho').value||me,type:$('mtType').value,priority:$('mtPrio').value,status:$('mtStatus').value,due_at:new Date($('mtDue').value).toISOString(),description:desc};
  const btn=e.submitter; if(btn) btn.disabled=true;
  const res=taskEditing?await sb.from('tasks').update(row).eq('id',taskEditing.id).select():await sb.from('tasks').insert(row).select();
  if(btn) btn.disabled=false;
  if(res.error||!res.data.length){ $('mtMsg').style.color=''; $('mtMsg').textContent='ვერ შეინახა: '+(res.error?res.error.message:'უფლება არ გაქვს'); return; }
  const r=res.data[0], i=tasks.findIndex(x=>x.id===r.id); if(i>=0) tasks[i]=r; else tasks.push(r);
  $('mTask').hidden=true; renderAll(); toast('დავალება შენახულია');
});
$('mtDelete').addEventListener('click',async()=>{ if(!taskEditing) return; if(!await confirmBox('დავალების წაშლა','„'+taskEditing.description+'“ წაიშლება.')) return;
  const {error}=await sb.from('tasks').delete().eq('id',taskEditing.id); if(error){ $('mtMsg').textContent='ვერ წაიშალა: '+error.message; return; }
  tasks=tasks.filter(t=>t.id!==taskEditing.id); $('mTask').hidden=true; renderAll(); });

// ===== კლიენტის პროფილი =====
function openLead(id){
  editing = id ? leadById(id) : {id:null}; if(id&&!editing){ toast('ჩანაწერი ვერ მოიძებნა'); return; }
  $('drawer').hidden=false; $('pMsg').textContent=''; fillForm(); renderSide();
  setTimeout(()=>$('pForm').querySelector('[data-f="company"]').focus(),30);
}
function closeDrawer(){ $('drawer').hidden=true; editing=null; }
$('pClose').addEventListener('click',closeDrawer);
$('drawer').addEventListener('click',e=>{ if(e.target===$('drawer')) closeDrawer(); });
document.addEventListener('keydown',e=>{ if(e.key!=='Escape') return; for(const m of ['mConfirm','mStage','mTask']) if(!$(m).hidden){ $(m).hidden=true; return; } if(!$('drawer').hidden) closeDrawer(); });
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('.modal').hidden=true));
$('pCtype').addEventListener('change',()=>{ $('pIdWrap').hidden=$('pCtype').value!=='business'; });

function fillForm(){
  const l=editing, isNew=!l.id, ro=!isNew&&!canEdit(l);
  fillMeta();
  $('pLock').hidden=!ro; $('pLock').textContent=ro?'ამ კლიენტის რედაქტირება მხოლოდ მის პასუხისმგებელს ('+nameOf(l.owner)+') და ადმინისტრატორს შეუძლია. შენ ხედავ, მაგრამ ვერ ცვლი.':'';
  $('pOwner').innerHTML=activeMembers().concat(l.owner&&team[l.owner]&&!team[l.owner].active?[team[l.owner]]:[]).map(m=>opt(m.user_id,m.name,m.user_id===(l.owner||me))).join('');
  const defs={segment:'B2B',priority:'medium',client_type:'business',owner:me};
  $('pForm').querySelectorAll('[data-f]').forEach(el=>{ const k=el.dataset.f; el.value = isNew ? (defs[k]??'') : (l[k]??defs[k]??''); el.disabled=ro; });
  $('pOwner').disabled=ro||!isAdmin();
  $('pIdWrap').hidden=$('pCtype').value!=='business';
  $('pFirstStep').hidden=!isNew; $('pStageBtn').hidden=isNew||ro; $('pActions').hidden=ro; $('pDelete').hidden=isNew;
  if(isNew){ $('fsType').innerHTML=Object.entries(TT).map(([k,v])=>opt(k,v,k==='call')).join(''); const d=new Date(Date.now()+DAY); d.setHours(11,0,0,0); $('fsDue').value=toLocalInput(d); $('fsDesc').value=''; }
  $('pSide').hidden=isNew;
}
function fillMeta(){
  const l=editing; if(!l) return; const isNew=!l.id;
  $('pTitle').textContent=isNew?'ახალი ლიდი':leadTitle(l);
  $('pMeta').innerHTML=isNew?'':`<span class="pill" style="--c:${SM[l.stage].c}">${esc(SM[l.stage].l)}</span> · ${dLabel(daysSince(l.stage_changed_at))} ამ ეტაპზე · სტატუსი: ${esc(statusLabel(statusOf(l)))} · ${esc(nameOf(l.owner))} · შეიქმნა ${fDate(l.created_at)}${l.stage==='lost'&&l.lost_reason?' · მიზეზი: '+esc(l.lost_reason):''}`;
}
function renderSide(){
  const l=editing; if(!l||!l.id) return; const ed=canEdit(l), now=new Date();
  const ts=openTasksOf(l.id);
  $('pTasks').innerHTML=ts.map(t=>`<div class="li" data-task="${esc(t.id)}"><div><div class="t">${esc(t.description)}</div><div class="s">${esc(TT[t.type])} · ${esc(nameOf(t.assignee))}${t.status==='waiting'?' · პასუხის მოლოდინში':''}</div></div><div class="r ${new Date(t.due_at)<now?'late':''}">${fDT(t.due_at)}</div></div>`).join('')||(l.stage==='lost'?'<div class="empty">დაკარგული კლიენტი.</div>':'<div class="empty warn">⚠ შემდეგი ნაბიჯი არ არის განსაზღვრული.</div>');
  $('pAddTask').hidden=!ed; $('aForm').hidden=!ed;
  $('aType').innerHTML=Object.entries(ACT).map(([k,v])=>opt(k,v,k===($('aType').value||'call'))).join('');
  const ev=[
    ...notes.filter(n=>n.lead_id===l.id).map(n=>({at:n.created_at,c:'var(--pri)',h:ACT[n.type]+' · '+nameOf(n.owner),b:n.text,n:n.next_action})),
    ...hist.filter(h=>h.lead_id===l.id).map(h=>({at:h.changed_at,c:(SM[h.to_stage]||{}).c,h:(h.from_stage?'ეტაპი: '+(SM[h.from_stage]||{l:h.from_stage}).l+' → '+(SM[h.to_stage]||{}).l:'ლიდი შეიქმნა: '+(SM[h.to_stage]||{}).l)+' · '+nameOf(h.changed_by),b:h.comment&&h.comment!=='ლიდი შეიქმნა'?h.comment:''})),
    ...tasks.filter(t=>t.lead_id===l.id&&t.status==='done').map(t=>({at:t.completed_at||t.updated_at,c:'var(--ok)',h:'დავალება შესრულდა · '+TT[t.type]+' · '+nameOf(t.assignee),b:t.description})),
    ...audit.filter(a=>a.entity==='lead'&&a.lead_id===l.id&&(a.action==='reassign'||a.action==='update')).map(a=>({at:a.at,c:'var(--mut)',h:(a.action==='reassign'?'გადაბარება':'ინფორმაცია განახლდა')+' · '+nameOf(a.actor),b:diffText(a.changes)})),
  ].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  $('pTimeline').innerHTML=ev.map(e=>`<div class="ev" style="--c:${e.c}"><div class="h">${fDT(e.at)} · ${esc(e.h)}</div>${e.b?`<div class="b">${esc(e.b)}</div>`:''}${e.n?`<div class="n">შემდეგი: ${esc(e.n)}</div>`:''}</div>`).join('')||'<div class="empty">ისტორია ჯერ ცარიელია.</div>';
}
$('pTasks').addEventListener('click',e=>{ const r=e.target.closest('[data-task]'); if(r) openTask(tasks.find(t=>t.id===r.dataset.task),{}); });
$('pAddTask').addEventListener('click',()=>openTask(null,{lead:editing.id}));
$('pStageBtn').addEventListener('click',()=>openStageModal(editing));
$('aForm').addEventListener('submit',async e=>{
  e.preventDefault(); const txt=$('aText').value.trim(); if(!txt) return;
  const btn=e.submitter; if(btn) btn.disabled=true;
  const {data,error}=await sb.from('notes').insert({lead_id:editing.id,type:$('aType').value,text:txt,next_action:$('aNext').value.trim()||null}).select();
  if(btn) btn.disabled=false;
  if(error){ toast('ვერ დაემატა: '+error.message); return; }
  notes.unshift(data[0]); const l=leadById(editing.id); if(l) l.last_activity_at=data[0].created_at;
  $('aText').value=''; $('aNext').value=''; renderSide(); toast('აქტივობა დაემატა');
});

function readForm(){
  const o={}; $('pForm').querySelectorAll('[data-f]').forEach(el=>{ let v=el.value.trim(); o[el.dataset.f]=v===''?null:v; });
  if(o.client_type==='person') o.id_code=null; else if(o.id_code) o.id_code=o.id_code.replace(/\s/g,'');
  return o;
}
function findDups(o,selfId){
  const norm=s=>String(s||'').toLowerCase().replace(/["'«»„“]/g,'').replace(/[.,]/g,' ').split(/\s+/).filter(w=>w&&!['შპს','სს','ი.მ','იმ','llc','ltd','inc','gmbh','co'].includes(w)).join(' ');
  const c=norm(o.company), em=(o.email||'').toLowerCase(), ph=digits(o.phone);
  return leads.filter(l=>l.id!==selfId&&((c&&norm(l.company)===c)||(em&&(l.email||'').toLowerCase()===em)||(ph.length>=7&&digits(l.phone).endsWith(ph.slice(-9)))));
}
$('pForm').addEventListener('submit',async e=>{
  e.preventDefault(); const msg=$('pMsg'); msg.textContent='';
  const o=readForm(), isNew=!editing.id;
  if(!o.company&&!o.name){ msg.textContent='მიუთითე კომპანიის სახელი ან საკონტაქტო პირი.'; return; }
  if(o.client_type==='business'&&!/^\d{9}(\d{2})?$/.test(o.id_code||'')){ msg.textContent='საიდენტიფიკაციო კოდი უნდა იყოს 9 ციფრი (კომპანია) ან 11 ციფრი (ი.მ.). თუ კოდი არ გაქვს, აირჩიე „ფიზიკური პირი“.'; return; }
  if(o.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)){ msg.textContent='ელფოსტის ფორმატი არასწორია.'; return; }
  if(o.website&&!/^https?:\/\//i.test(o.website)) o.website='https://'+o.website;
  const codeDup=o.id_code&&leads.find(l=>l.id!==editing.id&&l.id_code===o.id_code);
  if(codeDup){ msg.textContent='ეს საიდენტიფიკაციო კოდი უკვე რეგისტრირებულია: „'+leadTitle(codeDup)+'“, პასუხისმგებელი: '+nameOf(codeDup.owner)+'.'; return; }
  let step=null;
  if(isNew){ const d=$('fsDesc').value.trim(); if(!d||!$('fsDue').value){ msg.textContent='ახალ ლიდს სჭირდება პირველი შემდეგი ნაბიჯი: აღწერა და თარიღი.'; return; }
    step={type:$('fsType').value,description:d,due_at:new Date($('fsDue').value).toISOString()}; }
  const dups=findDups(o,editing.id);
  if(dups.length&&!await confirmBox('შესაძლო დუბლიკატი','მსგავსი ჩანაწერი უკვე არსებობს: '+dups.slice(0,3).map(l=>'„'+leadTitle(l)+'“ ('+nameOf(l.owner)+')').join(', ')+'. მაინც შევინახო?')) return;
  if(!isNew&&!isAdmin()) delete o.owner;
  const btn=$('pSave'); btn.disabled=true;
  const res=isNew?await sb.from('leads').insert(o).select():await sb.from('leads').update(o).eq('id',editing.id).select();
  if(res.error||!res.data.length){ btn.disabled=false; const m=res.error?res.error.message:''; msg.textContent=res.error&&res.error.code==='23505'?'ეს საიდენტიფიკაციო კოდი უკვე რეგისტრირებულია.':'ვერ შეინახა: '+(m||'უფლება არ გაქვს'); return; }
  const row=res.data[0], i=leads.findIndex(l=>l.id===row.id); if(i>=0) leads[i]=row; else leads.push(row);
  if(step){ const tr=await sb.from('tasks').insert({...step,lead_id:row.id,assignee:row.owner}).select();
    if(tr.error) toast('ლიდი შეინახა, მაგრამ დავალება ვერ დაემატა: '+tr.error.message); else tasks.push(tr.data[0]); }
  btn.disabled=false; editing=row; await loadTable('stage_history').catch(()=>{}); fillForm(); renderSide(); renderAll(); toast(isNew?'ლიდი დაემატა':'შენახულია');
});
$('pDelete').addEventListener('click',async()=>{
  const l=editing; if(!l||!l.id) return;
  if(!await confirmBox('კლიენტის წაშლა','„'+leadTitle(l)+'“ და მისი მთელი ისტორია და დავალებები სამუდამოდ წაიშლება.')) return;
  const {error}=await sb.from('leads').delete().eq('id',l.id); if(error){ $('pMsg').textContent='ვერ წაიშალა: '+error.message; return; }
  leads=leads.filter(x=>x.id!==l.id); tasks=tasks.filter(t=>t.lead_id!==l.id); closeDrawer(); renderAll(); toast('წაიშალა');
});

// ===== დადასტურება =====
function confirmBox(title,text){ return new Promise(res=>{ $('mcTitle').textContent=title; $('mcText').textContent=text; $('mConfirm').hidden=false;
  const done=v=>{ $('mConfirm').hidden=true; $('mcYes').onclick=null; $('mConfirm').querySelector('[data-close]').onclick=null; res(v); };
  $('mcYes').onclick=()=>done(true); $('mConfirm').querySelector('[data-close]').onclick=()=>done(false); $('mcYes').focus(); }); }

// ===== პარამეტრები =====
async function renderSettings(){
  if(!isAdmin()) return;
  $('teamTbl').innerHTML='<thead><tr><th>სახელი</th><th>როლი</th><th>აქტიური</th><th class="num">ლიდები</th><th></th></tr></thead><tbody>'+
    Object.values(team).sort((a,b)=>a.name.localeCompare(b.name,'ka')).map(m=>`<tr data-u="${esc(m.user_id)}"><td><input value="${esc(m.name)}" maxlength="60" data-k="name" aria-label="სახელი"></td>
      <td><select data-k="role" ${m.user_id===me?'disabled':''}>${opt('manager','გაყიდვების მენეჯერი',m.role==='manager')}${opt('admin','ადმინისტრატორი',m.role==='admin')}</select></td>
      <td><input type="checkbox" data-k="active" ${m.active?'checked':''} ${m.user_id===me?'disabled':''} style="width:20px;min-height:0" aria-label="აქტიური"></td>
      <td class="num">${leads.filter(l=>l.owner===m.user_id).length}</td><td><button class="btn sm" data-save type="button">შენახვა</button></td></tr>`).join('')+'</tbody>';
  $('sStale').value=staleDays(); $('sStuck').value=Number(settings.stuck_days)||21; $('sMeet').value=Number(settings.meeting_reminder_hours)||2; $('sDue').value=Number(settings.task_due_hours)||24;
  $('sRank').checked=settings.show_team_ranking===true||settings.show_team_ranking==='true';
  $('sAuto').checked=!(settings.auto_followup===false||settings.auto_followup==='false'); $('sAutoDays').value=settings.auto_followup_days??2;
  const {data,error}=await sb.rpc('admin_unlinked_users');
  $('amUser').innerHTML=error?opt('','ვერ ჩაიტვირთა'):(data.length?data.map(u=>opt(u.user_id,u.email)).join(''):opt('','თავისუფალი ანგარიში არ არის'));
}
$('teamTbl').addEventListener('click',async e=>{ const b=e.target.closest('[data-save]'); if(!b) return; const tr=b.closest('tr'), u=tr.dataset.u;
  const row={name:tr.querySelector('[data-k=name]').value.trim(),role:tr.querySelector('[data-k=role]').value,active:tr.querySelector('[data-k=active]').checked};
  if(row.name.length<2){ toast('სახელი ძალიან მოკლეა'); return; }
  const {error}=await sb.from('team').update(row).eq('user_id',u); if(error){ toast('ვერ შეინახა: '+error.message); return; }
  Object.assign(team[u],row); renderAll(); toast('შენახულია'); });
$('addMemberForm').addEventListener('submit',async e=>{ e.preventDefault(); $('amMsg').textContent='';
  const u=$('amUser').value, name=$('amName').value.trim(); if(!u){ $('amMsg').textContent='აირჩიე ანგარიში.'; return; } if(name.length<2){ $('amMsg').textContent='ჩაწერე სახელი.'; return; }
  const {error}=await sb.from('team').insert({user_id:u,name,role:$('amRole').value}); if(error){ $('amMsg').textContent='ვერ დაემატა: '+error.message; return; }
  $('amName').value=''; await loadTable('team'); renderAll(); toast(name+' დაემატა გუნდს'); });
$('setForm').addEventListener('submit',async e=>{ e.preventDefault(); $('staleMsg').textContent='';
  const rows=[{key:'stale_days',value:Math.round(Number($('sStale').value))},{key:'stuck_days',value:Math.round(Number($('sStuck').value))},
    {key:'meeting_reminder_hours',value:Number($('sMeet').value)},{key:'task_due_hours',value:Math.round(Number($('sDue').value))},{key:'show_team_ranking',value:$('sRank').checked},{key:'auto_followup',value:$('sAuto').checked},{key:'auto_followup_days',value:Math.round(Number($('sAutoDays').value))}];
  if(rows.slice(0,4).some(r=>!(r.value>0))||!(rows[6].value>=0&&rows[6].value<=30)){ $('staleMsg').textContent='ყველა რიცხვი 0-ზე მეტი უნდა იყოს.'; return; }
  const changed=rows.filter(r=>JSON.stringify(settings[r.key])!==JSON.stringify(r.value));
  for(const r of changed){ const {error}=await sb.from('settings').upsert(r); if(error){ $('staleMsg').textContent='ვერ შეინახა: '+error.message; return; } settings[r.key]=r.value; }
  renderAll(); toast(changed.length?'შენახულია':'ცვლილება არ არის'); });

// ===== ეტაპი 2: ცვლილებების ტექსტი =====
const FL={company:'კომპანია',sector:'სფერო',segment:'ტიპი',website:'ვებგვერდი',company_size:'ზომა',country:'ქვეყანა',city:'ქალაქი',source:'წყარო',client_type:'იურ. ფორმა',id_code:'ს/კ',name:'სახელი',position:'თანამდებობა',phone:'ტელეფონი',email:'ელფოსტა',telegram:'Telegram',whatsapp:'WhatsApp',owner:'პასუხისმგებელი',priority:'პრიორიტეტი',current_exchange:'ბირჟა / კონკურენტი',needs:'საჭიროებები',objections:'წინააღმდეგობები',info:'კომენტარი',lost_reason:'დაკარგვის მიზეზი',stage:'ეტაპი',status:'სტატუსი',due_at:'ვადა',description:'აღწერა',assignee:'შემსრულებელი',type:'ტიპი',role:'როლი',active:'აქტიური',value:'მნიშვნელობა',lead_id:'კლიენტი',next_date:'თარიღი',next_time:'დრო',next_text:'შემდეგი ნაბიჯი'};
function fmtVal(k,v){
  if(v===null||v===undefined||v==='') return '—';
  if(k==='owner'||k==='assignee') return nameOf(v);
  if(k==='stage') return (SM[v]||{l:v}).l;
  if(k==='priority') return PRIO[v]||TP[v]||v;
  if(k==='status') return TS[v]||v;
  if(k==='due_at') return fDT(v);
  if(k==='role') return v==='admin'?'ადმინისტრატორი':'მენეჯერი';
  if(k==='active') return v?'კი':'არა';
  if(k==='client_type') return v==='person'?'ფიზიკური პირი':'ბიზნესი';
  if(k==='lead_id'){ const l=leadById(v); return l?leadTitle(l):'—'; }
  const t=typeof v==='object'?JSON.stringify(v):String(v); return t.length>60?t.slice(0,60)+'…':t;
}
function diffText(ch){ if(!ch) return ''; return Object.entries(ch).filter(([k])=>!['id','created_at','created_by','updated_at'].includes(k)).map(([k,[a,b]])=>(FL[k]||k)+': '+fmtVal(k,a)+' → '+fmtVal(k,b)).join('\n'); }

// ===== შეტყობინებები =====
const NCOLOR={assigned:'var(--pri)',reassigned:'var(--mut)',stage:'#9b5cff',task:'var(--pri)',overdue:'var(--bad)',meeting:'var(--ok)',due:'var(--acc)',stale:'var(--acc)',stuck:'var(--acc)'};
function renderBell(){
  const n=notifs.filter(x=>!x.read_at).length;
  for(const id of ['bellBadge','bellBadge2']){ $(id).textContent=n>99?'99+':n; $(id).hidden=!n; }
  document.title=(n?'('+n+') ':'')+'LeadGen CRM';
  if(!$('npanel').hidden) renderNotifs();
}
function renderNotifs(){
  $('nList').innerHTML=notifs.map(x=>`<div class="ni${x.read_at?'':' unread'}" data-n="${esc(x.id)}" tabindex="0"><span class="u" style="${x.read_at?'':'background:'+(NCOLOR[x.kind]||'var(--pri)')}"></span><div><div class="t">${esc(x.title)}</div>${x.body?`<div class="s">${esc(x.body)}</div>`:''}<div class="s">${fDT(x.created_at)}</div></div></div>`).join('')||'<div class="empty">შეტყობინებები არ არის.</div>';
  $('nBrowser').hidden=!('Notification' in window)||Notification.permission==='granted';
  if('Notification' in window&&Notification.permission==='denied'){ $('nBrowser').hidden=false; $('nBrowser').textContent='ბრაუზერის შეტყობინებები დაბლოკილია ბრაუზერის პარამეტრებში'; $('nBrowser').disabled=true; }
}
function toggleNotifs(){ const p=$('npanel'); p.hidden=!p.hidden; if(!p.hidden){ renderNotifs(); $('side').classList.remove('open'); } }
$('bellBtn').addEventListener('click',toggleNotifs); $('bellBtn2').addEventListener('click',toggleNotifs);
$('nClose').addEventListener('click',()=>$('npanel').hidden=true);
document.addEventListener('click',e=>{ const p=$('npanel'); if(!p.hidden&&!p.contains(e.target)&&!e.target.closest('.bell')) p.hidden=true; });
async function markRead(id){ const x=notifs.find(n=>n.id===id); if(!x||x.read_at) return; x.read_at=new Date().toISOString(); renderBell();
  const {error}=await sb.from('notifications').update({read_at:x.read_at}).eq('id',id); if(error){ x.read_at=null; renderBell(); } }
$('nList').addEventListener('click',e=>{ const r=e.target.closest('[data-n]'); if(!r) return; const x=notifs.find(n=>n.id===r.dataset.n); if(!x) return;
  markRead(x.id); $('npanel').hidden=true; if(x.lead_id&&leadById(x.lead_id)) openLead(x.lead_id); else if(x.task_id){ const t=tasks.find(t=>t.id===x.task_id); if(t) openTask(t,{}); } });
$('nList').addEventListener('keydown',e=>{ if(e.key==='Enter') e.target.click(); });
$('nAll').addEventListener('click',async()=>{ const {error}=await sb.rpc('mark_all_read'); if(error){ toast('ვერ მოინიშნა: '+error.message); return; } const t=new Date().toISOString(); notifs.forEach(n=>n.read_at=n.read_at||t); renderBell(); });
$('nBrowser').addEventListener('click',async()=>{ if(!('Notification' in window)) return; try{ const p=await Notification.requestPermission(); if(p==='granted') toast('ბრაუზერის შეტყობინებები ჩაირთო'); renderNotifs(); }catch(e){ toast('ამ ბრაუზერში ვერ ჩაირთო'); } });
function browserNotify(x){
  if(!x||x.user_id!==me||!('Notification' in window)||Notification.permission!=='granted'||document.visibilityState==='visible') return;
  try{ const n=new Notification(x.title,{body:x.body||'',tag:x.id}); n.onclick=()=>{ window.focus(); if(x.lead_id) openLead(x.lead_id); n.close(); }; }catch(e){}
}

// ===== გუნდის შედეგები =====
let tPeriod='month';
function teamRange(){
  const now=new Date(); let a,b;
  if(tPeriod==='week'){ a=startOfDay(now); a.setDate(a.getDate()-((a.getDay()+6)%7)); b=new Date(a); b.setDate(b.getDate()+7); }
  else if(tPeriod==='month'){ a=new Date(now.getFullYear(),now.getMonth(),1); b=new Date(now.getFullYear(),now.getMonth()+1,1); }
  else if(tPeriod==='quarter'){ const qm=Math.floor(now.getMonth()/3)*3; a=new Date(now.getFullYear(),qm,1); b=new Date(now.getFullYear(),qm+3,1); }
  else if(tPeriod==='year'){ a=new Date(now.getFullYear(),0,1); b=new Date(now.getFullYear()+1,0,1); }
  else { a=$('tFrom').value?new Date($('tFrom').value+'T00:00'):new Date(2000,0,1); b=$('tTo').value?new Date(new Date($('tTo').value+'T00:00').getTime()+DAY):new Date(2100,0,1); }
  return [a,b];
}
$('tPeriod').addEventListener('click',e=>{ const b=e.target.closest('button[data-p]'); if(!b) return; tPeriod=b.dataset.p;
  document.querySelectorAll('#tPeriod button').forEach(x=>x.classList.toggle('on',x===b)); $('tFrom').value=''; $('tTo').value=''; renderTeam(); });
for(const id of ['tFrom','tTo']) $(id).addEventListener('change',()=>{ tPeriod='custom'; document.querySelectorAll('#tPeriod button').forEach(x=>x.classList.remove('on')); renderTeam(); });

const METRICS=[
  {k:'assigned',l:'მინიჭებული ლიდები',h:'ახლა მასზე მიბმული ყველა ლიდი (პერიოდზე არ არის დამოკიდებული).'},
  {k:'newLeads',l:'მოზიდული ლიდები',h:'პერიოდში მის მიერ შექმნილი ლიდები.',trend:1},
  {k:'meetings',l:'ჩატარებული შეხვედრები',h:'პერიოდში დაფიქსირებული „შეხვედრის“ ტიპის აქტივობები.',trend:1},
  {k:'activities',l:'აქტივობები',h:'პერიოდში დამატებული ყველა აქტივობა (ზარი, შეხვედრა, ელფოსტა და ა.შ.).',trend:1},
  {k:'won',l:'მოზიდული კლიენტები',h:'პერიოდში „პირველ ტრანზაქციაზე“ ან „აქტიურ კლიენტზე“ გადასული ლიდები, რომლებიც ახლა მასზეა მიბმული.',trend:1},
  {k:'active',l:'აქტიური კლიენტები',h:'ახლა მასზე მიბმული კლიენტები ეტაპზე „პირველი ტრანზაქცია“ ან „აქტიური კლიენტი“.'},
  {k:'lost',l:'დაკარგული',h:'პერიოდში „დაკარგულზე“ გადასული მისი ლიდები.'},
  {k:'doneFU',l:'შესრულებული Follow-up-ები',h:'პერიოდში დასრულებული მისი დავალებები.',trend:1},
  {k:'onTime',l:'ვადაში შესრულება',h:'პერიოდში დასრულებული დავალებებიდან ვადაში (ვადამდე ან ვადის მომენტში) შესრულებულის წილი.'},
  {k:'overdue',l:'ვადაგადაცილებული ახლა',h:'მისი ღია დავალებები, რომლებსაც ვადა გაუვიდა (მიმდინარე მდგომარეობა).'},
  {k:'conv',l:'კონვერსია',h:'მოზიდული ÷ (მოზიდული + დაკარგული) პერიოდში.'},
];
function memberStats(uid,r){
  const now=new Date(), ml=leads.filter(l=>l.owner===uid), mn=notes.filter(n=>n.owner===uid&&inR(n.created_at,r));
  const done=tasks.filter(t=>t.assignee===uid&&t.status==='done'&&inR(t.completed_at,r));
  const won=wonIn(r,uid).size, lost=lostIn(r,uid).size;
  return {assigned:ml.length, newLeads:leads.filter(l=>(l.created_by||l.owner)===uid&&inR(l.created_at,r)).length,
    meetings:mn.filter(n=>n.type==='meeting').length, activities:mn.length, won, active:ml.filter(l=>WON.includes(l.stage)).length, lost,
    doneFU:done.length, onTimeN:done.filter(t=>new Date(t.completed_at)<=new Date(t.due_at)).length,
    onTime:done.length?done.filter(t=>new Date(t.completed_at)<=new Date(t.due_at)).length/done.length:null,
    overdue:tasks.filter(t=>t.assignee===uid&&(t.status==='open'||t.status==='waiting')&&new Date(t.due_at)<now).length,
    conv:(won+lost)?won/(won+lost):null};
}
const pct=v=>v===null||v===undefined?'—':Math.round(v*100)+'%';
const canSeeAll=()=>isAdmin()||settings.show_team_ranking===true||settings.show_team_ranking==='true';
function renderTeam(){
  const r=teamRange(), all=activeMembers();
  const rows=all.map(m=>({m,s:memberStats(m.user_id,r)}));
  rows.sort((a,b)=>b.s.won-a.s.won||b.s.meetings-a.s.meetings||b.s.activities-a.s.activities||b.s.doneFU-a.s.doneFU);
  rows.forEach((x,i)=>x.rank=i+1);
  const vis=canSeeAll()?rows:rows.filter(x=>x.m.user_id===me);
  const T={}; for(const k of ['assigned','newLeads','meetings','activities','won','active','lost','doneFU','onTimeN','overdue']) T[k]=sum(rows,x=>x.s[k]);
  T.onTime=T.doneFU?T.onTimeN/T.doneFU:null; T.conv=(T.won+T.lost)?T.won/(T.won+T.lost):null;
  const lbl={week:'მიმდინარე კვირა',month:'მიმდინარე თვე',quarter:'მიმდინარე კვარტალი',year:'მიმდინარე წელი',custom:'არჩეული პერიოდი'}[tPeriod];
  $('teamSub').textContent=lbl+' · '+fDate(r[0])+' – '+fDate(new Date(r[1]-1));
  $('teamNote').innerHTML=(canSeeAll()?'':'ხედავ მხოლოდ შენს შედეგებს და გუნდის ჯამს. სხვების შედეგების ჩვენებას ადმინისტრატორი რთავს პარამეტრებში. ')+'';
  const cell=(k,v)=>k==='onTime'||k==='conv'?pct(v):v;
  $('perfTbl').innerHTML='<thead><tr><th>თანამშრომელი</th>'+METRICS.map(x=>`<th class="num" title="${esc(x.h)}">${esc(x.l)}</th>`).join('')+'</tr></thead><tbody>'+
    vis.map(x=>{ const has=x.s.won+x.s.meetings+x.s.activities+x.s.doneFU>0, show=canSeeAll()&&has; return `<tr><td class="t"><span class="rank${show&&x.rank<=3?' r'+x.rank:''}">${show?x.rank:'·'}</span>${esc(x.m.name)}</td>`+METRICS.map(mt=>`<td class="num${mt.k==='overdue'&&x.s.overdue?' late':''}">${cell(mt.k,x.s[mt.k])}</td>`).join('')+'</tr>'; }).join('')+
    `<tr class="total"><td>გუნდი სულ</td>`+METRICS.map(mt=>`<td class="num">${cell(mt.k,T[mt.k])}</td>`).join('')+'</tr></tbody>';
  $('perfHelp').innerHTML='<ul>'+METRICS.map(x=>`<li><b>${esc(x.l)}</b>: ${esc(x.h)}</li>`).join('')+'<li><b>რეიტინგი</b>: მოზიდული კლიენტები, შემდეგ შეხვედრები, აქტივობები და შესრულებული Follow-up-ები (ამ რიგით).</li></ul>';
  // შედარება
  const cm=$('cmpMetric'); if(!cm.options.length){ cm.innerHTML=METRICS.filter(x=>!['onTime','conv'].includes(x.k)).map(x=>opt(x.k,x.l,x.k==='won')).join(''); $('trendMetric').innerHTML=METRICS.filter(x=>x.trend).map(x=>opt(x.k,x.l,x.k==='activities')).join(''); }
  const mk=cm.value, mx=Math.max(1,...vis.map(x=>x.s[mk]));
  $('cmpBars').innerHTML=vis.length?vis.slice().sort((a,b)=>b.s[mk]-a.s[mk]).map((x,i)=>`<div class="bar"><span>${esc(x.m.name)}</span><div class="tr"><div class="fl" style="width:${x.s[mk]/mx*100}%;background:${PAL[i%PAL.length]}"></div></div><span class="n num">${x.s[mk]}</span><span></span></div>`).join(''):'<div class="empty">მონაცემები არ არის.</div>';
  drawTrend(vis.map(x=>x.m));
}
$('cmpMetric').addEventListener('input',renderTeam);
$('trendMetric').addEventListener('input',renderTeam);
const PAL=['#2f6bff','#ff8a1f','#18a873','#9b5cff','#e5483e','#0bb4c8','#c056d6'];
let trendMembers=[];
function drawTrend(members){
  if(members) trendMembers=members;
  const svg=$('trendSvg'), W=svg.clientWidth, H=svg.clientHeight; if(!W) return;
  const k=$('trendMetric').value||'activities', now=new Date(), months=[];
  for(let i=5;i>=0;i--){ const a=new Date(now.getFullYear(),now.getMonth()-i,1), b=new Date(now.getFullYear(),now.getMonth()-i+1,1); months.push([a,b]); }
  const MN=['იან','თებ','მარ','აპრ','მაი','ივნ','ივლ','აგვ','სექ','ოქტ','ნოე','დეკ'];
  const series=trendMembers.map((m,i)=>({m,c:PAL[i%PAL.length],v:months.map(r=>memberStats(m.user_id,r)[k])}));
  const max=Math.max(1,...series.flatMap(s=>s.v)), pl=34,pr=12,pt=12,pb=26, x=i=>pl+i*(W-pl-pr)/5, y=v=>pt+(H-pt-pb)*(1-v/max);
  const ticks=[0,Math.round(max/2),max].filter((v,i,a)=>a.indexOf(v)===i);
  let h=ticks.map(t=>`<line x1="${pl}" x2="${W-pr}" y1="${y(t)}" y2="${y(t)}" stroke="currentColor" opacity=".12"/><text x="${pl-6}" y="${y(t)+4}" text-anchor="end" font-size="11" fill="currentColor" opacity=".6">${t}</text>`).join('');
  h+=months.map((r,i)=>`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">${MN[r[0].getMonth()]}</text>`).join('');
  h+=series.map(s=>`<polyline fill="none" stroke="${s.c}" stroke-width="2.5" points="${s.v.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`+s.v.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${s.c}"><title>${esc(s.m.name)}: ${v}</title></circle>`).join('')).join('');
  svg.style.color='var(--ink)'; svg.innerHTML=h;
  $('trendLegend').innerHTML=series.map(s=>`<span><i style="background:${s.c}"></i>${esc(s.m.name)}</span>`).join('');
}
new ResizeObserver(()=>{ if(view==='team') drawTrend(); }).observe($('trendFig'));

// ===== აქტივობების ისტორია =====
const AKINDS={comm:['კომუნიკაცია','var(--pri)'],stage:['ეტაპის ცვლილება','#9b5cff'],lead:['კლიენტის ინფორმაცია','var(--mut)'],reassign:['გადაბარება','var(--acc)'],task:['დავალებები','var(--ok)'],admin:['გუნდი და პარამეტრები','var(--ink)']};
let actLimit=200;
function activityEvents(){
  const ev=[];
  for(const n of notes) ev.push({at:n.created_at,who:n.owner,kind:'comm',lead:n.lead_id,txt:ACT[n.type]+': '+n.text,sub:n.next_action?'შემდეგი: '+n.next_action:''});
  for(const h of hist) ev.push({at:h.changed_at,who:h.changed_by,kind:h.from_stage?'stage':'lead',lead:h.lead_id,txt:h.from_stage?'ეტაპი: '+(SM[h.from_stage]||{l:h.from_stage}).l+' → '+(SM[h.to_stage]||{l:h.to_stage}).l:'ლიდი შეიქმნა',sub:h.comment&&h.comment!=='ლიდი შეიქმნა'?h.comment:''});
  for(const a of audit){
    if(a.entity==='lead'){ if(a.action==='create'||a.action==='stage') continue;
      if(a.action==='reassign') ev.push({at:a.at,who:a.actor,kind:'reassign',lead:a.lead_id,txt:'გადაბარება: '+fmtVal('owner',a.changes.owner[0])+' → '+fmtVal('owner',a.changes.owner[1]),title:a.summary});
      else if(a.action==='update') ev.push({at:a.at,who:a.actor,kind:'lead',lead:a.lead_id,txt:'ინფორმაცია განახლდა',sub:diffText(a.changes),title:a.summary});
      else if(a.action==='delete') ev.push({at:a.at,who:a.actor,kind:'lead',lead:null,txt:'კლიენტი წაიშალა',title:a.summary}); }
    else if(a.entity==='task'){
      const c=a.changes||{};
      const txt=a.action==='create'?'დავალება შეიქმნა: '+a.summary:a.action==='delete'?'დავალება წაიშალა: '+a.summary:c.status?'დავალება „'+a.summary+'“: '+fmtVal('status',c.status[0])+' → '+fmtVal('status',c.status[1]):'დავალება განახლდა: '+a.summary;
      ev.push({at:a.at,who:a.actor,kind:'task',lead:a.lead_id,txt,sub:a.action==='update'?diffText(Object.fromEntries(Object.entries(c).filter(([k])=>k!=='status'))):''}); }
    else { const SL={stale_days:'უმოძრაობის ზღვარი (დღე)',stuck_days:'გაჩერების ზღვარი (დღე)',meeting_reminder_hours:'შეხვედრის შეხსენება (საათი)',task_due_hours:'დავალების შეხსენება (საათი)',show_team_ranking:'მენეჯერები ხედავენ ერთმანეთის შედეგებს'};
      ev.push({at:a.at,who:a.actor,kind:'admin',lead:null,txt:(a.entity==='team'?'გუნდი: ':'პარამეტრი: ')+(a.action==='create'?'დაემატა ':'შეიცვალა ')+(a.entity==='team'?(a.summary||''):(SL[a.summary]||a.summary||'')),sub:a.action==='update'?diffText(a.changes):''}); }
  }
  return ev.sort((x,y)=>String(y.at).localeCompare(String(x.at)));
}
function renderActivity(){
  const keep=(id,html)=>{ const v=$(id).value; $(id).innerHTML=html; $(id).value=v||''; };
  keep('aWho',opt('','ყველა თანამშრომელი')+Object.values(team).sort((a,b)=>a.name.localeCompare(b.name,'ka')).map(m=>opt(m.user_id,m.name)).join(''));
  keep('aKind',opt('','ყველა ტიპი')+Object.entries(AKINDS).map(([k,[l]])=>opt(k,l)).join(''));
  const who=$('aWho').value, kind=$('aKind').value, days=Number($('aRange').value), qv=$('aQ').value.trim().toLowerCase();
  const from=days?startOfDay(Date.now()-(days-1)*DAY):null;
  const list=activityEvents().filter(e=>(!who||e.who===who)&&(!kind||e.kind===kind)&&(!from||new Date(e.at)>=from)&&
    (!qv||[e.txt,e.sub,e.title,e.lead&&leadById(e.lead)?leadTitle(leadById(e.lead)):''].some(v=>String(v||'').toLowerCase().includes(qv))));
  $('actSub').textContent=list.length+' მოვლენა';
  let html='', day='';
  for(const e of list.slice(0,actLimit)){
    const d=fDate(e.at); if(d!==day){ day=d; html+=`<div class="aday">${d===fDate(new Date())?'დღეს · ':''}${d}</div>`; }
    const l=e.lead&&leadById(e.lead), t=l?leadTitle(l):(e.title||'');
    html+=`<div class="arow"><span class="tm">${fTime(e.at)}</span><span class="dt" style="--c:${AKINDS[e.kind][1]}"></span><div><div>${t?`<span class="${l?'lk':''}" ${l?`data-lead="${esc(l.id)}"`:''}>${esc(t)}</span> · `:''}${esc(e.txt)}</div>${e.sub?`<div class="df">${esc(e.sub).replace(/\n/g,'<br>')}</div>`:''}<div class="who">${esc(nameOf(e.who))} · ${esc(AKINDS[e.kind][0])}</div></div></div>`;
  }
  $('actList').innerHTML=html; $('actEmpty').hidden=!!list.length; $('actEmpty').textContent='ამ ფილტრით მოვლენა არ არის.';
  $('actMore').hidden=list.length<=actLimit;
}
for(const id of ['aQ','aWho','aKind','aRange']) $(id).addEventListener('input',()=>{ actLimit=200; renderActivity(); });
$('actMore').addEventListener('click',()=>{ actLimit+=200; renderActivity(); });
$('actList').addEventListener('click',e=>{ const l=e.target.closest('[data-lead]'); if(l) openLead(l.dataset.lead); });

// ===== Excel ბიბლიოთეკა (SheetJS: ოფიციალური CDN, სათადარიგოდ jsDelivr) =====
let XLSXp=null;
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>{ s.remove(); rej(new Error('load')); }; document.head.append(s); }); }
const loadXLSX=()=>XLSXp||(XLSXp=(async()=>{ if(window.XLSX) return window.XLSX;
  try{ await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'); }
  catch(e){ await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); }
  if(!window.XLSX) throw new Error('xlsx'); return window.XLSX; })().catch(e=>{ XLSXp=null; throw e; }));
$('xlsBtn').addEventListener('click',e=>exportWith('xlsx','LeadGen-კლიენტები-'+ymd(new Date()),[leadsTable()],e.currentTarget));

// ===== ეტაპი 4: ექსპორტი (CSV / Excel) =====
function csvDownload(name, tables){
  const q=v=>{ if(v===null||v===undefined) return ''; if(v instanceof Date) v=fDT(v); v=String(v); return /[",\n;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
  const parts=tables.map(t=>(tables.length>1&&t.title?q(t.title)+'\n':'')+[t.head,...t.rows].map(r=>r.map(q).join(',')).join('\n'));
  const blob=new Blob(['﻿'+parts.join('\n\n')],{type:'text/csv;charset=utf-8'});
  saveBlob(blob,name+'.csv');
}
async function xlsxDownload(name, tables){
  const X=await loadXLSX(); const wb=X.utils.book_new(); const used=new Set();
  for(const t of tables){
    const ws=X.utils.aoa_to_sheet([t.head,...t.rows],{cellDates:true,dateNF:'dd/mm/yyyy hh:mm'});
    ws['!cols']=t.head.map((h,i)=>({wch:Math.min(48,Math.max(10,String(h).length+2,...t.rows.slice(0,200).map(r=>String(r[i]??'').length+2)))}));
    if(t.rows.length) ws['!autofilter']={ref:X.utils.encode_range({s:{r:0,c:0},e:{r:t.rows.length,c:t.head.length-1}})};
    let sn=String(t.title||'Sheet').replace(/[\\/?*[\]:]/g,' ').slice(0,31)||'Sheet'; let k=2; while(used.has(sn)) sn=sn.slice(0,28)+' '+(k++); used.add(sn);
    X.utils.book_append_sheet(wb,ws,sn);
  }
  saveBlob(new Blob([X.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'.xlsx');
}
function saveBlob(blob,name){ const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000); }
async function exportWith(fmt,name,tables,btn){
  if(!tables.some(t=>t.rows.length)){ toast('ექსპორტისთვის მონაცემები არ არის'); return; }
  if(btn) btn.disabled=true;
  try{ if(fmt==='csv') csvDownload(name,tables); else await xlsxDownload(name,tables); toast(fmt==='csv'?'CSV მზადაა':'Excel მზადაა'); }
  catch(e){ toast('ფაილი ვერ შეიქმნა'); }
  if(btn) btn.disabled=false;
}

// ===== ლიდების ექსპორტი =====
function leadsTable(){
  const H=['კომპანია','სფერო','ტიპი','ვებგვერდი','ქვეყანა','ქალაქი','ზომა','წყარო','იურ. ფორმა','ს/კ','საკონტაქტო პირი','თანამდებობა','ტელეფონი','ელფოსტა','Telegram','WhatsApp','პასუხისმგებელი','პრიორიტეტი','ეტაპი','სტატუსი','დღე ეტაპზე','ბირჟა / კონკურენტი','საჭიროებები','წინააღმდეგობები','კომენტარი','დაკარგვის მიზეზი','შემდეგი ნაბიჯი','შემდეგი ნაბიჯის თარიღი','ბოლო აქტივობა','შეიქმნა'];
  const d=v=>v?new Date(v):null;
  return {title:'კლიენტები',head:H,rows:filteredLeads().map(l=>{ const n=nextStep(l); return [l.company||'',l.sector||'',l.segment,l.website||'',l.country||'',l.city||'',l.company_size||'',l.source||'',l.client_type==='person'?'ფიზიკური პირი':'ბიზნესი',l.id_code||'',l.name||'',l.position||'',l.phone||'',l.email||'',l.telegram||'',l.whatsapp||'',nameOf(l.owner),PRIO[l.priority],SM[l.stage].l,statusLabel(statusOf(l)),daysSince(l.stage_changed_at),l.current_exchange||'',l.needs||'',l.objections||'',l.info||'',l.lost_reason||'',n?TT[n.type]+': '+n.description:'',n?d(n.due_at):null,d(lastTouch(l)),d(l.created_at)]; })};
}
$('csvBtn').addEventListener('click',e=>exportWith('csv','LeadGen-კლიენტები-'+ymd(new Date()),[leadsTable()],e.currentTarget));

// ===== დამატებითი ფილტრები =====
const ADV=['fFrom','fTo','fCountry','fSource','fSilent','fNext'];
function advPass(l){
  const v=id=>$(id).value, now=new Date(), t1=startOfDay(Date.now()+DAY), w=new Date(Date.now()+7*DAY);
  if(v('fFrom')&&new Date(l.created_at)<new Date(v('fFrom')+'T00:00')) return false;
  if(v('fTo')&&new Date(l.created_at)>=new Date(new Date(v('fTo')+'T00:00').getTime()+DAY)) return false;
  if(v('fCountry')&&(l.country||'').trim()!==v('fCountry')) return false;
  if(v('fSource')&&(l.source||'').trim()!==v('fSource')) return false;
  if(v('fSilent')&&!(daysSince(lastTouch(l))>=Number(v('fSilent')))) return false;
  const f=v('fNext'); if(f){ const n=nextStep(l); if(f==='none'&&n) return false; if(f!=='none'){ if(!n) return false; const d=new Date(n.due_at);
    if(f==='overdue'&&!(d<now)) return false; if(f==='today'&&!(d>=startOfDay(now)&&d<t1)) return false; if(f==='week'&&!(d<w)) return false; } }
  return true;
}
function fillAdvSelects(){
  const keep=(id,first,vals)=>{ const v=$(id).value; $(id).innerHTML=opt('',first)+vals.map(x=>opt(x,x)).join(''); $(id).value=v; if($(id).value!==v) $(id).value=''; };
  const uniq=k=>[...new Set(leads.map(l=>(l[k]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ka'));
  keep('fCountry','ყველა ქვეყანა',uniq('country')); keep('fSource','ყველა წყარო',uniq('source'));
}
$('fMore').addEventListener('click',()=>{ const b=$('fMoreBox'); b.hidden=!b.hidden; $('fMore').setAttribute('aria-expanded',String(!b.hidden)); });
for(const id of ADV) $(id).addEventListener('input',()=>{ saveFilters(); renderLeads(); });
const FKEYS=['fQ','fOwner','fStage','fStatus','fSector','fPriority','fSegment',...ADV];
function saveFilters(){ try{ localStorage.setItem('lg-filters',JSON.stringify(Object.fromEntries(FKEYS.map(k=>[k,$(k).value])))); }catch(e){} }
function restoreFilters(){ try{ const o=JSON.parse(localStorage.getItem('lg-filters')||'{}'); for(const k of FKEYS) if(o[k]) { $(k).dataset.restore=o[k]; } if(ADV.some(k=>o[k])) $('fMoreBox').hidden=false; }catch(e){} }
function applyRestored(){ for(const k of FKEYS){ const el=$(k); if(el.dataset.restore!==undefined){ el.value=el.dataset.restore; if(el.value===el.dataset.restore) delete el.dataset.restore; } } }
for(const id of ['fQ','fOwner','fStage','fStatus','fSector','fPriority','fSegment']) $(id).addEventListener('input',saveFilters);
restoreFilters();

// ===== იმპორტი =====
const IMAP={company:['კომპანია','კომპანიის სახელი','company','company name','organization','ორგანიზაცია'],name:['საკონტაქტო პირი','კონტაქტი','სახელი','სახელი გვარი','name','contact','contact name','contact person','full name'],
  phone:['ტელეფონი','ტელ','phone','tel','mobile'],email:['ელფოსტა','ელ-ფოსტა','email','e-mail','mail'],telegram:['telegram','ტელეგრამი'],whatsapp:['whatsapp','ვოთსაპი'],
  sector:['სფერო','საქმიანობის სფერო','sector','industry'],segment:['ტიპი','კლიენტის ტიპი','segment','client type','type'],priority:['პრიორიტეტი','priority'],
  website:['ვებგვერდი','საიტი','website','web','url'],country:['ქვეყანა','country'],city:['ქალაქი','city'],company_size:['ზომა','კომპანიის ზომა','size','company size'],
  source:['წყარო','ლიდის წყარო','source','lead source'],position:['თანამდებობა','position','title','job title'],id_code:['ს/კ','სკ','საიდენტიფიკაციო კოდი','id','id code','tax id','registration number'],
  current_exchange:['ბირჟა / კონკურენტი','ბირჟა','კონკურენტი','exchange','competitor'],needs:['საჭიროებები','needs'],objections:['წინააღმდეგობები','objections'],info:['კომენტარი','შენიშვნა','comment','comments','notes','note']};
const normH=h=>String(h||'').trim().toLowerCase().replace(/\s+/g,' ');
let imRows=[];
function openImport(){
  $('imFile').value=''; imRows=[]; $('imTbl').innerHTML=''; $('imSum').textContent=''; $('imMsg').textContent=''; $('imGo').disabled=true;
  $('imOwner').innerHTML=(isAdmin()?activeMembers():[team[me]]).map(m=>opt(m.user_id,m.name,m.user_id===me)).join(''); $('imOwner').disabled=!isAdmin();
  $('mImport').hidden=false;
}
$('importBtn').addEventListener('click',openImport);
$('imTpl').addEventListener('click',()=>exportWith('xlsx','LeadGen-იმპორტის-შაბლონი',[{title:'კლიენტები',head:['კომპანია','საკონტაქტო პირი','თანამდებობა','ტელეფონი','ელფოსტა','Telegram','WhatsApp','სფერო','ტიპი','პრიორიტეტი','ვებგვერდი','ქვეყანა','ქალაქი','ზომა','წყარო','ს/კ','ბირჟა / კონკურენტი','საჭიროებები','წინააღმდეგობები','კომენტარი'],rows:[['მაგალითი: შპს ალფა','გიორგი','CEO','+995555000000','info@example.ge','@alpha','+995555000000','კრიპტო / Web3','B2B','High','https://example.ge','საქართველო','თბილისი','11–50','რეკომენდაცია','','','','','ეს სტრიქონი წაშალე']]}],$('imTpl')));
$('imFile').addEventListener('change',async()=>{
  const f=$('imFile').files[0]; if(!f) return; $('imMsg').textContent=''; $('imSum').textContent='იკითხება…';
  try{
    const X=await loadXLSX(); const buf=await f.arrayBuffer(); const isCsv=/\.csv$/i.test(f.name)||f.type==='text/csv';
    const wb=isCsv?X.read(new TextDecoder('utf-8').decode(buf).replace(/^\ufeff/,''),{type:'string',raw:true}):X.read(buf,{type:'array',cellDates:true});
    const sh=wb.Sheets[wb.SheetNames[0]]; const raw=X.utils.sheet_to_json(sh,{defval:'',raw:false});
    if(!raw.length){ $('imSum').textContent=''; $('imMsg').textContent='ფაილში მონაცემები ვერ მოიძებნა.'; return; }
    if(raw.length>2000){ $('imSum').textContent=''; $('imMsg').textContent='ერთ ჯერზე მაქსიმუმ 2000 სტრიქონი.'; return; }
    const cols=Object.keys(raw[0]); const map={};
    for(const c of cols){ const n=normH(c); for(const [k,al] of Object.entries(IMAP)) if(!map[k]&&al.includes(n)) map[k]=c; }
    if(!map.company&&!map.name){ $('imSum').textContent=''; $('imMsg').textContent='ვერ ვიპოვე სვეტი „კომპანია“ ან „საკონტაქტო პირი“. ჩამოტვირთე შაბლონი და შეადარე სათაურები.'; return; }
    const codes=new Set(leads.map(l=>l.id_code).filter(Boolean)), seen=new Set();
    const norm=s=>String(s||'').toLowerCase().replace(/["'«»„“]/g,'').replace(/[.,]/g,' ').split(/\s+/).filter(w=>w&&!['შპს','სს','ი.მ','იმ','llc','ltd','inc','gmbh','co'].includes(w)).join(' ');
    const exC=new Set(leads.map(l=>norm(l.company)).filter(Boolean)), exE=new Set(leads.map(l=>(l.email||'').toLowerCase()).filter(Boolean)), exP=new Set(leads.map(l=>digits(l.phone).slice(-9)).filter(p=>p.length>=7));
    imRows=raw.map((r,i)=>{
      const g=k=>map[k]?String(r[map[k]]??'').trim():'';
      const o={}; for(const k of Object.keys(IMAP)) { const v=g(k); if(v) o[k]=v.slice(0,k==='info'||k==='needs'||k==='objections'?2000:120); }
      const seg=(o.segment||'').toUpperCase(); o.segment=seg==='VIP'?'VIP':'B2B';
      const p=(o.priority||'').toLowerCase(); o.priority=['high','hot','მაღალი','ცხელი'].includes(p)?'high':['low','cold','დაბალი','ცივი'].includes(p)?'low':'medium';
      if(o.website&&!/^https?:\/\//i.test(o.website)) o.website='https://'+o.website;
      let err='', warn='';
      if(o.id_code){ o.id_code=digits(o.id_code); if(!/^\d{9}(\d{2})?$/.test(o.id_code)) err='ს/კ უნდა იყოს 9 ან 11 ციფრი'; else if(codes.has(o.id_code)) err='ს/კ უკვე ბაზაშია'; else if(seen.has(o.id_code)) err='ს/კ ფაილში მეორდება'; else seen.add(o.id_code); }
      o.client_type=o.id_code&&!err?'business':'person'; if(o.client_type==='person') delete o.id_code;
      if(!o.company&&!o.name) err=err||'არც კომპანიაა, არც კონტაქტი';
      if(o.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) err=err||'ელფოსტის ფორმატი';
      if(!err&&((o.company&&exC.has(norm(o.company)))||(o.email&&exE.has(o.email.toLowerCase()))||(digits(o.phone).length>=7&&exP.has(digits(o.phone).slice(-9))))) warn='შესაძლო დუბლიკატი';
      return {n:i+2,o,err,warn};
    });
    renderImport();
  }catch(e){ $('imSum').textContent=''; $('imMsg').textContent='ფაილი ვერ წავიკითხე. შეამოწმე, რომ CSV ან Excel-ია.'; }
});
$('imSkipDup').addEventListener('change',renderImport);
function importable(){ return imRows.filter(r=>!r.err&&!(r.warn&&$('imSkipDup').checked)); }
function renderImport(){
  if(!imRows.length) return;
  const ok=importable().length, bad=imRows.filter(r=>r.err).length, dup=imRows.filter(r=>!r.err&&r.warn).length;
  $('imSum').innerHTML=`სულ ${imRows.length} სტრიქონი · <span class="ok">იმპორტდება ${ok}</span> · შესაძლო დუბლიკატი ${dup} · <span class="bad">შეცდომა ${bad}</span>`;
  $('imTbl').innerHTML='<thead><tr><th>#</th><th>სტატუსი</th><th>კომპანია</th><th>კონტაქტი</th><th>ტელეფონი</th><th>ელფოსტა</th><th>ტიპი</th><th>ს/კ</th><th>წყარო</th></tr></thead><tbody>'+
    imRows.slice(0,300).map(r=>`<tr><td>${r.n}</td><td class="${r.err?'bad':r.warn?'warn':'ok'}">${esc(r.err||r.warn||'✓')}</td><td>${esc(r.o.company||'')}</td><td>${esc(r.o.name||'')}</td><td>${esc(r.o.phone||'')}</td><td>${esc(r.o.email||'')}</td><td>${esc(r.o.segment)}</td><td>${esc(r.o.id_code||'')}</td><td>${esc(r.o.source||'')}</td></tr>`).join('')+'</tbody>';
  $('imGo').disabled=!ok; $('imGo').textContent='იმპორტი ('+ok+')';
}
$('imGo').addEventListener('click',async()=>{
  const rows=importable(); if(!rows.length) return; const owner=$('imOwner').value||me;
  $('imGo').disabled=true; $('imMsg').textContent='';
  const due=new Date(Date.now()+DAY); due.setHours(11,0,0,0);
  let done=0, failed=0;
  for(let i=0;i<rows.length;i+=100){
    const chunk=rows.slice(i,i+100).map(r=>({...r.o,owner}));
    $('imSum').textContent='ემატება… '+done+' / '+rows.length;
    let res=await sb.from('leads').insert(chunk).select('id,owner');
    let ids=[];
    if(res.error){ for(const one of chunk){ const r1=await sb.from('leads').insert(one).select('id,owner'); if(r1.error) failed++; else ids.push(r1.data[0]); } }
    else ids=res.data;
    if(ids.length){ const tr=await sb.from('tasks').insert(ids.map(x=>({lead_id:x.id,assignee:x.owner,type:'call',description:'პირველი კონტაქტი (იმპორტი)',due_at:due.toISOString(),priority:'medium'}))); if(tr.error) $('imMsg').textContent='კლიენტები დაემატა, მაგრამ ზოგს პირველი ნაბიჯი ვერ შეექმნა: '+tr.error.message; }
    done+=ids.length;
  }
  await Promise.all(['leads','tasks','stage_history'].map(loadTable)).catch(()=>{});
  renderAll(); $('imSum').innerHTML=`<span class="ok">დაემატა ${done}</span>${failed?` · <span class="bad">ვერ დაემატა ${failed}</span>`:''}`;
  toast('იმპორტი დასრულდა: '+done); imRows=[]; $('imTbl').innerHTML=''; $('imGo').textContent='იმპორტი';
});

// ===== ანგარიშები =====
let rPeriod='month';
function repRange(){
  const now=new Date(); let a,b;
  if(rPeriod==='today'){ a=startOfDay(now); b=new Date(a.getTime()+DAY); }
  else if(rPeriod==='week'){ a=startOfDay(now); a.setDate(a.getDate()-((a.getDay()+6)%7)); b=new Date(a); b.setDate(b.getDate()+7); }
  else if(rPeriod==='month'){ a=new Date(now.getFullYear(),now.getMonth(),1); b=new Date(now.getFullYear(),now.getMonth()+1,1); }
  else if(rPeriod==='quarter'){ const qm=Math.floor(now.getMonth()/3)*3; a=new Date(now.getFullYear(),qm,1); b=new Date(now.getFullYear(),qm+3,1); }
  else { a=$('rFrom').value?new Date($('rFrom').value+'T00:00'):new Date(2020,0,1); b=$('rTo').value?new Date(new Date($('rTo').value+'T00:00').getTime()+DAY):startOfDay(Date.now()+DAY); }
  return [a,b];
}
$('rPeriod').addEventListener('click',e=>{ const b=e.target.closest('button[data-p]'); if(!b) return; rPeriod=b.dataset.p; document.querySelectorAll('#rPeriod button').forEach(x=>x.classList.toggle('on',x===b)); $('rFrom').value=''; $('rTo').value=''; renderReports(); });
for(const id of ['rFrom','rTo']) $(id).addEventListener('change',()=>{ rPeriod='custom'; document.querySelectorAll('#rPeriod button').forEach(x=>x.classList.remove('on')); renderReports(); });
for(const id of ['repType','repWho']) $(id).addEventListener('input',renderReports);
const RNAMES={sales:'გაყიდვების ანგარიში',team:'თანამშრომლების შედეგები',acq:'ახალი კლიენტების მოზიდვა',conv:'კონვერსია',lost:'დაკარგული კლიენტები',fu:'Follow-up-ების ეფექტურობა'};
const STAGE_IDX=Object.fromEntries(STAGES.map((s,i)=>[s.k,i]));
function maxReached(l){ let m=l.stage==='lost'?-1:STAGE_IDX[l.stage]; for(const h of hist) if(h.lead_id===l.id&&h.to_stage!=='lost') m=Math.max(m,STAGE_IDX[h.to_stage]); return m; }
function buckets(r){
  const days=(r[1]-r[0])/DAY, out=[];
  if(days<=31){ for(let d=new Date(r[0]);d<r[1];d=new Date(d.getTime()+DAY)) out.push([new Date(d),new Date(d.getTime()+DAY),fDate(d)]); }
  else if(days<=130){ let d=new Date(r[0]); d.setDate(d.getDate()-((d.getDay()+6)%7)); for(;d<r[1];d=new Date(d.getTime()+7*DAY)) out.push([new Date(Math.max(d,r[0])),new Date(Math.min(d.getTime()+7*DAY,r[1])),'კვირა '+fDate(d)]); }
  else { for(let d=new Date(r[0].getFullYear(),r[0].getMonth(),1);d<r[1];d=new Date(d.getFullYear(),d.getMonth()+1,1)) out.push([new Date(Math.max(d,r[0])),new Date(Math.min(new Date(d.getFullYear(),d.getMonth()+1,1),r[1])),(d.getMonth()+1)+'/'+d.getFullYear()]); }
  return out.slice(0,400);
}
function buildReport(){
  const type=$('repType').value, who=$('repWho').value, r=repRange();
  const members=activeMembers().filter(m=>!who||m.user_id===who);
  const mine=l=>!who||l.owner===who;
  const L=leads.filter(mine), N=notes.filter(n=>!who||n.owner===who);
  const pc=(a,b)=>b?Math.round(a/b*100)+'%':'—';
  const won=wonIn(r,who), lost=lostIn(r,who);
  if(type==='sales'){
    const cont=new Set(hist.filter(h=>h.to_stage==='contacted'&&inR(h.changed_at,r)).map(h=>h.lead_id).filter(id=>{const l=leadById(id);return l&&mine(l);}));
    const nn=L.filter(l=>inR(l.created_at,r)).length, mt=N.filter(n=>n.type==='meeting'&&inR(n.created_at,r)).length, ac=N.filter(n=>inR(n.created_at,r)).length;
    const df=tasks.filter(t=>(!who||t.assignee===who)&&t.status==='done'&&inR(t.completed_at,r)).length;
    const cards=[['ახალი ლიდები',nn],['დაკავშირებული',cont.size],['ჩატარებული შეხვედრები',mt],['მოზიდული კლიენტები',won.size],['დაკარგული',lost.size],['მოგების წილი',pc(won.size,won.size+lost.size)],['აქტივობები',ac],['შესრულებული Follow-up',df]];
    const byEmp={title:'თანამშრომლების მიხედვით',head:['თანამშრომელი','ახალი ლიდები','დაკავშირებული','შეხვედრები','მოზიდული','დაკარგული','მოგების წილი','აქტივობები','Follow-up'],rows:members.map(m=>{ const w=wonIn(r,m.user_id).size, lo=lostIn(r,m.user_id).size;
      return [m.name,leads.filter(l=>(l.created_by||l.owner)===m.user_id&&inR(l.created_at,r)).length,[...cont].filter(id=>leadById(id).owner===m.user_id).length,notes.filter(n=>n.owner===m.user_id&&n.type==='meeting'&&inR(n.created_at,r)).length,w,lo,pc(w,w+lo),notes.filter(n=>n.owner===m.user_id&&inR(n.created_at,r)).length,tasks.filter(t=>t.assignee===m.user_id&&t.status==='done'&&inR(t.completed_at,r)).length]; })};
    const byTime={title:'დინამიკა',head:['პერიოდი','ახალი ლიდები','შეხვედრები','მოზიდული','დაკარგული','აქტივობები'],rows:buckets(r).map(([a,b,lbl])=>{ const rr=[a,b]; return [lbl,L.filter(l=>inR(l.created_at,rr)).length,N.filter(n=>n.type==='meeting'&&inR(n.created_at,rr)).length,wonIn(rr,who).size,lostIn(rr,who).size,N.filter(n=>inR(n.created_at,rr)).length]; })};
    return {cards,tables:[byEmp,byTime],note:'„მოზიდული“ = პერიოდში „პირველ ტრანზაქციაზე“ ან „აქტიურ კლიენტზე“ გადასული ლიდები. „დაკავშირებული“ = პერიოდში ეტაპზე „დაკავშირება განხორციელდა“ გადასული.'};
  }
  if(type==='team'){
    const head=['თანამშრომელი',...METRICS.map(m=>m.l)];
    const rows=members.map(m=>{ const s=memberStats(m.user_id,r); return [m.name,...METRICS.map(x=>x.k==='onTime'||x.k==='conv'?pct(s[x.k]):s[x.k])]; });
    return {cards:[],tables:[{title:'თანამშრომლების შედეგები',head,rows}],note:METRICS.map(x=>x.l+': '+x.h).join(' ')};
  }
  if(type==='acq'){
    const nl=L.filter(l=>inR(l.created_at,r));
    const grp=(f,title,lbl)=>{ const g={}; for(const l of nl){ const k=f(l)||'—'; (g[k]=g[k]||[]).push(l); } return {title,head:[lbl,'ლიდები','წილი','ახლა აქტიური კლიენტი','დაკარგული'],rows:Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([k,ls])=>[k,ls.length,pc(ls.length,nl.length),ls.filter(l=>WON.includes(l.stage)).length,ls.filter(l=>l.stage==='lost').length])}; };
    return {cards:[['ახალი ლიდები',nl.length],['ახლა აქტიური კლიენტია',nl.filter(l=>WON.includes(l.stage)).length],['ჯერ პროცესშია',nl.filter(l=>!WON.includes(l.stage)&&l.stage!=='lost').length],['დაკარგული',nl.filter(l=>l.stage==='lost').length]],
      tables:[grp(l=>(l.source||'').trim(),'წყაროს მიხედვით','წყარო'),grp(l=>l.segment,'ტიპის მიხედვით','ტიპი'),grp(l=>(l.sector||'').trim(),'სფეროს მიხედვით','სფერო'),grp(l=>nameOf(l.created_by||l.owner),'თანამშრომლის მიხედვით','თანამშრომელი'),
        {title:'ლიდების სია',head:['კლიენტი','ტიპი','სფერო','წყარო','პასუხისმგებელი','შეიქმნა','ახლანდელი ეტაპი'],rows:nl.sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(l=>[leadTitle(l),l.segment,l.sector||'',l.source||'',nameOf(l.owner),new Date(l.created_at),SM[l.stage].l])}]};
  }
  if(type==='conv'){
    const coh=L.filter(l=>inR(l.created_at,r)), mx=new Map(coh.map(l=>[l.id,maxReached(l)]));
    const steps=STAGES.filter(s=>s.k!=='lost');
    const rows=steps.map((s,i)=>{ const n=coh.filter(l=>mx.get(l.id)>=i).length, prev=i?coh.filter(l=>mx.get(l.id)>=i-1).length:coh.length; return [s.l,n,pc(n,coh.length),i?pc(n,prev):'—']; });
    const byEmp=members.map(m=>{ const c=coh.filter(l=>l.owner===m.user_id), w=c.filter(l=>mx.get(l.id)>=STAGE_IDX.first_tx).length, lo=c.filter(l=>l.stage==='lost').length; return [m.name,c.length,w,lo,pc(w,c.length),pc(w,w+lo)]; });
    return {cards:[['ლიდები პერიოდში',coh.length],['მიაღწია შეხვედრას',coh.filter(l=>mx.get(l.id)>=STAGE_IDX.meeting_done).length],['მიაღწია ტრანზაქციას',coh.filter(l=>mx.get(l.id)>=STAGE_IDX.first_tx).length],['კონვერსია',pc(coh.filter(l=>mx.get(l.id)>=STAGE_IDX.first_tx).length,coh.length)]],
      tables:[{title:'ძაბრი',head:['ეტაპი','მიაღწია','წილი ყველასგან','წილი წინა ეტაპიდან'],rows},{title:'თანამშრომლების მიხედვით',head:['თანამშრომელი','ლიდები','მიაღწია ტრანზაქციას','დაკარგული','კონვერსია','მოგების წილი'],rows:byEmp}],
      note:'პერიოდში შექმნილი ლიდები და რომელ ეტაპამდე მივიდნენ ოდესმე (ეტაპების ისტორიიდან). კონვერსია = ტრანზაქციამდე მისული ÷ ყველა ლიდი.'};
  }
  if(type==='lost'){
    const ev=hist.filter(h=>h.to_stage==='lost'&&inR(h.changed_at,r)).filter(h=>{const l=leadById(h.lead_id);return l&&mine(l);});
    const rows=ev.map(h=>{ const l=leadById(h.lead_id); return [leadTitle(l),nameOf(l.owner),l.stage==='lost'?(l.lost_reason||'—'):'(აღდგა) '+(l.lost_reason||''),(SM[h.from_stage]||{l:h.from_stage||'—'}).l,new Date(h.changed_at),Math.max(0,Math.round((new Date(h.changed_at)-new Date(l.created_at))/DAY)),h.comment||'']; });
    const grp=(i,title,lbl)=>{ const g={}; for(const x of rows) g[x[i]]=(g[x[i]]||0)+1; return {title,head:[lbl,'რაოდენობა','წილი'],rows:Object.entries(g).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[k,n,pc(n,rows.length)])}; };
    return {cards:[['დაკარგული',rows.length],['საშუალოდ დღე დაკარგვამდე',rows.length?Math.round(rows.reduce((s,x)=>s+x[5],0)/rows.length):'—']],
      tables:[grp(2,'მიზეზის მიხედვით','მიზეზი'),grp(3,'რომელი ეტაპიდან','ეტაპი'),grp(1,'თანამშრომლის მიხედვით','თანამშრომელი'),{title:'დაკარგული კლიენტები',head:['კლიენტი','პასუხისმგებელი','მიზეზი','ეტაპი დაკარგვამდე','თარიღი','დღე პროცესში','კომენტარი'],rows}]};
  }
  // fu
  const T=tasks.filter(t=>(!who||t.assignee===who)&&inR(t.due_at,r)), now=new Date();
  const st=ts=>{ const d=ts.filter(t=>t.status==='done'), on=d.filter(t=>new Date(t.completed_at)<=new Date(t.due_at)), late=d.filter(t=>new Date(t.completed_at)>new Date(t.due_at)), od=ts.filter(t=>(t.status==='open'||t.status==='waiting')&&new Date(t.due_at)<now);
    const avg=late.length?Math.round(late.reduce((s,t)=>s+(new Date(t.completed_at)-new Date(t.due_at))/36e5,0)/late.length):null;
    return [ts.length,d.length,on.length,late.length,od.length,ts.filter(t=>t.status==='cancelled').length,pc(on.length,d.length),avg===null?'—':avg+' სთ']; };
  const head=['სულ ვადით პერიოდში','შესრულდა','ვადაში','დაგვიანებით','ვადაგადაცილებული (ღია)','გაუქმდა','ვადაში შესრულების წილი','საშ. დაგვიანება'];
  const all=st(T);
  return {cards:[['დავალებები პერიოდში',all[0]],['შესრულდა',all[1]],['ვადაში',all[6]],['ვადაგადაცილებული ახლა',all[4]]],
    tables:[{title:'თანამშრომლების მიხედვით',head:['თანამშრომელი',...head],rows:members.map(m=>[m.name,...st(T.filter(t=>t.assignee===m.user_id))])},{title:'ტიპის მიხედვით',head:['ტიპი',...head],rows:Object.entries(TT).map(([k,l])=>[l,...st(T.filter(t=>t.type===k))]).filter(x=>x[1])}],
    note:'დავალებები, რომელთა ვადაც არჩეულ პერიოდშია. „ვადაში“ = დასრულდა ვადამდე ან ვადის მომენტში.'};
}
let lastReport=null;
function renderReports(){
  const sel=$('repWho'), cur=sel.value, all=canSeeAll();
  sel.innerHTML=(all?opt('','მთელი გუნდი',!cur):'')+(all?activeMembers():[team[me]]).map(m=>opt(m.user_id,m.name,m.user_id===cur||(!all&&m.user_id===me))).join('');
  sel.disabled=!all; if(!all) sel.value=me;
  const r=repRange(), rep=buildReport(); lastReport=rep;
  $('repSub').textContent=RNAMES[$('repType').value]+' · '+fDate(r[0])+' – '+fDate(new Date(r[1]-1))+' · '+($('repWho').value?nameOf($('repWho').value):'მთელი გუნდი');
  $('repNote').textContent=rep.note||''; $('repNote').hidden=!rep.note;
  $('repCards').innerHTML=rep.cards.map(([a,b])=>`<div class="kpi"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('');
  const cellv=v=>v instanceof Date?fDT(v):v;
  $('repTables').innerHTML=rep.tables.map(t=>`<div class="card flush"><h2 style="padding:14px 14px 0">${esc(t.title)}</h2><div class="scroll"><table class="tbl"><thead><tr>${t.head.map((h,i)=>`<th class="${i?'num':''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(row=>'<tr>'+row.map((v,i)=>`<td class="${i&&typeof v!=='string'?'num':''}">${esc(cellv(v))}</td>`).join('')+'</tr>').join('')||`<tr><td colspan="${t.head.length}" class="muted">მონაცემები არ არის</td></tr>`}</tbody></table></div></div>`).join('');
}
const repFile=()=>'LeadGen-'+RNAMES[$('repType').value].replace(/\s+/g,'-')+'-'+ymd(repRange()[0]);
const repTables=()=>[...(lastReport.cards.length?[{title:'შეჯამება',head:['მაჩვენებელი','მნიშვნელობა'],rows:lastReport.cards.map(([a,b])=>[a,b])}]:[]),...lastReport.tables];
$('repCsv').addEventListener('click',e=>{ renderReports(); exportWith('csv',repFile(),repTables(),e.currentTarget); });
$('repXls').addEventListener('click',e=>{ renderReports(); exportWith('xlsx',repFile(),repTables(),e.currentTarget); });

// ===== აქტივობების ექსპორტი =====
function activityTable(){
  const who=$('aWho').value, kind=$('aKind').value, days=Number($('aRange').value), qv=$('aQ').value.trim().toLowerCase(), from=days?startOfDay(Date.now()-(days-1)*DAY):null;
  const list=activityEvents().filter(e=>(!who||e.who===who)&&(!kind||e.kind===kind)&&(!from||new Date(e.at)>=from)&&(!qv||[e.txt,e.sub,e.title,e.lead&&leadById(e.lead)?leadTitle(leadById(e.lead)):''].some(v=>String(v||'').toLowerCase().includes(qv))));
  return {title:'აქტივობები',head:['თარიღი','თანამშრომელი','ტიპი','კლიენტი','მოვლენა','დეტალები'],rows:list.map(e=>{ const l=e.lead&&leadById(e.lead); return [new Date(e.at),nameOf(e.who),AKINDS[e.kind][0],l?leadTitle(l):(e.title||''),e.txt,e.sub||'']; })};
}
$('actCsv').addEventListener('click',e=>exportWith('csv','LeadGen-აქტივობები-'+ymd(new Date()),[activityTable()],e.currentTarget));
$('actXls').addEventListener('click',e=>exportWith('xlsx','LeadGen-აქტივობები-'+ymd(new Date()),[activityTable()],e.currentTarget));

// ===== გაშვება =====
sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
sb.auth.onAuthStateChange((ev,session)=>{
  if(ev==='PASSWORD_RECOVERY') needPassword=true;
  const uid=session?session.user.id:null;
  if(!uid){ me=null; stopApp(); show('loginView'); return; }
  if(uid===me && started) return;
  me=uid; meEmail=session.user.email||''; setTimeout(startApp,0);
});
