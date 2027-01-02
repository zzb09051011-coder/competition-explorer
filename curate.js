import {attachFacts} from './track-notices.js'
import {classify} from './refresh.js'
import {resourceType} from './web/resources.js'
import {instant,zone} from './web/model.js'
import {nameKey,officialURL} from './web/intake.js'
import {setTimeout as sleep} from 'node:timers/promises'

const risk=/保获奖|保奖(?:班|套餐)|付费保过|交费即获奖|缴费即获奖|付费领证|花钱买证|买证书|证书代办|获奖包过|投票排名|集赞赢|拉票赛/
const practice=/练习赛|月赛|训练营|集训营|校内赛|(?<!高)校赛(?!道)|娱乐赛|周赛|模拟赛|打卡赛|基础训练|Practice|Training/i
// A listing or a paid entry is insufficient evidence either way. Only reviewed inputs can expand the public catalogue.
const special=new Map([['design-2574','中国传统文化创意设计'],['design-2523','筑梦丝路AI专项赛'],['design-2521','天空盒游戏叙事专项赛']])
export function decision(x,base,approved=[]){
 if(!x.name||!x.source||!x.site||risk.test(x.name))return '拒收'
 if(base?.number&&base.site===x.site&&base.name===x.name)return '保留'
 if(practice.test(x.name))return '训练或校内'
 if(base)return '保留'
 if(!x.organizer||/待核实|待确认/.test(x.organizer))return '待核对'
 if(x.feedId==='design'&&special.has(x.id)&&x.site==='https://www.cdec.org.cn/articleDetail/'+x.id.slice(7)&&
    nameKey(x.name)===nameKey('中国好创意 · '+special.get(x.id)))return '保留'
 if(approved.some(s=>s.id===x.id&&s.url===x.site&&s.organizer===x.organizer&&s.approvedNames?.some(n=>nameKey(n)===nameKey(x.name))))return '保留'
 return '待核对'
}
const problem=x=>!x.organizer||/待核实|待确认/.test(x.organizer)
export function curate(site,input,approved){
 const {report}=site,base=new Map(input.map(x=>[x.id,x]))
 const quality={excluded:0,held:0,archived:[],organizers:[],dates:[]}
 report.quality=quality
 site.events=site.events.filter(x=>{
  const known=base.get(x.id)
  const why=decision(x,known,approved)
  if(why!=='保留'){
   const key=why==='待核对'?'held':'excluded'
   quality[key]++
   if(known){
    report.base--
    if(why!=='拒收')quality.archived.push({id:known.id,name:known.name,site:known.site})
   }else{
    const origin=report.sources.find(t=>t.id===x.feedId)
    if(!origin?.added)throw Error('无法核对新增来源数量')
    origin.added--;origin[key]=(origin[key]||0)+1
    if(origin.id.startsWith('official-'))origin.change='已解析，暂不进入目录'
   }
   return false
  }
  if(problem(x))quality.organizers.push(x.id)
  if(x.start&&x.end&&instant(x.start)>instant(x.end,true)||/截稿时间有差异/.test(x.accessNote))quality.dates.push(x.id)
  return true
 })
 for(const s of report.sources){
  if(s.leads)s.leads=s.leads.filter(t=>!risk.test(t.title)&&!practice.test(t.title))
 }
 return site
}

