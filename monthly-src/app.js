import {initializeApp} from 'firebase/app';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,signOut,deleteUser,reauthenticateWithCredential,EmailAuthProvider,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,collection,query,where,onSnapshot,setDoc,updateDoc,deleteDoc,getDoc,getDocs,writeBatch,arrayUnion,arrayRemove,deleteField,serverTimestamp} from 'firebase/firestore';

const app=initializeApp({apiKey:'AIzaSyCVXR4LZXkgMySr-oHgfsmzpk3uDVk8E6o',authDomain:'expo-moa.firebaseapp.com',projectId:'expo-moa',appId:'1:409681044998:web:ff49fd7ac1262359b6c587'});
const auth=getAuth(app),db=getFirestore(app);auth.languageCode='ko';
if(location.hostname==='localhost'){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)}

/* ---------- 도구 ---------- */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const INK=['#1f4fa3','#c2303a','#7a5cc0','#a86a00'];
const DEF=[['happy','life','행복'],['health','life','건강'],['content','life','만족도'],['invest','life','투자'],['result','work','성과'],['learn','work','배움'],['people','work','동료 관계'],['balance','work','일과 삶의 균형']].map(([id,g,name])=>({id,g,name}));
const rid=n=>{const c='abcdefghijkmnpqrstuvwxyz23456789',a=crypto.getRandomValues(new Uint8Array(n));return [...a].map(x=>c[x%32]).join('')};
const ymOf=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const shift=(ym,n)=>{const [y,m]=ym.split('-').map(Number);return ymOf(new Date(y,m-1+n,1))};
const ymName=ym=>{const [y,m]=ym.split('-').map(Number);return `${y}년 ${m}월`};
const now=new Date();
/* 매달 10일까지는 지난달을, 그 뒤로는 이번 달을 점검한다 */
const target=now.getDate()<=10?shift(ymOf(now),-1):ymOf(now);
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};
let tt;const toast=m=>{let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';t.setAttribute('role','status');document.body.append(t)}t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,3200)};
const fail=m=>e=>{console.error(e);toast(m||'저장하지 못했습니다. 인터넷 연결을 확인해 주세요')};
const grow=t=>{t.style.height='auto';t.style.height=t.scrollHeight+2+'px'};
const ask=(title,body,ok,extra='')=>new Promise(res=>{const d=document.createElement('dialog');d.innerHTML=`<form method="dialog"><h2>${esc(title)}</h2><p>${esc(body)}</p>${extra}<div class="act"><button class="go" value="ok">${esc(ok)}</button><button class="txt" value="" formnovalidate>그만두기</button></div></form>`;document.body.append(d);d.onclose=()=>{const v=d.returnValue==='ok'?($('input',d)?.value||true):null;d.remove();res(v)};d.showModal()});

/* ---------- 상태 ---------- */
let me=null,uid=null,group=null,ym=target,view='month',other=null;
let year=Number(target.slice(0,4)),gyear=now.getMonth()===11?now.getFullYear()+1:now.getFullYear();
let reviews={},goals=[],ggoals=[],months={},replies=[],mates={};
let offs=[],goffs=[],moffs={};
const items=()=>me?.items?.length?me.items:DEF;
const inkOf=u=>INK[Math.max(0,group?group.uids.indexOf(u):0)]||INK[0];
const nameOf=u=>u===uid?me.name:(group?.names?.[u]||'함께 쓰는 사람');
const others=()=>group?group.uids.filter(u=>u!==uid):[];
const R=(m,u=uid)=>doc(db,'mUsers',u,'reviews',m);

/* ---------- 저장: 입력이 멈추면 저절로 ---------- */
let pend=null,timer=null,saving=Promise.resolve();
const status=s=>{const e=$('#st');if(e)e.textContent=s};
function change(fn){
  if(!pend||pend.ym!==ym){flush();pend={ym,data:structuredClone(reviews[ym]||blank(ym))}}
  fn(pend.data);reviews[ym]=pend.data;status('적는 중');clearTimeout(timer);timer=setTimeout(flush,700);
}
function flush(){
  clearTimeout(timer);if(!pend)return saving;
  const p=pend;pend=null;p.data.items=items();p.data.ym=p.ym;
  status('저장 중');
  saving=setDoc(R(p.ym),{...p.data,updated:serverTimestamp()}).then(()=>{if(!pend)status('저장됨')},e=>{status('저장 안 됨');fail()(e)});
  return saving;
}
const blank=m=>({ym:m,gid:null,items:items(),scores:{},notes:{},good:'',work:'',regret:'',next:['','',''],kept:{},touched:[]});
addEventListener('visibilitychange',()=>{if(document.hidden)flush()});addEventListener('pagehide',()=>flush());

/* ---------- 불러오기 ---------- */
function clearSubs(){offs.forEach(f=>f());goffs.forEach(f=>f());Object.values(moffs).flat().forEach(f=>f());offs=[];goffs=[];moffs={};mates={};group=null}
const list=s=>s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.at||0)-(b.at||0));
function start(){
  offs.push(onSnapshot(doc(db,'mUsers',uid),s=>{
    if(!s.exists())return;const g0=me?.gid;me=s.data();$('#who').textContent=me.name+' 님';
    if(me.gid!==g0){openGroup();render()}else render('soft');
  },fail('내 정보를 불러오지 못했습니다')));
  offs.push(onSnapshot(collection(db,'mUsers',uid,'reviews'),s=>{
    s.docChanges().forEach(c=>{if(c.type==='removed')delete reviews[c.doc.id];else if(pend?.ym!==c.doc.id&&!c.doc.metadata.hasPendingWrites)reviews[c.doc.id]=c.doc.data()});render('soft')},fail('기록을 불러오지 못했습니다')));
  offs.push(onSnapshot(collection(db,'mUsers',uid,'goals'),s=>{goals=list(s);render('soft')},fail('목표를 불러오지 못했습니다')));
}
function openGroup(){
  goffs.forEach(f=>f());Object.values(moffs).flat().forEach(f=>f());goffs=[];moffs={};mates={};group=null;ggoals=[];months={};replies=[];
  if(!me.gid)return;const gid=me.gid,G=(...p)=>collection(db,'mGroups',gid,...p);
  goffs.push(onSnapshot(doc(db,'mGroups',gid),s=>{
    if(!s.exists())return;group={id:gid,...s.data()};
    for(const u of others())if(!moffs[u]){mates[u]={reviews:{},goals:[]};
      const q=k=>query(collection(db,'mUsers',u,k),where('gid','==',gid));
      moffs[u]=[onSnapshot(q('reviews'),s=>{mates[u].reviews=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));render('soft')},()=>{}),
        onSnapshot(q('goals'),s=>{mates[u].goals=list(s);render('soft')},()=>{})]}
    for(const u in moffs)if(!group.uids.includes(u)){moffs[u].forEach(f=>f());delete moffs[u];delete mates[u]}
    if(!others().includes(other))other=others()[0]||null;
    render('soft');
  },()=>{}));
  goffs.push(onSnapshot(G('goals'),s=>{ggoals=list(s);render('soft')},()=>{}));
  goffs.push(onSnapshot(G('months'),s=>{months=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));render('soft')},()=>{}));
  goffs.push(onSnapshot(G('replies'),s=>{replies=list(s);render('soft')},()=>{}));
}

