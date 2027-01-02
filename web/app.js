import {briefFor} from './briefs.js'
import {extract,officialURL,byLink,nameKey,namesOf} from './intake.js'
import {entryKey,personalEvents,savePersonal,removePersonal,setting,persist,folderKey,readFolders,saveFolder} from './local.js'
import {planEvents,bands,trackFacts} from './planner.js'
import {resourceKinds,resourcesFor} from './resources.js'
import {resultDefaults,awardLabel,awardMatches,awardRows,hasAwardFilter} from './awards.js'
import {progress,phase,remaining} from './progress.js'
import {conditions,conditionDefaults,variants,fits,skills,stages,prep,match,radar,radarTabs,practical,otherRanks,trust} from './advisor.js'
import {normalizeNotice} from './notice.js'
import {recognition,valueLabels,valueMatches,catalogueURL,category,eligible,feeText,charges,cards,forecast,ranked,groups,groupOf,directions,subjectTags,provinces,disciplines,zone,instant,current,windowsOf,status,catalog} from './model.js'
import {timeline,inRange,conflicts,scheduleTypes,recent,updates,unread} from './schedule.js'
const $=s=>document.querySelector(s)
const modal=$('#modal')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const ico=(id,n=17)=>id==='X'?`<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>`:`<svg width="${n}" height="${n}" aria-hidden="true"><use href="icons.svg#${id}"/></svg>`
const link=(href,l,cl='')=>!/^https?:\/\//.test(href)?'<small>官网待核实</small>':`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="${cl}">${esc(l)} ${ico('ArrowUpRight',16)}</a>`
const day=v=>v?v.slice(0,10).replaceAll('-','.'): '待确认'
const date=v=>v?day(v)+(v.length>10?' '+v.slice(11):''):'待确认'
const span=(a,b)=>a&&b?date(a)+' — '+date(b):a?'开始 '+date(a):b?'截止 '+date(b):''
const stamp=v=>v?date(zone(v)):'尚未检查'
const opts=(list,val)=>list.map(s=>`<option ${s===val?'selected':''}>${esc(s)}</option>`).join('')
const act=(key,title,ic='',cl='',id='')=>`<button class="${cl}" data-act="${key}" data-id="${id}" title="${esc(title)}" aria-label="${esc(title)}">${ic?ico(ic):''}${
cl.includes('only')?'':esc(title)}</button>`
const pages={home:'赛事广场',smart:'参赛规划',intel:'赛事情报',ranks:'排行榜',calendar:'赛事日历',stars:'我的报名',history:'同步记录'}
const defaultFilters=()=>({...conditionDefaults,...resultDefaults,value:'全部',kind:'全部',org:'全部',scope:'全部',size:'全部',q:'',group:'全部',tag:'全部',region:'重庆',status:'全部',label:'',sort:'综合排序'})
let db={events:[],folders:[]},page='home',f=defaultFilters(),layout=setting('layout','grid')==='list'?'list':'grid',expanded=false,month=zone(Date.now()).slice(0,7),calStars=false,dialogType='',detailID='',timer
let cols=Math.min(8,Math.max(2,parseInt(setting('cols',3))||3)),screenPage=0
let roots=[]

