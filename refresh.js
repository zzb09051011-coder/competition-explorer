import {createHash} from 'node:crypto'
import {officialURL,byLink,namesOf,nameKey,extract} from './web/intake.js'
import {instant,zone} from './web/model.js'
import {setTimeout as sleep} from 'node:timers/promises'

const campusURL='https://xkjszx.nwafu.edu.cn/sstz/'
export const sources=[
 {id:'nowcoder',name:'牛客竞赛',kind:'报名及赛程',url:'https://ac.nowcoder.com/acm/contest/vip-index'},
 {id:'mcm',name:'全国大学生数学建模竞赛',kind:'官网动态',url:'https://www.mcm.edu.cn/'},
 {id:'calc',name:'中国大学生计算机设计大赛',kind:'官网动态',url:'https://jsjds.blcu.edu.cn/'},
 {id:'design',name:'中国好创意',kind:'专项赛截稿',url:'https://www.cdec.org.cn/'},
 {id:'cf',name:'Codeforces',kind:'比赛时段',url:'https://codeforces.com/api/contest.list?gym=false'},
 {id:'atcoder',name:'AtCoder',kind:'比赛时段',url:'https://atcoder.jp/contests/'},
 {id:'campus',name:'西北农林科技大学学科竞赛网',kind:'高校参赛通知',url:campusURL}
]

