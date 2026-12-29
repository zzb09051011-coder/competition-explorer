import {instant,zone} from './web/model.js'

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
  const path=m[1]
  let label
  if(source.id==='mcm'){
   if(!/^\/html_cn\/node\/[a-f0-9]{32}\.html$/.test(path))continue
   label=title(m[2])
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

async function request(url){
 const response=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(18000)})
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('HTTP')
 let size=0
 const chunks=[]
 for await(const chunk of response.body){
  size+=chunk.length
  if(size>2_000_000)throw Error('size')
  chunks.push(chunk)
 }
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))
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
   const html=await read(source.url)
   const races=source.id==='nowcoder'
   const rows=races?contests(html):announcements(html,source)
   if(!rows.length)throw Error('empty')
   if(races)events.push(...rows)
   else events.find(x=>x.id===source.id).news=rows
   entry.ok=true
   entry.count=rows.length
  }catch{
   // Never log the response, headers, or exception text.
   if(read===request)console.warn('::warning::'+source.name+' 读取失败或格式不符，本次不含该来源动态。')
  }
 }
 if(live&&!report.sources.some(s=>s.ok))throw Error('全部公开来源失败，停止发布。')
 return {events,report}
}