/* ---------- 그리기 ---------- */
const V=$('#view');
/* soft: 다른 곳에서 바뀐 내용. 지금 글을 쓰고 있는 칸은 건드리지 않는다 */
function render(mode){
  if(!me)return;
  $$('.menu a').forEach(a=>a.hash==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(mode==='soft'&&V.dataset.v===view){
    const f=document.activeElement,typing=f&&V.contains(f)&&/^(INPUT|TEXTAREA)$/.test(f.tagName)&&f.type!=='checkbox';
    if(view==='month'){
      if(!pend&&!(f&&f.closest('#mine')))mine();
      if(!(typing&&f.closest('#theirs')))theirs();
      if(!(typing&&f.closest('#joint')))joint();return}
    if(typing||view==='account')return;
    if(view==='goals'){const t=$('#bk')?.value;vGoals();if(t){$('#bk').value=t;grow($('#bk'))}return}
  }
  V.dataset.v=view;({month:vMonth,goals:vGoals,year:vYear,group:vGroup,account:vAccount}[view]||vMonth)();
}
function squares(n,label,edit){
  if(!edit)return `<span class="sq" role="img" aria-label="${esc(label)} 5칸 중 ${n||0}칸">${[1,2,3,4,5].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</span>`;
  return `<span class="sq" role="group" aria-label="${esc(label)}">${[1,2,3,4,5].map(i=>`<button type="button" data-score="${edit}" data-n="${i}" class="${i<=n?'on':''}" aria-pressed="${i===n}" aria-label="${esc(label)} ${i}칸"></button>`).join('')}</span>`;
}
function vMonth(){
  V.innerHTML=`<div class="mhead"><button type="button" data-mv="-1" aria-label="이전 달">←</button><h1>${ymName(ym)}</h1><button type="button" data-mv="1" aria-label="다음 달">→</button><span class="st" id="st" role="status"></span></div>
  <div class="spread paper" id="spread"><div class="page" id="mine"></div><div class="page" id="theirs"></div></div><div class="join paper" id="joint"></div>`;
  mine();theirs();joint();
}
function mine(){
  const el=$('#mine');if(!el)return;const r=reviews[ym]||blank(ym),prev=reviews[shift(ym,-1)],y=Number(ym.slice(0,4));
  const its=items(),sec=(g,t,qs)=>`<section class="sec"><h3>${t}</h3>${its.filter(i=>i.g===g).map(i=>`<div class="it"><span>${esc(i.name)}</span>${squares(r.scores?.[i.id],i.name,i.id)}<input type="text" data-note="${i.id}" maxlength="200" value="${esc(r.notes?.[i.id])}" placeholder="한 줄로 이유" aria-label="${esc(i.name)} 이유"></div>`).join('')}${qs}</section>`;
  const area=(k,l)=>`<label class="q" for="f-${k}">${l}</label><textarea id="f-${k}" data-f="${k}" rows="2" maxlength="3000">${esc(r[k])}</textarea>`;
  const pn=(prev?.next||[]).map((t,i)=>[t,i]).filter(x=>x[0].trim());
  const gs=[...goals.filter(g=>g.year===y),...ggoals.filter(g=>g.year===y)];
  const rp=replies.filter(x=>x.ym===ym&&x.to===uid&&x.text);
  el.style.setProperty('--pc',inkOf(uid));
  el.innerHTML=`<h2>${esc(me.name)}</h2>
  ${pn.length?`<section class="sec"><h3>지난달에 하기로 한 일</h3>${pn.map(([t,i])=>`<label class="ck"><input type="checkbox" data-kept="${i}" ${r.kept?.[i]?'checked':''}><span>${esc(t)}</span></label>`).join('')}</section>`:''}
  ${sec('life','개인',area('good','이번 달 나에게 있었던 좋은 일'))}
  ${sec('work','회사',area('work','회사에서 해낸 일과 성과'))}
  <section class="sec"><h3>돌아보기</h3>${area('regret','아쉬웠던 점')}<span class="q">다음 달에 할 일</span>${[0,1,2].map(i=>`<input type="text" style="width:100%" data-next="${i}" maxlength="200" value="${esc(r.next?.[i])}" aria-label="다음 달에 할 일 ${i+1}">`).join('')}</section>
  ${gs.length?`<section class="sec"><h3>${y}년 목표 가운데 이번 달에 한 것</h3>${gs.map(g=>`<label class="ck"><input type="checkbox" data-touch="${g.id}" ${r.touched?.some(t=>t.id===g.id)?'checked':''}><span>${esc(g.title)}</span></label>`).join('')}</section>`:''}
  ${rp.map(x=>`<div class="reply" style="--pc:${inkOf(x.from)}"><span class="q">${esc(nameOf(x.from))}의 한마디</span><p class="hand">${esc(x.text)}</p></div>`).join('')}
  <div class="act">${group?(r.gid===group.id?`<span>${others().length?others().map(u=>esc(nameOf(u))).join(', ')+'에게 보이는 중':'모임에 보이는 중'}</span><button type="button" class="txt" data-pub="0">나만 보기로 바꾸기</button>`:`<button type="button" class="go" data-pub="1">다 썼어요, 모임에 보여주기</button><span class="note">누르기 전에는 나만 봅니다.</span>`):`<span class="note">적는 대로 저장되고 나만 봅니다. <a href="#group">함께 볼 사람 초대하기</a></span>`}</div>`;
  $$('textarea',el).forEach(grow);
}
function readOf(r){
  const sec=(g,t,k,l)=>`<section class="sec"><h3>${t}</h3>${(r.items||[]).filter(i=>i.g===g).map(i=>`<div class="it"><span>${esc(i.name)}</span>${squares(r.scores?.[i.id],i.name)}${r.notes?.[i.id]?`<p class="hand memo">${esc(r.notes[i.id])}</p>`:''}</div>`).join('')}${r[k]?`<span class="q">${l}</span><p class="hand">${esc(r[k])}</p>`:''}</section>`;
  const nx=(r.next||[]).filter(t=>t.trim());
  return sec('life','개인','good','이번 달 있었던 좋은 일')+sec('work','회사','work','회사에서 해낸 일과 성과')
   +(r.regret||nx.length?`<section class="sec"><h3>돌아보기</h3>${r.regret?`<span class="q">아쉬웠던 점</span><p class="hand">${esc(r.regret)}</p>`:''}${nx.length?`<span class="q">다음 달에 할 일</span>${nx.map(t=>`<p class="hand">${esc(t)}</p>`).join('')}`:''}</section>`:'')
   +(r.touched?.length?`<section class="sec"><h3>이번 달에 한 목표</h3>${r.touched.map(t=>`<p class="hand">${esc(t.title)}</p>`).join('')}</section>`:'');
}
function theirs(){
  const el=$('#theirs');if(!el)return;const os=others();$('#spread').classList.toggle('two',!!os.length);el.hidden=!os.length;if(!os.length)return;
  if(!os.includes(other))other=os[0];
  const r=mates[other]?.reviews?.[ym],mineR=replies.find(x=>x.ym===ym&&x.to===other&&x.from===uid);
  el.style.setProperty('--pc',inkOf(other));
  el.innerHTML=(os.length>1?`<div class="who2">${os.map(u=>`<button type="button" data-other="${u}" style="--pc:${inkOf(u)}" aria-pressed="${u===other}">${esc(nameOf(u))}</button>`).join('')}</div>`:`<h2>${esc(nameOf(other))}</h2>`)
   +(r?readOf(r)+`<div class="reply"><label class="q" for="rp">${esc(nameOf(other))}에게 한마디</label><textarea id="rp" rows="2" maxlength="1000">${esc(mineR?.text)}</textarea><div class="act"><button type="button" class="go" data-reply>남기기</button></div></div>`
   :`<p class="note">${esc(nameOf(other))} 님이 아직 ${Number(ym.slice(5))}월 점검을 보여주지 않았습니다. 보여주기를 누르면 이 자리에 나타납니다.</p>`);
  $$('textarea',el).forEach(grow);
}
function joint(){
  const el=$('#joint');if(!el)return;el.hidden=!others().length;if(el.hidden)return;const m=months[ym];
  el.innerHTML=`<h2>함께 남기는 말</h2><label class="note" for="jt">이번 달 같이 한 일, 다음 달에 같이 할 일을 적어 두세요. 모임 사람 누구나 고칠 수 있습니다.</label><textarea id="jt" rows="3" maxlength="3000">${esc(m?.text)}</textarea><div class="act"><button type="button" class="go" data-joint>저장</button>${m?.by?`<span class="note">마지막으로 쓴 사람 ${esc(nameOf(m.by))}</span>`:''}</div>`;
  $$('textarea',el).forEach(grow);
}
const goalRow=(g,col,edit=true)=>`<div class="ck ${g.done?'done':''}"><input type="checkbox" ${g.done?'checked':''} ${edit?`data-gdone="${col}/${g.id}"`:'disabled'} aria-label="${esc(g.title)} 이룸"><span>${esc(g.title)}</span>${edit?`<button type="button" class="txt x" data-gdel="${col}/${g.id}" aria-label="${esc(g.title)} 지우기">지우기</button>`:''}</div>`;
function vGoals(){
  const y=gyear,mineG=goals.filter(g=>g.year===y),tog=ggoals.filter(g=>g.year===y),pre=store.get('dm-goals'),p=pre?JSON.parse(pre):null;
  const open=!!me.goalsOpen;
  V.innerHTML=`<div class="mhead"><button type="button" data-gy="-1" aria-label="이전 해">←</button><h1>${y}년 목표</h1><button type="button" data-gy="1" aria-label="다음 해">→</button></div>
  <div class="sheet paper"><div class="cols">
  ${group?`<section><h2>같이 해 보기</h2>${tog.map(g=>goalRow(g,'g')).join('')||'<p class="note">아직 함께 세운 목표가 없습니다.</p>'}</section>`:''}
  <section style="--pc:${inkOf(uid)}"><h2>${esc(me.name)}</h2>${mineG.map(g=>goalRow(g,'m')).join('')||'<p class="note">아직 적은 목표가 없습니다.</p>'}
  ${group?`<label class="ck note"><input type="checkbox" id="gopen" ${open?'checked':''}><span>내 목표를 모임에 보여주기</span></label>`:''}</section>
  ${others().map(u=>`<section style="--pc:${inkOf(u)}"><h2>${esc(nameOf(u))}</h2>${(mates[u]?.goals||[]).filter(g=>g.year===y).map(g=>goalRow(g,'',false)).join('')||'<p class="note">보여준 목표가 없습니다.</p>'}</section>`).join('')}
  </div><form class="bulk" id="bulk"><label class="q" for="bk">목표 더하기 (한 줄에 하나씩, 여러 줄을 한꺼번에 붙여 넣어도 됩니다)</label><textarea id="bk" rows="3" maxlength="6000">${esc(p?.text)}</textarea>
  ${group?`<div class="to"><label><input type="radio" name="to" value="m" ${p?.to==='g'?'':'checked'}> 내 목표로</label><label><input type="radio" name="to" value="g" ${p?.to==='g'?'checked':''}> 같이 해 보기로</label></div>`:'<div class="to"></div>'}
  <button class="go">${y}년 목표에 더하기</button></form></div>`;
  $$('textarea',V).forEach(grow);
}
function vYear(){
  const ms=[...Array(12)].map((_,i)=>`${year}-${String(i+1).padStart(2,'0')}`);
  const table=u=>{
    const rs=u===uid?reviews:(mates[u]?.reviews||{});let its=u===uid?[...items()]:[];
    ms.forEach(m=>(rs[m]?.items||[]).forEach(i=>{if(!its.some(x=>x.id===i.id)&&(u!==uid||rs[m].scores?.[i.id]))its.push(i)}));
    if(u!==uid&&!its.length)return `<div class="yr" style="--pc:${inkOf(u)}"><table><caption>${esc(nameOf(u))}</caption></table><p class="note">${year}년에 보여준 점검이 없습니다.</p></div>`;
    its.sort((a,b)=>(a.g==='work')-(b.g==='work'));
    return `<div class="yr" style="--pc:${inkOf(u)}"><table><caption>${esc(nameOf(u))}</caption><thead><tr><th scope="col"><span hidden>항목</span></th>${ms.map((_,i)=>`<th scope="col">${i+1}<span>월</span></th>`).join('')}</tr></thead><tbody>${its.map(it=>`<tr><th scope="row">${esc(it.name)}</th>${ms.map((m,i)=>{const n=rs[m]?.scores?.[it.id]||0;return `<td><button type="button" data-open="${m}" data-tip="${esc(`${i+1}월 ${it.name} ${n?n+'칸':'기록 없음'}${rs[m]?.notes?.[it.id]?'\n'+rs[m].notes[it.id]:''}`)}" aria-label="${i+1}월 ${esc(it.name)} ${n?n+'칸':'기록 없음'}"><span class="col">${[1,2,3,4,5].map(k=>`<i class="${k<=n?'on':''}"></i>`).join('')}</span><b>${n||'&nbsp;'}</b></button></td>`}).join('')}</tr>`).join('')}</tbody></table></div>`};
  const done=[...goals.filter(g=>g.done&&g.year===year),...ggoals.filter(g=>g.done&&g.year===year)];
  V.innerHTML=`<div class="mhead"><button type="button" data-yr="-1" aria-label="이전 해">←</button><h1>${year}년 한 해</h1><button type="button" data-yr="1" aria-label="다음 해">→</button></div>
  <div class="sheet paper"><p class="note" style="margin:0 0 20px">달마다 채운 칸입니다. 칸을 누르면 그 달 점검이 열립니다.</p>${[uid,...others()].map(table).join('')}
  ${done.length?`<h2>이룬 목표</h2>${done.map(g=>`<p class="hand">${esc(g.title)}</p>`).join('')}`:''}</div>`;
}
function vGroup(){
  const os=others(),L=group?.invite?link():'';
  V.innerHTML=`<div class="mhead"><h1>함께 보는 모임</h1></div><div class="sheet paper"><div class="set">
  ${!group?`<section><p>연인, 부부, 친구, 동료와 서로의 월간 점검을 나란히 볼 수 있습니다. 최대 네 명까지 한 모임에 들어옵니다. 보여주기를 누른 달만 보이고, 나머지는 계속 나만 봅니다.</p><button type="button" class="go" data-mk>모임 만들고 초대 링크 받기</button></section>`
  :`<section><h2>모임 사람</h2>${group.uids.map(u=>`<p class="hand" style="--pc:${inkOf(u)}">${esc(nameOf(u))}${u===uid?' (나)':''}</p>`).join('')}</section>
  ${group.uids.length<4?`<section><h2>초대하기</h2>${L?`<p>이 링크를 받은 사람이 가입하면 바로 모임에 들어옵니다. 한 사람이 쓰면 링크는 닫힙니다.</p><input class="link" type="text" readonly value="${esc(L)}" aria-label="초대 링크"><div class="act"><button type="button" class="go" data-share>초대 링크 보내기</button><button type="button" class="txt" data-inv="0">링크 닫기</button></div>`:`<p>${os.length?'한 사람 더 초대하려면 새 링크를 만드세요.':'초대 링크가 닫혀 있습니다.'}</p><button type="button" class="go" data-inv="1">새 초대 링크 만들기</button>`}</section>`:''}
  <section><h2>모임에서 나가기</h2><p>나가면 내 점검과 목표는 모두 나만 보기로 바뀝니다.</p><button type="button" class="txt warn" data-leave>모임에서 나가기</button></section>`}
  </div></div>`;
}
function vAccount(){
  const its=items(),L=g=>its.filter(i=>i.g===g).map(i=>`<div class="row"><input type="text" data-item="${i.id}" data-g="${g}" maxlength="20" value="${esc(i.name)}" aria-label="점검 항목"><button type="button" class="txt" data-rmitem>빼기</button></div>`).join('');
  V.innerHTML=`<div class="mhead"><h1>내 설정</h1></div><div class="sheet paper"><div class="set">
  <section><h2>이름</h2><div class="row"><input type="text" id="nm" maxlength="20" value="${esc(me.name)}" aria-label="이름"><button type="button" class="go" data-name>바꾸기</button></div></section>
  <section><h2>점검 항목</h2><p class="note">이름을 고치거나 더하고 뺄 수 있습니다. 지난 기록은 그대로 남습니다.</p><form id="itf"><p class="q">개인</p><div data-l="life">${L('life')}</div><button type="button" class="txt" data-additem="life">항목 더하기</button><p class="q">회사</p><div data-l="work">${L('work')}</div><button type="button" class="txt" data-additem="work">항목 더하기</button><div class="act"><button class="go">항목 저장</button></div></form></section>
  <section><h2>월말 알림</h2><p>매달 마지막 날 밤 9시에 울리는 일정을 휴대폰 캘린더에 넣습니다.</p><a class="go" style="display:inline-block;text-decoration:none" href="remind.ics" download>내 캘린더에 넣기</a></section>
  <section><h2>계정</h2><p class="note">${esc(auth.currentUser?.email)}</p><div class="act"><button type="button" class="txt" data-out>로그아웃</button><button type="button" class="txt warn" data-bye>기록 지우고 탈퇴</button></div></section></div></div>`;
}
const b64=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));
const link=()=>`${location.origin}${location.pathname}#join=${group.id}.${group.invite}.${b64(me.name)}`;

