import {groups,provinces,instant,zone} from './model.js'
import {normalizeNotice} from './notice.js'

export function officialURL(raw){
 let u
 try{u=new URL(raw)}catch{throw Error('请填写完整的 https:// 官网链接')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>700||
  !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(?:local|localhost|internal|localdomain|lan|home|arpa|onion|intranet|invalid)$/i.test(u.hostname)||
  [...u.searchParams.keys()].some(k=>/pass|secret|token|auth|sign|key|session|email|phone|code$|ticket|openid|cookie|user/i.test(k))||
  /(?:gh[pousr]_|github_pat_|@|%40|(?:^|\D)1[3-9]\d{9}(?!\d))/i.test(u.href))
  throw Error('仅识别不含账号、凭据或个人信息的公开 HTTPS 网址')
 u.hash=''
 for(const k of [...u.searchParams.keys()])if(/^utm_|^(?:spm|from|ref)$/i.test(k))u.searchParams.delete(k)
 return u.href
}
export function linkKey(raw){
 try{
  const u=new URL(raw)
  u.hash=''
  for(const k of [...u.searchParams.keys()])if(/^utm_|^(?:spm|from|ref)$/i.test(k))u.searchParams.delete(k)
  u.searchParams.sort()
  return u.host+u.pathname.replace(/\/$/,'')+u.search
 }catch{return ''}
}
export function byLink(events,url){
 const key=linkKey(url)
 return key?events.filter(x=>[x.site,x.source,...(x.rounds||[]).map(t=>t.site)].some(s=>linkKey(s)===key)):[]
}
export const nameKey=s=>normalizeNotice(s).replace(/[\s·“”「」《》()\-—]/g,'').toLowerCase()
export function namesOf(item){
 return [item.name,...(item.aliases||[])].map(nameKey)
}
const decode=s=>s.replace(/&(?:nbsp|#32|amp|quot|apos|ldquo|rdquo);/gi,v=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&ldquo;':'“','&rdquo;':'”'}[v]||' ')).replace(/[ \t\r]+/g,' ').trim()
const strip=s=>decode(s.replace(/<[^>]{1,4000}>/g,' '))
function competition(raw){
 let s=strip(raw||'').replace(/^(?:关于)?(?:举办|开展|组织开展|组织参加|参加|公布)?(?:《|「)?/,'').replace(/(?:》|」)?(?:的通知|报名通知|报名公告|参赛通知|官方网站|官网|首页)$/, '').trim()
 const edition=s.match(/^(?:(?:20\d\d年\s*)?(?:第[一二三四五六七八九十百零〇\d]+届)|20\d\d年)/)?.[0]||''
 s=s.slice(edition.length).trim()
 const short=s.match(/[（(]([^()（）]{2,18})[)）]$/)?.[1]
 if(short&&/赛[（(]/.test(s))s=s.slice(0,-short.length-2).trim()
 if(s.length<5||s.length>90||!/(?:大赛|比赛|竞赛|挑战赛|锦标赛|联赛|邀请赛|选拔赛|创意赛|杯)$/.test(s)||
 /[<>@=\\/:：，。；\u0000-\u001f\u202a-\u202e\u2066-\u2069]|\d{8}|电话|联系|登录|微信|密码|验证码|培训|获奖名单|公示|新闻|通知|公告|报名时间|报名入口|主办单位|更名|改名|原名|token|cookie|secret/i.test(s))return
 return {name:s,edition,aliases:short&&!/[<>@=]|\d{7}|电话|联系|微信|密码/.test(short)?[short]:[]}
}
function datePart(value){
 const m=value.match(/^(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})日?(?:\s*(\d{1,2}):(\d{2}))?/)
 if(!m)return ''
 const pad=n=>n.padStart(2,'0')
 const s=m[1]+'-'+pad(m[2])+'-'+pad(m[3])+(m[4]?'T'+pad(m[4])+':'+m[5]:'')
 return Number.isFinite(instant(s))&&zone(instant(s)).slice(0,s.length)===s?s:''
}
export function extract(raw){
 if(typeof raw!=='string'||raw.length>2000000)throw Error('请只粘贴赛事公告的关键段落')
 const html=raw.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
 const title=strip(html.match(/<title\b[^>]*>([\s\S]{1,350}?)<\/title>/i)?.[1]||'')
 if(/验证|登录|访问受限|access denied|captcha|just a moment/i.test(title))throw Error('官网限制访问，未读取内容')
 const h1=strip(html.match(/<h1\b[^>]*>([\s\S]{1,500}?)<\/h1>/i)?.[1]||'')
 const text=strip(html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi,' ').replace(/<\/?(?:br|p|li|tr|div|h[1-6])\b[^>]*>/gi,'\n')).replace(/ *\n[ \n]*/g,'\n')
 const lines=text.split('\n',350).map(v=>v.trim()).filter(Boolean)
 const field=k=>text.match(new RegExp('(?:^|[\\n\\s；;])(?:'+k+')[：:]\\s*([^\\n；;。]{2,110})'))?.[1].trim()||''
 const rename=text.match(/[“「《]([^”」》\n]{5,90})[”」》]\s*(?:正式)?(?:更名|更改名称|改名)为\s*[“「《]([^”」》\n]{5,90})[”」》]/)
 const bare=text.match(/(?:^|\n|由)([^“”《》\n，。]{5,85}?)(?:正式)?更名为([^“”《》\n，。]{5,85})/)
 const previous=competition(rename?.[1]||bare?.[1])
 const next=previous&&competition(rename?.[2]||bare?.[2])
 const former=([h1,title,...lines.slice(0,4)].join('\n')).match(/[（(](?:原名|曾用名|原称|原)[：: “「《]*([^()（）\n”」》]{5,85})[”」》]?[)）]/)
 const parse=s=>s.replace(former?.[0]||'','').split(/\s*(?:\||｜|_|\s-\s)\s*/).map(competition).find(Boolean)
 const heading=parse(h1),page=parse(title)
 const named=competition(field('赛事名称|比赛名称|竞赛名称|大赛名称'))
 const info=next||named||heading||page||lines.slice(0,6).map(parse).find(Boolean)
 if(!info)throw Error('没有识别到明确的赛事名称，请粘贴公告标题和正文或手动填写')
 const old=previous||competition(former?.[1])||competition(field('曾用名|原名'))
 if(old&&nameKey(old.name)!==nameKey(info.name))info.aliases.push(old.name)
 const org=field('主办单位|主办方|主办').split(/\s+(?:承办|协办|报名|比赛时间|参赛)/)[0].trim()
 const organizer=org.length<=70&&!/[<>@=]|\d{7}|电话|联系|微信|密码/.test(org)?org:''
 const tagRules=[[/英语|外语/,'外语'],[/广告/,'广告创意'],[/集成电路/,'集成电路'],[/数学建模/,'数学建模'],[/程序设计|编程/,'程序设计'],[/创新创业/,'创新实践']]
 const tags=[...new Set([...Object.values(groups).flat().filter(t=>info.name.includes(t)),...tagRules.filter(([r])=>r.test(info.name)).map(([,tag])=>tag)])]
 const periods=[],ends=[]
 for(const line of lines){
  const s=line.normalize('NFKC')
  const p=s.match(/^(?:[一二三四五六七八九十\d]+[.、]\s*)?(?:网上|线上)?报名(?:时间|日期|时段|起止时间)\s*:\s*(.{1,95})/)
  if(p){
   const [a,b]=p[1].split(/\s*(?:至|到|—+|~|\s+-\s+|-(?=20\d\d[年./-]))\s*/)
   if(a&&b&&datePart(a)&&datePart(b))periods.push([datePart(a),datePart(b)])
   else periods.push([])
  }
  const e=s.match(/^报名截止(?:时间|日期)?(?:为|至)?\s*:?\s*(20\d\d.{4,30})/)
  if(e)ends.push(datePart(e[1]))
 }
 let start='',end=''
 if(periods.length===1&&periods[0].length===2&&instant(periods[0][0])<=instant(periods[0][1],true)&&ends.every(e=>e===periods[0][1]))[start,end]=periods[0]
 else if(!periods.length&&ends.length===1)end=ends[0]
 const province=provinces.find(p=>info.name.startsWith(p))||(/^全国|^中国/.test(info.name)?'全国':'')
 return {...info,organizer,tags,province,start,end,previous:old?.name||'',page:page?.name||'',heading:heading?.name||'',named:named?.name||'',dateWarning:!!(periods.length+ends.length&&!end)}
}
