// Only extract bounded facts. Never publish arbitrary page text or use an old snapshot as a request target.
import {normalizeNotice} from './web/notice.js'
const designId='contest-99ff6e271b18145a'
const fields=/^[\u4e00-\u9fffA-Za-z0-9 .%×/、，。；：:–—()（）-]{1,180}$/
const key=s=>normalizeNotice(s).replace(/\s/g,'')
function lines(html){
 if(typeof html!=='string'||html.length>2000000||/<title[^>]*>[^<]*(?:验证码|安全验证|登录|访问受限|captcha|forbidden)/i.test(html))return []
 return html.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template|header|footer|nav)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
  .replace(/<\/?(br|p|li|tr|div|h[1-6])\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/&times;/gi,'×')
  .split(/\n/).map(t=>key(t)).filter(Boolean)
}
function headings(text){
 return text.replace(/^(?:(?:[A-Z]|\d{1,2}|[一二三四五六七八九十]+)[、.．]|[（(][一二三四五六七八九十\d]+[）)])/,'').replace(/[:：]$/,'')
}
const formats=['MP4','JPG','JPEG','PDF','PNG','PPTX','WAV','MP3','GIF']
function specs(list){
 const facts=new Set()
 for(const line of list){
  if(line.length>250||/联系方式|电话|微信|邮箱|登录|密码|https?|@|二维码|例[:：]|禁止|不得使用|不接受|不支持|无需|不限于|建议|参考|往届|取消|暂定|可选|例如|附件下载/.test(line))continue
  for(const part of line.split(/[。；;]/)){
   const format=part.match(/(?:格式(?:为)?[:：]?|提交[:：]|^)(MP4|JPG|JPEG|PDF|PNG|PPTX|WAV|MP3|GIF)(?:格式|文件|$|[,，])/i)
   if(format&&formats.includes(format[1].toUpperCase())&&!/[、或/](?:MP4|JPG|JPEG|PDF|PNG|PPTX|WAV|MP3|GIF)/i.test(part)){
    const cap=(part.match(/(?:MB|GB)\b/gi)||[]).length<=1&&part.match(/(?:不超过|不大于|≤)(\d{1,4})(MB|GB|M|G)\b/i)
    facts.add((/线上提交/.test(part)?'线上文件':'文件格式')+' '+format[1].toUpperCase()+(cap?'，上限 '+cap[1]+' '+cap[2].toUpperCase():''))
   }
   const duration=part.match(/(?:视频长度|视频时长|作品时长|时长要求)[:：为]?(\d{1,3})[至~—–-](\d{1,3})(分钟|秒)/)
   if(duration&&+duration[1]<+duration[2])facts.add('时长 '+duration[1]+'–'+duration[2]+' '+duration[3])
   const pics=part.match(/(?:提交|附)(?:作品)?宣传图(\d{1,2})张/)
   if(pics)facts.add('宣传图 '+pics[1]+' 张')
   const res=part.match(/(?:清晰度|分辨率)不低于(\d{3,4})[pP]/)
   if(res)facts.add('清晰度至少 '+res[1]+'P')
   const pages=part.match(/(?:报告|策划书|说明书)(?:篇幅)?不超过(\d{1,3})页/)
   if(pages)facts.add(part.match(/报告|策划书|说明书/)[0]+'最多 '+pages[1]+' 页')
  }
 }
 const result=[...facts]
 if(new Set(result.map(s=>s.split(' ')[0])).size!==result.length)return []
 return result.slice(0,5)
}
function adSpecs(name,section){
 const s=section.join('\n')
 if(name==='视频类'&&/线上提交:mp4格式,影视广告、短视频广告文件大小不超过30MB,微电影广告文件大小不超过50MB/i.test(s))
  return ['线上文件 MP4，影视广告和短视频广告上限 30 MB，微电影广告上限 50 MB']
 if(name==='互动类'){
  const facts=[]
  if(/线上互动广告:线上提交作品发布后的链接及二维码/.test(s))facts.push('线上互动广告提交已发布的作品地址和二维码')
  if(/线下互动广告:.*mp4格式文件,视频时长180秒以内.*大小不超过50MB/i.test(s))facts.push('线下互动广告演示用 MP4，最多 180 秒、50 MB')
  return facts
 }
 if(name==='文案类'&&/线上提交:.*文本输入框.*直接录入作品内容/.test(s))return ['线上直接在文本框录入文案']
 if(name==='UI类'&&/线上线下均提交pdf格式文件,页面尺寸为A4,文件大小不超过100MB/i.test(s))return ['线上线下均交 A4 版 PDF，上限 100 MB']
 if(name==='科技类'&&/线上提交:pdf文件,页面尺寸为A4,内容不超过40页,文件大小不超过100MB.*需附上生成式AI工具的原始输出文件/i.test(s))
  return ['线上文件 A4 版 PDF，最多 40 页、100 MB','附生成式 AI 原始输出及使用过程说明或截图']
 return specs(section.filter(t=>/线上提交:/.test(t)))
}
export function noticeFacts(x,html,only=''){
 const rows=lines(html)
 if(!rows.length)return []
 if(x.id===designId&&only){
  if(!rows.slice(0,30).includes(key(only)))return []
  const body=rows.filter(t=>/^作品要求:/.test(t))
  const parts=body.length===1?specs(body):[]
  return parts.length?[[only,parts]]:[]
 }
 const text=rows.join('\n')
 if(x.id==='ad'){
  if(!text.includes('第18届全国大学生广告艺术大赛参赛指南')||!x.edition.includes('十八'))return []
  const start=rows.findIndex(t=>t.includes('作品规格及提交要求'))
  if(start<0)return []
  rows.splice(0,start+1)
 }else if(x.id==='calc'){
  if(!x.edition.includes('2026')||!text.includes('2026年(第19届)中国大学生计算机设计大赛')||!text.includes('同一所院校的2~9名本科生')&&!text.includes('同一所院校的2～9名本科生'))return []
  return [['',['同校本科生组队，每件作品 2–9 人']]]
 }else{
  const year=x.edition?.match(/20\d\d/)?.[0]
  if(!year||!rows.slice(0,15).some(t=>t.includes(key(x.name))&&t.includes(year)))return []
 }
 if(x.id==='ad')for(const [i,line] of rows.entries())if(/^I\.科技类\(生成式AI设计方向\)$/.test(line))rows[i]='I.科技类'
 const result=[]
 for(const t of x.tracks){
  const indices=rows.flatMap((s,i)=>headings(s)===key(t.name)?[i]:[])
  if(indices.length!==1)continue
  const section=[]
  for(const line of rows.slice(indices[0]+1,indices[0]+18)){
   if(x.tracks.some(v=>headings(line)===key(v.name))||/^(?:[A-Z]\.|[一二三四五六七八九十]+、|[（(][一二三四五六七八九十]+[）)]|.{1,20}(?:组|类|赛道)[:：]?$)/.test(line))break
   if(/(?:提交|要求|格式|文件|时长)/.test(line))section.push(line)
  }
  const parts=x.id==='ad'?adSpecs(t.name,section):specs(section)
  if(parts.length)result.push([t.name,parts])
 }
 return result
}
export function attachFacts(x,html,url,at,only=''){
 const result=noticeFacts(x,html,only)
 let count=0
 for(const [name,parts] of result){
  if(!parts.length||!parts.every(v=>fields.test(v)))continue
  const target=name?x.tracks.find(t=>t.name===name):x
  if(!target)continue
  target.noticeSpec={parts,source:url,at}
  count++
 }
 return count
}
export function prepareTracks(events){
 const ad=events.find(x=>x.id==='ad')
 if(!ad?.edition.includes('十八')||ad.source!=='https://www.sun-ada.net/home/about_intrs2.html')return
 for(const name of ['互动类','广播类','UI类','科技类'])if(!ad.tracks.some(t=>t.name===name))ad.tracks.push({name,split:false,tags:['广告创意']})
}
export async function collectTrackNotices(site,request,classify){
 prepareTracks(site.events)
 if(!site.report.live)return
 for(const [id,title,url,only] of [
  ['ad','大广赛 · 作品规格','https://www.sun-ada.net/home/about_intrs2.html'],
  ['calc','计算机设计大赛 · 参赛条件','https://jsjds.blcu.edu.cn/gyds1/csyq.htm'],
  [designId,'好创意 · 智慧感知穿戴','https://www.cdec.org.cn/articleDetail/2367','智慧感知穿戴类']
 ]){
  const x=site.events.find(x=>x.id===id)
  if(!x)continue
  const owner=new URL(url).hostname
  const entry={id:'rules-'+id,name:title,kind:'赛道要求',url,ok:false,count:0}
  site.report.sources.push(entry)
  if(site.report.sources.some(t=>t!==entry&&new URL(t.url).hostname===owner&&!t.ok&&/受限|限流|验证|超时|网络|DNS/.test(t.reason))){entry.reason='同站请求失败，暂停读取';continue}
  try{
   if((only?x.source!=='https://www.cdec.org.cn/articleDetail/2363'||!x.edition.includes('2027'):x.source!==url)){entry.reason='届次或来源变化，待复核';continue}
   entry.count=attachFacts(x,await request(url),url,site.report.at,only)
   entry.ok=entry.count>0
   if(!entry.ok)entry.reason='未确认届次、赛道或规格，仅保留目录说明'
  }catch(err){entry.reason=classify(err).message}
 }
}