/* ---------- 누르기 ---------- */
V.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.mv){flush();ym=shift(ym,+d.mv);vMonth()}
  else if(d.score){const n=+d.n,cur=reviews[ym]?.scores?.[d.score];const v=cur===n?0:n;change(r=>{(r.scores??={})[d.score]=v});
    $$('button',b.parentNode).forEach((x,i)=>{x.classList.toggle('on',i<v);x.setAttribute('aria-pressed',i+1===v)})}
  else if(d.pub){change(r=>{r.gid=d.pub==='1'?group.id:null});await flush();mine();toast(d.pub==='1'?'모임에 보여주기 시작했습니다. 고치면 바로 반영됩니다':'이제 나만 봅니다')}
  else if(d.other){other=d.other;theirs()}
  else if(d.reply!=null){const t=$('#rp').value.trim(),id=`${ym}_${other}_${uid}`;b.disabled=true;setDoc(doc(db,'mGroups',group.id,'replies',id),{ym,to:other,from:uid,text:t,at:Date.now()}).then(()=>toast('남겼습니다'),fail()).finally(()=>b.disabled=false)}
  else if(d.joint!=null){b.disabled=true;setDoc(doc(db,'mGroups',group.id,'months',ym),{text:$('#jt').value.trim(),by:uid,at:Date.now()}).then(()=>toast('저장했습니다'),fail()).finally(()=>b.disabled=false)}
  else if(d.gy){gyear+=+d.gy;vGoals()}
  else if(d.gdel){if(await ask('목표 지우기','이 목표를 지웁니다. 지난 점검에 적힌 내용은 남습니다.','지우기'))deleteDoc(gref(d.gdel)).catch(fail())}
  else if(d.yr){year+=+d.yr;vYear()}
  else if(d.open){ym=d.open;location.hash='#month'}
  else if(d.mk!=null){b.disabled=true;const gid=rid(20);
    try{await setDoc(doc(db,'mGroups',gid),{uids:[uid],names:{[uid]:me.name},invite:rid(24),at:Date.now()});await updateDoc(doc(db,'mUsers',uid),{gid})}catch(x){fail('모임을 만들지 못했습니다')(x);b.disabled=false}}
  else if(d.share!=null){const url=link(),text=`${me.name} 님이 달매듭에서 월간 점검을 함께 하자고 초대했습니다.`;
    if(navigator.share)navigator.share({title:'달매듭 초대',text,url}).catch(()=>{});else navigator.clipboard.writeText(url).then(()=>toast('초대 링크를 복사했습니다'),()=>{$('.link').select();toast('링크를 길게 눌러 복사해 주세요')})}
  else if(d.inv)updateDoc(doc(db,'mGroups',group.id),{invite:d.inv==='1'?rid(24):''}).then(()=>vGroup(),fail());
  else if(d.leave!=null){if(await ask('모임에서 나가기','내 점검과 목표가 나만 보기로 바뀌고, 상대의 기록도 더 볼 수 없습니다.','나가기'))leave().then(()=>{toast('모임에서 나왔습니다');render()},fail('나가지 못했습니다'))}
  else if(d.name!=null){const n=$('#nm').value.trim();if(!n)return toast('이름을 적어 주세요');
    try{await updateDoc(doc(db,'mUsers',uid),{name:n});if(group)await updateDoc(doc(db,'mGroups',group.id),{['names.'+uid]:n});toast('이름을 바꿨습니다')}catch(x){fail()(x)}}
  else if(d.rmitem!=null)b.parentNode.remove();
  else if(d.additem){const w=$(`[data-l=${d.additem}]`),r=document.createElement('div');r.className='row';r.innerHTML=`<input type="text" data-item="${rid(8)}" data-g="${d.additem}" maxlength="20" aria-label="새 점검 항목"><button type="button" class="txt" data-rmitem>빼기</button>`;w.append(r);$('input',r).focus()}
  else if(d.out!=null){await flush();signOut(auth)}
  else if(d.bye!=null)bye();
});
const gref=p=>{const [c,id]=p.split('/');return c==='g'?doc(db,'mGroups',group.id,'goals',id):doc(db,'mUsers',uid,'goals',id)};
V.addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.tagName==='TEXTAREA')grow(t);
  if(d.note)change(r=>{(r.notes??={})[d.note]=t.value});
  else if(d.f)change(r=>{r[d.f]=t.value});
  else if(d.next)change(r=>{r.next??=['','',''];r.next[+d.next]=t.value})});