// Carry forward only bounded, typed public history. Do not import a previous event object.
const day=86400000
const safeText=v=>typeof v==='string'&&v.length>0&&v.length<=128&&!/[<>@\\=\x00-\x1f]|\d{9}|电话|联系|微信|登录|密码|cookie|token|secret|gh[pousr]_/i.test(v)
const dateOK=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d(?:T\d\d:\d\d)?$/.test(v)&&Number.isFinite(instant(v))&&zone(instant(v)).slice(0,v.length)===v
const newsHosts=new Set(['www.mcm.edu.cn','jsjds.blcu.edu.cn','xkjszx.nwafu.edu.cn'])
const linksOf=x=>[...(x.news||[]),...(x.bulletins||[])]
export function track(site,previous){
 const now=site.report.at
 if(!now)return
 const at=previous?.report?.at
 const prior=Number.isSafeInteger(at)&&at<=now&&Array.isArray(previous.events)?new Map(previous.events.map(x=>[x.id,x])):new Map()
 for(const x of site.events){
  const old=prior.get(x.id)
  const history=new Map()
  const add=r=>{
   if(!safeText(r?.title)||typeof r.url!=='string'||!resourceType(r.title,r.url))return
   try{
    const u=new URL(officialURL(r.url))
    if(!newsHosts.has(u.hostname)||u.search||!/^\/(?:html_cn\/node\/[a-f0-9]{32}\.html|info\/1041\/\d+\.htm|sstz\/[a-f0-9]{32}\.htm)$/.test(u.pathname))return
    history.set(u.href,{url:u.href,title:r.title})
   }catch{}
  }
  for(const r of [...(x.savedNews||[]),...linksOf(x)])add(r)
  if(old){
   for(const r of linksOf(old))add(r)
   if(Array.isArray(old.savedNews))for(const r of old.savedNews)add(r)
  }
  if(history.size)x.savedNews=[...history.values()].slice(0,40)
  if(!old)continue
  const changes=[]
  const record=(kind,before,after)=>{
   if(before!==after&&safeText(before)&&safeText(after))changes.push({at:now,kind,before,after})
  }
  if(!x.retainedAt&&!x.nameRetainedAt){
   record('更名',old.name,x.name)
   record('届次',old.edition,x.edition)
   if(typeof old.site==='string'&&URL.canParse(old.site)&&old.site!==x.site)record('官网',new URL(old.site).hostname,new URL(x.site).hostname)
   if(!x.rounds){
    if(dateOK(x.end))record(x.dateType==='征集'?'截稿':'报名截止',dateOK(old.end)?old.end:'未记录',x.end)
    if(dateOK(x.start))record('报名开始',dateOK(old.start)?old.start:'未记录',x.start)
   }
   if(!x.newsAt&&!x.bulletinAt){
    const past=[...linksOf(old),...(old.savedNews||[])]
    for(const t of linksOf(x)){
     const prior=past.find(a=>a.url===t.url)
     if(!prior&&changes.some(c=>c.after===t.title))continue
     if(!prior&&old.changes?.some(c=>c.kind==='新增公告'&&c.after===t.title))continue
     if(!prior&&(!old.news&&x.news?.includes(t)&&previous.report.sources?.some(s=>s.id===x.id&&!s.ok)))continue
     record(prior?'公告标题':'新增公告',prior?.title||'未记录',t.title)
    }
   }
   for(const r of x.rounds||[]){
    const prior=old.rounds?.find(t=>t.site===r.site)
    if(!prior&&r.seen===now&&instant(r.end,true)>=now)record('新增场次','未记录',r.year+' 年 '+r.label+' · '+r.start+' 至 '+r.end)
    if(prior&&dateOK(prior.start)&&dateOK(prior.end))record('场次时间',prior.start+' 至 '+prior.end,r.start+' 至 '+r.end)
   }
   for(const t of x.stages||[]){
    const prior=old.stages?.find(a=>a.name===t.name&&a.track===t.track&&a.region===t.region)
    const describe=s=>s&&[s.name,s.start,s.end,s.period].filter(Boolean).join(' ')
    if(t.source&&(t.start||t.end||t.period))record('赛程',describe(prior)||'未记录',describe(t))
   }
  }
  if(Array.isArray(old.changes))for(const c of old.changes.slice(0,20)){
   if(!['更名','届次','官网','报名开始','报名截止','截稿','新增公告','公告标题','新增场次','场次时间','赛程'].includes(c?.kind)||!Number.isSafeInteger(c.at)||c.at>at||c.at<now-5*366*day||!safeText(c.before)||!safeText(c.after))continue
   changes.push({at:c.at,kind:c.kind,before:c.before,after:c.after})
  }
  if(changes.length)x.changes=changes.slice(0,20)
  const cycles=[]
  for(const c of [old,...(Array.isArray(old.cycles)?old.cycles:[])]){
   if(!c||!dateOK(c.start)||!dateOK(c.end)||instant(c.end,true)>=now||instant(c.start)>instant(c.end,true)||c.start===x.start||c.dateType==='征集'||c.irregular||c.tracks?.some?.(t=>t.start||t.end))continue
   try{
    const source=officialURL(c.source)
    if(new URL(source).hostname!==new URL(x.source).hostname||cycles.some(t=>t.start===c.start))continue
    cycles.push({start:c.start,end:c.end,source})
   }catch{}
  }
  if(cycles.length)x.cycles=cycles.slice(0,8)
 }
}

