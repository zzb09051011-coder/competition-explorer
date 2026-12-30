import {byLink,nameKey,namesOf} from './intake.js'
import {stages,conditions} from './advisor.js'
import {cards,provinces,instant} from './model.js'

const prefix='competition-explorer:v1:'
export const folderKey=prefix+'folders'
export function setting(key, fallback){
 try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}
}
export function persist(key,value){
 try{localStorage.setItem(prefix+key,JSON.stringify(value))}
 catch{throw Error('无法写入此浏览器，请允许本地存储或检查可用空间。')}
}

export function readFolders(){
 let value
 try{value=localStorage.getItem(folderKey)}catch{throw Error('浏览器禁用了本地存储，收藏不可用。')}
 try{
  const folders=JSON.parse(value??'[]')
  if(!Array.isArray(folders)||folders.some(f=>!f||typeof f.name!=='string'||!/^[a-f0-9-]{36}$/.test(f.id)||
   !Array.isArray(f.items)||f.items.some(id=>typeof id!=='string'||!/^[-\w]+(?:~[A-Za-z0-9_.!()*%~-]+)?$/.test(id))))throw Error()
  return folders
 }catch{throw Error('无法读取本地收藏。已保留原数据，暂停写入。')}
}

export function saveFolder(events,body){
 const db={events,folders:readFolders()}
 const result=updateFolders(db,body)
 persist('folders',db.folders)
 return result
}
export function updateFolders(db,{op,folderId,name,eventId,plan}){
 const folder=db.folders.find(t=>t.id===folderId)
 if(!folder&&op!=='create')throw Error('文件夹已不存在，请刷新')
 if(op!=='remove'&&(eventId||op==='add'||op==='plan')){
  if(!db.events.some(t=>cards(t).some(c=>c.id===eventId)))throw Error('找不到这项赛事')
 }
 const suggested=eventId&&plan?.stage==='感兴趣'&&['add','create'].includes(op)
 if(suggested&&folder?.items.includes(eventId))throw Error('此文件夹已有该赛事，原有进度已保留')
 let id=folderId
 if(op==='create'||op==='rename'){
  const title=String(name??'').trim().replace(/\s+/g,' ')
  if(!title||title.length>32)throw Error('请输入 1 至 32 个字的文件夹名称')
  if(db.folders.some(t=>(op==='create'||t!==folder)&&t.name.toLowerCase()===title.toLowerCase()))throw Error('这个名字已使用，请换一个名称')
  if(op==='create'){
   id=crypto.randomUUID()
   db.folders.push({id,name:title,items:eventId?[eventId]:[],registered:eventId?{[eventId]:Date.now()}:{}})
  }else folder.name=title
 }else if(op==='add'){
  if(!folder.items.includes(eventId)){folder.items.unshift(eventId);folder.registered??={};folder.registered[eventId]=Date.now()}
 }else if(op==='plan'){
  if(!folder.items.includes(eventId)||!stages.includes(plan?.stage))throw Error('请选择已报名的比赛和有效进度')
  const date=String(plan.deadline||'')
  if(date&&(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(date)||!Number.isFinite(Date.parse(date+'Z'))||new Date(date+'Z').toISOString().slice(0,16)!==date))throw Error('请检查作品截止时间')
  const fields=Object.fromEntries(['members','mentor','tasks','notes','track'].map(k=>[k,String(plan[k]??'').trim().slice(0,1500)]))
  folder.plans??={}
  folder.plans[eventId]={stage:plan.stage,deadline:date,...fields,updated:Date.now()}
 }else if(op==='remove'){
  if(folder.plans)delete folder.plans[eventId]
  if(folder.registered)delete folder.registered[eventId]
  folder.items=folder.items.filter(v=>v!==eventId)
 }else if(op==='delete'){
  if(folder.items.length)throw Error('只能删除空文件夹')
  db.folders=db.folders.filter(t=>t!==folder)
 }else throw Error('未知报名操作')
 if(suggested){
  const target=db.folders.find(v=>v.id===id)
  target.plans??={}
  target.plans[eventId]={stage:'感兴趣',track:String(plan.track||'').slice(0,180),tasks:String(plan.tasks||'').slice(0,500),notes:String(plan.notes||'').slice(0,900),updated:Date.now()}
 }

 return {id}
}