V.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(d.kept)change(r=>{(r.kept??={})[d.kept]=t.checked});
  else if(d.touch){const g=[...goals,...ggoals].find(x=>x.id===d.touch);change(r=>{r.touched=(r.touched||[]).filter(x=>x.id!==d.touch);if(t.checked&&g)r.touched.push({id:g.id,title:g.title})})}
  else if(d.gdone)updateDoc(gref(d.gdone),{done:t.checked}).then(()=>t.checked&&toast('이뤘습니다. 한 해 화면에 남겨 둡니다'),fail());
  else if(t.id==='gopen'){const on=t.checked,w=writeBatch(db);goals.forEach(g=>w.update(doc(db,'mUsers',uid,'goals',g.id),{gid:on?group.id:null}));w.update(doc(db,'mUsers',uid),{goalsOpen:on});w.commit().then(()=>toast(on?'모임에 보여줍니다':'나만 봅니다'),fail())}});
V.addEventListener('submit',e=>{e.preventDefault();
  if(e.target.id==='bulk'){
    const L=$('#bk').value.split('\n').map(s=>s.replace(/^[\s·•\-*]+/,'').trim()).filter(Boolean).slice(0,60);if(!L.length)return toast('목표를 한 줄 이상 적어 주세요');
    const to=e.target.to?.value||'m',w=writeBatch(db),t=Date.now();
    L.forEach((title,i)=>{const g={title:title.slice(0,200),year:gyear,done:false,at:t+i};if(to==='g')w.set(doc(collection(db,'mGroups',group.id,'goals')),g);else w.set(doc(collection(db,'mUsers',uid,'goals')),{...g,gid:me.goalsOpen&&group?group.id:null})});
    store.set('dm-goals',null);$('#bk').value='';document.activeElement?.blur();w.commit().then(()=>{toast(`${L.length}개를 더했습니다`);vGoals()},fail());
  }else if(e.target.id==='itf'){
    const its=$$('[data-item]',e.target).map(i=>({id:i.dataset.item,g:i.dataset.g,name:i.value.trim()})).filter(i=>i.name);if(!its.length)return toast('항목을 하나 이상 남겨 주세요');
    updateDoc(doc(db,'mUsers',uid),{items:its}).then(()=>toast('항목을 저장했습니다'),fail())}});
