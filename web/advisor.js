import {windowFor,current,score,instant,status,zone,eligible,feeText} from './model.js'
import {normalizeNotice} from './notice.js'

export const stages=['感兴趣','准备报名','已报名','备赛中','已提交','已获奖']
export const conditions={
 form:['参赛形式','个人','团队'],cost:['参赛费用','免费','收费'],venue:['举办形式','全程线上','线下','线上初赛'],
 work:['提交材料','论文','报告','策划书','PPT','视频','海报','照片','代码','实物','设计稿'],
 ai:['AI 使用','允许使用','限制使用','禁止使用'],teacher:['指导老师','必须有','非必须'],
 cross:['跨校组队','允许跨校','限同校'],major:['专业要求','不限专业','限定专业'],
 entry:['报名资格','自由报名','需要推荐','需要选拔','统一报名']
}
export const conditionDefaults=Object.fromEntries(Object.keys(conditions).map(k=>[k,'全部']))
const types={论文:/论文/,报告:/报告|调研成果/,策划书:/策划书|策划案|计划书|商业计划|项目书/,PPT:/PPT|演示文稿|路演简报/i,视频:/视频|短剧|短片|微电影|动画/,海报:/海报|招贴/,照片:/照片|摄影|组图/,代码:/源代码|源程序|代码|程序设计|编程/,实物:/实物|样机|实体模型|硬件原型/,设计稿:/设计稿|设计方案|设计图|视觉设计|平面设计|设计作品|插画|绘画/}
const compact=s=>normalizeNotice(s).replace(/\s+/g,'')
export function parseConditions(raw){
 const s=compact(raw).replace(/(?:不接受|不允许|禁止|不可|不得|不能|无需|不支持)(?:直接投稿|公开报名|自行报名|自由报名|直接报名|自主报名|自由投稿|单位推荐|学校推荐|院校推荐|现场答辩|现场参赛|现场比赛|线下比赛)/g,''), out={}
 const rule=(key,options)=>{
  const hits=options.filter(([,r])=>r.test(s))
  if(hits.length===1)out[key]=hits[0][0]
 }
 const local=/不(?:支持|允许|可)跨校|不能跨校|不得跨校|禁止跨校|跨校组队无效|限同校|来自(?:于)?同一(?:所)?(?:学校|高校)|须同校/.test(s)
 const open=/(?<!不)(?:允许|支持|可以?|鼓励)(?:跨(?:专业|年级)[、,]){0,2}跨校|可跨院校/.test(s.replace(/不(?:支持|允许|可)跨校/g,''))
 if(local!==open)out.cross=local?'限同校':'允许跨校'
 const ban=/(?:禁止|不得|不允许|不可|严禁|不能)(?:使用|采用|用|由)?(?:生成式)?(?:AI|人工智能)/i.test(s)
 const limit=/(?:AI|人工智能)[^。；]{0,36}(?:须标注|需注明|必须标注|如实标注|须在.{0,12}标注|需在.{0,12}注明|需标注|须注明|需要声明|限制在|不得超过|标明)|仅(?:允许|可).{0,12}(?:AI|人工智能)|禁止纯AI|不得完全由AI|不能完全由AI|严禁.{0,12}纯AI|(?:允许|仅限|可使用).{0,8}AI辅助/i.test(s)
 const allow=/(?<!不)(?:允许|可以?|支持|鼓励)(?:使用|采用|用)?(?:生成式)?(?:AI|人工智能)/i.test(s.replace(/不允许|不可/g,''))
 if(limit&&!ban)out.ai='限制使用'
 else if(ban&&!allow&&!/例外|除外|辅助|仅限|完全|虚假|侵权|为主体|纯AI/.test(s))out.ai='禁止使用'
 else if(allow&&!ban&&!/须|仅限|比例|说明|要求|标注|限制|注明|辅助/.test(s))out.ai='允许使用'
 if(/(?:不要求|无需|不设|可不|不强制|鼓励不填|不须).{0,6}指导(?:教师|老师)|可配备?.{0,8}指导(?:教师|老师)|指导(?:教师|老师).{0,4}(?:可选|非必|可不|不作要求)/.test(s))out.teacher='非必须'
 else if(/(?:必须|须有|须配备|须指定|至少).{0,8}指导(?:教师|老师)|指导(?:教师|老师).{0,4}(?:必填|至少|必须)/.test(s))out.teacher='必须有'
 rule('venue',[['全程线上',/全程(?:在线|线上|网络)(?:比赛|竞赛|举办|举行|进行|参赛|评审|完成|$|。)|全线上|全流程线上/],['线上初赛',/线上初赛|初赛.{0,6}(?:线上|网络|在线)|线上初评/]])
 if(!out.venue&&/现场(?:参赛|绘画|比赛|答辩|制作|操作)|线下(?:比赛|举行|决赛|参赛)|现场实操/.test(s))out.venue='线下'
 rule('major',[['不限专业',/不限专业|无专业限制|专业及年级不限|专业不限|各专业均可|不限制专业/],['限定专业',/(?:仅限|限于|只限).{0,16}专业(?:的)?(?:学生|在读|本科生|师生)|必须为.{0,10}专业(?:的)?(?:学生|本科生)/]])
 if(/选拔后|选拔产生|选拔推荐|经.{0,6}选拔/.test(s))out.entry='需要选拔'
 else if(/院校推荐|学校推荐|单位推荐|须.{0,6}推荐报名/.test(s))out.entry='需要推荐'
 else if(/统一.{0,4}报名|统一组织报名/.test(s))out.entry='统一报名'
 else if(/自由报名|自行报名|直接报名|自主报名|自由投稿|直接投稿|公开报名/.test(s))out.entry='自由报名'
 return out
}
// Only concrete, attributable terms are eligible for display and filtering.
export function evidenceRules(x){
 if(!x.detected?.source||!x.detected.lines?.length)return {}
 if(x.detected.published&&x.start&&Number(x.start.slice(0,4))-Number(x.detected.published.slice(0,4))>1)return {}
 const out={}
 for(const line of x.detected.lines){
  if(/问[:：]|[?？]|是否|能否|如何|可以吗|建议核对|教师组|研究生组|专科组|仅限.*赛道|除外|赛道.{0,20}组队/.test(line))continue
  for(const [key,val] of Object.entries(parseConditions(line))){
   if(!out[key])out[key]=new Set()
   out[key].add(val)
  }
 }
 return Object.fromEntries(Object.entries(out).filter(([,vals])=>vals.size===1).map(([k,v])=>[k,[...v][0]]))
}
const cache=new WeakMap()
export function variants(x){
 if(cache.has(x))return cache.get(x)
 const p=x.profile||[]
 const base=[x.name,p[0],p[3],p[4],x.guide,x.accessNote].join('。')
 const items=(x.tracks?.length?x.tracks:[{}]).map(t=>{
  const text=compact([base,t.name,t.tip,t.team].join('。'))
  const spec=compact(x.verified?.team?.[t.name]||t.team||'')
  const n=spec.match(/(?:^|每队|学生)(\d{1,2})(?:[-—–至~](\d{1,2}))?(?:人|名学生)/)
  let min=n?+n[1]:p[1],max=n?+(n[2]||n[1]):p[2]
  if(/仅限个人|只限个人|仅接受个人|个人(?:参赛|赛)$/.test(spec))min=max=1
  const form=[]
  const explicit=compact(/^(?:仅限|只限|仅接受)?(?:团队参赛|团队赛|个人参赛|个人赛)$/.test(spec)?spec:[p[0],p[4],t.team,t.name].join('。')).replace(/(?:不允许|不接受|禁止|不可|不得|不能|严禁|无需)(?:以)?(?:个人名义|个人参赛|单人参赛|团队参赛|团队赛|组队)/g,'')
  if(min===1||!min&&/(个人(?:和|或|、|及|与)?(?:以)?团队|个人参赛|可个人|个人名义|单人参赛|个人或集体)/.test(explicit))form.push('个人')
  if(max>1||min>1||!max&&/个人.{0,2}团队|个人或集体|团队参赛|可组队|每队|须组队|团队赛/.test(explicit))form.push('团队')
  const fee=t.fee||x.fee
  const cost=fee?.free?'免费':fee?.person||fee?.team?'收费':''
  const specific=compact([t.name,t.tip].join(' '))
  const own=Object.keys(types).filter(k=>types[k].test(specific))
  const work=own.length&&x.tracks.length>1?own:Object.keys(types).filter(k=>types[k].test(text))
  const common={...(!x.tracks.length||x.tracks.length===1?evidenceRules(x):{}),...x.conditions,...x.verified?.rules,...t.conditions}
  if(x.verified?.tracks?.[t.name])Object.assign(common,x.verified.tracks[t.name])
  if(t.name&&/个人赛$/.test(t.name))common.cross=''
  if(t.name&&/个人赛$/.test(t.name)&&!x.conditions?.teacher)common.teacher=''
  if(!common.teacher&&/^(?:可选|非必需|非必须|不需要)$/.test(p[3]))common.teacher='非必须'
  return {...common,form,cost,work,fee,min,max,text,...windowFor(x,t)}
 })
 cache.set(x,items)
 return items
}
export function fits(x,f){
 return variants(x).some(t=>{
  if(f.size&&f.size!=='全部'){
   const n=parseInt(f.size)||1
   if(f.size==='待确认'?t.min&&t.max:n===1?!t.form.includes('个人'):!t.min||!t.max||(n===6?t.max<6:n<t.min||n>t.max))return false
  }
  return Object.keys(conditions).every(k=>{
   const v=f[k],values=[t[k]].flat().filter(Boolean)
   return !v||v==='全部'||(v==='未说明'?!values.length:values.includes(v))
  })
 })
}
export const skills={
 'PS / 插画':/海报|视觉传达|摄影|绘画|插画|平面设计|文创|图像/,'视频剪辑':/影视|视频|短片|摄影|动画|微电影/,
 'Python':/编程|算法|建模|数据|人工智能|程序设计|软件开发/,'数学建模':/数学建模|运筹|统计建模|优化模型/,
 'AIGC':/AIGC|生成式|AI创意|AI绘画|AI视频/i,'商业策划':/商业|营销|经营|创业|商科|策划|市场调研/,
 '论文写作':/论文|报告|调研|写作|征文|建模|研究课题/,'硬件开发':/机械|硬件|电子|机器人|嵌入式|智能车/,
 '演讲答辩':/答辩|路演|演讲|辩论|讲解/,'三维设计':/建筑|三维|3D|机械|工业设计|景观/i,
 '数据分析':/数据|调研|统计|金融|财务|建模/,'外语':/外语|翻译|英语|跨文化/
}
export function prep(x){
 const ts=variants(x), text=x.name+' '+x.tags.join(' ')+' '+ts.map(v=>v.name).join(' ')
 const abilities=Object.keys(skills).filter(k=>skills[k].test(text))
 const materials=[...new Set(ts.flatMap(t=>t.work))]
 const level=/样机|机器人|硬件|机械|芯片|创业计划|系统开发/.test(text)?3:/建模|调研|商业|编程|创新创业|论文/.test(text)?2:/摄影|征文|口号|诗词/.test(text)?0:1
 const [low,high]=[[1,5],[3,10],[7,21],[14,45]][level]
 const actions=[
 '先核对主题和版权要求，整理原创素材，按规定尺寸和格式导出。',
 '列出交付清单，先做样稿或分镜，预留一次评审和修改时间。',
 '对照评分项拆解问题，验证关键数据或方案，做一次完整限时模拟。',
 '先做可演示的原型或验证核心假设，再补测试记录、成本分析和演示材料。'
 ]
 return {low,high,abilities,materials,action:actions[level]}
}
export function feeFor(t,n){
 const fee=t.fee
 if(fee?.free)return 0
 if(!fee||fee.currency==='USD'||!fee.team&&!fee.person)return null
 if(!n&&fee.person&&t.max!==1)return null
 return (fee.person||0)*(n||1)+(fee.team||0)
}
export function matchOptions(x,user,now=Date.now(),includeFuture=false,weights){
 if(!eligible(x,user))return []
 const n=+user.people||0
 const results=[]
 for(const v of variants(x)){
  const track=x.tracks[variants(x).indexOf(v)]
  const p=track&&x.tracks.length>1?prep({...x,tracks:[track]}):prep(x)
  const st=status(v,now)
  if(st==='未开始'&&!includeFuture||n&&(v.min&&n<v.min||v.max&&n>v.max))continue
  if(n===1&&v.form.length===1&&v.form.includes('团队')&&!v.min&&/仅限团队|只接受团队|须组队|为团体赛/.test(v.text))continue
  if(user.grade&&user.grade!=='不限'&&/仅限大[一二三四](?:学生|本科生)/.test(v.text)&&!v.text.includes('仅限'+user.grade))continue
  const cost=feeFor(v,n||(v.min===v.max?v.min:0)),cap=user.budget!==''&&user.budget!=null?+user.budget:Infinity
  if(cost!=null&&cost>cap||cap===0&&v.cost==='收费'||v.fee?.person&&v.fee.currency!=='USD'&&v.fee.person*(n||v.min||1)+(v.fee.team||0)>cap)continue
  const reasons=[],unknown=[]
  let points=0,total=0
  const weigh=(w,pass,yes,no)=>{total+=w;if(pass)points+=w;(pass?reasons:unknown).push(pass?yes:no)}
  weigh(20,st==='报名中'||st==='即将报名',st,st==='未开始'?'等待下届公告':st==='已公布截止'?'起报时间未公布':'报名时间待核实')
  const names=x.tracks.map(t=>t.name)
  const hits=(user.skills||[]).filter(k=>p.abilities.includes(k)&&(!names.some(name=>skills[k].test(name))||skills[k].test(v.name)))
  if(user.skills?.length)weigh(30,hits.length,hits.join('、'),'技能方向未匹配')
  if(user.major)weigh(12,v.major==='不限专业'||v.text.includes(user.major)||x.tags.some(t=>t.includes(user.major)),'专业方向相符或不限专业','请核对专业限制')
  if(user.grade&&user.grade!=='不限')weigh(5,v.text.includes(user.grade)||/年级不限|不限年级/.test(v.text),'年级相符','年级要求未核实')
  if(n)weigh(15,v.min&&v.max||n===1&&v.form.includes('个人'),n+' 人可参赛','人数待核实')
  if(Number.isFinite(cap))weigh(15,cost!=null,'预计报名费 '+cost+' 元','费用或计费方式待核实')
  if(user.days)weigh(12,+user.days>=p.low,'可用天数符合估算','备赛时间偏紧')
  if(st!=='未开始'&&user.days&&v.end&&instant(v.end,true)-now<p.low*86400000)unknown.push('距报名截止不足 '+p.low+' 天，请核对交稿时间')
  if(user.goal==='积累作品集')weigh(12,p.materials.length,'可产出作品','提交物待核对')
  if(user.goal==='冲击国奖')weigh(12,x.province==='全国'&&x.number,'全国榜单赛事','未匹配全国榜单')
  if(user.goal==='锻炼能力'){
   const d=score(x,weights)
   if(d.points==null)unknown.push('难度资料不足')
   else weigh(12,d.points<70,'规则估算难度适中','可能有挑战')
  }
  if(x.accessNote)unknown.push(x.accessNote)
  results.push({x,v,st,p,reasons,unknown,specific:hits.some(k=>skills[k].test(v.name)),points:Math.round(100*points/total)})
 }
 return results.sort((a,b)=>b.points-a.points||Number(b.specific)-Number(a.specific))
}
export function match(x,user,now=Date.now()){
 return matchOptions(x,user,now)[0]||null
}