const eventBy=id=>db.events.find(x=>x.id===id)||roots.find(x=>x.id===id)
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),3000)}
function loadPersonal(){
 try{db.folders=readFolders()}catch(e){toast(e.message);db.folders=[]}
 const archived=[...new Set(db.folders.flatMap(f=>f.items))].filter(id=>!eventBy(id)).map(archivedEntry).filter(Boolean)
 roots.push(...archived)
 for(const x of [...db.events,...archived]){
  const folders=db.folders.filter(v=>v.items.includes(x.id)&&!['感兴趣','准备报名'].includes(v.plans?.[x.id]?.stage))
  x.favorite=folders.length>0
  x.signedAt=Math.min(...folders.map(v=>v.registered?.[x.id]||0))
 }
}
let latest,checking=false,deferred=false
function redraw(){
 const active=document.activeElement
 const input=['q','resourceSearch'].includes(active?.id)?active:null
 const caret=input?[input.selectionStart,input.selectionEnd]:null
 const y=window.scrollY,top=modal.scrollTop
 let own=[]
 try{own=personalEvents()}catch(err){toast(err.message)}
 roots=[...own,...structuredClone(latest.events)]
 db.events=roots.flatMap(cards)
 db.report=latest.report
 loadPersonal()
 header()
 render()
 comparisonBar()
 if(modal.open&&dialogType==='detail'){
  if(eventBy(detailID))detail(detailID)
  else{modal.close();toast('本期数据中已无此赛事，收藏记录仍保留')}
 }else if(modal.open&&dialogType==='compare'){
  if(compared.size>=2)compareOpen()
  else modal.close()
 }
 modal.scrollTop=top
 if(input){
  const renewed=document.getElementById(input.id)
  renewed?.focus({preventScroll:true})
  renewed?.setSelectionRange(...caret)
 }
 window.scrollTo(0,y)
 deferred=false
}
function changed(){
 if(modal.open&&!['detail','compare'].includes(dialogType)){deferred=true;return}
 if(document.activeElement?.matches('select,textarea,[type=range]')){deferred=true;return}
 redraw()
}
async function checkPublication(){
 if(checking)return
 checking=true
 try{
  const res=await fetch(new URL('./events.json',import.meta.url),{cache:'no-cache',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error()
  const next=await res.json()
  if(!Array.isArray(next.report?.sources)||!Array.isArray(next.events)||!next.events.length||
   next.events.some(x=>!x.name||!Array.isArray(x.tags)||!Array.isArray(x.tracks)||!Array.isArray(x.profile)))throw Error()
  if(latest&&(next.report.at||0)<=(latest.report.at||0))return
  const first=!latest
  latest=next
  changed()
  if(!first)toast(deferred?'数据有更新，关闭当前表单后显示':'已载入最新发布的赛事数据')
 }catch{
  if(!latest)$('#results').textContent='赛事数据加载失败，将自动重试。'
 }finally{checking=false}
}
async function reload(){
 if(!latest)return checkPublication()
 redraw()
}
window.addEventListener('storage',e=>{
 if(latest&&(!e.key||[entryKey,folderKey,'competition-explorer:v1:follows'].includes(e.key)))changed()
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkPublication()})
window.addEventListener('online',checkPublication)
window.addEventListener('pageshow',e=>{if(e.persisted)checkPublication()})
document.addEventListener('focusout',()=>{if(deferred)setTimeout(()=>{if(deferred&&!modal.open)changed()},0)})
setInterval(()=>{if(!document.hidden)checkPublication()},60000)
function archivedEntry(id){
 const stored=db.report?.quality?.archived.find(x=>x.id===id)
 const options=[[/^nc-(\d{1,9})$/,'牛客','https://ac.nowcoder.com/acm/contest/'],[/^cf-(\d{1,8})$/,'Codeforces','https://codeforces.com/contest/'],[/^atcoder-((?:abc|arc|agc|ahc)\d{3,5})$/,'AtCoder','https://atcoder.jp/contests/']]
 const ref=options.find(([re])=>re.test(id))
 if(!stored&&!ref)return
 const key=ref&&id.match(ref[0])[1]
 const site=stored?.site||ref[2]+key
 return {id,site,source:site,archived:true,name:stored?.name||ref[1]+' · '+key,edition:'已归档 · 仅保留原报名记录',organizer:ref?.[1]||'原赛事入口',
  kind:'社会赛事',province:'全国',tags:[ref?'算法竞赛':'往届资料'],tracks:[],profile:['本场次已移出广场，原记录和备赛计划仍保存在本机。',null,null,'',''],irregular:true}
}
function qualityBox(r){
 const q=r.quality
 if(!q)return ''
 const affected=(ids=[])=>ids.map(id=>eventBy(id)).filter(Boolean).map(x=>act('detail',x.name,'','text',x.id)).join(' ')
 const issues=(r.checks||[]).filter(t=>t.state!=='响应正常')
 return `<div class="qualityBox"><h3>目录核对</h3>
 <p>普通周赛、练习与训练营不进入广场。系列赛按主赛事归档，月赛单独记录报名时间。待核对的场次不作为正式赛事展示。</p>
 <details><summary>主办方信息待补充</summary><div class="reviewLinks">${affected(q.organizers)||'暂无'}</div></details>
 ${q.dates?.length?'<details><summary>日期冲突，已保留原值</summary>'+affected(q.dates)+'</details>':''}
 ${r.checks?.length?'<details><summary>链接检查记录</summary><p>官网与公告分批检查。访问受限、超时或需脚本加载时保留原地址。</p>'+issues.map(t=>'<div>'+esc(t.state)+' · '+stamp(t.at)+'　'+affected(t.ids)+' '+link(t.dest||t.url,t.dest?'新地址':'原地址')+'</div>').join('')+(issues.length?'':'本批未发现异常')+'</details>':''}
 </div>`
}
const recognitionHelp='全国目录参照 2024 年竞赛目录，地方重点为本站整理。获奖公示和统计供核查，仅适用于相应届次与组别。学分、综测或保研认定请查本校规定。'
function valuePanel(x){
 const d=recognition(x),a=x.awards
 return `<details class="yearBox rating"><summary>赛事含金量 · ${esc(d.tags.join(' / '))}${d.scope?' · '+esc(d.scope):''}</summary>
 ${d.tags.includes('全国目录')?'<p>'+link(catalogueURL,'2024 全国高校竞赛目录')+' · 序号 '+x.number+' '+esc(d.scope)+'</p>':''}
 ${x.focus?'<p>地方重点 · '+esc(x.province)+'　'+link(x.source,'核对赛事原文')+'</p>':''}
 ${d.proof?'<p>'+link(d.proof.source,[d.proof.date,d.proof.region,d.proof.level,d.proof.label||'获奖公示'].filter(Boolean).join(' · '))+'</p>':''}
 ${d.tags.includes('有获奖统计')?'<p>'+esc(a.note)+' · '+a.winners+' / '+a.total+'（'+(100*a.winners/a.total).toFixed(2)+'%） '+link(a.source,'统计依据')+'</p>':''}
 <p>${recognitionHelp}</p></details>`
}
function valueList(el,pool){
 const rows=pool.map(x=>({x,...recognition(x)})).sort((a,b)=>valueLabels.indexOf(a.label)-valueLabels.indexOf(b.label)||(a.x.number||0)-(b.x.number||0)||a.x.name.localeCompare(b.x.name,'zh'))
 el.innerHTML=`<div class="rankPanel">${rankTabs()}<div class="ranktools"><h2>含金量依据 · ${rows.length} 项</h2>${link(catalogueURL,'查看全国目录')}</div>
 <p>按依据分组，目录序号不代表名次。${recognitionHelp}</p></div>
 <div class="rankList">${rows.map(({x,tags,scope,label})=>`<button class="rankline" data-act="detail" data-id="${esc(x.id)}"><b class="place">${ico('Medal',18)}</b>${emblem(x)}<div class="heading">${esc(x.name)}<small>${esc([scope,...tags.slice(1),x.organizer].filter(Boolean).join(' · '))}</small></div>${badgeStatus(current(x))}<strong>${label}</strong>${ico('ChevronRight')}</button>`).join('')||emptyState('当前条件没有匹配的赛事')}</div>`
}
const follows=()=>{
 const v=setting('follows',{})
 return v&&typeof v==='object'&&!Array.isArray(v)?v:{}
}
const followed=(x,map)=>Number.isSafeInteger(map[x.root||x.id])
function followButton(x){
 if(x.personal||x.archived)return ''
 return act('follow',followed(x,follows())?'取消关注':'关注赛事','Bell','btn secondary',x.id)
}
function markRead(x){
 const map=follows(),key=x.root||x.id
 if(!followed(x,map)||!unread(x,map[key]))return
 map[key]=Math.max(map[key],...updates(x).map(c=>c.at))
 try{persist('follows',map);header();if(page==='intel')results()}catch(e){toast(e.message)}
}
let recentDays=7
function changeFeed(items,watch){
 const map=follows()
 const seen=watch?items.filter(x=>followed(x,map)):items.filter(x=>eligible(x,f))
 const list=watch?seen.map(x=>({x,...updates(x)[0]})).sort((a,b)=>Number(unread(b.x,map[b.x.id]))-Number(unread(a.x,map[a.x.id]))||(b.at||0)-(a.at||0)):recent(seen,recentDays)
 return `<section class="suiteBox feedPanel">${watch?'<p>关注整个赛事，包括后续场次。未读变化在这里和顶部导航提示，打开详情后标为已读。仅存此浏览器，含全部地区。</p>':'<div class="choices">'+[1,3,7,30].map(n=>act('recentDays',n===1?'今天':'近 '+n+' 天','','chip '+(recentDays===n?'selected':''),String(n))).join('')+'</div><p>按后台首次发现变化的北京时间筛选，公告实际发布时间请看原文。</p>'}
 ${list.slice(0,intelLimit).map(({x,at,note})=>`<div class="feedRow"><button data-act="detail" data-id="${esc(x.id)}"><b>${at>map[x.id]?'● 未读 · ':''}${esc(x.name)}</b><small>${at?stamp(at)+' · '+esc(note):'暂无新变化'}</small></button>${followButton(x)}</div>`).join('')||'<p>'+ (watch?'在赛事详情里点「关注赛事」，有新公告或日期变动时在这里查看。':'这段时间还没有记录到变化。')+'</p>'}
 ${list.length>intelLimit?act('moreIntel','查看更多动态','','btn secondary'):''}</section>`
}
function historyDates(x){
 const rows=timeline(x,f.region).filter(t=>t.basis!=='历届推算')
 if(!rows.length)return ''
 const years=[...new Set(rows.map(t=>t.from.slice(0,4)))].reverse()
 const starts=[...new Set(rows.filter(t=>t.kind==='报名'&&!t.label.endsWith('截止')).map(t=>t.from.slice(0,7)))]
 const w=current(x)
 return `<h3>历届时间对照</h3><p>按起始年份整理，缺失时间不补填。${starts.length?'已记录报名月份 '+esc(starts.sort().reverse().join('、'))+'。':''}${w.estimate?esc(forecast(w))+'。':'下届时间以新公告为准。'}</p>
 ${years.map(y=>'<details class="yearBox timing" '+(y===years[0]?'open':'')+'><summary>'+y+' 年</summary>'+rows.filter(t=>t.from.startsWith(y)).map(t=>'<p>'+esc(t.label)+' · '+esc(timeText(t))+'　'+link(t.source,'原文')+'</p>').join('')+'</details>').join('')}`
}

function roundPanel(x){
 if(!x.rounds)return ''
 const w=current(x)
 return `<section class="roundPanel"><h3>系列赛 · 各场次</h3><p>月赛单独报名。晋级评审不计入公开报名，未公布的月份不会自动补齐。</p>
 ${x.rounds.map(t=>`<div class="roundRow ${t.site===w.source&&w.status==='报名中'?'liveRound':''}"><div><b>${esc(t.year+' 年 '+t.label)}</b>
 <small>${t.open?status(t)==='未开始'?'报名已结束':status(t):'晋级阶段'} · ${span(t.start,t.end)}</small></div>${link(t.site,'场次入口')}</div>`).join('')}</section>`
}
function changes(x){
 if(!x.changes?.length)return ''
 return '<h3>变更记录</h3><p>时间为后台发现变更的时间。</p>'+x.changes.map(t=>'<div class="track"><b>'+esc(t.kind)+'</b> · '+stamp(t.at)+'<p>'+esc(t.before)+' → '+esc(t.after)+'</p></div>').join('')
}
function linkNote(x){
 if(!x.linkChecks?.length)return ''
 return '<div class="linkAlert">'+x.linkChecks.map(t=>'<p>'+esc(t.url===x.site?'官网':t.url===x.source?'公告':'相关链接')+' · '+esc(t.state)+'　'+stamp(t.at)+' '+link(t.dest||t.url,t.dest?'核对新入口':'核对原链接')+'</p>').join('')+'</div>'
}

function reportPage(el){
 const r=db.report
 el.innerHTML=`<div class="sectionTop"><h1>同步记录</h1></div>
 <section class="suiteBox report"><h2>${r.live?'公开来源采集 · '+stamp(r.at):'离线预览 · 未联网采集'}</h2>
 <p>后台每天按北京时间 08:00、12:00、20:00 计划采集，任务可能延迟。打开的页面会自动检查已发布的数据。</p>
 ${qualityBox(r)}
 ${r.sources.map(s=>`<div class="track"><b>${link(s.url,s.name)}</b>　${esc(s.kind)} · ${s.firstFailure?'首次'+esc(s.firstFailure)+'，第二次请求':''}${s.ok?'成功':r.live?'失败 · '+esc(s.reason||'未读到有效内容'):'未请求'}${s.retainedAt?' · 沿用 '+stamp(s.retainedAt)+' 的公开记录':''}${s.conflicts?' · 部分日期冲突，保留原值':''}${s.change?' · '+esc(s.change):''}${s.held?' · 有场次待核对':''}${s.excluded?' · 已筛除常规训练场次':''}${s.leads?.length?'<details><summary>待核对的高校通知</summary><p>仅作发现线索，可能是已有赛事的其他名称。校内报名日期不适用于全国。</p><div class="news">'+s.leads.map(n=>link(n.url,n.title)).join('')+'</div></details>':''}</div>`).join('')}
 <p>独立赛事官网仅提取明确的报名日期，公告列表不改写报名日期。比赛时段与报名时间分开显示。来源全部失败时不发布，页面仍显示上次发布时的状态。完整运行记录由维护者在 Actions 查看。</p>
 <h3>我的报名与收录</h3><p>自录赛事、收藏与进度仅保存在此浏览器，不代办报名或提交给站点。清除站点数据会丢失记录。共用浏览器或同源页面可能读取，请勿填写敏感信息。</p></section>`
}
function header(){
 const map=follows(),hasNews=roots.some(x=>unread(x,map[x.id]))
 $('#nav').innerHTML=Object.entries(pages).map(([k,v])=>`<button data-nav="${k}" class="${page===k?'active':''}">${v}${k==='intel'&&hasNews?' · 未读':''}</button>`).join('')
 $('#actions').innerHTML=act('add','收录赛事','Plus','btn primary')
}
function render(){
 const home=page==='home'
 $('#intro').innerHTML=home?`<div class="hero ${page==='stars'?'saved':''}">
 <div class="heroHeading"><h1>${page==='home'?'发现竞赛':'我的报名'}</h1>${locationBtn()}</div>
 <div id="stats"></div><form id="search">${ico('Search',21)}
 <input id="q" autocomplete="off" aria-label="搜索赛事" placeholder="搜索赛事名称、主办方或赛道" value="${esc(f.q)}">
 ${act('clear','清空搜索','X','only clear')}<button class="primary">站内搜索</button></form></div>`:''
 if(home)stats()
 filterPanel();results()
}
const base=()=>page==='stars'?db.events.filter(x=>x.favorite):db.events
function stats(){
 const events=filtered()
 $('#stats').innerHTML=`<span>${page==='home'?'共':'已报名'} <b>${events.length}</b> 项赛事</span><i></i><span><b>${events.filter(x=>current(x).status==='报名中').length}</b> 项报名中</span><i></i><span>${f.region==='全部地区'?'全部地区':esc(f.region)} · ${f.region==='全部地区'?'含全国赛事':'含全国及跨省开放赛事'}</span>`
}
const chip=(type,value,label=value)=>`<button data-filter="${type}" data-val="${esc(value)}" aria-pressed="${f[type]===value}" class="chip ${f[type]===value?'selected':''}">${optionTitle(type,value,label)}</button>`
const chips=(key,values)=>values.map(v=>chip(key,v)).join('')
function optionTitle(key,v,label=v){
 if(key!=='status'||v==='全部')return esc(label)
 const modes={'报名中':['live','Send'],'即将截止':['near','Timer'],'即将报名':['soon','Bell'],'进行中':['race','Flag'],'报名已截止':['closed','CalendarCheck2'],'未开始':['waiting','Clock3'],'有时间预估':['waiting','History'],'已公布截止':['deadline','CalendarClock'],'时间未公布':['unknown','Radar']}
 const [tone,icon]=modes[v]||modes['时间未公布']
 return `<span class="optionIcon tone-${tone}">${ico(icon,14)}</span>${esc(v==='已公布截止'?'截止日已定':label)}`
}

function directionOptions(state){
 const local=base().filter(x=>eligible(x,state))
 return ['全部',...directions(state.group,local,state.tag)]
}
const quickStatus=['全部','报名中','即将截止','即将报名','进行中']
const quickValue=['全部','全国目录','地方重点','有获奖记录']
function filterPanel(){
 const panel=$('#filters')
 if(!['home','ranks'].includes(page)){panel.innerHTML='';return}
 const inline=page==='home'&&!!groups[f.group]
 const sub=inline?`<div class="row subjectRow"><strong>细分方向</strong><div role="group" aria-label="${esc(f.group)}细分方向">${chips('tag',directionOptions(f))}</div></div>`:''
 const secondary=[...Object.keys(conditions),'scope','size',...(inline?[]:['tag']),'label',...(page==='ranks'?['group','status']:quickStatus.includes(f.status)?[]:['status']),...(['全部','共青团','教育部门','思政类','地方政府'].includes(f.org)?[]:['org'])].filter(k=>f[k]!==defaultFilters()[k])
 if(hasAwardFilter(f))secondary.push('award')
 const active=f.kind!=='全部'?f.kind:f.org
 const row=(name,content,end='')=>`<div class="row"><strong>${name}</strong><div>${content}</div>${end}</div>`
 const types=['全部','学科竞赛','共青团','教育部门','思政类','地方政府','社会赛事'].map(v=>`<button class="chip ${active===v?'selected':''}" data-act="channel" data-id="${v}">${v==='教育部门'?'教育局 / 教委':v}</button>`).join('')
 const extra=act('drawer','更多筛选','SlidersHorizontal','btn secondary reset'+(secondary.length?' applied':''))
 const reset=act('reset','重置','RotateCcw','reset')
 panel.innerHTML=`<div class="filterBox ${page==='ranks'?'ranking':''}">
 <div class="row sourceRow">${page==='ranks'?locationBtn():'<strong>赛事类型</strong>'}<div>${types}</div>${extra}</div>
 ${page==='ranks'?'':row('学科分类',chips('group',['全部',...Object.keys(groups)]))+sub+row('报名状态',chips('status',quickStatus))}
 ${row('含金量 '+act('help','查看含金量依据','CircleHelp','only'),chips('value',quickValue),reset)}
 ${secondary.length?row('更多条件',secondary.map(k=>act('unfilter',k==='award'?'出奖 · '+awardLabel(f):conditions[k]?conditions[k][0]+' · '+f[k]:f[k],'X','chip selected',k)).join('')):''}</div>`
 for(const item of panel.querySelectorAll('.row>div')){
  const selected=item.querySelector('.selected')
  if(selected&&item.scrollWidth>item.clientWidth)item.scrollLeft=selected.getBoundingClientRect().left-item.getBoundingClientRect().left-(item.clientWidth-selected.offsetWidth)/2
 }
}
const urgent=w=>phase(w)[0]==='near'
let pinSort=setting('pinSort','节点紧迫优先')
function nextDeadline(x){
 const w=current(x)
 const dates=[w.end,...(w.stages||[]).map(t=>t.end),...db.folders.map(v=>v.plans?.[x.id]?.deadline)]
 return Math.min(...dates.map(v=>instant(v,true)).filter(v=>v>=Date.now()))
}
function pinOrder(a,b){
 if(a.favorite!==b.favorite)return a.favorite?-1:1
 if(!a.favorite)return 0
 if(pinSort!=='先报名优先'){
  const time=nextDeadline(a)-nextDeadline(b)
  if(time)return time
 }
 return a.signedAt-b.signedAt
}
function filtered(state=f,countOnly=false){
 const f=state
 const order=['报名中','即将报名','已公布截止','进行中','往年预计','未开始','待确认']
 const norm=v=>normalizeNotice(v).toLowerCase().replace(/[\s“”·、]/g,'')
 const matches=base().filter(x=>{
  const w=current(x)
  const keywords=norm([x.name,...(x.aliases||[]),x.number?'国家白名单 全国榜单 高教社榜单':'',x.name.includes('全国高校商业精英挑战赛')?'商挑 CUBEC':'',x.organizer,x.edition,x.province,x.accessNote,x.kind||'学科竞赛',x.academic?'学科竞赛':'',...orgsOf(x),x.profile[0],x.guide,...x.tags,...disciplines(x),...x.tracks.flatMap(t=>[t.name,t.tip])].join(' '))
  return category(x,f)&&eligible(x,f)&&valueMatches(x,f)&&(!hasAwardFilter(f)||awardMatches(x,f).length>0)&&(f.scope==='全部'||(f.scope==='仅本地'?x.province===f.region:f.scope==='跨省开放'?!!x.accessSource&&x.province!=='全国'&&x.province!==f.region:scopeOf(x)===f.scope))&&fits(x,f)&&(!f.q||f.q.trim().split(/\s+/).every(q=>keywords.includes(norm(q))))&&
  (f.group==='全部'||disciplines(x).includes(f.group))&&(f.tag==='全部'||x.tags.includes(f.tag))&&

  (!f.label||(f.label==='本地收录'?x.personal:f.label==='公开采集'?x.live:f.label==='含官网动态'&&x.news?.length))&&
  (f.status==='全部'||f.status===w.status||f.status==='时间未公布'&&w.status==='待确认'||f.status==='进行中'&&w.playing||f.status==='报名已截止'&&w.closed||f.status==='有时间预估'&&!!w.estimate||f.status==='即将截止'&&urgent(w))
 })
 if(countOnly)return matches
 return matches.sort((a,b)=>{
  const priority=pinOrder(a,b);if(priority)return priority
  const x=current(a),y=current(b)
  if(f.sort==='目录序号')return (a.number||Infinity)-(b.number||Infinity)
  if(f.sort==='预计月份')return (x.target||'9999').localeCompare(y.target||'9999')
  if(f.sort==='本次采集优先')return Number(!!b.live)-Number(!!a.live)
  if(f.sort==='截止时间')return (x.status==='未开始')-(y.status==='未开始')||((instant(x.end,true)||Infinity)-(instant(y.end,true)||Infinity))

  const local=t=>t.province===f.region
  if(f.q.trim()){
   const q=norm(f.q),exact=t=>[t.name,...(t.aliases||[])].some(n=>norm(n)===q)
   const rank=Number(exact(b))-Number(exact(a))
   if(rank)return rank
  }
  const tier=t=>t.personal?'0':t.number?'1':t.focus?'2':'3'
  return tier(a).localeCompare(tier(b))||order.indexOf(x.status)-order.indexOf(y.status)||Number(local(b))-Number(local(a))||
   (x.status==='未开始'?(instant(y.end,true)||0)-(instant(x.end,true)||0):(instant(x.end,true)||Infinity)-(instant(y.end,true)||Infinity))
 })
}
const paletteOptions=[['Cog','blue'],['BriefcaseBusiness','amber'],['Braces','violet'],['Sigma','indigo'],['Palette','pink'],['Rocket','orange'],['BookOpen','jade'],['Trophy','slate']]
function palette(x){
 const group=subjectTags(x,page==='home'?f.group:'全部',page==='home'?f.tag:'全部')[0]
 return paletteOptions[Object.keys(groups).indexOf(group)]||paletteOptions.at(-1)
}
function emblem(x){
 const [icon,color]=palette(x)
 return `<div class="emblem ${color}">${ico(icon,26)}</div>`
}
function badges(x){
 return `<div class="badges">${signalChip(x)}${x.accessNote?`<span class="whiteList">${esc(x.accessNote)}</span>`:x.accessSource&&x.nationalAccess?'<span class="whiteList">全国可报</span>':x.accessSource&&x.allowedRegions?.length?'<span class="whiteList">跨省开放</span>':''}${x.root||x.ican||x.design?'<span class="round">独立赛项</span>':''}${civic(x)?'<span class="civic">思政类</span>':''}<span class="${x.kind==='学科竞赛'?'academic':x.kind==='地方政府'?'government':x.kind==='团学赛事'?'youth':'social'}">${x.kind||'学科竞赛'}</span>${x.academic&&x.kind!=='学科竞赛'?'<span class="academic">学科竞赛</span>':''}${orgsOf(x).filter(o=>['教育部门','共青团','博物馆','大厂','企业','文旅机构'].includes(o)).map(o=>`<span class="${o==='共青团'?'youth':'edu'}">${o==='教育部门'?'教育局 / 教委':esc(o)}</span>`).join('')}<span>${esc(x.province==='全国'?'全国性':(x.province))}</span>${x.number?'<span class="listed">全国榜单 · '+esc(x.listScope||'2024 目录')+'</span>':''}${x.focus?'<span class="focus">地方重点</span>':''}</div>`
}
const star=x=>act('star',x.favorite?'管理收藏':'收藏赛事','Star','only star '+(x.favorite?'marked':''),x.id)
function estimateNote(w){
 const h=w.estimate
 if(w.closed)return ''
 if(!h&&w.past)return '<p>'+esc(w.reason)+' · 往届报名 '+esc(w.past.month)+' '+link(w.past.source,'查看往届依据')+'</p>'
 if(!h)return ''
 const ref=h.month.slice(0,4)+' 年 '+Number(h.month.slice(5))+' 月'
 const why='连续 '+h.years+' 年同期报名，最近一次为 '+ref+'。预计时间仅供参考。'
 return '<p>'+esc(why)+' '+(h.source?link(h.source,'查看往届公告'):'')+'</p>'
}
function badgeStatus(w){
 const [tone,icon,label,hint]=phase(w)
 return `<span class="status tone-${tone}" title="${esc(hint)}">${ico(icon,14)}${label}</span>`
}
function outlook(w){
 if(w.playing||w.status==='已公布截止')return ''
 const [tone,icon]=phase(w)
 let heading,caption,metric
 if(w.status==='即将报名'){
  heading='距开放报名';caption='开始于 '+date(w.start);metric=remaining(instant(w.start)-Date.now())
 }else if(w.estimate){
  heading='预计 '+w.target.slice(0,4)+' 年 '+Number(w.target.slice(5))+' 月'+(w.estimate.part||'')
  caption='参考连续 '+w.estimate.years+' 年同期报名记录';metric='往年推算'
 }else{
  heading=w.start&&w.status==='待确认'?'截止时间待公布':w.status==='未开始'?'等待下届公告':'等待报名公告'
  caption=w.past?w.reason+' · 上次 '+w.past.month:w.end?'上届截止于 '+date(w.end):w.start?'开始于 '+date(w.start):'请核对当届公告';metric=''
 }
 return `<section class="outlook tone-${tone}" title="${esc(heading+' · '+caption)}"><i>${ico(w.estimate?'History':icon,18)}</i><div><b>${esc(heading)}</b><small>${esc(caption)}</small></div>${metric?'<strong>'+esc(metric)+'</strong>':''}</section>`
}
function cardDate(x,w){
 if(x.province==='国际线上')return '开赛 '+date(x.stages[0].start)
 if(w.closed)return '截止于 '+day(w.end)
 if(w.status==='未开始')return w.end?'往届截止 '+day(w.end):'下届时间未公布'
 if(w.status==='即将报名')return w.end?'报名截止 '+day(w.end):'报名开始 '+day(w.start)
 return w.end?(x.dateType?'征集截止 ':w.name?'分赛道截止 ':'报名截止 ')+day(w.end):w.start?'报名开始 '+day(w.start):'报名时间未公布'
}
function awardText(t){
 const when=t.basis==='官方公布'?day(t.date)+(t.before?' 前':''):t.when.replace('-',' 年 ')+' 月'
 return [t.level+(t.region?' · '+t.region:''),t.group,t.basis,when].filter(Boolean).join(' · ')
}
function resultInfo(x,full=false){
 if(!full&&(page!=='home'||!hasAwardFilter(f)))return ''
 const rows=full?awardRows(x,f.region):awardMatches(x,f)
 if(!rows.length)return ''
 if(!full)return `<div class="awardHit" title="${esc(rows.map(awardText).join(' / '))}">${ico('Medal',16)}<span>${esc(awardText(rows[0]))}${rows.length>1?' 等':''}</span></div>`
 const matches=hasAwardFilter(f)?awardMatches(x,f).map(awardText):[]
 return `<section class="awardDetails"><h3>${ico('Medal',18)} 获奖结果时间</h3>${rows.map(t=>{
  const prior=t.basis==='往年预计'
  return `<div><b>${esc(awardText(t))}</b>${matches.includes(awardText(t))?'<span class="awardMatched">符合筛选</span>':''}
   <small>${prior?'参考本赛 '+day(t.date)+' 的':''}${esc(t.label)}${prior?'，月份仅作参考。':''} ${link(t.source,prior?'往年公告':'官方安排')}</small>
   ${t.tracks?.length?'<small>对应赛道　'+esc(t.tracks.join('、'))+'</small>':''}</div>`
 }).join('')}</section>`
}
function resultControls(d){
 const value=d.awardMonth
 const today=zone(Date.now()),first=+today.slice(0,4)
 const year=value?+value.slice(0,4):(d.awardYear||first+(+today.slice(5,7)>=11?1:0))
 const month=value?.slice(5)||''
 const choices=(key,items)=>items.map(([v,label])=>`<button class="chip ${d[key]===v?'selected':''}" data-option="${key}" data-val="${v}" aria-pressed="${d[key]===v}">${label}</button>`).join('')
 return `<section class="awardPick">
 <div class="awardHead"><b>${ico('Medal',19)} 获奖结果时间</b>${act('clearAwards','清除','','text')}</div>
 <div class="awardFields"><select id="awardYear" aria-label="出奖年份">${[first,first+1,first+2].map(y=>'<option value="'+y+'" '+(year===y?'selected':'')+'>'+y+' 年</option>').join('')}</select>
 <select id="awardMonth" aria-label="出奖月份"><option value="">不限月份</option>${Array.from({length:12},(_,i)=>{const m=String(i+1).padStart(2,'0');return '<option value="'+m+'" '+(m===month?'selected':'')+'>'+(i+1)+(d.awardInclusive?' 月底前':' 月前')+'</option>'}).join('')}</select>
 <label><input type="checkbox" id="awardInclusive" ${d.awardInclusive?'checked':''} ${month?'':'disabled'}>含当月</label></div>
 <h4>最低奖项级别</h4>
 <div class="choices">${choices('awardLevel',[['不限','不限'],['市级','市级及以上'],['省级','省级及以上'],['国家级','国家级']])}</div>
 <h4>时间依据</h4>
 <div class="choices">${choices('awardBasis',[['全部','全部'],['官方公布','官方公布'],['往年预计','往年预计']])}</div>
 <p>${month?(d.awardInclusive?'含 '+year+' 年 '+Number(month)+' 月整月':year+' 年 '+Number(month)+' 月 1 日之前')+'。':''}直辖市市级奖按省级算，国奖可满足省级条件。仅参考本赛事的公告或获奖公示。可叠加报名状态筛选。</p></section>`
}
function card(x){
 const w=current(x)
 return `<article data-id="${x.id}" data-theme="${palette(x)[1]}">
 <div class="cardHead">${emblem(x)}<div class="heading"><button class="title" data-act="detail" data-id="${x.id}">${esc(x.id==='netfestival'?x.edition.split(' · ')[0]+x.name:x.name)}</button><small>${esc(x.edition||x.tags[0])}</small></div>${star(x)}</div>
 ${badges(x)}<div class="subjectTags">${subjectTags(x,f.group,f.tag).map(t=>`<button data-tag="${esc(t)}" class="${f.tag===t?'matched':''}">${esc(t)}</button>`).join('')}</div>
 <div class="miniStatus">${badgeStatus(w)}</div><div class="meta" title="${esc(x.organizer)}">${ico('Building2',16)}<span>${esc(x.organizer)}</span></div>
 <div class="meta">${ico('CalendarClock',16)}<span>${esc(cardDate(x,w))}</span>${badgeStatus(w)}</div>
 <div class="meta charge"><span>${esc(x.fee?feeText(x.fee):charges(x).length?'分赛道收费 · 见详情':'报名费待确认')}</span>${compareButton(x)}</div>
 ${resultInfo(x)}
 ${progress(x,f.region,esc,link)||outlook(w)}
 ${page==='stars'&&folderId?planStrip(x):''}
 <div class="cardFoot">${x.rounds&&w.source&&w.status!=='未开始'?link(w.source,'本场入口'):link(x.signup||x.site,x.signup?x.signupLabel||'报名入口':x.portal||'赛事官网')}<button class="text" data-act="detail" data-id="${x.id}">${x.rounds?'系列赛 · ':x.tracks.length?x.tracks.length+' 个赛道 · ':''}查看详情 ${ico('ChevronRight',15)}</button></div>
 </article>`
}
function results(){
 const el=$('#results')
 if(page==='smart'){assistant(el);return}
 if(page==='intel'){intelligence(el);return}
 if(page==='stars'){collections(el);return}
 if(page==='ranks'){rankPage(el);return}
 if(page==='calendar'){calendar(el);return}
 if(page==='history'){reportPage(el);return}
 const a=filtered(),count=cols*cols,maxPage=Math.max(1,Math.ceil(a.length/count));screenPage=Math.min(screenPage,maxPage-1)
 const active=Object.entries(f).some(([k,v])=>k!=='sort'&&v!==defaultFilters()[k])
 el.innerHTML=`<div class="toolbar"><h2>${active?'筛选结果':page==='stars'?'报名赛事':'赛事目录'} <span>${a.length}</span></h2>
 <div class="tools"><label class="select">${ico('ArrowDownUp',16)}<select id="sort" aria-label="排序">${opts(['综合排序','预计月份','截止时间','目录序号','本次采集优先'],f.sort)}</select>${ico('ChevronDown',15)}</label>
 <label class="select density">${ico('LayoutGrid',16)}<select id="cols" aria-label="宫格布局">${[2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${n===cols?'selected':''}>${n<=4?n*n+' 宫格':'每行 '+n+' 个'}</option>`).join('')}</select>${ico('ChevronDown',15)}</label><div class="toggle">${act('grid','卡片视图','LayoutGrid','only '+(layout==='grid'?'on':''))}${act('list','列表视图','List','only '+(layout==='list'?'on':''))}</div></div></div>
 <div class="pinTools">${a.some(v=>v.favorite)?`★ 已报名置顶 <select id="pinSort" aria-label="报名置顶顺序">${opts(['节点紧迫优先','先报名优先'],pinSort)}</select>`:''}${f.sort==='综合排序'?'<span>综合排序按全国榜单、地方重点、其他排列。同组优先可报名赛事。</span>':''}</div>
 ${a.length?`<div class="cards ${layout} c${cols}">${(layout==='list'?a:a.slice(screenPage*count,(screenPage+1)*count)).map(card).join('')}</div>${layout==='grid'&&maxPage>1?`<div class="pagination">${screenPage?act('previous','上一页','ChevronLeft','btn secondary'):''} <label class="select"><select id="jump" aria-label="选择页码">${opts(Array.from({length:maxPage},(_,i)=>(i+1)+' / '+maxPage),(screenPage+1)+' / '+maxPage)}</select>${ico('ChevronDown')}</label> ${screenPage+1<maxPage?act('moreCards','下一页','ChevronRight','btn secondary'):''}</div>`:''}`:`<div class="empty">${ico('FolderOpen',40)}<h3>${active?'没有符合条件的赛事':'还没有报名赛事'}</h3>${active?act('reset','清空筛选','','btn secondary'):'<button class="btn primary" data-nav="home">前往赛事广场</button>'}</div>`}`
}
function show(type,html){
 dialogType=type
 modal.className=type
 modal.innerHTML=html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function topbar(name){return `<div class="modalTop"><h2>${name}</h2>${act('close','关闭','X','only')}</div>`}

const sections=['赛事概览','赛道介绍','参赛攻略','提交材料','历届资料','官方动态']
function signalChip(x){
 const t=x.archived?'已归档':x.personal?'本地收录':x.retainedAt?'沿用上次数据':x.live?'公开采集':trust(x)
 return `<span class="trust ${t==='来源异常'?'down':t.includes('官方')||t==='时间已核实'?'up':t.includes('预计')?'estimate':''}">${esc(t)}</span>`
}
let chosenTrack='',expandedTracks=false
function trackGuide(x){
 const many=x.tracks.length>1
 const index=Math.max(0,x.tracks.findIndex(t=>t.name===chosenTrack))
 const t=x.tracks[index]||{},v=variants(x)[index]||{}
 const brief=briefFor(x,t),source=x.noticeSpec||t.noticeSpec
 const selected=t.name||'赛事任务'
 const groupOnly=/^(?:本科|研究生|专科|青年|学生|高校|公开|旅客|居民|大学生|社会大众|高职|个人|团队|专业|非专业|成人|教师|留学生)组$/.test(selected)
 const time=(t.start||t.end)?span(v.start,v.end):''
 const members=x.verified?.team?.[t.name]||t.team||team(x)
 const conditions=[members,v.fee&&feeText(v.fee),v.venue,v.cross,v.entry,v.ai&&'AI '+v.ai,v.teacher&&'导师'+v.teacher,v.major].filter(s=>s&&!/待确认|待核查|未说明/.test(s))
 const specs=brief.facts.length?brief.facts.join(' · '):''
 const visible=x.tracks.map((track,i)=>({track,i})).filter(({i})=>expandedTracks||i<4||i===index)
 const detail=brief.info.filter(s=>!/^月赛和晋级阶段|^各场次单独|^仅采集|^以下为本专项/.test(s))
 const label=x.personal?'个人填写':x.edition||'公开目录'
 return `<section class="trackGuide" aria-label="赛道与任务">
 <div class="briefTop"><h3>${many?'选择赛道或组别':x.tracks.length?'赛道与任务':'赛事任务'}</h3>${many?'<span>共 '+x.tracks.length+' 项</span>':''}</div>
 ${many?`<div class="trackPicker">${visible.map(({track,i})=>`<button type="button" data-act="pickBrief" data-id="${i}" aria-pressed="${index===i}">${esc(track.name)}</button>`).join('')}
 ${x.tracks.length>4?`<button class="moreTracks" data-act="expandTracks" aria-expanded="${expandedTracks}">${expandedTracks?'收起选项':'展开全部 '+x.tracks.length+' 项'}</button>`:''}</div>`:''}
 <div class="briefContent" aria-live="polite">
 ${t.name?'<h4>'+esc(selected)+'</h4>':''}
 ${groupOnly?'<small>这里按参赛身份分组，下面介绍整场比赛的任务。</small>':''}
 ${time?'<p class="briefTime">'+(x.dateType==='征集'?'征集':'报名')+' · '+esc(time)+'</p>':''}
 ${brief.task?'<p><b>做什么</b>'+esc(brief.task)+'</p>':'<p>现有资料还不足以说明具体任务。</p>'}
 ${brief.example?'<p><b>怎么开始</b>'+esc(brief.example)+'</p>':''}
 ${brief.editorial?'<small>以上为备赛思路与示例，具体命题以当届要求为准。</small>':''}
 ${specs?'<p class="briefFacts"><b>公告要求</b>'+esc(specs)+'</p>':''}
 ${conditions.length?'<p><b>参赛条件</b>'+esc([...new Set(conditions)].join(' · '))+'</p>':''}
 ${detail.length?'<div class="briefNotes"><b>'+esc(label)+' · '+(x.personal?'我的记录':'目录资料')+'</b>'+detail.map(s=>'<p>'+esc(s)+'</p>').join('')+'</div>':''}
 ${!source&&!detail.some(v=>/提交|报送|交付|格式|页数|秒钟|分钟|上传|参赛材料/.test(v))?'<small>尚未提取到具体提交规格。</small>':''}
 </div></section>`
}
function chooseGuide(index){
 const x=eventBy(detailID),panel=modal.querySelector('.trackGuide')
 if(!x||!panel)return
 if(index===null)expandedTracks=!expandedTracks
 else{
  if(!x.tracks[index])return
  chosenTrack=x.tracks[index].name
  expandedTracks=false
 }
 const before=modal.scrollTop
 panel.outerHTML=trackGuide(x)
 const next=modal.querySelector('.trackGuide')
 next.querySelector(index===null?'.moreTracks':'[aria-pressed=true]')?.focus({preventScroll:true})
 modal.scrollTop=before
 if(index!==null&&next.getBoundingClientRect().top<modal.getBoundingClientRect().top+65)next.scrollIntoView({block:'start'})
}
function detail(id){
 if(detailID!==id||dialogType!=='detail'){detailTab=0;chosenTrack='';expandedTracks=false}
 detailID=id
 const x=eventBy(id),w=current(x),p=prep(x),vs=variants(x)
 markRead(x)
 const valid=v=>v&&!/待确认|待核实|未说明|待公布|待定|未知|以.*为准|^按.{1,6}(?:要求|规定)$|依赛道而定|未核实/.test(v)
 const facts=Object.entries(conditions).filter(([k])=>!['work','cost'].includes(k)).map(([k,[label]])=>{
  const data=vs.map(v=>Array.isArray(v[k])?v[k].join(' / '):v[k])
  const values=[...new Set(data.filter(valid))]
  if(!values.length)return ''
  const value=values.length===1&&data.every(valid)?values[0]:values.map(val=>{const names=vs.filter((v,i)=>data[i]===val&&v.name).map(v=>v.name);return names.length?names.join('、')+' · '+val:''}).filter(Boolean).join('，')
  return value?'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>':''
 }).join('')
 const highlights=[!x.verified?.team&&team(x)&&'<div>'+ico('UsersRound')+' 参赛人数<b>'+esc(team(x))+'</b></div>',valid(x.profile[3])&&'<div>'+ico('GraduationCap')+' 指导教师<b>'+esc(x.profile[3])+'</b></div>'].filter(Boolean).join('')
 const ruleSource=x.verified?.source||x.conditions&&Object.keys(x.conditions).length&&x.source||x.detected?.source||x.source
 const conditionBox=facts||x.verified?.note?'<h3>参赛条件</h3>'+(facts?'<div class="factTiles">'+facts+'</div>':'')+(x.verified?.note?'<p>'+esc(x.verified.note)+'</p>':'')+(ruleSource?link(ruleSource,'查看规则原文'):''):''
 const panes=[`
 <h3>赛事介绍</h3>${x.accessNote?`<p>${esc(x.accessNote)}${x.accessSource?`　${link(x.accessSource,'参赛资格依据')}`:''}</p>`:x.nationalAccess?'<p>本地举办 · 面向全国征集</p>':''}<p>${esc([...new Set([x.kind||'学科竞赛',x.province,...orgsOf(x)].filter(Boolean))].join(' · '))}</p><p>${valid(x.profile[0])?esc(x.profile[0]):''}</p>
 ${highlights?'<div class="facts">'+highlights+'</div>':''}
 ${valid(x.profile[4])?'<p>'+esc(x.profile[4])+'</p>':''}

 ${charges(x).length?'<h3>报名费</h3><p>'+esc(x.fee?feeText(x.fee):'按赛道分别列出')+'　'+esc(x.fee?.note)+(x.fee?.source?link(x.fee.source,'收费依据'):'')+'</p>':''}
 ${x.awards?`<p>${esc(x.awards.note||'同届统计')} · 参赛 ${x.awards.total}，获奖 ${x.awards.winners}（${(100*x.awards.winners/x.awards.total).toFixed(2)}%）　${link(x.awards.source,'统计依据')}</p>`:''}
 ${x.provincial?.some(t=>eligible(t,f))?`<h3>省级赛区公告</h3><div class="news">${x.provincial.filter(t=>eligible(t,f)).map(t=>link(t.source,t.label)).join('')}</div>`:''}
 ${x.prize?`<h3>单项奖金</h3><p>¥ ${x.prize.amount.toLocaleString('zh-CN')} · ${esc(x.prize.note)}　${link(x.prize.source,'奖金依据')}</p>`:''}
 ${conditionBox}
 <div class="tags">${x.tags.map(t=>`<button data-tag="${esc(t)}"># ${esc(t)}</button>`).join('')}</div>
 <h3>分类与依据</h3><p>${esc(disciplines(x).join('、'))}　${act('help','了解收录范围','','text')}</p>

 ${x.basis?link(x.basis,'主办方通知'):''} ${x.accessSource?link(x.accessSource,'跨省参赛依据'):''}
 ${x.root?act('detail','查看总赛事及全部组别','ChevronRight','btn secondary',x.root):''}
 ${x.listed&&x.number?`<p>2024 全国高校竞赛目录 · 序号 ${x.number}${x.listScope?' · '+esc(x.listScope):''}</p>`:''}

 `,`<h3>赛道与组别</h3>
 ${vs.map((v,i)=>{
 const t=x.tracks[i]||{}
 const trackWindow=current({...x,start:v.start,end:v.end,tracks:[{name:v.name,start:v.start,end:v.end}]})
 return `<div class="track"><strong><b>${i+1}</b>${esc(v.name||'统一参赛要求')}</strong>
 ${t.target&&eventBy(t.target)?act('detail','查看赛项','ChevronRight','text',t.target):''}
 ${act('openBrief','查看任务与要求','','text',String(i))}
 <p class="trackTime">${badgeStatus(trackWindow)} ${trackWindow.status==='未开始'?'往届报名':'报名时间'}　${span(v.start,v.end)||'未公布'}</p>
 <p>${[valid(x.verified?.team?.[v.name]||t.team)?esc(x.verified?.team?.[v.name]||t.team):esc(team(x)),v.fee&&esc(feeText(v.fee)),v.fee?.source&&link(v.fee.source,'收费依据')].filter(Boolean).join(' · ')}</p>
 <p>${esc([v.venue,v.cross,v.entry,v.ai&&'AI '+v.ai,v.teacher&&'导师'+v.teacher,v.major].filter(Boolean).join(' · '))}</p>
 ${valid(t.tip)?'<p>'+esc(t.tip)+'</p>':''}</div>`
 }).join('')}`,`
 <div class="advice"><strong>平台建议 · 预计准备 ${p.low}–${p.high} 天</strong>
 <p>${esc(p.action)}</p>${p.abilities.length?'可用技能　'+esc(p.abilities.join('、')):''}</div>
 <h3>如何参赛</h3><p>${esc(x.guide||'请到赛事报名官网核对参赛要求。')}</p>
 <h3>报名前检查</h3><p>核对本科组资格、人数和指导老师要求。确认报名、提交作品、现场答辩是否分开安排，留存提交回执。</p>
 `,`<h3>按赛道整理</h3><p>从介绍、指南和赛道说明识别的可能交付物，供备赛参考。请核对官方原文中的格式、份数和截止日期。</p>
 ${vs.map(v=>`<div class="track"><strong>${esc(v.name||x.name)}</strong><p>${esc(v.work.join(' · ')||'尚未识别提交材料')}</p></div>`).join('')}
 ${x.detected?.lines?.length?`<h3>公告摘录</h3>${x.detected.lines.filter(s=>/提交|材料|作品要求|报送/.test(s)).slice(0,4).map(s=>'<p>'+esc(s)+'</p>').join('')}`:''}
 ${link(x.detected?.source||x.source||x.site,'核对原文与附件')}
 `,`
 ${historyDates(x)}

 ${archivePane(x)}
 `,`
 ${changes(x)}
 ${x.published?'<p>官方发布日期　'+esc(x.published)+'</p>':''}
 ${(x.updates||[]).slice(0,6).map(t=>`<div class="track">${link(t.url,t.type)}　${stamp(t.at)}<p>${esc(t.note)}</p></div>`).join('')}
 ${x.bulletins?.length?'<h3>本赛事相关公告</h3><p>校内通知仅供参考，报名时间及资格以本人学校和赛事官网为准。'+(x.bulletinAt?'沿用 '+stamp(x.bulletinAt)+' 记录。':'')+'</p><div class="news">'+x.bulletins.map(n=>link(n.url,n.title)).join('')+'</div>':''}
 <h3>近期动态</h3><div class="news">${x.news?.length?x.news.map(n=>link(n.url,n.title)).join(''):link(x.source,'查看赛事公告与参赛信息')}</div>
 ${x.detected?.lines?.length?`<details><summary>参赛条款摘录</summary>${x.detected.lines.map(v=>'<p>'+esc(v)+'</p>').join('')}${link(x.detected.source,'原公告')}</details>`:''}`]
 show('detail',`${topbar('赛事详情')}<div class="body" data-theme="${palette(x)[1]}">
 <div class="detailTitle">${emblem(x)}<div><h2>${esc(x.name)}</h2><p>${esc(x.edition)}</p></div>${star(x)}</div>
 ${x.aliases?.length?'<p class="organizer">曾用名 / 别名　'+esc(x.aliases.filter(n=>!x.rounds?.some(t=>t.name===n)).join('、'))+'</p>':''}${badges(x)}<p class="organizer">主办方　${esc(x.organizer)}</p>
 <div class="dates tone-${phase(w)[0]}"><strong>${w.status==='已公布截止'?'截止时间':w.closed?'本届报名时间':forecast(w)||(w.name?'当前赛道 · '+esc(w.name):'报名时间')}</strong>${badgeStatus(w)}<div>${w.status==='未开始'&&(w.start||w.end)?'往届报名　':''}${span(w.start,w.end)}</div>${estimateNote(w)}${w.status==='未开始'?'<small>下届时间以官方公告为准。</small>':''}</div>
 ${trackGuide(x)}
 ${linkNote(x)}${roundPanel(x)}${valuePanel(x)}
 ${progress(x,f.region,esc,link,true)}
 ${resultInfo(x,true)}
 <div class="detailActions">${compareButton(x)}${followButton(x)}${x.rounds&&w.source&&w.status!=='未开始'?link(w.source,'本场入口','btn primary'):''}${x.signup&&x.signup!==x.site?link(x.signup,x.signupLabel||'报名入口','btn primary'):''}${link(x.site,x.portal||'访问官网',x.signup?'btn secondary':'btn primary')}${!x.rounds&&x.source!==x.site?link(x.source,'查看公告','btn secondary'):''}</div>
 <div class="verifyLine">${x.archived?'原报名记录 · 已移出广场':x.personal?'仅此浏览器可见':x.retainedAt?'来源失败，沿用 '+stamp(x.retainedAt):x.live?'公开采集于 '+stamp(db.report.at):'基础目录 · 日期请核对原文'}${x.nameRetainedAt?' · 名称沿用 '+stamp(x.nameRetainedAt):''}${x.newsAt?' · 公告沿用 '+stamp(x.newsAt):x.news?.length?' · 公告见官方动态':''}</div>
 ${x.personal?'<div class="detailActions">'+act('edit','编辑赛事','SquarePen','btn secondary',x.root||x.id)+act('remove','移除赛事','Trash2','btn danger',x.root||x.id)+'</div>':''}
 ${x.rank?link(x.rankSource,(x.rankLabel||'自填排名')+' · 第 '+x.rank+' 名'):''}
 ${x.province==='国际线上'?'<h3>比赛时间（北京）</h3><p>'+esc(span(x.stages[0].start,x.stages[0].end))+'</p>':''}
 ${pillTabs('pane',sections,sections[detailTab])}
 <div class="pane">${panes[detailTab]}</div>
 </div>`)
}
function help(){
 show('help',`${topbar('收录与参赛说明')}<div class="body"><h3>赛事含金量</h3><p>${recognitionHelp}</p><h3>收录范围</h3><p>公开采集包括后台接入的赛程和专项，沿用旧记录时单独标注。本地收录只保存在此浏览器。含官网动态表示本次附有官网公告，可能与上次相同。参赛规则以主办方当届公告为准。</p>
 <h3>全国榜单（白名单）</h3><p>“白名单”在这里是全国高校竞赛榜单的检索别名。具体组别资格请核对本届规则。</p>
 <h3>思政类</h3><p>覆盖思政教育、乡村振兴、基层治理和红色文化主题，可与学科分类、主办机构交叉筛选。</p><h3>全国榜单和排名</h3><p>预置的全国榜单标记参照《2024 全国普通高校大学生竞赛分析报告竞赛目录》。目录序号不代表名次。跨年份、跨类别的名次不可直接比较。</p>
 <h3>社会赛事</h3><p>企业、博物馆和非政府文旅机构发布的赛事归入社会赛事。政府部门发布或主办的赛事统一归入地方政府，包括文旅局、文旅厅和文旅委。学科、共青团、教育部门等标签可独立筛选。</p>
 <h3>时间与同步</h3><p>本届报名结束且仍有明确赛程时显示进行中。连续两年同期报名才推算下届月份，连续三年同旬才提示上中下旬，过期不顺延，预估时间不进入正式日历和截止提醒。后台定时核对已接入的官网。收录赛事可识别公开网页或粘贴的公告，确认后保存在本机。编辑原记录更名可保留收藏和旧名。截止日未写时刻时按当天结束计算，仅有截止日期不代表已开放报名。橙色表示 7 天内截止。</p>
 <p>指南是备赛建议，部分赛事按主要方向或组别整理。具体资格、费用、时间和赛道以当届原文为准。收藏与计划仅保存在当前浏览器，清除站点数据会丢失。</p></div>`)
}

let untilMonth='',calKind='全部',calBasis='已公布',onlyFollows=false
const timeText=t=>t.period||(t.from===t.to?date(t.from):span(t.from,t.to))
function calendar(el){
 const origin=new Date(month+'-01T00:00Z')
 const first=(origin.getUTCDay()+6)%7
 const max=new Date(Date.UTC(origin.getUTCFullYear(),origin.getUTCMonth()+1,0)).getUTCDate()
 const to=untilMonth||month,map=follows()
 const extraOpen=el.querySelector('.calExtra')?.open
 const extra=[calBasis!=='已公布'&&calBasis,calStars&&'已报名',onlyFollows&&'关注'].filter(Boolean)
 const entries=db.events.filter(x=>eligible(x,f)&&(!calStars||x.favorite)&&(!onlyFollows||followed(x,map)))
 .flatMap(x=>timeline(x,f.region).filter(t=>inRange(t,month,to,calKind,calBasis)).map(t=>({...t,x})))
 .sort((a,b)=>a.from.localeCompare(b.from))
 const overlaps=conflicts(entries.filter(t=>t.x.favorite||followed(t.x,map)))
 const today=zone(Date.now()).slice(0,10)
 const cells=[]
 for(const t of entries){
  if(t.from.length<10||t.basis==='历届推算')continue
  for(const when of new Set([t.from,t.to])){
   if(!when.startsWith(month))continue
   cells.push({t,when,text:t.label+(t.from===t.to?'':when===t.from?'开始':'结束')})
  }
 }
 el.innerHTML=`<div class="sectionTop"><div class="heroHeading"><h1>赛事日历</h1>${locationBtn()}</div></div>
 <div class="calendar"><div class="calTop">${act('prev','上个月','ChevronLeft','only')}<h2>${month.replace('-',' 年 ')} 月</h2>${act('next','下个月','ChevronRight','only')}${act('today','本月','','btn secondary')}</div>
 <div class="dateTools">
 <label>从 <input type="month" id="calFrom" value="${month}" min="2000-01" max="2099-12"></label>
 <label>到 <input type="month" id="calTo" value="${to}" min="${month}" max="2099-12"></label>
 </div>
 <div class="choices calChoices">${scheduleTypes.filter(k=>!['公告','其他'].includes(k)||k===calKind).map(k=>act('calKind',k,'','chip '+(k===calKind?'selected':''),k)).join('')}</div>
 <details class="calExtra" ${extraOpen?'open':''}><summary>更多选项 · ${extra.length?extra.join(' / '):'已公布'}</summary>
 <div class="dateTools"><label>安排类型 <select id="calType">${opts(scheduleTypes,calKind)}</select></label><label>时间依据 <select id="calBasis">${opts(['已公布','含推算','历届推算','历史参考','本机填写','全部'],calBasis)}</select></label>
 ${act('calStars','只看已报名','Star','btn '+(calStars?'primary':'secondary'))}
 ${act('calFollow','只看关注','Bell','btn '+(onlyFollows?'primary':'secondary'))}</div></details>
 <p class="calHint">北京时间。${calKind==='报名'?'只有截止日时，报名是否开放需核对。':''}${to===month?'月历只标具体日期，完整安排见下方。':'已选多月，按起始日期排列。'}</p>
 ${to===month?`<div class="week">${'一二三四五六日'.split('').map(s=>'<span>周'+s+'</span>').join('')}</div>
 <div class="month">${'<div></div>'.repeat(first)}${Array.from({length:max},(_,i)=>{
 const d=month+'-'+String(i+1).padStart(2,'0')
 return `<div class="${d===today?'today':''}"><b>${i+1}</b>${cells.filter(e=>e.when.startsWith(d)).map(({t,text})=>`<button data-act="detail" data-id="${esc(t.x.id)}" class="${t.kind==='报名'?'start':'phase'}" title="${esc(t.x.name+' '+text)}">${esc(text+' · '+t.x.name)}</button>`).join('')}</div>`
 }).join('')}</div>`:''}</div>
 <h2 class="monthLabel">${month}${to===month?'':' 至 '+to} · ${entries.length} 条安排</h2>
 ${overlaps.size?'<p class="linkAlert">你关注或已报名的比赛时间有重叠，请核对参赛场次。</p>':''}
 <section class="suiteBox feedPanel">${entries.map(t=>`<div class="feedRow"><button data-act="detail" data-id="${esc(t.x.id)}"><b>${esc(t.x.name)}</b><small>${overlaps.has(t)?'时间重叠 · ':''}${t.basis} · ${esc(t.label)} · ${esc(timeText(t))}</small></button>${link(t.source,'依据')}</div>`).join('')||'<p>当前范围没有符合条件的日期。未公布赛程的比赛不会显示在具体日期上。</p>'}</section>`
}

function field(label,key,value='',type='text',extra=''){
 return `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`
}
const checked=(label,key,val)=>`<label class="checkbox"><input name="${key}" type="checkbox" ${val?'checked':''}>${label}</label>`

function inputs(obj){
 return ['start','end'].map((key,i)=>`<div class="pair">${field(i?'截止日期':'开始日期',key,obj[key]?.slice(0,10),'date')}${field('时间（选填）',key+'Time',obj[key]?.slice(11),'time')}</div>`).join('')
}
function feeFields(f={},p=''){
 return `<div class="fields">${field('元 / 人',p+'person',f?.person,'number','min="0.01" step="0.01"')}${field('元 / 队',p+'teamFee',f?.team,'number','min="0.01" step="0.01"')}${field('费用适用范围',p+'feeNote',f?.note)}${field('收费依据',p+'feeSource',f?.source,'url')}</div>${checked('明确免费',p+'free',f?.free)}`
}
function readFee(el,p=''){
 const read=n=>el.querySelector('[name="'+p+n+'"]')
 return {free:read('free').checked,person:read('person').value,team:read('teamFee').value,note:read('feeNote').value,source:read('feeSource').value}
}
function trackInput(t={}){
 return `<fieldset class="trackInput"><div>${field('赛道名称','trackName',t.name,'text','required')}${act('dropTrack','删除赛道','Trash2','only')}</div>
 ${field('赛道人数及组队限制（留空沿用赛事要求）','team',t.team)}<label>备赛建议<textarea name="tip" rows="2">${esc(t.tip)}</textarea></label><div class="fields">${inputs(t)}</div>${feeFields(t.fee,'t')}${checked('独立举办的专项赛，单独展示','split',t.split)}</fieldset>`
}
async function identify(form){
 const out=form.querySelector('#recognition'),button=form.querySelector('[data-act=identify]')
 const site=form.elements.site,notice=form.querySelector('#noticeText')
 const raw=site.value,copy=notice.value.trim()
 const showLinks=matches=>{
  out.innerHTML=matches.slice(0,6).map(x=>act(x.personal?'edit':'detail',(x.personal?'编辑已有收录 · ':'查看已收录 · ')+x.name,'','btn secondary',x.id)).join('')
 }
 try{
  const url=officialURL(raw)
  const matches=byLink(roots,url).filter(x=>x.id!==form.dataset.id)
  if(matches.length&&!form.elements.source.value){
   showLinks(matches)
   out.insertAdjacentText('afterbegin','已有相同网址。更名请编辑原记录，同一官网的其他赛事请填写独立公告链接。')
   return
  }
  button.disabled=true
  out.textContent=copy?'正在分析公告…':'正在读取官网…'
  let text=copy
  if(!copy){
   let response
   try{
    response=await fetch(url,{mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(10000)})
   }catch{throw Error('浏览器无法直接读取，可能是跨站限制、跳转或网络问题。请粘贴公告正文再识别。')}
   if(!response.ok)throw Error('官网返回 HTTP '+response.status+'，未识别。请粘贴公开公告。')
   if(!/^text\/(?:html|plain)\b/i.test(response.headers.get('content-type')||''))throw Error('只支持网页或文本，请复制公告正文。')
   const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
   let size=0
   try{
    while(true){
     const {value,done}=await reader.read()
     if(done)break
     if((size+=value.length)>2000000)throw Error()
     text+=decoder.decode(value,{stream:true})
    }
    text+=decoder.decode()
   }catch{await reader.cancel().catch(()=>{});throw Error('网页过大、读取中断或编码不支持，请复制公告正文。')}
  }
  if(!form.isConnected||!modal.open)return
  if(site.value!==raw||notice.value.trim()!==copy)throw Error('内容已变化，请重新识别。')
  const info=extract(text)
  const dup=roots.filter(x=>x.id!==form.dataset.id&&[info.name,info.previous].some(n=>n&&(namesOf(x).includes(nameKey(n))||x.rounds&&nameKey(n).includes(nameKey(x.name)))))
  if(dup.length){
   showLinks(dup)
   out.insertAdjacentText('afterbegin','名称或曾用名已匹配，建议先核对已有记录。')
   return
  }
  const fill=(name,v)=>{const input=form.querySelector('[name="'+name+'"]');if(v&&!input.value)input.value=v}
  site.value=url
  const orig=form.elements.namedItem('name').value
  const messages=[]
  if(orig&&nameKey(orig)!==nameKey(info.name)){
   messages.push('官网名称与当前名称不同，保存后原名仍可搜索。')
  }
  for(const k of ['name','edition','organizer'])fill(k,info[k])
  if(info.province&&!form.dataset.id&&form.elements.province.value==='全国')form.elements.province.value=info.province
  for(const k of ['start','end']){
   if(!info[k])continue
   const [date,time]=info[k].split('T')
   const current=form.querySelector('[name="'+k+'"]').value
   if(!current&&!form.querySelector('fieldset')&&!form.querySelector('[name="'+k+'Time"]').value){
    fill(k,date);fill(k+'Time',time)
   }else messages.push('已有时间或分赛道，请核对日期。')
  }
  for(const input of form.querySelectorAll('[name=tags]'))if(info.tags.includes(input.value))input.checked=true
  const aliases=form.elements.aliasText
  aliases.value=[...new Set([...aliases.value.split(/[,，]/),...info.aliases].filter(Boolean))].join('，')
  if(info.dateWarning)messages.push('时间不完整或有多个报名时段，未自动填写。')
  if(!form.elements.organizer.value)messages.push('请补充主办方。')
  if(!info.tags.length)messages.push('请核对学科标签。')
  out.textContent=(copy?'公告识别':'官网识别')+' · '+[info.name,info.edition,info.organizer,span(info.start,info.end),info.tags.join('、')].filter(Boolean).join(' · ')+'。'+[...new Set(messages)].join('')+'核对后点击保存赛事。'
  if(orig&&nameKey(orig)!==nameKey(info.name)){
   const apply=document.createElement('button')
   apply.type='button';apply.className='btn secondary';apply.textContent='采用新名称'
   apply.onclick=()=>{form.elements.namedItem('name').value=info.name;apply.remove()}
   out.append(apply)
  }
 }catch(e){out.textContent=e.message}
 finally{button.disabled=false}
}

function edit(x={},candidate){
 const draft={...x}
 if(candidate&&!x.tracks.some(t=>t.start||t.end)){
  if(candidate.start)draft.start=candidate.start
  if(candidate.end)draft.end=candidate.end
 }
 show('edit',`${topbar(x.id?'编辑赛事':'收录赛事')}<form id="edit" data-id="${x.id||''}"><div class="body"><div class="importBox"><h3>从官网识别</h3>
 <div class="importRow">${field('官网或赛事官方入口 *','site',x.site,'url','required placeholder="https://"')}<button class="btn primary" type="button" data-act="identify">识别信息</button></div>
 <details><summary>官网读不到？粘贴公告正文</summary><textarea id="noticeText" maxlength="30000" rows="5" aria-label="公告正文" placeholder="粘贴标题、主办单位和报名时间。只在本机分析，不保存原文。"></textarea></details>
 <p>点击识别会访问所填官网。已粘贴正文时仅在本机分析。保存到当前浏览器，不加入全站采集。请勿输入敏感信息。</p>
 <div id="recognition" role="status"></div></div>
 ${candidate?`<p class="notice">请核对并调整对应日期后保存。分赛道日期需在下方分别填写。<br>${esc(candidate.evidence)}</p>`:''}
 <div class="fields">
 ${field('赛事名称 *','name',x.name,'text','required') }${field('届次 / 简称','edition',x.edition)}
 ${field('主办方 *','organizer',x.organizer,'text','required')}${field('曾用名 / 别名（逗号分隔）','aliasText',(x.aliases||[]).join('，'))}
 <label>比赛地区<select name="province">${opts(['全国',...provinces],x.province)}</select></label>
 ${field('报名公告链接（可选）','source',x.source===x.site?'':x.source,'url','placeholder="公开网页或文字 PDF"')}
 ${field('跨省参赛依据（官方链接）','accessSource',x.accessSource,'url')}
 <div class="checks">${x.number?`<input type="hidden" name="listed" value="1">全国榜单第 ${x.number} 项`:''}${checked('地方重点','focus',x.focus)}</div>
 ${field('全国排名（选填）','rank',x.rank,'number','min="1" max="99999"') }${field('排名年份与类别','rankLabel',x.rankLabel)}
 </div>${field('榜单 / 排名依据链接','rankSource',x.rankSource,'url')}
 <div class="fields"><label>赛事类别<select name="kind">${opts(['学科竞赛','团学赛事','地方政府','社会赛事'],x.kind)}</select></label></div>
 <h3>主办机构类型</h3><div class="choose"><div><div>${organs.map(t=>`<label><input type="checkbox" name="orgs" value="${t}" ${(x.orgs||[]).includes(t)?'checked':''}><span>${t}</span></label>`).join('')}</div></div></div>
 <h3>学科与方向 *</h3>
 <div class="choose">${Object.entries(groups).map(([k,a])=>`<div><b>${k}</b><div>${a.map(t=>`<label><input type="checkbox" name="tags" value="${t}" ${x.tags?.includes(t)?'checked':''}><span>${t}</span></label>`).join('')}</div></div>`).join('')}</div>
 ${field('自定义标签（用逗号分隔）','other',x.tags?.filter(t=>!Object.values(groups).flat().includes(t)).join('，'))}
 <h3>赛事介绍与组队要求</h3><label>简介<textarea name="intro" rows="2">${esc(x.profile?.[0])}</textarea></label>
 <div class="fields">${field('最少学生人数','min',x.profile?.[1],'number','min="1"')}${field('最多学生人数','max',x.profile?.[2],'number','min="1"')}${field('指导教师要求','mentor',x.profile?.[3])}${field('组队限制','teamRule',x.profile?.[4])}</div>
 <details><summary>参赛条件、奖金与发布日期</summary><p>只填写有公告依据的条件。留空时沿用自动识别结果。</p>
 <div class="fields">${Object.entries(conditions).filter(([k])=>!['work','form','cost'].includes(k)).map(([k,[label,...values]])=>choose(label,'rule_'+k,['自动识别',...values],x.conditions?.[k])).join('')}
 ${field('官方发布日期','published',x.published,'date')}${field('单项现金奖金（元）','prizeAmount',x.prize?.amount,'number','min="1"')}
 ${field('奖项与届次','prizeNote',x.prize?.note)}${field('奖金依据链接','prizeSource',x.prize?.source,'url')}</div></details>
 <h3>报名费用</h3>${feeFields(x.fee)}
 <h3>同一届、同一组别获奖统计</h3><p>请统一按人或队计数，缺数据时留空。</p><div class="fields">${field('有效参赛数','total',x.awards?.total,'number','min="1"')}${field('获奖数','winners',x.awards?.winners,'number','min="0"')}</div>${field('统计年份 / 奖项范围','awardNote',x.awards?.note)}${field('统计依据','awardSource',x.awards?.source,'url')}
 <h3>统一报名时间</h3><p>北京时间，可留空。各赛道有独立时间时以赛道设置为准。</p>
 <div class="fields">${inputs(draft)}</div>${checked('地方赛事面向全国征集','nationalAccess',x.nationalAccess)}${checked('本届已结束（无明确日期）','finished',x.finished)}
 <h3>参赛指南</h3><label>参赛条件、组队和报名方式<textarea name="guide" rows="3">${esc(x.guide)}</textarea></label>
 <h3>赛道与备赛建议</h3><div id="trackRows">${(x.tracks||[]).map(trackInput).join('')}</div>
 ${act('addTrack','添加赛道','Plus','btn secondary')}</div>
 <div class="modalBottom"><span id="error"></span>${act('close','取消','','btn secondary')}<button class="btn primary" type="submit">保存赛事</button></div></form>`)
}
function getWindow(el){
 const read=k=>el.querySelector('[name="'+k+'"]').value
 return Object.fromEntries(['start','end'].map(k=>[k,read(k)+(read(k)&&read(k+'Time')?'T'+read(k+'Time'):'')]))
}
async function saveForm(form){
 const fd=new FormData(form)
 const item=Object.fromEntries(fd)
 const old=eventBy(form.dataset.id)
 const aliases=item.aliasText.split(/[,，]/).map(s=>s.trim()).filter(Boolean)
 delete item.aliasText
 const data={...item,aliases,fee:readFee(form),orgs:fd.getAll('orgs'),...getWindow(form),id:form.dataset.id,portal:old?.site===item.site?old.portal:'',tags:[...fd.getAll('tags'),...item.other.split(/[，,]/)],tracks:[...form.querySelectorAll('fieldset')].map(t=>({fee:readFee(t,'t'),name:t.querySelector('input').value,split:t.querySelector('[name=split]').checked,team:t.querySelector('[name=team]').value,tip:t.querySelector('textarea').value,...getWindow(t)}))}
 try{
  const id=savePersonal(data,roots)
  modal.close();dialogType=''
  if(!old){f={...defaultFilters(),region:data.province==='全国'?f.region:data.province};page='home'}
  await reload(true)
  detail(id)
  toast('赛事已保存在此浏览器')
 }catch(e){$('#error').textContent=e.message}
}
function navigate(k){screenPage=0;
 if(k==='smart'&&pref&&pref.region!==f.region)pref={...pref,region:f.region}
 const keep={region:f.region,};page=k;f={...defaultFilters(),...keep};if(k==='stars')folderId='';expanded=false;header();render();window.scrollTo(0,0)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b){
  const card=e.target.closest('article')
  if(card&&!e.target.closest('a')&&!window.getSelection().toString())detail(card.dataset.id)
  if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left)modal.close()
  return
 }
 const {nav,filter,val,act:key,id,tag}=b.dataset
 if(b.dataset.option){
  const k=b.dataset.option;draftFilters[k]=val
  if(k==='group'&&groupOf(draftFilters.tag)!==val)draftFilters.tag='全部'
  if(k==='kind')draftFilters.org='全部'
  if(k==='form')draftFilters.size='全部'
  if(k==='size')draftFilters.form='全部'
  drawer();return
 }
 if(!db.report)return
 if(nav)return navigate(nav)
 if(tag){if(modal.open)modal.close();navigate('home');if(groups[tag])f.group=tag;else{f.group=groupOf(tag)||'全部';f.tag=tag}render();return}
 if(filter){screenPage=0;
  if((filter==='value'||filter==='status')&&f[filter]===val){f[filter]='全部';render();return}
  if(filter==='scope'&&f.scope===val){f.scope='全部';render();return}
  f[filter]=filter==='label'&&f.label===val?'':val
  if(filter==='group'&&groupOf(f.tag)!==val){f.tag='全部';expanded=false}
  filterPanel();if($('#stats'))stats();results();return
 }
 if(!key)return
 e.preventDefault()
 try{
 switch(key){
  case 'archive':detail(id);detailTab=4;detail(id);modal.querySelector('.pane').scrollIntoView({block:'center'});break
  case 'compare':compareToggle(id);break
  case 'compareOpen':compareOpen();break
  case 'clearCompare':compared.clear();comparisonBar();break
  case 'chooseBand':bandView=id;matchLimit=12;results();break
  case 'planPick':pickFolder(id,planRows.find(r=>r.x.id===id));break
  case 'previous':case 'moreCards':screenPage+=key==='previous'?-1:1;results();$('#results').scrollIntoView();break

  case 'channel':screenPage=0;f.kind=['学科竞赛','地方政府','社会赛事'].includes(id)?id:'全部';f.org=id===f.kind?'全部':id;filterPanel();if($('#stats'))stats();results();break
  case 'location':locationDrawer();break
  case 'loc':{screenPage=0;f.region=id;f.scope='全部';modal.close();render();break}
  case 'drawer':draftFilters={...f};drawer();break
  case 'clearAwards':Object.assign(draftFilters,resultDefaults);delete draftFilters.awardYear;drawer();break
  case 'clearDrawer':draftFilters={...defaultFilters(),region:f.region};drawer();break
  case 'apply':screenPage=0;f={...draftFilters};delete f.awardYear;modal.close();render();break
  case 'unfilter':screenPage=0;if(id==='award')Object.assign(f,resultDefaults);else f[id]=defaultFilters()[id];if(id==='group')f.tag='全部';render();break
  case 'rank':mode=id;ascending=['start','end','fee'].includes(id);results();break
  case 'unit':unit=id;results();break
  case 'reverse':ascending=!ascending;results();break
  case 'follow':{
   const x=eventBy(id),map=follows(),root=x.root||id
   if(x.personal||x.archived)break
   if(followed(x,map))delete map[root]
   else map[root]=Math.max(db.report.at||0,...updates(x).map(t=>t.at))
   persist('follows',map);header();results()
   if(modal.open&&dialogType==='detail')detail(id)
   toast(followed(x,map)?'已关注，变化将在赛事情报提示':'已取消关注');break
  }
  case 'recentDays':recentDays=+id;intelLimit=30;results();break
  case 'calKind':calKind=id;results();break
  case 'calFollow':onlyFollows=!onlyFollows;results();break

  case 'reset': screenPage=0;f={...defaultFilters(),region:f.region};expanded=false;render();break
  case 'clear':f.q='';$('#q').value='';$('#q').focus();stats();results();break
  case 'expand':expanded=!expanded;filterPanel();break
  case 'grid':case 'list':layout=key;persist('layout',key);results();break
  case 'detail':detail(id);break
  case 'identify':await identify(b.form);break
  case 'add':edit();break
  case 'edit':{const x=roots.find(t=>t.id===id&&t.personal);if(x)edit(x);break}
  case 'addTrack':$('#trackRows').insertAdjacentHTML('beforeend',trackInput());$('#trackRows').lastElementChild.querySelector('input').focus();break
  case 'dropTrack':b.closest('fieldset').remove();break
  case 'remove':show('help',topbar('移除自录赛事')+'<div class="body">确认从此浏览器移除这场赛事？已有文件夹中的记录会保留。</div><div class="modalBottom">'+act('close','取消','','btn secondary')+act('confirmRemove','确认移除','','btn danger',id)+'</div>');break
  case 'confirmRemove':removePersonal(id);modal.close();await reload();toast('自录赛事已移除');break
  case 'star':pickFolder(id);break
  case 'expandTracks':chooseGuide(null);break
  case 'pickBrief':chooseGuide(+id);break
  case 'openBrief':chooseGuide(+id);modal.querySelector('.trackGuide')?.scrollIntoView({block:'start'});break
  case 'pane':detailTab=sections.indexOf(id);detail(detailID);break
  case 'prefs':prefs();break
  case 'forget':pref=null;bandView='全部';matchLimit=12;results();break
  case 'nextMatch':matchLimit+=12;results();break
  case 'radarTab':intelTab=id;intelLimit=30;results();break
  case 'moreIntel':intelLimit+=30;results();break
  case 'byStage':folderStage=id;results();break
  case 'manage':planForm(id);break
  case 'openFolder':folderStage='全部';folderId=id||'';results();window.scrollTo(0,0);break
  case 'newFolder':folderEditor();break
  case 'renameFolder':folderEditor(id);break
  case 'markJoined':{
   const old=folderBy(id)?.plans?.[picking]
   if(!old||!['感兴趣','准备报名'].includes(old.stage))return
   saveFolder(roots,{op:'plan',folderId:id,eventId:picking,plan:{...old,stage:'已报名'}})
   picking='';modal.close();await reload(true);toast('已标为已报名，保留原备赛计划');break
  }
  case 'saveIn':case 'unsaveIn':await folderAction(key==='saveIn'?'add':'remove',id);break
  case 'emptyFolder':picking='';show('help',topbar('删除空文件夹')+'<div class="body">确认删除「'+esc(folderBy(id).name)+'」？</div><div class="modalBottom">'+act('close','取消','','btn secondary')+act('confirmFolder','确认删除','','btn danger',id)+'</div>');break
  case 'confirmFolder':await folderAction('delete',id);break
  case 'close':modal.close();break
  case 'help':help();break
  case 'dropExpired':saveFolder(roots,{op:'remove',folderId,eventId:id});await reload();break

  case 'prev':case 'next':{const d=new Date(month+'-01T00:00Z');d.setUTCMonth(d.getUTCMonth()+(key==='prev'?-1:1));month=d.toISOString().slice(0,7);untilMonth='';results();break}
  case 'today':month=zone(Date.now()).slice(0,7);untilMonth='';results();break
  case 'calStars':calStars=!calStars;results();break
 }
 }catch(err){toast(err.message)}
})
modal.addEventListener('close',()=>{if(!modal.open){dialogType='';if(deferred)changed()}})
document.addEventListener('input',e=>{
 if(e.target.id==='resourceSearch'){libraryQuery=e.target.value;intelLimit=30;$('#resourceList').innerHTML=libraryResults();return}
if(e.target.id==='q'){screenPage=0;f.q=e.target.value;stats();results()}})
document.addEventListener('change',e=>{
 const {id,value}=e.target
 if(id==='calFrom'||id==='calTo'){
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(value)){results();return}
  if(id==='calFrom'){month=value;if(untilMonth<month)untilMonth=''}
  else untilMonth=value>=month?value:''
  results();return
 }
 if(id==='calType'){calKind=value;results();return}
 if(id==='calBasis'){calBasis=value;results();return}
 if(e.target.dataset.branch){compared.set(e.target.dataset.branch,e.target.value);compareOpen();return}
 if(e.target.id==='resourceKind'){libraryType=e.target.value;intelLimit=30;$('#resourceList').innerHTML=libraryResults();return}
 if(['awardYear','awardMonth','awardInclusive'].includes(e.target.id)){
  const m=$('#awardMonth').value
  draftFilters.awardYear=+$('#awardYear').value
  draftFilters.awardMonth=m?draftFilters.awardYear+'-'+m:''
  draftFilters.awardInclusive=!!m&&$('#awardInclusive').checked
  drawer();return
 }
 if(e.target.id==='jump'){screenPage=e.target.selectedIndex;results();$('#results').scrollIntoView();return}if(e.target.id==='cols'){cols=Number(e.target.value);persist('cols',cols);screenPage=0;layout='grid';persist('layout',layout);results();return}if(e.target.id==='drawerRegion'){draftFilters.region=e.target.value;draftFilters.scope='全部';drawer();return}
 if(e.target.id==='pinSort'){pinSort=e.target.value;persist('pinSort',pinSort);screenPage=0;results()}
 if(['sort','region'].includes(e.target.id)){screenPage=0;f[e.target.id]=e.target.value;results()}})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(e.target.id==='edit')return saveForm(e.target)
 if(e.target.id==='planForm')return submitPlan(e.target)
 if(e.target.id==='preferences'){
  const data=new FormData(e.target)
  pref={...Object.fromEntries(data),skills:data.getAll('skills'),awardInclusive:true};bandView='全部';f.region=pref.region
  matchLimit=12;modal.close();results();return
 }
 if(e.target.id==='folderForm'){
  const id=e.target.dataset.folder
  folderAction(id?'rename':'create',id,e.target.elements.namedItem('name').value.trim())
 }else if(e.target.id==='search'){screenPage=0;f.q=$('#q').value;stats();results()}

})
setInterval(()=>{if(!document.hidden&&db.report&&!modal.open&&page!=='history'&&!document.activeElement.matches('select,input,textarea')){if($('#stats'))stats();results()}},60000)

function team(x){
 const [,min,max]=x.profile
 if(min===max&&min)return min===1?'个人 · 1 人':min+' 人一队'
 return min&&max?min+'–'+max+' 人':min?'至少 '+min+' 人':max?'至多 '+max+' 人':''
}
let mode='value',ascending=false

let unit='person'
function rankPage(el){
 const fee=mode==='fee',timed=['start','end'].includes(mode)

 const pool=filtered()
 if(mode==='value')return valueList(el,pool)
 if(otherRanks[mode])return extraRank(el,pool)
 const rows=ranked(pool,mode,unit).filter(v=>!timed||v.when)
 if(ascending!==(timed||fee))rows.reverse()

 let pos=1,last=null
 const line=(row,i)=>{
  const {x,when,points,track}=row
  const target=timed?windowsOf(x).find(t=>t[mode]===when):null
  const remain=timed?Math.max(0,Math.ceil((instant(when,mode==='end')-Date.now())/3600000)):0
  const period=remain<24?remain+' 小时':Math.ceil(remain/24)+' 天'
  if((when??points)!==last)pos=i+1
  last=when??points
  const sub=timed?(mode==='start'?period+' 后开放':'剩余 '+period)+' · '+(track||x.edition):[track,row.fee.note].filter(Boolean).join(' · ')||x.edition
  return `<button class="rankline" data-act="detail" data-id="${x.id}">
  <b class="place p${pos}">${pos}</b>${emblem(x)}
  <div class="heading">${esc(x.name)}<small>${esc(sub)}</small></div>
  ${badgeStatus(target?{...target,status:status(target)}:current(x))}<strong>${esc(timed?date(when):feeText(row.fee))}</strong>${ico('ChevronRight')}</button>`
 }
 el.innerHTML=`<div class="rankPanel">${rankTabs()}
 <div class="ranktools"><h2>${rows.length} ${timed?'个报名节点':fee?'条费用记录':'项赛事'}</h2><div class="tools">${timed?'':['person','team'].map(k=>act('unit',k==='person'?'个人':'团队','','btn '+(unit===k?'primary':'secondary'),k)).join('')}${act('reverse',timed?ascending?'从早到晚':'从晚到早':ascending?'从低到高':'从高到低','ArrowDownUp','btn secondary')}</div></div>
 <p>${timed?(mode==='start'?'仅列尚未开放的赛道，按开始报名时间排序。':'按未来截止时间排序，标明还剩多久。报名状态请看相应赛道。'):'按选中单位比较，双项收费同时列明。仅排人民币费用，未知不当免费，往届价格仅供参考。'}</p></div>
 <div class="rankList">${rows.map(line).join('')||'<p>当前条件下还没有匹配的记录</p>'}</div>`
}

const organs=['大厂','企业','高校与学会','地方政府','教育部门','共青团','文旅机构','博物馆','公共机构','企业及其他']
function orgsOf(x){
 if(x.orgs?.length)return x.orgs
 if(['chip','ncda','aigc'].includes(x.id))return ['公共机构']
 if(x.id==='innovation')return ['教育部门','共青团','地方政府']
 if(x.id==='gd')return ['教育部门']
 if(['lanqiao','sand','biz','model3d'].includes(x.id))return ['企业及其他']
 return ['高校与学会']
}
function scopeOf(x){
 return x.province==='国际线上'?'国际线上':x.province==='全国'?'全国性':['澳门','香港'].includes(x.province)?'港澳地区':'省级'
}
let draftFilters={}
function drawer(){
 const d=draftFilters
 const block=(key,title,values)=>`<h3>${title}</h3><div class="choices">${values.map(v=>`<button data-option="${key}" data-val="${esc(v)}" class="chip ${d[key]===v?'selected':''}">${optionTitle(key,v)}</button>`).join('')}</div>`

 const available=db.events.filter(x=>eligible(x,d)).flatMap(variants)
 const conditionFilters=Object.entries(conditions).map(([key,[label,...values]])=>{
  const present=new Set(available.flatMap(t=>t[key]||[]))
  const choices=values.filter(v=>v===d[key]||present.has(v))
  return choices.length?block(key,label,['全部',...choices]):''
 }).join('')
 const reopened=dialogType==='drawer'
 const scroll=reopened?modal.scrollTop:0
 const opened=new Set(reopened?[...modal.querySelectorAll('details[open]')].map(n=>n.dataset.section):[])
 const defaults=defaultFilters()
 const section=(title,keys,body)=>{
  const selected=keys.filter(k=>d[k]!==defaults[k]).map(k=>d[k]).filter(Boolean)
  return `<details class="filterGroup" data-section="${title}" ${opened.has(title)?'open':''}><summary>${title}<small>${esc(selected.join(' · '))}</small></summary>${body}</details>`
 }
 const total=filtered(d,true).length
 show('drawer',topbar('更多筛选')+`<div class="body">
 ${section('报名状态与出奖时间',['status','awardMonth','awardLevel','awardBasis'],block('status','报名状态',[...quickStatus,'报名已截止','未开始','有时间预估','已公布截止','时间未公布'])+resultControls(d))}
 ${section('参赛条件与组队',[...Object.keys(conditions),'size'],block('size','组队人数',['全部','可个人参赛','2 人','3 人','4 人','5 人','6 人以上'])+conditionFilters)}
 ${section('地区与范围',['region','scope'],block('scope','赛事范围',['全部',...(d.region==='全部地区'?[]:['仅本地']),'全国性','国际线上','跨省开放','省级','港澳地区'])+'<h3>参赛地区 · 同时包含全国性赛事</h3><label class="select region">'+ico('MapPin')+'<select id="drawerRegion">'+opts(['全部地区',...provinces],d.region)+'</select>'+ico('ChevronDown')+'</label>')}
 ${section('学科与方向',['group','tag'],block('group','学科分类',['全部',...Object.keys(groups)])+(d.group==='全部'?'<p>选定学科后可细分方向。</p>':block('tag',d.group+' · 细分方向',directionOptions(d))))}
 ${section('赛事类型与主办机构',['kind','org'],block('kind','赛事类别',['全部','学科竞赛','团学赛事','地方政府','社会赛事'])+block('org','主办机构',['全部','思政类',...(d.kind==='社会赛事'?['博物馆','文旅机构','大厂','企业']:d.kind==='地方政府'?['文旅机构','教育部门','共青团','博物馆']:organs)]))}
 ${section('收录来源与含金量',['label','value'],block('label','收录来源',['','本地收录','公开采集','含官网动态']).replace('data-val="" class="chip ','data-val="" aria-label="全部" class="chip ').replace('></button>','>全部</button>')+block('value','赛事含金量',quickValue)+'<p>'+recognitionHelp+'</p>')}
 </div><div class="modalBottom">${act('clearDrawer','重置条件','RotateCcw','text')}${act('apply','查看 '+total+' 项赛事','Check','btn primary')}</div>`)
 modal.scrollTop=scroll
}
const civic=x=>x.tags.some(t=>['思政教育','红色文化','乡村振兴','基层治理'].includes(t))

function locationBtn(){return `<button class="location" data-act="location">${ico('MapPin',17)}${esc(f.region==='全部地区'?'全国':f.region)} ${ico('ChevronDown',14)}</button>`}
function locationDrawer(){
 const list=['全部地区','重庆',...provinces.filter(v=>v!=='重庆')]
 show('drawer',topbar('选择参赛地区')+`<div class="body"><p>选定地区后展示当地、全国及有官方跨省报名依据的外地赛事。实际报名资格还需核对学校、年龄和身份。选择全国可浏览所有地区。</p>
 <h3>省份与地区</h3><div class="choices">${list.map(v=>act('loc',v==='全部地区'?'全国':v,'','chip '+(f.region===v?'selected':''),v)).join('')}</div>
 </div>`)
}

let folderId='',picking='',fromDetail=false
const folderBy=id=>db.folders?.find(t=>t.id===id)
const folderIcon=i=>`<span class="folderIcon tone${i%5}" aria-hidden="true"><i></i>${ico('Star',21)}</span>`
function collections(el){
 const folder=folderBy(folderId)
 if(!folder){
  folderId=''
  el.innerHTML=`<div class="sectionTop"><h1>我的报名</h1>${act('newFolder','新建文件夹','Plus','btn primary')}</div>
  <p class="privacy">收藏和计划仅在此浏览器保存。清除站点数据会丢失记录，请勿填写敏感信息。</p><div class="folderGrid">${db.folders.map((v,i)=>`<button class="folderTile" data-act="openFolder" data-id="${v.id}">${folderIcon(i)}<span><strong>${esc(v.name)}</strong><small>${v.items.length} 项赛事</small></span>${ico('ChevronRight')}</button>`).join('')}
  ${!db.folders.length?`<button class="folderTile firstFolder" data-act="newFolder">${folderIcon(0)}<span><strong>创建第一个文件夹</strong><small>仅保存在此浏览器</small></span>${ico('Plus')}</button>`:''}</div>`
  return
 }
 const saved=folder.items.map(eventBy).filter(x=>x&&(folderStage==='全部'||planOf(x.id).stage===folderStage)).sort((a,b)=>(pinSort==='节点紧迫优先'?nextDeadline(a)-nextDeadline(b):0)||(folder.registered?.[a.id]||0)-(folder.registered?.[b.id]||0))
 el.innerHTML=`<div class="sectionTop folderTop"><div>${act('openFolder','全部文件夹','FolderOpen','text')}<h1>${esc(folder.name)}</h1></div>
 <div>${act('renameFolder','重命名','','btn secondary',folder.id)}${folder.items.length?'':act('emptyFolder','删除空文件夹','','btn secondary',folder.id)}</div></div>
 <div class="pinTools"><select id="pinSort" aria-label="我的报名排序">${opts(['节点紧迫优先','先报名优先'],pinSort)}</select></div>
 ${folder.items.filter(id=>!eventBy(id)).map(id=>`<p>本期目录未收录 · ${esc(id)}　${act("dropExpired","移除记录","","text",id)}</p>`).join("")}
 ${folder.items.length?pillTabs('byStage',['全部',...stages],folderStage):''}
 ${!saved.length&&folder.items.length?emptyState('这个阶段暂无比赛'):saved.length?`<div class="cards savedCards">${saved.map(card).join('')}</div>`:'<div class="empty">'+ico('Star',37)+'<h3>还没有报名赛事</h3><button class="btn primary" data-nav="home">去赛事广场记录报名</button></div>'}`
}
function folderForm(folder){
 const picker=!!picking
 return `<form id="folderForm" data-folder="${folder?.id||''}">
 ${field('文件夹名称','name',folder?.name||'','text','required maxlength="32" autocomplete="off" placeholder="例如：秋季计划"')}
 <button type="submit" class="btn primary">${folder?'保存名称':picker?(planPick?'新建并加入计划':'新建并收藏'):'创建文件夹'}</button></form>`
}
function folderEditor(id=''){
 picking=''
 show('help',topbar(id?'重命名文件夹':'新建报名文件夹')+`<div class="body">${folderForm(folderBy(id))}<p id="error" role="alert"></p></div>`)
 $('#folderForm input').focus()
}
function pickFolder(id,row=null){
 planPick=row?{stage:'感兴趣',track:row.v.name,tasks:row.p.action,notes:[row.action,'预计备赛 '+row.p.low+'–'+row.p.high+' 天',...row.awards.slice(0,2).map(awardText),...row.unknown].join(' · ')}:null
 picking=id
 fromDetail=dialogType==='detail'
 const x=eventBy(id)
 show('help',topbar(row?'加入参赛计划':'收藏到文件夹')+`<div class="body"><h3>${esc(x.name)}</h3>
 ${row?`<p>将「${esc(row.v.name||x.name)}」和备赛建议保存为「感兴趣」。仅在此浏览器记录，不会提交官网报名。</p>`:`<p>星标会标为已报名，仅保存在此浏览器，不会提交或撤销官网报名。取消后移除所选文件夹中的记录和备赛计划，其他文件夹的记录不受影响。</p>`}
 <div class="folderChoices">${db.folders.map((v,i)=>{
  const has=v.items.includes(id)
  const planned=has&&['感兴趣','准备报名'].includes(v.plans?.[id]?.stage)
  if(planned&&!row)return `<div class="plannedChoice"><button data-act="markJoined" data-id="${v.id}">${folderIcon(i)}<strong>${esc(v.name)}</strong><span>计划中 · 标为已报名</span>${ico('Check')}</button>${act('unsaveIn','移除计划','','text',v.id)}</div>`
  return `<button ${has&&row?'disabled':''} data-act="${has?'unsaveIn':'saveIn'}" data-id="${v.id}">${folderIcon(i)}<strong>${esc(v.name)}</strong><span>${row?has?'已有记录':'加入计划':has?(v.plans?.[id]?.stage==='感兴趣'?'已计划 · 移除':'已收藏 · 移除'):'收藏并标为已报名'}</span>${ico(has?'Check':'Plus')}</button>`
 }).join('')}</div>${folderForm()}<p id="error" role="alert"></p></div>`)
 if(!db.folders.length)$('#folderForm input').focus()
}
async function folderAction(op,id,name){
 const eventId=picking,back=eventId&&fromDetail
 try{
  const result=saveFolder(roots,{op,folderId:id,name,eventId,plan:eventId&&planPick||undefined})
  const msg=op==='remove'?'已从「'+folderBy(id).name+'」移除':eventId?(planPick?'已加入参赛计划「':'已收藏到「')+(name||folderBy(id).name)+'」':op==='rename'?'名称已更新':op==='delete'?'已删除空文件夹':'已创建文件夹'
  if(!eventId&&op==='delete')folderId=''
  if(!eventId&&op==='rename')folderId=result.id
  if(eventId)screenPage=0
  planPick=null;picking='';modal.close();dialogType=''
  await reload(true)
  if(back&&eventBy(eventId))detail(eventId)
  toast(msg)
 }catch(err){if($('#error'))$('#error').textContent=err.message;else toast(err.message)}
}

let intelTab='近期更新',intelLimit=30,matchLimit=12,detailTab=0,folderStage='全部'
const choose=(label,name,values,value)=>`<label>${label}<select name="${name}">${opts(values,value)}</select></label>`
const pillTabs=(key,values,selected)=>`<div class="switcher">${values.map(v=>act(key,v,'','chip '+(selected===v?'selected':''),v)).join('')}</div>`
const emptyState=desc=>`<div class="empty">${ico('Search',34)}<h3>${esc(desc)}</h3></div>`
const planOf=id=>folderBy(folderId)?.plans?.[id]||{stage:'已报名'}
function planStrip(x){
 const p=planOf(x.id)
 return `<button class="progressStrip" data-act="manage" data-id="${esc(x.id)}"><span>${ico('Check',15)}${esc(p.stage)}</span>${p.deadline?'<small>交稿 '+esc(date(p.deadline))+'</small>':''}<b>管理进度 ›</b></button>`
}
function planForm(id){
 const folder=folderBy(folderId),p=planOf(id),x=eventBy(id)
 show('help',topbar('管理参赛进度')+`<form id="planForm" data-id="${esc(id)}"><div class="body">
 <p>${esc(folder.name)}　/　${esc(x.name)}</p>
 <div class="fields">${choose('当前进度','stage',stages,p.stage)}${field('作品提交时间（北京时间）','deadline',p.deadline,'datetime-local')}
 ${field('参赛组别 / 赛道','track',p.track)}${field('队友','members',p.members)}
 ${field('指导老师','mentor',p.mentor)}${field('任务分工','tasks',p.tasks)}</div>
 <label>备赛笔记<textarea name="notes" rows="4" maxlength="1500">${esc(p.notes)}</textarea></label>
 <p>记录单独保存在这个文件夹中。共用浏览器和同域页面也可读取，请勿填写密码或证件号码。</p>
 <span id="error" role="alert"></span></div><div class="modalBottom"><button type="submit" class="btn primary">保存进度</button></div></form>`)
}
async function submitPlan(form){
 try{
  const plan=Object.fromEntries(new FormData(form))
  saveFolder(roots,{op:'plan',folderId,eventId:form.dataset.id,plan})
  folderStage='全部';modal.close();await reload(true);toast('参赛进度已保存')
 }catch(e){$('#error').textContent=e.message}
}
let pref=null,bandView='全部',planRows=[],planPick=null

function assistant(el){
 const p=pref||{region:f.region,skills:[],budget:'',cap:''}
 planRows=planEvents(db.events,p,Date.now())
 const summary=[p.region,p.subject!=='不限'&&p.subject,p.major,p.grade!=='不限'&&p.grade,p.people&&p.people+' 人',p.cap!==''&&'人均 ≤ '+p.cap+' 元',p.budget!==''&&'整队 ≤ '+p.budget+' 元',p.days&&p.days+' 天',p.goal!=='不限'&&p.goal,p.venue!=='不限'&&p.venue,p.live&&'仅报名中',p.awardLevel!=='不限'&&p.awardLevel,p.awardMonth&&p.awardMonth+' 月底前',...p.skills].filter(Boolean)
 const list=planRows.filter(r=>bandView==='全部'||bands[r.band]===bandView)
 const empty=list.length?'':emptyState(planRows.length?'本组暂无比赛，可切换其他分组':'没有满足条件的赛道，可放宽时间、费用或地区限制')
 el.innerHTML=`<div class="smartHead planBanner"><div><small>智能选赛　/　${esc(p.region)}</small><h1>智能参赛规划器</h1><p>${pref?esc(summary.join(' · ')):'先看当地、全国及跨省开放的赛事，再按人数、预算和出奖月份缩小范围。'}</p></div>
 <div>${pref?act('forget','清除偏好','','text'):''} ${act('prefs',pref?'调整计划':'设置参赛目标','SlidersHorizontal','btn primary')}</div></div>
 <div class="planBands">${['全部',...bands].map((name,i)=>`<button data-act="chooseBand" data-id="${name}" aria-pressed="${bandView===name}" class="band${i}"><span>${name==='全部'?'全部候选':name}</span><b>${planRows.filter(r=>!i||r.band===i-1).length}</b></button>`).join('')}</div>
 <details class="planGuide"><summary>如何选出这些比赛</summary>按同一赛道核对资格、预算与出奖目标，每项比赛展示最匹配的赛道。省级及以上包含国家级。已过报名期且有本赛往年记录的项目会等待新公告。仅显示报名中可排除预测。<br>优先准备需要报名开放、匹配度至少 75% 且没有待核实项。时间紧张表示可投入天数或距交稿天数低于估算下限。资料缺失时保留提示，金额不明不按免费处理。匹配度按已填的报名状态、技能、专业、年级、人数、整队费用、天数和目标加权计算。含金量仅列可核对的资料。</details>
 <div class="matchGrid">${list.slice(0,matchLimit).map(({x,v,w,p,points,reasons,unknown,band,action,awards,onsite,share})=>`<article data-id="${esc(x.id)}" data-theme="${palette(x)[1]}" class="matchCard planCard">
 <div class="planLine"><span class="bucket band${band+1}">${bands[band]}</span>${compareButton(x)}</div>
 <div class="cardHead">${emblem(x)}<div class="heading"><button data-act="detail" data-id="${esc(x.id)}" class="title">${esc(x.name)}</button><small>${esc(v.name||x.edition)}</small></div>${star(x)}</div>
 <div class="planFacts"><div>预计备赛<b>${p.low}–${p.high} 天</b></div><div>含金量<b>${recognition(x).label}</b></div><div>报名费用<b>${esc(share===0?'免费':share!=null?'约 '+share+' 元/人':v.fee?feeText(v.fee):'未公布')}</b></div></div>
 <strong class="nextAction">${esc(action)}</strong>
 ${awards.length?'<p>'+esc(awardText(awards[0]))+'</p>':''}
 <p class="pass">${esc([...reasons,onsite!=='未说明'&&onsite,v.work.slice(0,3).join('、')].filter(Boolean).join(' · ')||'查看赛道参赛条件')}</p>
 ${unknown.length?'<p class="caution">'+esc(unknown.join(' · '))+'</p>':''}
 <div class="cardFoot">${act('detail','查看详情','ChevronRight','text',x.id)}${act('planPick','加入计划','Plus','btn secondary',x.id)}</div></article>`).join('')}</div>
 ${empty|| (list.length>matchLimit?act('nextMatch','显示更多推荐','','btn secondary moreMatch'):'')}`
}
function prefs(){
 const p=pref||{region:f.region,skills:[]}
 show('help',topbar('设置参赛目标')+`<form id="preferences"><div class="body">
 <div class="fields">${choose('所在地区','region',['全部地区',...provinces],p.region)}${choose('学科方向','subject',['不限',...Object.keys(groups)],p.subject)}
 ${choose('目标奖项（含更高级别）','awardLevel',['不限','市级','省级','国家级'],p.awardLevel)}${field('最晚出奖月份（含当月）','awardMonth',p.awardMonth,'month','min="'+zone(Date.now()).slice(0,7)+'"')}
 ${choose('结果时间依据','awardBasis',['全部','官方公布','往年预计'],p.awardBasis)}${choose('举办形式','venue',['不限','全程线上','线上初赛','线下'],p.venue)}
 ${field('参赛人数（含自己）','people',p.people,'number','min="1" max="999" placeholder="个人填 1"')}${field('可投入天数','days',p.days,'number','min="1" max="365" placeholder="如 7"')}
 ${field('人均报名费上限（元）','cap',p.cap,'number','min="0" step="0.01" placeholder="团队费用按人数均摊"')}${field('全队报名费上限（元）','budget',p.budget,'number','min="0" step="0.01" placeholder="免费填 0"')}
 ${field('专业或方向','major',p.major,'text','maxlength="36" placeholder="如会计、计算机"')}${choose('本科年级','grade',['不限','大一','大二','大三','大四','大五'],p.grade)}</div>
 ${choose('参赛目标','goal',['不限','锻炼能力','冲击国奖','积累作品集'],p.goal)}
 ${checked('只看当前明确开放报名的赛道','live',p.live)}
 <h3>擅长的技能</h3><div class="pickSkills">${Object.keys(skills).map(k=>`<label><input type="checkbox" name="skills" value="${esc(k)}" ${p.skills.includes(k)?'checked':''}><span>${esc(k)}</span></label>`).join('')}</div>
 <p>填写出奖目标后，只保留有相应依据的赛道。偏好仅本次页面有效，计划仅存于此浏览器。</p></div>
 <div class="modalBottom"><button class="btn primary" type="submit">生成参赛计划</button></div></form>`)
}
const compared=new Map()
function compareButton(x){
 const on=compared.has(x.id)
 return `<button class="compareBtn" data-act="compare" data-id="${esc(x.id)}" aria-pressed="${on}">${ico(on?'Check':'Plus',14)}${on?'已选':'对比'}</button>`
}
function comparisonBar(){
 const bar=$('#compareBar')
 for(const id of compared.keys())if(!eventBy(id))compared.delete(id)
 bar.hidden=!compared.size
 document.body.classList.toggle('hasCompare',!!compared.size)
 bar.innerHTML=`<b>赛事对比　${compared.size} / 5</b><div>${[...compared.keys()].map(id=>`<button data-act="compare" data-id="${esc(id)}" title="移除 ${esc(eventBy(id).name)}"><span>${esc(eventBy(id).name)}</span>${ico('X',14)}</button>`).join('')}</div>${act('clearCompare','清空','','text')}<button class="btn primary" data-act="compareOpen" ${compared.size<2?'disabled':''}>${compared.size<2?'再选一项':'开始对比'}</button>`
 for(const btn of document.querySelectorAll('.compareBtn')){
  const x=eventBy(btn.dataset.id)
  if(x)btn.outerHTML=compareButton(x)
 }
}
function compareToggle(id){
 if(compared.has(id))compared.delete(id)
 else{
  if(compared.size>=5){toast('最多同时对比 5 项赛事');return}
  const x=eventBy(id)
  const track=page==='smart'?planRows.find(r=>r.x.id===id)?.v.name:''
  compared.set(id,track||current(x).name)
 }
 comparisonBar()
 if(dialogType==='compare')compared.size>=2?compareOpen():modal.close()
}
function compareOpen(){
 const region=page==='smart'&&pref?pref.region:f.region
 const rows=[...compared].map(([id,name])=>{
  const x=eventBy(id),options=variants(x)
  return trackFacts(x,options.find(t=>t.name===name)||options[0],region,Date.now(),page==='smart'&&pref?{people:pref.people}:{})
 })
 const showAwards=(r,level)=>r.awards.filter(a=>a.level===level).map(a=>a.when+' · '+a.basis+(a.region?' · '+a.region:'')).join(' / ')
 const fees=rows.map(r=>r.v.fee).filter(Boolean)
 const sameUnit=fees.every(a=>a.currency!=='USD')&&!(fees.some(a=>a.team)&&fees.some(a=>a.person))
 const row=(label,fn,metric)=>{
  if(!rows.some(r=>fn(r)&&fn(r)!=='未说明'))return ''
  const values=metric?rows.map(metric).filter(Number.isFinite):[]
  const min=Math.min(...values)
  return `<tr><th>${label}</th>${rows.map(r=>`<td class="${metric&&values.length>1&&metric(r)===min&&min<Math.max(...values)?'best':''}">${esc(fn(r)==='未说明'?'—':fn(r)||'—')}</td>`).join('')}</tr>`
 }
 show('compare',topbar('赛事横向对比')+`<div class="body"><p>${esc(region)}　·　可逐列切换赛道。绿色标出可比项目中最低费用、较短备赛周期和最早出奖月份。空白项暂无可靠依据。</p>
 <div class="compareWrap"><table><thead><tr><th>对比项目</th>${rows.map(({x,v})=>`<th data-theme="${palette(x)[1]}">${act('compare','移除','X','only',x.id)}<button class="text" data-act="detail" data-id="${esc(x.id)}">${esc(x.name)}</button>
 ${variants(x).length>1?`<select data-branch="${esc(x.id)}" aria-label="${esc(x.name)}赛道">${opts(variants(x).map(t=>t.name),v.name)}</select>`:'<small>'+esc(v.name||'统一安排')+'</small>'}</th>`).join('')}</tr></thead>
 <tbody>
 ${row('报名安排',r=>r.w.target?'据往年预计 '+r.w.target:r.w.status==='未开始'?'待新公告':r.w.status+(r.v.end?' · '+day(r.v.end)+' 截止':r.v.start?' · '+day(r.v.start)+' 起':''))}
 ${row('报名费用',r=>r.v.fee?feeText(r.v.fee):'',sameUnit?r=>r.v.fee?.free?0:r.v.fee?.person||r.v.fee?.team:null)}
 ${row('组队人数',({v})=>v.min&&v.max?(v.min===v.max?v.min:v.min+'–'+v.max)+' 人':v.min?'至少 '+v.min+' 人':v.max?'至多 '+v.max+' 人':v.form.join(' / '))}
 ${row('省级出奖',r=>showAwards(r,'省级'),r=>Date.parse(r.awards.find(a=>a.level==='省级')?.when))}
 ${row('国家级出奖',r=>showAwards(r,'国家级'),r=>Date.parse(r.awards.find(a=>a.level==='国家级')?.when))}
 ${row('预计备赛',r=>r.p.low+'–'+r.p.high+' 天',r=>r.p.low)}
 ${row('含金量依据',r=>esc([...recognition(r.x).tags,r.x.listScope].filter(Boolean).join(' · ')))}
 ${row('参赛要求',r=>[r.v.cross,r.v.entry,r.v.major,r.v.teacher&&'导师'+r.v.teacher].filter(Boolean).join(' · '))}
 ${row('AI 使用',r=>r.v.ai)}
 ${row('比赛形式',r=>r.onsite)}
 ${row('提交材料',r=>r.v.work.join('、'))}
 ${row('交稿截止',r=>r.due)}
 <tr><th>赛事链接</th>${rows.map(({x})=>'<td>'+link(x.site,'打开官网')+'</td>').join('')}</tr>
 </tbody></table></div></div>`)
}
function archivePane(x){
 const rows=resourcesFor(x,f.region)
 const years=new Map()
 for(const r of rows){
  const year=(r.title+' '+r.meta).match(/20\d\d/)?.[0]
  if(year){if(!years.has(year))years.set(year,[]);years.get(year).push(r)}
 }
 return `${years.size?'<h3>历届档案</h3>'+[...years.keys()].sort().reverse().map(y=>'<details class="yearBox"><summary>'+y+' 年</summary><div class="news">'+years.get(y).map(t=>link(t.url,t.title)).join('')+'</div></details>').join(''):''}<h3>赛事资料库</h3><p>按官方文件和公告整理，历届文件请核对适用届次。</p>
 ${resourceKinds.map(kind=>{
 const set=rows.filter(t=>t.kind===kind)
 return set.length?`<section class="resourceGroup"><h4>${kind}</h4>${set.map(t=>`<div>${link(t.url,t.title)}<small>${esc(t.meta)}</small></div>`).join('')}</section>`:''
 }).join('')||'<p>暂未收集到独立的资料链接。</p>'}${link(x.site,'前往官网查阅')}`
}
let libraryType='全部',libraryQuery=''
function libraryResults(){
 const q=normalizeNotice(libraryQuery.trim()).toLowerCase()
 const rows=db.events.filter(x=>eligible(x,f)).flatMap(x=>resourcesFor(x,f.region).filter(t=>(libraryType==='全部'||t.kind===libraryType)&&normalizeNotice([x.name,...(x.aliases||[]),t.title,t.meta].join(' ')).toLowerCase().includes(q)).map(t=>({...t,x})))
 const unique=[...new Map(rows.map(t=>[t.url,t])).values()]
 return `<p>共 ${unique.length} 份资料　·　${esc(f.region)}可参与的赛事</p>${unique.slice(0,intelLimit).map(t=>`<div class="documentRow"><small>${esc(t.kind)}<br>${esc(t.meta)}</small>${link(t.url,t.title)}${act('archive',t.x.name,'ChevronRight','text',t.x.id)}</div>`).join('')||emptyState('暂无符合条件的资料')}${unique.length>intelLimit?act('moreIntel','查看更多资料','','btn secondary moreMatch'):''}`
}
function libraryPanel(){
 return `<div class="suiteBox library"><div class="fields"><input id="resourceSearch" aria-label="搜索资料" value="${esc(libraryQuery)}" placeholder="搜索赛事、文件名称或年份"><select id="resourceKind" aria-label="资料类型">${opts(['全部',...resourceKinds],libraryType)}</select></div><div id="resourceList">${libraryResults()}</div></div>`
}
function intelligence(el){
 const library=intelTab==='赛事资料库'
 const feed=['近期更新','我的关注'].includes(intelTab)
 const list=library||feed?[]:radar(db.events.filter(x=>eligible(x,f)),intelTab)
 const hint={'即将发布':'按连续两年同期报名推算未来三个月的报名月份，公告日期待确认。','开放报名':'按开放时间从近到远排列，已截止的赛道自动移出。','即将截止':'未来七天内截止的报名及投稿，按最早截止的赛道排列。'}
 el.innerHTML=`<div class="smartHead"><div><h1>赛事情报</h1><p>${db.report.live?'公开采集 · '+stamp(db.report.at):'离线目录'}　以当届官方公告为准</p></div>${locationBtn()}</div>

 <div class="suiteBox">${pillTabs('radarTab',['近期更新','我的关注','赛事资料库',...radarTabs],intelTab)}<p>${feed?'关注提醒保存在本机，打开网站即可查看。':hint[intelTab]||'可按材料类型、赛事和年份检索。点击标题打开原文，点击赛事查看全部资料。'}</p></div>`
 if(feed){el.insertAdjacentHTML('beforeend',changeFeed(roots,intelTab==='我的关注'));return}
 if(library){el.insertAdjacentHTML('beforeend',libraryPanel());return}
 el.insertAdjacentHTML('beforeend',`
 <div class="bulletin">${list.slice(0,intelLimit).map(({x,note,url})=>`<div class="bullet">${emblem(x)}<button data-act="detail" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><small>${esc(note)}</small></button>${url?link(url,'公告'):badgeStatus(current(x))}${star(x)}</div>`).join('')||emptyState('当前地区暂时没有这类动态')}</div>${list.length>intelLimit?act('moreIntel','查看更多动态','','btn secondary moreMatch'):''}`)
}
function extraRank(el,pool){
 const rows=practical(pool,mode,Date.now())
 if(ascending)rows.reverse()
 const help={free:'有免费赛道即可列入，其他赛道可能收费。',solo:'仅收录明确允许个人参加的赛事。',online:'仅收录明确全程线上的赛事，线上报名不等于线上比赛。',newest:'只使用已记录的官方发布日期，缺少日期时不参与排名。',prize:'按已核实或公告提取的人民币单项现金奖排序。排除总奖池与实物。查看详情可核对届次和奖项。',easy:'按预计备赛天数下限从短到长排列。实际耗时取决于队伍经验。'}
 const ordered=['free','solo','online','easy'].includes(mode)
 el.innerHTML=`<div class="rankPanel">${rankTabs()}<div class="ranktools"><h2>${rows.length} 项赛事</h2>${act('reverse',ordered?(ascending?'截止较晚优先':'近期截止优先'):mode==='newest'?(ascending?'最早优先':'最新优先'):ascending?'从低到高':'从高到低','ArrowDownUp','btn secondary')}</div><p>${help[mode]} ${ordered?'按截止时间排序，往届仅供参考。':''}</p></div>
 <div class="rankList">${rows.map(({x,label,sub},i)=>`<button class="rankline" data-act="detail" data-id="${esc(x.id)}"><b class="place p${i+1}">${i+1}</b>${emblem(x)}<div class="heading">${esc(x.name)}<small>${esc(sub)}</small></div>${badgeStatus(current(x))}<strong>${esc(label)}</strong>${ico('ChevronRight')}</button>`).join('')||emptyState('暂无可核实的排名记录')}</div>`
}
function rankTabs(){
 return `<div class="ranktabs">${Object.entries({value:'含金量依据',fee:'报名费榜',start:'即将开放报名',end:'近期截止',...otherRanks}).map(([k,v])=>act('rank',v,'','btn '+(mode===k?'primary':''),k)).join('')}</div>`
}

reload().then(()=>{
 const id=new URLSearchParams(location.search).get('event')
 if(id&&eventBy(id)){detail(id);history.replaceState(null,'',location.pathname)}
}).catch(()=>{$('#results').textContent='赛事数据加载失败，请稍后刷新页面。'})