/* 한 해 표 설명 */
let tip;const showTip=e=>{const b=e.target.closest?.('[data-tip]');if(!b){if(tip)tip.hidden=true;return}tip??=document.body.appendChild(Object.assign(document.createElement('div'),{className:'tip'}));tip.textContent=b.dataset.tip;tip.style.whiteSpace='pre-line';tip.hidden=false;const r=b.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,r.left+r.width/2-tip.offsetWidth/2))+'px';tip.style.top=Math.max(8,r.top-tip.offsetHeight-6)+'px'};
document.addEventListener('pointerover',showTip);document.addEventListener('focusin',showTip);addEventListener('scroll',()=>{if(tip)tip.hidden=true},{passive:true});

async function leave(){
  await flush();const g=group,w=writeBatch(db);
  (await getDocs(collection(db,'mUsers',uid,'reviews'))).forEach(d=>d.data().gid&&w.update(d.ref,{gid:null}));
  (await getDocs(collection(db,'mUsers',uid,'goals'))).forEach(d=>d.data().gid&&w.update(d.ref,{gid:null}));
  await w.commit();
  if(g.uids.length===1){const x=writeBatch(db);for(const k of ['goals','months'])(await getDocs(collection(db,'mGroups',g.id,k))).forEach(d=>x.delete(d.ref));await x.commit()}
  for(const d of (await getDocs(query(collection(db,'mGroups',g.id,'replies'),where('from','==',uid)))).docs)await deleteDoc(d.ref);
  if(g.uids.length===1)await deleteDoc(doc(db,'mGroups',g.id));else await updateDoc(doc(db,'mGroups',g.id),{uids:arrayRemove(uid),['names.'+uid]:deleteField()});
  await updateDoc(doc(db,'mUsers',uid),{gid:null,goalsOpen:false});
}
async function bye(){
  const pw=await ask('기록 지우고 탈퇴','모든 점검과 목표, 계정을 지웁니다. 되돌릴 수 없습니다. 같은 이메일로 「전시회 모아보기」를 쓰고 있다면 그 계정과 관심 전시도 함께 지워집니다.','모두 지우기','<label class="field">비밀번호 확인<input type="password" required autocomplete="current-password"></label>');
  if(!pw)return;
  try{const u=auth.currentUser;await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,pw));if(group)await leave();
    for(const k of ['reviews','goals'])for(const d of (await getDocs(collection(db,'mUsers',uid,k))).docs)await deleteDoc(d.ref);
    clearSubs();await deleteDoc(doc(db,'mUsers',u.uid));await deleteDoc(doc(db,'users',u.uid));await deleteUser(u);toast('모두 지웠습니다. 그동안 고마웠습니다');
  }catch(x){toast(/credential|password/.test(x.code||'')?'비밀번호가 맞지 않습니다':'지우지 못했습니다. 잠시 뒤 다시 해 주세요');console.error(x)}
}