// Treat HTML as untrusted input. Only accept short titles and site-specific paths.
function title(raw){
 const s=raw.replace(/&(?:nbsp|#32);/g,' ').replaceAll('&amp;','&').replace(/\s+/g,' ').trim()
 if(s.length<4||s.length>128||/[<>@\\/:=\x00-\x1f\u202a-\u202e\u2066-\u2069]|\d{9}|电话|联系|微信|登录|密码|邀请码|cookie|token|secret|github_pat|gh[pousr]_/i.test(s))return ''
 return s
}
function announcements(html,source){
 const list=new Map()
 for(const m of html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["'][^>]*>([\s\S]{1,900}?)<\/a>/gi)){
  let path=m[1]
  let label
  if(source.id==='mcm'){
   if(!/^(?:https:\/\/www\.mcm\.edu\.cn\/|\.?\/)?html_cn\/node\/[a-f0-9]{32}\.html$/i.test(path))continue
   path=new URL(path,source.url).pathname
   label=title(m[2].replace(/<\/?(?:span|strong|em|b)\b[^>]*>/gi,''))
   if(!/数学建模|CUMCM/i.test(label))continue
  }else{
   if(!/^\/?info\/1041\/\d+\.htm$/.test(path))continue
   label=title(m[2].match(/<h3[^>]*>([^<]+)<\/h3>/i)?.[1]||'')
   if(!/大赛|4C/i.test(label))continue
  }
  const url=new URL(path,source.url).href
  list.set(url,{url,title:label})
  if(list.size===10)break
 }
 return [...list.values()]
}
function windowOf(text,label){
 const times=text.match(new RegExp(label+'[：:]\\s*(20\\d\\d-\\d\\d-\\d\\d \\d\\d:\\d\\d)\\s*至\\s*(20\\d\\d-\\d\\d-\\d\\d \\d\\d:\\d\\d)'))
 if(!times)return
 const [start,end]=times.slice(1).map(s=>s.replace(' ','T'))
 if([start,end].every(s=>Number.isFinite(instant(s))&&zone(instant(s))===s)&&start<end)return {start,end}
}
function contests(html){
 const list=[]
 for(const block of html.split(/<div\s+class=["']platform-item-cont["']\s*>/i).slice(1,61)){
  const card=block.split('</ul>',1)[0]
  const m=card.match(/<a\s+href=["'](\/acm\/contest\/([1-9]\d{0,8}))["'][^>]*>([^<]+)<\/a>/i)
  if(!m||! /主办方[：:]\s*nowcoder\.com\s*<\/li>/i.test(card))continue
  const name=title(m[3])
  const signup=windowOf(card,'报名时间'),race=windowOf(card,'比赛时间')
  if(!name||!signup||!race||signup.start>race.start||signup.end>race.end||/中学生|高中|小学|校内|私有/.test(name))continue
  const id='nc-'+m[2],site='https://ac.nowcoder.com'+m[1]
  list.push({id,name,site,source:site,organizer:'牛客',live:true,irregular:true,
   ...signup,edition:'比赛 '+race.start.replace('T',' ')+'（北京）',province:'全国',
   tags:['程序设计','算法竞赛'],kind:'社会赛事',orgs:['企业'],tracks:[],
   stages:[{name:'比赛',...race,source:site}],
   profile:['牛客编程竞赛，请在比赛页面核实参赛资格及规则。',null,null,'','']})
 }
 return [...list.values()]
}

function scheduleOnly(source,key,name,from,to){
 const site=source.id==='cf'?'https://codeforces.com/contest/'+key:'https://atcoder.jp/contests/'+key
 const start=zone(from),end=zone(to)
 return {id:source.id+'-'+key,name,site,source:site,organizer:source.name,irregular:true,
  edition:'开赛 '+start.replace('T',' ')+'（北京）',province:'国际线上',accessNote:'参赛资格请核对官网',
  tags:['程序设计','算法竞赛'],kind:'社会赛事',orgs:['企业'],tracks:[],start:'',end:'',
  stages:[{name:'比赛',start,end,source:site}],
  profile:['仅采集比赛时段，报名开关及参赛范围以当场规则为准。',null,null,'','']}
}
function calendarRows(body,source,now){
 const result=[]
 const add=(key,name,from,duration)=>{
  if(!name||!Number.isSafeInteger(duration)||duration<60||duration>86400*31||
     !Number.isSafeInteger(from)||from<now||from>now+366*86400000)return
  result.push(scheduleOnly(source,key,name,from,from+duration*1000))
 }
 if(source.id==='cf'){
  let data
  try{data=JSON.parse(body)}catch{throw new FeedError('响应不是有效 JSON')}
  if(data.status!=='OK'||!Array.isArray(data.result))throw new FeedError('公开 API 未返回赛事列表')
  for(const row of data.result){
   if(row?.phase!=='BEFORE'||!Number.isSafeInteger(row.id)||row.id<1||row.id>99999999||
     !Number.isSafeInteger(row.startTimeSeconds)||typeof row.name!=='string'||/private|unrated mirror|invitation only/i.test(row.name))continue
   add(row.id,title(row.name),row.startTimeSeconds*1000,row.durationSeconds)
  }
 }else{
  const table=body.split(/id=["']contest-table-upcoming["']/i)[1]?.split('</table>')[0]||''
  for(const row of table.split('</tr>')){
   const time=row.match(/<time\b[^>]*>(20\d\d-\d\d-\d\d) (\d\d:\d\d):00\+0900<\/time>/)
   const link=row.match(/href="\/contests\/((?:abc|arc|agc|ahc)\d{3,5})">([^<]{1,160})<\/a>/)
   const span=row.match(/<td\b[^>]*>\s*(\d{2,3}):([0-5]\d)\s*<\/td>/)
   if(!time||!link||!span)continue
   const date=time[1]+'T'+time[2],from=Date.parse(date+':00+09:00')
   if(!Number.isFinite(from)||zone(from+3600000)!==date)continue
   add(link[1],title(link[2]),from,3600*Number(span[1])+60*Number(span[2]))
  }
 }
 return result.sort((a,b)=>a.stages[0].start.localeCompare(b.stages[0].start)).slice(0,50)
}
function designRows(body){
 const rows=[]
 const html=body.replace(/<!--[\s\S]*?-->/g,'')
 for(const m of html.matchAll(/<li class="match-item">([\s\S]{1,5000}?)<\/li>/gi)){
  const link=m[1].match(/href="(?:https:\/\/www\.cdec\.org\.cn)?\/articleDetail\/([1-9]\d{1,7})"/)
  const name=title(m[1].match(/<div class="name\b[^"]*">([^<]+)<\/div>/)?.[1]||'')
  const t=m[1].match(/截稿[：:]\s*(20\d\d-\d\d-\d\d) (\d\d:\d\d)/)
  if(!link||!name||!t||/教师|获奖|评审|点评|常规赛道|中小学|取消|暂停/.test(name))continue
  const end=t[1]+'T'+t[2]
  if(!Number.isFinite(instant(end))||zone(instant(end))!==end)continue
  rows.push(designItem(link[1],name,end))
 }
 return rows
}
function designItem(key,name,end){
 const site='https://www.cdec.org.cn/articleDetail/'+key
 return {id:'design-'+key,name:'中国好创意 · '+name,site,source:site,organizer:'中国好创意暨全国数字艺术设计大赛组委会',
  edition:'专项赛 · 截稿 '+end.replace('T',' '),province:'全国',start:'',end,irregular:true,dateType:'征集',
  tags:['视觉传达','数字媒体'],kind:'学科竞赛',academic:true,design:true,tracks:[],
  profile:['仅采集官方赛道列表的截稿日期，请核实学生组资格和作品要求。',null,null,'','']}
}
function parse(body,source,now){
 switch(source.id){
  case 'campus':return campusRows(body)
  case 'nowcoder':return contests(body)
  case 'cf':case 'atcoder':return calendarRows(body,source,now)
  case 'design':return designRows(body)
  case 'calc':case 'mcm':return announcements(body,source)
  default:throw new FeedError('来源未配置')
 }
}
function unique(rows){
 const seen=new Map()
 for(const item of rows){
  const key=item.id||item.url
  if(seen.has(key)&&JSON.stringify(seen.get(key))!==JSON.stringify(item))throw new FeedError('同一编号出现冲突，未采用本次结果')
  seen.set(key,item)
 }
 return [...seen.values()]
}

// Keep diagnostics finite and public. Never persist raw errors, redirects or response bodies.
class FeedError extends Error {
 constructor(reason,action='stop'){super(reason);this.action=action}
}
export function classify(error){
 if(error instanceof FeedError)return error
 const code=error?.cause?.code
 if(error?.name==='TimeoutError'||['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(code))return new FeedError('连接或读取超时','retry')
 if(['ENOTFOUND','EAI_AGAIN'].includes(code))return new FeedError('DNS 解析失败','retry')
 if(/CERT|SSL|TLS|SIGNATURE/.test(code))return new FeedError('TLS 或证书验证失败')
 if(['ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','UND_ERR_SOCKET'].includes(code))return new FeedError('网络连接失败','retry')
 return new FeedError('读取异常')
}
export async function request(url){
 const response=await fetch(url,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(18000)})
 const code=response.status
 if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes(url.startsWith('https://codeforces.com/')?'application/json':'text/html')){
  await response.body?.cancel().catch(()=>{})
  if([401,403,407,429,451].includes(code))throw new FeedError('HTTP '+code+(code===429?' 限流':' 访问受限'))
  if(code>=300&&code<400){
   const location=response.headers.get('location')
   if(url===sources[1].url&&location&&new URL(location,url).href===mcmIndex)throw new FeedError('官网首页跳转','alternate')
   throw new FeedError('HTTP '+code+' 未跟随跳转')
  }
  if(!response.ok)throw new FeedError('HTTP '+code,[408,500,502,503,504].includes(code)?'retry':[404,410].includes(code)?'alternate':'stop')
  throw new FeedError('响应类型不符')
 }
 let size=0
 const chunks=[]
 for await(const chunk of response.body){
  size+=chunk.length
  if(size>2_000_000)throw new FeedError('响应过大')
  chunks.push(chunk)
 }
 try{return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))}
 catch{throw new FeedError('页面编码异常')}
}
const mcmIndex='https://www.mcm.edu.cn/index_cn.html'
async function collect(source,read,entry,now,cache){
 let url=source.url
 for(let attempt=1;attempt<=2;attempt++){
  try{
   const html=await read(url)
   if(/<title[^>]*>[^<]*(?:登录|验证码|访问受限|安全验证|access denied|just a moment|captcha)|请求过于频繁|请完成安全验证|verify you are human|cf-chl-/i.test(html)){
    throw new FeedError('站点要求验证或限制访问')
   }
   if(source.id==='mcm'||source.id==='calc')cache.set(source.url,html)
   const rows=unique(parse(html,source,now))
   if(!rows.length)throw new FeedError('未匹配到有效条目，可能为空或版式变化','alternate')
   entry.url=url
   return rows
  }catch(error){
   const failure=classify(error)
   if(attempt===2||failure.action==='stop')throw failure
   if(failure.action==='alternate'){
    if(source.id!=='mcm')throw failure
    url=mcmIndex
   }
   entry.firstFailure=failure.message
   if(read===request)await sleep(3000)
  }
 }
}
// Only recover typed public fields for the same source. No old runtime objects are copied.
function retained(previous,source,now){
 try{
  const last=previous?.report?.sources?.find(s=>s.id===source.id)
  const at=last?.ok?previous.report.at:last?.retainedAt
  if(!Number.isSafeInteger(at)||at>now||now-at>7*86400000)return
  let rows=[]
  if(source.id==='campus'){
   for(const t of [...(last.leads||[]),...previous.events.flatMap(x=>x.bulletins||[])]){
    if(!t.url.startsWith(campusURL)||!/^([a-f0-9]{32})\.htm$/i.test(t.url.slice(campusURL.length)))continue
    const label=title(t.title.replace(/^西北农林科技大学 · /,''))
    if(label)rows.push(...campusRows('<a href="'+t.url.slice(campusURL.length)+'">'+label+'</a>'))
   }
  }else if(source.id==='mcm'||source.id==='calc'){
   for(const n of previous.events.find(x=>x.id===source.id)?.news||[]){
    const u=new URL(n.url)
    if(u.origin!==new URL(source.url).origin||u.username||u.password||u.search||u.hash)continue
    const label=title(n.title)
    if(!label)continue
    const body=source.id==='calc'?'<h3>'+label+'</h3>':label
    rows.push(...announcements('<a href="'+u.pathname+'">'+body+'</a>',source))
   }
  }else for(const v of previous.events.filter(x=>x.feedId===source.id||source.id==='nowcoder'&&/^nc-\d+$/.test(x.id)).slice(0,60)){
   const race=v.stages?.[0]
   const key=String(v.id).split('-')[1]
   const name=title(v.name)
   if(!name||!key)continue
   const valid=t=>/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(t)&&Number.isFinite(instant(t))&&zone(instant(t))===t
   if(source.id==='design'){
    const id=v.site.match(/^https:\/\/www\.cdec\.org\.cn\/articleDetail\/([1-9]\d{1,7})$/)?.[1]
    if(id&&valid(v.end))rows.push(designItem(id,name.replace(/^中国好创意 · /,''),v.end))
   }else if(valid(race?.start)&&valid(race?.end)&&race.end>race.start){
    if(source.id==='nowcoder'&&/^[1-9]\d{0,8}$/.test(key)&&valid(v.start)&&valid(v.end)){
     const fmt=t=>t.replace('T',' ')
     rows.push(...contests('<div class="platform-item-cont"><a href="/acm/contest/'+key+'">'+name+'</a>报名时间：'+fmt(v.start)+' 至 '+fmt(v.end)+' 比赛时间：'+fmt(race.start)+' 至 '+fmt(race.end)+' 主办方：nowcoder.com</li></ul>'))
    }else if((source.id==='cf'&&/^[1-9]\d{0,7}$/.test(key)||source.id==='atcoder'&&/^(?:abc|arc|agc|ahc)\d{3,5}$/.test(key))&&instant(race.end)>now){
     rows.push(scheduleOnly(source,key,name,instant(race.start),instant(race.end)))
    }
   }
  }
  if(rows.length)return {at,rows:unique(rows)}
 }catch{return}
}
function merge(events,entry,rows){
 if(entry.id==='campus')return campusMerge(events,entry,rows)
 if(['mcm','calc'].includes(entry.id)){
  const target=events.find(x=>x.id===entry.id)
  if(!target)throw new FeedError('未找到对应赛事')
  target.news=rows
  if(entry.retainedAt)target.newsAt=entry.retainedAt
  return
 }
 entry.added=0
 entry.matched=0
 for(const item of rows){
  const known=events.find(x=>x.id===item.id||x.site===item.site||x.source===item.site)
  const origin={feedId:entry.id,live:true,retainedAt:entry.retainedAt}
  if(known){
   entry.matched++
   if(entry.id==='design'){
    if(known.end&&known.end!==item.end){
     entry.conflicts=(entry.conflicts||0)+1
     known.accessNote='截稿时间有差异，请查原公告'
     continue
    }
    Object.assign(known,origin,{dateType:'征集',end:item.end})
   }
   continue
  }
  events.push({...item,...origin})
  entry.added++
 }
}
export async function snapshot(input,live,read=request,previous=null,now=Date.now(),links=[]){
 const list=officialSources(input,links),cache=new Map()
 const events=structuredClone(input)
 const report={base:events.length,live,sources:[]}
 if(live)report.at=now
 for(const source of sources){
  const entry={...source,ok:false,count:0}
  report.sources.push(entry)
  if(!live)continue
  try{
   const rows=await collect(source,read,entry,now,cache)
   merge(events,entry,rows)
   entry.ok=true
   entry.count=rows.length
   if(entry.conflicts&&read===request)console.warn('::warning::'+source.name+' 有截止时间差异，已保留基础目录日期')
  }catch(error){
   entry.reason=classify(error).message
   const prior=retained(previous,source,now)
   if(prior){
    entry.retainedAt=prior.at
    entry.retainedCount=prior.rows.length
    merge(events,entry,prior.rows)
   }
   if(read===request)console.warn('::warning::'+source.name+' '+entry.reason+(prior?'，沿用 '+zone(prior.at)+' 公开记录':'，本次不含该来源动态'))
  }
  if(read===request&&entry.firstFailure)console.log(source.name,'首次请求',entry.firstFailure,'再次请求',entry.ok?'成功':'失败')
 }
 // Stable provider identifiers preserve old names for recurring event records.
 if(Array.isArray(previous?.events)){
  for(const x of events){
   if(!['cf','atcoder','nowcoder','design'].includes(x.feedId))continue
   const old=previous.events.find(t=>t.id===x.id&&t.site===x.site&&t.feedId===x.feedId)
   if(!old)continue
   const aliases=[old.name,...(Array.isArray(old.aliases)?old.aliases:[])].filter(v=>typeof v==='string'&&title(v)&&nameKey(v)!==nameKey(x.name))
   if(aliases.length)x.aliases=[...new Set([...(x.aliases||[]),...aliases])].slice(0,12)
  }
 }
 await watch(events,report,list,read,cache,previous,now)
 if(live)for(const x of events)for(const track of x.tracks||[]){
  const target=track.target&&events.find(t=>t.id===track.target)
  if(target?.watched&&target.aliases?.includes(track.name))track.name=target.name
 }
 if(live&&!report.sources.some(s=>s.ok&&s.kind!=='既有公告与入口核对'))throw Error('全部公开来源失败，停止发布。')
 return {events,report}
}

// Only reviewed repository inputs can schedule a fetch. Visitor submissions stay local.
export function officialSources(input,links){
 if(!Array.isArray(links)||links.length>12)throw Error('请检查官网清单（每轮最多 12 个）')
 const ids=new Set(),hosts=new Set()
 return links.map(value=>{
  const spec=typeof value==='string'?{url:value}:value
  const url=officialURL(spec.url),host=new URL(url).hostname
  if(url!==spec.url||hosts.has(host)||Object.keys(spec).some(k=>!['url','id','aliases','organizer','evidence','noticeUrl','approvedNames'].includes(k)))throw Error('官网清单的格式或域名重复，请核对')
  hosts.add(host)
  const matches=byLink(input,url)
  if(matches.length>1&&!spec.id)throw Error('共用官网需指定原赛事编号')
  const key=spec.id||matches[0]?.id||'web-'+createHash('sha256').update(url).digest('hex').slice(0,20)
  const base=input.find(x=>x.id===key)
  if(!/^[a-z0-9_-]{2,70}$/.test(key)||ids.has(key)||matches.length&&!matches.includes(base))throw Error('官网编号或地址冲突')
  if(spec.evidence&&(!base||url!==base.source))throw Error('核对通知需关联基础目录中的公告')
  if(spec.noticeUrl&&officialURL(spec.noticeUrl)!==spec.noticeUrl)throw Error('请核对公告链接')
  ids.add(key)
  if(spec.approvedNames&&(!Array.isArray(spec.approvedNames)||spec.approvedNames.some(v=>!safeAlias(v))))throw Error('请核对批准收录的名称')
  if(spec.aliases&&(!Array.isArray(spec.aliases)||spec.aliases.length>8||spec.aliases.some(v=>!safeAlias(v))))throw Error('请核对官网别名')
  if(spec.organizer&&!title(spec.organizer))throw Error('请核对主办方')
  return {id:'official-'+key,key,base,url,evidence:spec.evidence,noticeUrl:spec.noticeUrl,aliases:spec.aliases||[],organizer:spec.organizer}
 })
}
const safeAlias=v=>typeof v==='string'&&/^[\p{L}\p{N} ·“”()（）《》-]{2,90}$/u.test(v)&&!/[0-9]{7}|密码|微信|电话|联系|token|cookie|secret/i.test(v)
function priorOfficial(previous,s,now){
 try{
  const last=previous.report.sources.find(r=>r.id===s.id&&r.url===s.url)
  const at=last.ok?previous.report.at:last.retainedAt
  const row=previous.events.find(x=>x.id===s.key&&x.watched===s.url)
  if(!row||!Number.isSafeInteger(at)||at>now||now-at>7*86400000||!safeAlias(row.name))return
  const v=extract(row.name)
  if(nameKey(v.name)!==nameKey(row.name))return
  v.aliases=(row.aliases||[]).filter(safeAlias).slice(0,12)
  if(/^(?:20\d\d年)?(?:第[一二三四五六七八九十百零〇\d]+届)?$/.test(row.edition))v.edition=row.edition
  if(title(row.organizer||''))v.organizer=row.organizer
  const valid=t=>typeof t==='string'&&/^20\d\d-\d\d-\d\d(?:T\d\d:\d\d)?$/.test(t)&&Number.isFinite(instant(t))&&zone(instant(t)).slice(0,t.length)===t
  for(const k of ['start','end'])if(valid(row[k]))v[k]=row[k]
  if(instant(v.start)>instant(v.end,true))return
  return {v,at}
 }catch{return}
}
function applyOfficial(events,s,entry,info,prior){
 const known=events.find(x=>x.id===s.key)
 if(known&&!s.base)throw new FeedError('编号与其他来源冲突')
 const last=prior?.v||known
 const keys=[last,known].filter(Boolean).flatMap(namesOf)
 const same=nameKey(info.name)
 if(!safeAlias(info.name)||(!entry.retainedAt&&![info.page,info.heading,info.named].some(t=>nameKey(t)===same)&&!info.previous))
  throw new FeedError('官网标题不明确，请核对独立赛事页面')
 if(!known&&!last&&info.previous&&![info.page,info.heading,info.named].some(t=>nameKey(t)===same))throw new FeedError('更名公告未确认独立赛事标题')
 if(!known&&!info.province)throw new FeedError('参赛地区未确认，暂不自动新增')
 if(last&&same!==nameKey(last.name)&&!entry.retainedAt){
  const explicit=info.previous&&keys.includes(nameKey(info.previous))
  const core=nameKey(last.name).replace(/全国|中国|大学生|高校|大赛|竞赛|比赛|挑战赛/g,'')
  const consistent=nameKey(info.page)===same&&[info.heading,info.named].some(t=>nameKey(t)===same)
  if(!explicit&&!(consistent&&core.length>=3&&same.includes(core))&&!s.aliases.map(nameKey).includes(same))
   throw new FeedError('官网名称有变化，缺少更名依据，待核对')
  entry.change='更名：'+last.name+' → '+info.name
 }
 if(events.some(x=>x.id!==s.key&&(namesOf(x).includes(same)||info.previous&&namesOf(x).includes(nameKey(info.previous))||(!known&&byLink([x],s.url).length))))
  throw new FeedError('名称或网址已存在，需绑定原赛事编号')
 const aliases=[...new Set([last?.name,known?.name,...s.aliases,...info.aliases,...(last?.aliases||[]),...(known?.aliases||[])].filter(t=>safeAlias(t)&&nameKey(t)!==same))].slice(0,16)
 const row=known?{...known}:{id:s.key,site:s.url,source:s.url,province:info.province,kind:'学科竞赛',
  organizer:s.organizer||(/(?:协会|委员会|学会|大学|研究院|中心|协作组)$/.test(info.organizer)&&title(info.organizer)?info.organizer:'待核实'),
  edition:info.edition,tags:info.tags.length?info.tags:['综合'],profile:['请查看当届通知及学校报名要求。',null,null,'',''],tracks:[],live:true,feedId:s.id}
 Object.assign(row,{name:info.name,aliases,watched:s.url})
 if(s.noticeUrl)row.source=s.noticeUrl
 if(known&&known.site!==s.url&&!s.evidence){
  row.site=s.url
  if(!s.noticeUrl)row.source=s.url
  row.portal='赛事官网'
  if(row.signup===known.site)row.signup=s.url
  entry.change=(entry.change?entry.change+'，':'')+'官网已更新'
 }
 if(info.dateWarning)entry.conflicts=1
 if(!known){row.start=info.start;row.end=info.end}
 else if(info.end&&(info.end!==row.end||info.start&&info.start!==row.start)){
  if(!row.end&&!row.start&&!row.finished&&!row.tracks.some(t=>t.start||t.end)&&!entry.retainedAt){
   row.start=info.start;row.end=info.end
  }else if(!entry.retainedAt)entry.conflicts=1
 }
 if(entry.retainedAt){
  if(!known)row.retainedAt=entry.retainedAt
  else row.nameRetainedAt=entry.retainedAt
 }
 else entry.change??=known?'已核对官网名称':'已从官网收录'
 if(known)Object.assign(known,row)
 else events.push(row)
 entry.added=known?0:1
 entry.name=row.name
}
async function watch(events,report,list,read,cache,previous,now){
 for(const s of list){
  const entry={id:s.id,url:s.url,name:s.base?.name||new URL(s.url).hostname,kind:s.evidence?'既有公告与入口核对':'官网识别',ok:false,count:0}
  report.sources.push(entry)
  if(!report.live)continue
  const prior=priorOfficial(previous,s,now)
  try{
   const shared=sources.find(t=>t.url===s.url)
   if(shared&&!cache.has(s.url))throw new FeedError('未取得官网首页，请查看对应采集记录')
   const html=shared?cache.get(s.url):await read(s.url)
   if(s.evidence){
    const visible=html.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi,' ')
    const links=[...visible.matchAll(/https?:\/\/[a-z0-9.-]+(?:\/[a-z0-9./_-]*)?/ig)].map(m=>m[0])
    if(!visible.includes(s.base.name)||!byLink(links.map(site=>({site})),s.base.site).length)
     throw new FeedError('公告未确认名称或入口，请人工核对，保留原记录')
    entry.ok=true;entry.count=1;entry.change='公告仍列出该名称及入口，未读取动态赛程'
    continue
   }
   let info
   try{info=extract(html)}catch{throw new FeedError('未识别到独立赛事标题，可能受限或需脚本渲染')}
   applyOfficial(events,s,entry,info,prior)
   entry.ok=true;entry.count=1
  }catch(e){
   delete entry.change
   entry.reason=classify(e).message
   if(prior){
    entry.retainedAt=prior.at
    try{applyOfficial(events,s,entry,prior.v);entry.retainedCount=1}
    catch{delete entry.retainedAt}
   }
   if(read===request)console.warn('::warning::'+new URL(s.url).hostname+' '+entry.reason+(entry.retainedAt?'，保留上次结果':''))
  }
 }
}

// University notices are leads, not a national registration window.
function campusRows(html){
 const out=[]
 for(const m of html.matchAll(/<a\s[^>]{0,550}?href=["']([a-f0-9]{32}\.htm)["'][^>]{0,500}>([^<]{6,145})<\/a>/ig)){
  const label=title(m[2])
  if(!/^关于组织(?:我校)?(?:学生|师生)?参加/.test(label)||!/(?:全国|国际|中国)/.test(label)||!/赛的通知$/.test(label)||/名单|结果|公示|省赛|赛区|选拔|\.{2}|…/.test(label))continue
  out.push({title:label,url:campusURL+m[1]})
 }
 return out.slice(0,18)
}
function campusMerge(events,entry,items){
 entry.leads=[]
 for(const item of items){
  const subject=item.title.replace(/^关于(?:组织(?:我校)?(?:学生|师生)?参加|举办)/,'').replace(/的通知$/,'')
  const key=nameKey(subject.replace(/^(?:20\d\d年)?(?:第[一二三四五六七八九十百零〇\d]+届)?/,''))
  const matches=events.filter(x=>namesOf(x).some(n=>n.length>=6&&n===key))
  if(matches.length!==1){entry.leads.push(item);continue}
  const row=matches[0]
  row.bulletins=[...(row.bulletins||[]).filter(t=>t.url!==item.url),{url:item.url,title:'西北农林科技大学 · '+item.title}]
  if(entry.retainedAt)row.bulletinAt=entry.retainedAt
 }
}
