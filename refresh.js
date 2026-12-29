import {instant,zone} from './web/model.js'
import {setTimeout as sleep} from 'node:timers/promises'

export const sources=[
 {id:'nowcoder',name:'牛客竞赛',kind:'报名及赛程',url:'https://ac.nowcoder.com/acm/contest/vip-index'},
 {id:'mcm',name:'全国大学生数学建模竞赛',kind:'官网动态',url:'https://www.mcm.edu.cn/'},
 {id:'calc',name:'中国大学生计算机设计大赛',kind:'官网动态',url:'https://jsjds.blcu.edu.cn/'}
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
 const list=new Map()
 for(const block of html.split(/<div\s+class=["']platform-item-cont["']\s*>/i).slice(1,61)){
  const card=block.split('</ul>',1)[0]
  const m=card.match(/<a\s+href=["'](\/acm\/contest\/([1-9]\d{0,8}))["'][^>]*>([^<]+)<\/a>/i)
  if(!m||! /主办方[：:]\s*nowcoder\.com\s*<\/li>/i.test(card))continue
  const name=title(m[3])
  const signup=windowOf(card,'报名时间'),race=windowOf(card,'比赛时间')
  if(!name||!signup||!race||signup.start>race.start||signup.end>race.end||/中学生|高中|小学|校内|私有/.test(name))continue
  const id='nc-'+m[2],site='https://ac.nowcoder.com'+m[1]
  list.set(id,{id,name,site,source:site,organizer:'牛客',live:true,irregular:true,
   ...signup,edition:'比赛 '+race.start.replace('T',' ')+'（北京）',province:'全国',
   tags:['程序设计','算法竞赛'],kind:'社会赛事',orgs:['企业'],tracks:[],
   stages:[{name:'比赛',...race,source:site}],
   profile:['牛客编程竞赛，请在比赛页面核实参赛资格及规则。',null,null,'','']})
 }
 return [...list.values()]
}

// Keep diagnostics finite and public. Never persist raw errors, redirects or response bodies.
class FeedError extends Error {
 constructor(reason,action='stop'){super(reason);this.action=action}
}
function classify(error){
 if(error instanceof FeedError)return error
 const code=error?.cause?.code
 if(error?.name==='TimeoutError'||['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(code))return new FeedError('连接或读取超时','retry')
 if(['ENOTFOUND','EAI_AGAIN'].includes(code))return new FeedError('DNS 解析失败','retry')
 if(/CERT|SSL|TLS|SIGNATURE/.test(code))return new FeedError('TLS 或证书验证失败')
 if(['ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','UND_ERR_SOCKET'].includes(code))return new FeedError('网络连接失败','retry')
 return new FeedError('读取异常')
}
async function request(url){
 const response=await fetch(url,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(18000)})
 const code=response.status
 if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes('text/html')){
  await response.body?.cancel().catch(()=>{})
  if([401,403,407,429,451].includes(code))throw new FeedError('HTTP '+code+(code===429?' 限流':' 访问受限'))
  if(code>=300&&code<400){
   const location=response.headers.get('location')
   if(url===sources[1].url&&location&&new URL(location,url).href===mcmIndex)throw new FeedError('官网首页跳转','alternate')
   throw new FeedError('HTTP '+code+' 未跟随跳转')
  }
  if(!response.ok)throw new FeedError('HTTP '+code,[408,500,502,503,504].includes(code)?'retry':[404,410].includes(code)?'alternate':'stop')
  throw new FeedError('响应不是 HTML')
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
async function collect(source,read,entry){
 let url=source.url
 for(let attempt=1;attempt<=2;attempt++){
  try{
   const html=await read(url)
   if(/<title[^>]*>[^<]*(?:登录|验证码|访问受限|安全验证|access denied|just a moment|captcha)|请求过于频繁|请完成安全验证|verify you are human|cf-chl-/i.test(html)){
    throw new FeedError('站点要求验证或限制访问')
   }
   const rows=source.id==='nowcoder'?contests(html):announcements(html,source)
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
export async function snapshot(input,live,read=request){
 const events=structuredClone(input)
 const report={base:events.length,live,sources:[]}
 if(live)report.at=Date.now()
 for(const source of sources){
  const entry={...source,ok:false,count:0}
  report.sources.push(entry)
  if(!live)continue
  try{
   const rows=await collect(source,read,entry)
   if(source.id==='nowcoder')events.push(...rows)
   else events.find(x=>x.id===source.id).news=rows
   entry.ok=true
   entry.count=rows.length
  }catch(error){
   entry.reason=classify(error).message
   if(read===request)console.warn('::warning::'+source.name+' '+entry.reason+'，本次不含该来源动态。')
  }
  if(read===request&&entry.firstFailure)console.log(source.name,'首次请求',entry.firstFailure,'再次请求',entry.ok?'成功':'失败')
 }
 if(live&&!report.sources.some(s=>s.ok))throw Error('全部公开来源失败，停止发布。')
 return {events,report}
}