/* ---------- 들어오기 ---------- */
const ERR={'auth/invalid-credential':'이메일이나 비밀번호가 맞지 않습니다.','auth/wrong-password':'이메일이나 비밀번호가 맞지 않습니다.','auth/user-not-found':'이메일이나 비밀번호가 맞지 않습니다.','auth/invalid-email':'이메일 주소를 다시 확인해 주세요.','auth/email-already-in-use':'이미 가입된 이메일입니다. 로그인해 주세요. 비밀번호를 모르면 「비밀번호 찾기」를 누르세요.','auth/weak-password':'비밀번호는 6자 이상으로 정해 주세요.','auth/password-does-not-meet-requirements':'비밀번호를 더 길고 복잡하게 정해 주세요.','auth/too-many-requests':'시도가 너무 많았습니다. 잠시 뒤 다시 해 주세요.','auth/network-request-failed':'인터넷 연결을 확인해 주세요.'};
const F=$('#auth');let mode='up',newName='';
function setMode(m){mode=m;$$('.sw button').forEach(b=>b.setAttribute('aria-selected',b.dataset.m===m));$('#fName').hidden=$('#fAgree').hidden=m!=='up';$('#aName').required=$('#aAgree').required=m==='up';$('#aGo').textContent=m==='up'?'가입하고 시작하기':'로그인';$('#aForgot').hidden=m==='up';$('#aPw').autocomplete=m==='up'?'new-password':'current-password';$('#aErr').textContent=''}
$$('.sw button').forEach(b=>b.onclick=()=>setMode(b.dataset.m));
F.onsubmit=async e=>{e.preventDefault();const em=$('#aEmail').value.trim(),pw=$('#aPw').value,er=$('#aErr'),go=$('#aGo');er.textContent='';
  if(mode==='up'){newName=$('#aName').value.trim();if(!newName)return er.textContent='이름을 적어 주세요.';if(!$('#aAgree').checked)return er.textContent='개인정보 안내를 읽고 동의해 주세요.'}
  go.disabled=true;try{await (mode==='up'?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,em,pw)}catch(x){er.textContent=ERR[x.code]||'잠시 뒤 다시 해 주세요.';console.error(x)}go.disabled=false};