export const entryKey=prefix+'entries'
function publicLink(value){
 if(!value)return ''
 try{
  const u=new URL(value)
  if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port||!/\.[a-z]{2,}$/i.test(u.hostname)||/[?&](?:token|password|key|signature|secret)=/i.test(u.href))throw Error()
  return u.href
 }catch{throw Error('请填写不含凭据的公开 HTTP 或 HTTPS 网址')}
}
function localEntry(raw){
 const url=publicLink
 if(!/^personal-[a-f0-9-]{36}$/.test(raw.id))throw Error('记录编号无效')

 const str=(v,len=200)=>String(v??'').trim().slice(0,len)
 const req=(v,label)=>{const t=str(v);if(!t)throw Error('请填写'+label);return t}

 function window(o){
  const start=str(o.start),end=str(o.end)
  for(const s of [start,end]){
   if(s&&(!/^20\d\d-\d\d-\d\d(?:T\d\d:\d\d)?$/.test(s)||!Number.isFinite(instant(s))||new Date(instant(s)+28800000).toISOString().slice(0,s.length)!==s))throw Error('日期格式无效')
  }
  if(instant(start)>instant(end,true))throw Error('截止时间不能早于报名开始')
  return {start,end}
 }
 function fee(f){
  if(!f||!f.person&&!f.team&&!f.free)return null
  if(f.free&&(f.person||f.team))throw Error('免费与收费不能同时填写')
  const amount=v=>{
   if(!v)return null
   if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(v)||+v<=0)throw Error('金额需为正数')
   return +v
  }
  return {currency:f.currency==='USD'?'USD':'CNY',free:!!f.free,person:amount(f.person),team:amount(f.team),source:url(f.source)||url(raw.source)||url(raw.site),note:str(f.note)}
 }
 let awards=null
 if(raw.total||raw.winners||raw.awardSource){
  const total=Number(raw.total),winners=Number(raw.winners)
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(winners)||total<1||winners<0||winners>total||raw.winners===''||!raw.awardSource)throw Error('请核对参赛数、获奖数和统计依据')
  awards={total,winners,note:str(raw.awardNote),source:url(raw.awardSource)}
 }
 let prize=null
 if(raw.prizeAmount){
  if(!Number.isSafeInteger(+raw.prizeAmount)||+raw.prizeAmount<=0||!raw.prizeSource)throw Error('请填写人民币单项奖金及依据链接')
  prize={amount:+raw.prizeAmount,source:url(raw.prizeSource),note:req(raw.prizeNote,'奖项名称和届次'),manual:true}
 }
 const published=str(raw.published)
 if(published&&(!/^20\d\d-\d\d-\d\d$/.test(published)||!Number.isFinite(Date.parse(published))||new Date(published).toISOString().slice(0,10)!==published||instant(published)>Date.now()))throw Error('请核对官方发布日期')
 const w=window(raw)
 const tracks=raw.tracks.slice(0,100).map(t=>({fee:fee(t.fee),split:!!t.split,name:req(t.name,'赛道名称'),tip:str(t.tip,1800),team:str(t.team),...window(t)}))
 for(const t of tracks)window({start:t.start||w.start,end:t.end||w.end})
 if(new Set(tracks.map(t=>t.name)).size!==tracks.length)throw Error('同一赛事的组别名称须唯一')
 if(!raw.site)throw Error('请填写官网链接')
 const tags=[...new Set(raw.tags.map(s=>str(s,30)).filter(Boolean))].slice(0,40)
 if(raw.nationalAccess&&!raw.accessSource)throw Error('请提供公告中允许跨省参赛的依据链接')
 const rank=raw.rank?Number(raw.rank):''
 if(rank&&(!Number.isInteger(rank)||rank<1||rank>99999))throw Error('排名应为正整数')
 if(rank&&!raw.rankSource)throw Error('请填写排名依据链接')
 const min=Number(raw.min)||null,max=Number(raw.max)||null
 if([min,max].some(t=>t!==null&&(!Number.isInteger(t)||t<1||t>9999))||min&&max&&min>max)throw Error('请检查组队人数范围')
 const kind=['社会赛事','地方政府','团学赛事'].includes(raw.kind)?raw.kind:'学科竞赛'
 const profile=[str(raw.intro,1500),min,max,str(raw.mentor),str(raw.teamRule)]

 if(!tags.length)throw Error('请至少选择一个学科或填写标签')
 const rules={}
 for(const [key,[, ...options]] of Object.entries(conditions)){
  const value=raw['rule_'+key]
  if(options.includes(value))rules[key]=value
 }
 const site=url(raw.site)
 return {id:raw.id,personal:true,site,source:url(raw.source)||site,accessSource:url(raw.accessSource),
  name:req(raw.name,'赛事名称'),aliases:Array.isArray(raw.aliases)?raw.aliases.map(s=>str(s)).filter(Boolean).slice(0,12):[],organizer:req(raw.organizer,'主办方'),edition:str(raw.edition),kind,
  province:provinces.includes(raw.province)?raw.province:'全国',orgs:raw.orgs.map(v=>str(v,40)),
  profile,tracks,tags,guide:str(raw.guide,3000),fee:fee(raw.fee),nationalAccess:!!raw.nationalAccess,
  rank,rankLabel:str(raw.rankLabel),rankSource:url(raw.rankSource),conditions:rules,finished:!!raw.finished,
  focus:!!raw.focus,published,awards,prize,...w}
}
function stored(){
 try{
  const rows=JSON.parse(localStorage.getItem(entryKey)??'[]')
  if(!Array.isArray(rows))throw Error()
  rows.forEach(localEntry)
  return rows
 }catch{throw Error('无法读取自录赛事，请检查此浏览器的本地存储。原数据已保留。')}
}
export function personalEvents(){
 return stored().map(localEntry)
}
export function savePersonal(raw,events){
 const list=stored()
 if(raw.id&&!list.some(r=>r.id===raw.id))throw Error('自录赛事已移除')
 const data={...raw,id:raw.id||'personal-'+crypto.randomUUID()}
 const old=list.find(x=>x.id===data.id)
 data.aliases=[...new Set([old?.name,...(old?.aliases||[]),...(raw.aliases||[])].filter(s=>s&&nameKey(s)!==nameKey(data.name)))].slice(0,12)
 const item=localEntry(data)
 const others=[...events,...list].filter(x=>x.id!==item.id)
 if(others.some(x=>x.province===item.province&&namesOf(x).includes(nameKey(item.name))))throw Error('该地区已收录同名或曾用名赛事，请打开已有条目')
 if(!old||old.site!==item.site){
  const matches=byLink(others,item.site)
  if(matches.length&&(!raw.source||byLink(matches,item.source).length))throw Error('此网址已收录，请更新已有条目。同一官网的不同比赛请提供独立公告链接')
 }
 delete data.noticeText
 persist('entries',[data,...list.filter(r=>r.id!==item.id)])
 return item.id
}
export function removePersonal(id){
 persist('entries',stored().filter(r=>r.id!==id))
}