export const radarTabs=['开放报名','即将截止','即将发布']
export function radar(events,tab,now=Date.now()){
 const rows=[]
 const today=zone(now).slice(0,10)
 for(const x of events){
  const w=current(x,now)
  if(tab==='开放报名'||tab==='即将截止'){
   const soon=tab==='即将截止'
   for(const t of variants(x)){
    const end=instant(t.end,true)
    if(status({...t,finished:x.finished},now)!=='报名中'&&!(soon&&status(t,now)==='已公布截止')||soon&&!(end>=now&&end-now<7*86400000))continue
    rows.push({x,key:soon?end:-instant(t.start),note:[t.name,soon?'截止 '+t.end:'开始 '+t.start].filter(Boolean).join(' · ')})
   }
  }else if(tab==='即将发布'){
   if(w.estimate&&w.target&&w.target>=today.slice(0,7)&&w.target<=zone(now+92*86400000).slice(0,7))rows.push({x,note:'据往年预计 '+w.target,key:Date.parse(w.target+'-01')})
  }else if(tab==='今日新增'){
   if(x.addedAt&&zone(x.addedAt).startsWith(today))rows.push({x,note:'今日收录 '+zone(x.addedAt).slice(11),key:-x.addedAt})
  }else{
   for(const log of (x.updates||[]).filter(l=>l.type===tab))rows.push({x,key:-log.at,note:zone(log.at).slice(0,10)+' · '+log.note,url:log.url})
  }
 }
 const seen=new Set()
 return rows.sort((a,b)=>a.key-b.key).filter(r=>{
  const key=r.x.id+(tab==='重要变更'?r.key:'')
  if(seen.has(key))return false
  seen.add(key);return true
 })
}
export const otherRanks={free:'免费赛事',solo:'个人参赛',online:'全程线上',newest:'最新发布',easy:'新手友好',prize:'奖金榜'}
export function practical(events,key,now=Date.now(),weights){
 const rows=[]
 for(const x of events){
  if(key==='newest'){
   if(x.published)rows.push({x,points:Date.parse(x.published),label:x.published,sub:'官方发布日期'})
  }else if(key==='prize'){
   if(x.prize?.source&&x.prize.amount>0)rows.push({x,points:x.prize.amount,label:'¥ '+x.prize.amount.toLocaleString('zh-CN'),sub:x.prize.note})
  }else if(key==='easy'){
   const d=score(x,weights)
   if(d.points==null)continue
   const p=prep(x)
   const points=Math.round(100-d.points*.55-Math.min(30,p.low*2)+(fits(x,{form:'个人'})?5:0)+(fits(x,{cost:'免费'})?5:0))
   rows.push({x,points,label:points+' 分',sub:'平台估算 · 备赛 '+p.low+'–'+p.high+' 天'})
  }else{
   const v=variants(x).filter(v=>key==='free'?v.cost==='免费':key==='online'?v.venue==='全程线上':v.form.includes('个人')).sort((a,b)=>sortTime(a)-sortTime(b))[0]
   if(v)rows.push({x,points:-sortTime(v),label:sortTime(v)<9e14?v.end.slice(0,10):'待新公告',sub:[v.name,otherRanks[key],v.fee&&feeText(v.fee)].filter(Boolean).join(' · ')})
  }
  function sortTime(v){const end=instant(v.end,true);return end>=now?end:9e14}
 }
 return rows.sort((a,b)=>b.points-a.points)
}
export function trust(x){
 const c=x.check,w=current(x)
 if(c?.state==='failed')return '来源异常'
 if(w.estimate)return '往年预计'
 if(c?.state==='updated'&&c.evidence?.verified&&Date.now()-c.at<7*86400000)return '官方已更新'
 if(c?.evidence?.verified&&!c.evidence.untrusted&&['updated','same'].includes(c.state))return '时间已核实'
 if(c?.state==='conflict')return '日期有冲突'
 if(!w.start&&!w.end)return '时间未公布'
 return x.live?'公开采集':'基础目录'
}