$('#aForgot').onclick=async()=>{const em=$('#aEmail').value.trim(),er=$('#aErr');if(!em)return er.textContent='이메일을 먼저 적어 주세요.';try{await sendPasswordResetEmail(auth,em);er.textContent='비밀번호를 새로 정하는 메일을 보냈습니다. 보낸 사람이 expo-moa로 표시되며, 스팸함에 있을 수 있습니다.'}catch(x){er.textContent=ERR[x.code]||'메일을 보내지 못했습니다.'}};

function readHash(){
  const h=location.hash;let m;
  if(m=h.match(/^#join=([a-z0-9]+)\.([a-z0-9]+)\.?([\w-]*)/)){store.set('dm-join',JSON.stringify({gid:m[1],code:m[2],from:m[3]?un64(m[3]):''}));history.replaceState(null,'',location.pathname);invited()}
  else if(m=h.match(/^#goals=([mg])\.(\d{4})\.([\w-]+)/)){store.set('dm-goals',JSON.stringify({to:m[1],year:+m[2],text:un64(m[3])}));gyear=+m[2];view='goals';history.replaceState(null,'','#goals')}
  else if(['month','goals','year','group','account'].includes(h.slice(1)))view=h.slice(1);
}
function invited(){const j=JSON.parse(store.get('dm-join')||'null'),e=$('#inv');e.hidden=!j;if(j)e.textContent=`${j.from||'아는 사람'} 님이 초대했습니다. 가입하면 바로 함께 볼 수 있습니다.`}
async function tryJoin(){
  const j=JSON.parse(store.get('dm-join')||'null');if(!j)return;store.set('dm-join',null);
  if(me.gid===j.gid)return;
  if(me.gid)return toast('이미 다른 모임에 있습니다. 먼저 그 모임에서 나온 뒤 초대 링크를 다시 눌러 주세요');
  if(!await ask('모임 초대',`${j.from||'아는 사람'} 님의 모임에 들어갑니다. 내가 보여주기를 누른 달만 상대에게 보입니다.`,'들어가기'))return;
  try{await updateDoc(doc(db,'mGroups',j.gid),{uids:arrayUnion(uid),['names.'+uid]:me.name,invite:'',usedInvite:j.code});await updateDoc(doc(db,'mUsers',uid),{gid:j.gid});toast('모임에 들어왔습니다')}
  catch(x){console.error(x);toast('이미 쓴 초대 링크이거나 닫힌 링크입니다. 새 링크를 받아 주세요')}
}
addEventListener('hashchange',()=>{flush();readHash();if(me){render();scrollTo(0,0);tryJoin()}});
onAuthStateChanged(auth,async u=>{
  clearSubs();me=null;reviews={};goals=[];ggoals=[];pend=null;
  document.documentElement.classList.toggle('in',!!u);store.set('dm-in',u?'1':null);
  if(!u){uid=null;V.innerHTML='';delete V.dataset.v;$('#who').textContent='';F.reset();return}
  uid=u.uid;V.innerHTML='<p class="load">기록을 펼치는 중입니다.</p>';
  try{const s=await getDoc(doc(db,'mUsers',uid));
    if(!s.exists())await setDoc(doc(db,'mUsers',uid),{name:newName||(u.displayName||u.email.split('@')[0]).slice(0,20),gid:null,items:DEF,goalsOpen:false,at:Date.now()});
    me=(await getDoc(doc(db,'mUsers',uid))).data();
  }catch(x){console.error(x);V.innerHTML='<p class="load">기록을 불러오지 못했습니다. 새로고침해 주세요.</p>';return}
  $('#who').textContent=me.name+' 님';if(me.gid)openGroup();start();render();tryJoin();
});
readHash();invited();setMode(store.get('dm-seen')?'in':'up');store.set('dm-seen','1');
