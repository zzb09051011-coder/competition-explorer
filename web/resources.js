import {provinces} from './model.js'
import {normalizeNotice} from './notice.js'

const rules=[
 ['答疑与补充',/延期|延长|变更|调整|更正|补充通知|答疑|常见问题|FAQ/i],
 ['获奖公示',/比赛结果|入选名单|获奖名单|获奖公示|获奖情况|评审结果|评奖结果|获奖结果|获奖通报|获奖公告|结果公示|获奖选手/],
 ['作品展示',/优秀作品|获奖作品|优秀案例|作品展播|作品展示/],
 ['赛题真题',/赛题|真题|试题|命题|样题|竞赛题目|题库/],
 ['评分标准',/评审标准|评分|评审细则|评审办法|评审规则|评选标准|评奖办法/],
 ['报名与模板',/报名表|承诺书|模板|模版|授权书|申报表|登记表|推荐表|格式要求|参赛表/],
 ['章程与指南',/章程|简章|规程|指南|赛制|参赛规则|竞赛规则|参赛须知|实施方案|参赛手册|竞赛细则/],
 ['赛事通知',/报名通知|报名公告|参赛通知|关于举办|征集公告|大赛通知|竞赛通知|赛程安排|征稿启事/],
 ['官方附件',/附件|\.(?:docx?|xlsx?|pdf|zip|rar|pptx?)\b/i]
]
export const resourceKinds=rules.map(r=>r[0])
export function resourceType(title,url=''){
 const t=normalizeNotice(title).trim()
 if(/交流会|征题通知|科技成果申请|后续研究|研讨会|喜报|专家推荐|入会|年会费|会员费|抽签结果|励志基金|颁奖盛典|期刊指南|公开指南|赛题原型|关于收取.{0,45}赛题|乘车路线|章程与规划|章程制度|预备会|\.{3}|…/.test(t))return ''
 if(/关于举办/.test(t)&&!/赛事|大赛|比赛|竞赛|挑战赛|创赛|文化节|艺术展演|答辩/.test(t))return ''
 if(!t||t.length>160||/协会章程|学会章程|历届专家|共识指南|赛题征集|获奖新闻|采购|招标|学校总负责|校级|校内|中小学生|研究生组|研究生专场|校赛|电竞|电子竞技|教师组|招聘|^公示公告$|^(大赛|竞赛)?通知公告$/.test(t))return ''
 return rules.find(r=>r[1].test(t))?.[0]||(/\.(docx?|xlsx?|pdf|zip|rar|pptx?)(\?|$)/i.test(url)?'官方附件':'')
}
export function resourcesFor(x,region='全部地区'){
 const res=new Map()
 const add=(url,title,kind,meta='')=>{
  if(!url||!title||!kind)return
  let u
  try{u=new URL(url)}catch{return}
  if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port||/(^|\.)(saikr|saike|bisai|moocollege|easymoo)\.com$/i.test(u.hostname))return
  u.hash=''
  const tag=u.pathname.match(/\.(docx?|xlsx?|pdf|zip|rar|pptx?)$/i)?.[1]?.toUpperCase()
  const key=u.href
  if(!res.has(key))res.set(key,{url,title,kind,meta:[meta,tag].filter(Boolean).join(' · ')})
 }
 for(const r of x.resultEvidence||[])if(r.type==='published'&&(!r.region||region==='全部地区'||r.region===region)&&(!x.root||r.tracks?.includes(x.tracks[0]?.name)))add(r.source,[r.region,r.level,r.group,r.label||'获奖公告'].filter(Boolean).join(' · '),'获奖公示',r.date)
 for(const r of [...(x.savedNews||[]),...(x.resources||[]),...(x.bulletins||[]),...(x.news||[])]){
  const title=normalizeNotice(r.title).replaceAll('&#32;',' ').replaceAll('&ldquo;','“').replaceAll('&rdquo;','”')
  if(region!=='全部地区'&&provinces.some(p=>p!==region&&[p+'赛区',p+'省赛区',p+'市赛区'].some(v=>title.includes(v)))&&!title.includes(region))continue
  const related=[x.name.split(' · ')[0],x.syncTitle,...(x.aliases||[])].filter(Boolean)
  const key=s=>normalizeNotice(s).replace(/20\d\d年?|第[一二三四五六七八九十百\d]+届|[^\p{L}\p{N}]/gu,'').toLowerCase()
  if(/.{3,}(大赛|竞赛|挑战赛)/.test(title)&&!related.some(n=>key(n).length>=5&&key(title).includes(key(n)))&&!/^(附件\d*[:：. ]*)?(大赛|竞赛)/.test(title))continue
  add(r.url,title,resourceType(title,r.url),r.time)
 }
 for(const c of x.cycles||[])add(c.source,c.start.slice(0,4)+' 年报名公告','赛事通知',c.start)
 for(const a of x.archive||[])if(a.month)add(a.source,'本赛往届报名公告','赛事通知',a.month)
 if(x.historySource)add(x.historySource,'往届报名依据','赛事通知',x.historyMonth)
 if(x.source!==x.site||x.portal==='官方公告')add(x.source,'主办方赛事公告','赛事通知',x.published)
 return [...res.values()].sort((a,b)=>resourceKinds.indexOf(a.kind)-resourceKinds.indexOf(b.kind)||b.meta.localeCompare(a.meta))
}