const indexes=[
 ['赛题','https://www.mcm.edu.cn/html_cn/block/8579f5fce999cdc896f78bca5d4f8237.html'],
 ['获奖名单','https://www.mcm.edu.cn/html_cn/block/018500ec1a6bd8c7e9997133def2b590.html']
]
export function archiveRows(html,kind){
 const rows=new Map()
 for(const m of html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["'][^>]*>([^<]{4,120})<\/a>/gi)){
  const t=m[2].trim()
  if(!/^20\d\d年?高教社杯全国大学生数学建模竞赛(?:赛题|获奖名单)$/.test(t)||!t.endsWith(kind))continue
  let url
  try{url=new URL(m[1],indexes[0][1])}catch{continue}
  if(url.origin!=='https://www.mcm.edu.cn'||url.username||url.password||url.search||url.hash||!/^\/html_cn\/node\/[a-f0-9]{32}\.html$/i.test(url.pathname))continue
  rows.set(url.href,{url:url.href,title:t})
 }
 return [...rows.values()].slice(0,10)
}
export async function collectArchives(site,request){
 const parent=site.report.sources.find(s=>s.id==='mcm')
 const x=site.events.find(x=>x.id==='mcm')
 if(!parent?.ok||!x)return
 for(const [kind,url] of indexes){
  const entry={id:'mcm-'+(kind==='赛题'?'exam':'results'),name:'数学建模 · '+kind,url,kind:'历届档案',ok:false,count:0}
  site.report.sources.push(entry)
  try{
   await sleep(3100)
   const rows=archiveRows(await request(url),kind)
   if(!rows.length){entry.reason='未识别到有效档案';continue}
   x.news??=[]
   for(const r of rows)if(!x.news.some(t=>t.url===r.url))(x.savedNews??=[]).push(r)
   entry.count=rows.length;entry.ok=true
  }catch{
   entry.reason='档案页访问失败，暂停本站后续请求'
   break
  }
 }
}

// Only visit previously reviewed catalogue URLs. Old snapshots never determine request targets.
const states=['响应正常','失效','待核对','已修复','访问受限','网络异常']
const verifiedPath=/^\/[A-Za-z0-9_./%-]{1,185}$/
async function probe(url){
 const response=await fetch(url,{credentials:'omit',redirect:'manual',signal:AbortSignal.timeout(7500)})
 const code=response.status
 try{
  if(code!==200)return {code,location:response.headers.get('location')}
  if(!/text\/html/i.test(response.headers.get('content-type')||''))return {code}
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let html=''
  try{while(html.length<64000){
   const {value,done}=await reader.read()
   if(done)break
   html+=decoder.decode(value,{stream:true})
  }}finally{await reader.cancel().catch(()=>{})}
  const title=html.match(/<title[^>]*>([^<]{1,160})/i)?.[1]?.trim()||''
  const body=html.replace(/<(?:script|style|head)\b[^>]*>[\s\S]*?<\/(?:script|style|head)>/gi,' ').replace(/<[^>]*>|\s+/g,'')
  if(/登录|验证码|验证访问|安全验证|forbidden|captcha|access denied|just a moment/i.test(title))return {code:403}
  if(!title||body.length<80||/404|not found|错误|不存在|已删除|网站维护|出错|温馨提示/i.test(title))return {code}
  return {code,title,html}
 }finally{await response.body?.cancel().catch(()=>{})}
}
function replacement(url,dest){
 try{
  const old=new URL(url),u=new URL(dest,url)
  if(!dest||u.protocol!=='https:'||old.hostname!==u.hostname||u.username||u.password||u.port||u.search||u.hash||u.href===url||!verifiedPath.test(u.pathname)||/login|auth|token|session|redirect|[0-9]{11}/i.test(u.pathname))return
  return u.href
 }catch{}
}
export async function inspectLink(url,names,get=probe,onPage){
 try{
  const {code,title,location,html}=await get(url)
  if([404,410].includes(code))return {state:'失效'}
  if([401,403,429,451].includes(code))return {state:'访问受限'}
  if(code===200&&title){if(html)onPage?.(html);return {state:'响应正常'}}
  if(code===301||code===308){
   const dest=replacement(url,location)
   if(dest){
    if(get===probe)await sleep(3100)
    const page=await get(dest)
    if(page.code===200&&page.title&&names.some(n=>nameKey(n).length>=7&&nameKey(page.title).includes(nameKey(n))))return {state:'已修复',dest}
   }
  }
  return {state:'待核对'}
 }catch{return {state:'网络异常'}}
}
export async function rotateLinks(site,input,previous,get=probe){
 const now=site.report.at
 if(!now)return
 const available=new Map(site.events.map(x=>[x.id,x]))
 const skip=new Set(site.report.sources.map(s=>new URL(s.url).hostname))
 const urls=new Map()
 for(const x of input){
  const row=available.get(x.id)
  if(!row)continue
  for(const raw of [x.site,x.source,...(x.provincial||[]).map(t=>t.source)]){
   if(!raw||!raw.startsWith('https://')||/\.(pdf|docx?|xlsx?|zip|jpg)(?:$|[?#])/i.test(raw))continue
   let url
   try{url=officialURL(raw)}catch{continue}
   const host=new URL(url).hostname
   if(raw!==url||skip.has(host)||/login|logout|oauth|signin/i.test(url))continue
   if(!urls.has(url))urls.set(url,{url,host,rows:new Set(),at:0})
   urls.get(url).rows.add(row)
  }
 }
 if(Array.isArray(previous?.report?.checks))for(const old of previous.report.checks){
  const job=urls.get(old?.url)
  if(!job||!states.includes(old.state)||!Number.isSafeInteger(old.at)||old.at>now||now-old.at>45*day)continue
  job.at=old.at;job.state=old.state
  if(old.state==='已修复'){
   if(!old.dest||replacement(job.url,old.dest)!==old.dest){job.at=0;delete job.state;continue}
   job.dest=old.dest
  }
 }
 const jobs=[...urls.values()].sort((a,b)=>a.at-b.at||Number(!/t20261222_16810111|t20260831_16006947/.test(a.url))-Number(!/t20261222_16810111|t20260831_16006947/.test(b.url)))
 const queue=[],seen=new Set()
 for(const job of jobs){
  if(seen.has(job.host)||job.at&&now-job.at<day)continue
  seen.add(job.host);queue.push(job)
  if(queue.length===16)break
 }
 await Promise.all(Array.from({length:3},async()=>{
  while(queue.length){
   const job=queue.shift()
   delete job.dest
   Object.assign(job,await inspectLink(job.url,[...job.rows].map(x=>x.name),get,html=>{
    for(const x of job.rows)if(x.tracks.length&&x.source===job.url&&html.includes('</html>'))attachFacts(x,html,job.url,now)
   }),{at:now})
  }
 }))
 site.report.linkTotal=jobs.length
 site.report.checks=[]
 for(const {url,at,state,dest,rows} of jobs){
  if(!at)continue
  const ids=[...rows].map(r=>r.id)
  site.report.checks.push({url,at,state,dest,ids})
  for(const row of rows){
   if(dest){
    for(const k of ['site','source','signup'])if(row[k]===url)row[k]=dest
    for(const t of row.provincial||[])if(t.source===url)t.source=dest
   }
   if(state!=='响应正常')(row.linkChecks??=[]).push({url,at,state,dest})
  }
 }
}

// Each series has a stable catalogue ID. A round is never an independent listing.
const icanHome='https://www.g-ican.com/competition/ican'
const series=[
 ['ican-326aa502f23e5c48e9','快手·AI未来创造者挑战赛','快手AI未来挑战赛'],
 ['ican-fb0afb48d7d8bcee71','爱奇艺AI短视频创作挑战赛','爱奇艺短视频创作挑战赛']
]
function seriesOf(text){
 const matches=series.filter(([,name])=>nameKey(text).includes(nameKey(name)))
 return matches.length===1?matches[0]:null
}
function round(item,expected){
 if(!safeText(item?.name)||risk.test(item.name)||/培训|练习|测试赛|体验赛|校内赛|训练营/.test(item.name)||seriesOf(item.name)?.[0]!==expected||!/^https:\/\/www\.g-ican\.com\/competition\/details\?id=[1-9]\d{0,7}$/.test(item.site))return
 const match=item.name.match(/(?:1[0-2]|[1-9])月(?:月赛|赛)|全国总决赛线上初评|全国总决赛|全国决赛|总决赛|国赛|复赛|初赛|月赛/)
 if(!match||!dateOK(item.start)||!dateOK(item.end)||instant(item.start)>instant(item.end,true)||instant(item.end)-instant(item.start)>120*day)return
 const year=item.name.match(/20\d\d/)?.[0]||item.end.slice(0,4)
 if(year!==item.end.slice(0,4)||/^[0-9]/.test(match[0])&&+match[0].split('月')[0]!==+item.end.slice(5,7))return
 const label=match[0]
 return {name:item.name,year,label,site:item.site,start:item.start,end:item.end,open:/月赛|初赛/.test(label)&&!/(?:复赛|国赛|决赛|初评|晋级)/.test(item.name)}
}
export function publicRounds(html){
 const map=new Map()
 for(const m of html.matchAll(/<(?:li|article)\b[^>]*>([\s\S]{1,4500}?)<\/(?:li|article)>/gi)){
  const name=m[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
  const seriesId=seriesOf(name)?.[0]
  if((m[1].match(/\/competition\/details\?id=/g)||[]).length!==1)continue
  const link=m[1].match(/href=["']((?:https:\/\/www\.g-ican\.com)?\/competition\/details\?id=[1-9]\d{0,7})["']/)
  const dates=[...name.matchAll(/报名(?:时间|日期)?\s*[：:]\s*(20\d\d-\d\d-\d\d(?: \d\d:\d\d)?)\s*(?:至|—|~| - )\s*(20\d\d-\d\d-\d\d(?: \d\d:\d\d)?)(?![\d:])/g)]
  if(!seriesId||!link||dates.length!==1||/取消|暂停|仅限晋级|报名费|电话|微信|作品提交截止/.test(name))continue
  const row=round({name:name.split(/报名(?:时间|日期)?\s*[：:]/)[0].trim(),site:new URL(link[1],icanHome).href,start:dates[0][1].replace(' ','T'),end:dates[0][2].replace(' ','T')},seriesId)
  if(!row)continue
  if(map.has(row.site)&&JSON.stringify(map.get(row.site))!==JSON.stringify(row))throw Error('场次冲突')
  map.set(row.site,row)
 }
 return [...map.values()]
}
export function joinSeries(site,previous,extra=[]){
 const now=site.report.at||Date.now()
 for(const x of site.events){
  if(!x.ican)continue
  const period=x.profile[0]?.match(/^比赛时间 (20\d\d-\d\d-\d\d) 至 (20\d\d-\d\d-\d\d)$/)
  if(!period||!dateOK(period[1])||!dateOK(period[2])||period[1]>period[2])continue
  x.competitionPeriod={start:period[1],end:period[2],label:x.name.match(/【([^】]+)】/)?.[1]||'',source:x.source}
 }
 for(const [id,name,short] of series){
  const x=site.events.find(x=>x.id===id)
  if(!x)continue
  const map=new Map()
  const old=previous?.report?.at<=now&&previous.events?.find(t=>t.id===id)
  const saved=Array.isArray(old?.rounds)?old.rounds.slice(0,60):[]
  for(const item of [...(x.history||[]),x,...saved,...extra]){
   const r=round(item,id)
   if(!r)continue
   if(saved.includes(item)&&!map.has(r.site)&&(!Number.isSafeInteger(item.seen)||item.seen>now||now-item.seen>7*day&&instant(r.end,true)>=now))continue
   if(saved.includes(item)&&map.has(r.site))continue
   if([...map.values()].some(t=>t.year===r.year&&t.label===r.label&&t.start===r.start&&t.end===r.end&&t.site!==r.site))continue
   if(extra.includes(item))r.seen=now
   if(saved.includes(item))r.seen=item.seen
   map.set(r.site,r)
  }
  const rounds=[...map.values()].sort((a,b)=>b.start.localeCompare(a.start)).slice(0,60)
  const aliases=[...new Set([x.name,...(x.aliases||[]),short,'iCAN '+name,...rounds.map(r=>r.name)])]
  for(const s of site.report.sources){
   if(s.id!=='campus'||!s.leads)continue
   s.leads=s.leads.filter(t=>{
    if(seriesOf(t.title)?.[0]!==id||risk.test(t.title))return true
    if(!x.bulletins?.some(b=>b.url===t.url))(x.bulletins??=[]).push({url:t.url,title:'西北农林科技大学 · '+t.title})
    if(s.retainedAt)x.bulletinAt=s.retainedAt
    return false
   })
  }
  const latest=rounds[0]
  const current=rounds.filter(r=>r.open&&instant(r.end,true)>=now).sort((a,b)=>a.start.localeCompare(b.start))[0]
  Object.assign(x,{name,aliases,rounds,edition:'iCAN 挑战赛道 · '+(current?current.year+' 年 '+current.label:'系列赛事'),site:icanHome,portal:'iCAN 大赛官网',
   source:current?.site||latest?.site||icanHome,start:current?.start||'',end:current?.end||'',irregular:true,
   guide:'月赛和晋级阶段分别公布安排。请在对应场次核对报名、组队与提交要求。决赛初评仅供已晋级选手参考。',
   profile:['各场次单独核对，不将决赛评审时间当作公开报名时间。',null,null,'','']})
  if(id===series[0][0]){
   x.organizer='iCAN大学生创新创业大赛组委会、快手科技、可灵AI（2026 年）'
   x.bulletins=[...(x.bulletins||[]).filter(t=>!t.url.includes('74146.htm')),{url:'https://www.lit.edu.cn/info/1042/74146.htm',title:'洛阳理工学院转发 · 2026 年快手挑战赛 9 月月赛通知'}]
  }
  delete x.history;delete x.archive
 }
}
export async function collectSeries(site,previous,request){
 const extra=[]
 if(site.report.live){
  const entry={id:'ican-rounds',name:'iCAN 挑战赛道',url:icanHome,kind:'系列赛场次',ok:false,count:0}
  site.report.sources.push(entry)
  try{
   const rows=publicRounds(await request(icanHome))
   if(!rows.length)entry.reason='公开页面未提供可核验的场次及报名窗口，保留已知档案'
   else{
    const all=site.events.flatMap(x=>[x,...(x.history||[])])
    if(rows.some(r=>all.some(a=>a.site===r.site&&(a.start!==r.start||a.end!==r.end))))entry.reason='场次时间与目录冲突，待核对'
    else{extra.push(...rows);entry.count=rows.length;entry.ok=true}
   }
  }catch(e){entry.reason=e.message==='场次冲突'?'场次冲突，待核对':classify(e).message}
  if(!entry.ok)console.warn('::warning::iCAN '+entry.reason)
 }
 joinSeries(site,previous,extra)
}
