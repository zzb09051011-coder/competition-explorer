export const groups={
 '工科类':['机器人','机械创新','电子设计','集成电路','智能制造','智能汽车','土木建筑','测绘与GIS','能源工程','交通运输','材料与化工','工程实践','数字孪生'],
 '商科类':['企业经营沙盘','商科综合','企业决策','市场调研','营销策划','品牌策划','电子商务','国际贸易','商务谈判','供应链管理','会计金融','财税审计','金融投资','会展策划'],
 '计算机类':['程序设计','软件开发','人工智能','大模型与智能体','算法竞赛','大数据','网络安全','网络技术','物联网','游戏开发','区块链'],
 '数学与建模类':['数学竞赛','数学建模','统计建模','运筹优化','数据分析','数字经济','交叉学科建模','电工建模','数据可视化'],
 '设计类':['视觉传达','海报与插画','摄影','短视频','AIGC','动画与短片','数字媒体','三维数字建模','工业设计','交互设计','广告创意','空间与景观','文创产品'],
 '创新创业类':['创新实践','科技创新','商业创新','商业计划','创业模拟','产业命题','科技发明','乡村振兴','社会公益','绿色创新','初创企业'],
 '人文社科类':['思政教育','红色文化','文旅创意','文博创意','非遗传承','文化创意','社会调查','文学写作','演讲辩论','外语','教育教学','法律','基层治理','公共文化','廉洁文化','新闻传播'],
 '其他':['职业发展','职业规划','基础科学','物理与力学','化学实验','生命科学','医药健康','生态环境','农业科技','安全科普','综合']
}
export const groupOf=tag=>Object.keys(groups).find(group=>groups[group].includes(tag))
export const directions=(group,events,selected='全部')=>{
 const tags=new Set(events.flatMap(x=>x.tags))
 return (groups[group]||[]).filter(tag=>tag===selected||tags.has(tag))
}
export function subjectTags(x,group,tag){
 const parent=groups[group]&&groups[group].some(t=>x.tags.includes(t))?group:x.tags.map(groupOf).find(Boolean)
 const choices=parent?x.tags.filter(t=>groups[parent].includes(t)):x.tags
 return [...new Set([parent,x.tags.includes(tag)?tag:null,...choices,...x.tags].filter(Boolean))].slice(0,3)
}
export const provinces='北京 上海 天津 重庆 河北 山西 内蒙古 辽宁 吉林 黑龙江 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆 香港 澳门 台湾'.split(' ')
export const catalog=''
export const zone=t=>new Date(+t+28800000).toISOString().slice(0,16)
export const instant=(s,end=false)=>s ? Date.parse(s+(s.length===10?(end?'T23:59:59.999':'T00:00'):end?':59.999':'')+'+08:00') : NaN
export function status(x,now=Date.now()){
 const a=instant(x.start),b=instant(x.end,true)
 if(now>b||x.finished&&!Number.isFinite(b)) return '未开始'
 if(now<a) return '即将报名'
 if(now>=a && now<=b) return '报名中'
 if(!x.start&&now<=b)return '已公布截止'
 return '待确认'
}
export function windowFor(x,t={}){
 // Don't attach a previous edition's closing date to a new opening.
 const start=t.start||(!t.end||instant(x.start)<=instant(t.end,true)&&instant(t.end,true)-instant(x.start)<367*86400000?x.start:'')
 const end=t.end||(!t.start||instant(x.end,true)>=instant(t.start)&&instant(x.end,true)-instant(t.start)<367*86400000?x.end:'')
 return {name:t.name||'',start,end,finished:t.finished??x.finished}
}
export function windowsOf(x){
 return x.tracks?.some(t=>t.start||t.end)?x.tracks.map(t=>windowFor(x,t)):[windowFor(x)]
}
export function current(x,now=Date.now()){
 const order=['报名中','已公布截止','即将报名','待确认','未开始']
 const w=windowsOf(x).map(w=>({...w,status:status(w,now)})).sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||(a.status==='未开始'?-1:1)*((instant(a.end,true)||Infinity)-(instant(b.end,true)||Infinity)))[0]
 const stages=(x.stages||[]).filter(t=>t.source&&(!t.track||t.track===w.name)&&(!t.end||!w.start||t.end>=w.start.slice(0,10)))
 const last=Math.max(...stages.map(t=>instant(t.end,true)).filter(Number.isFinite))
 w.playing=w.status==='报名中'||!!(w.status==='未开始'&&last>=now&&instant(w.end,true)<now)
 if(w.playing&&w.status==='未开始'){w.status='进行中';w.closed=true}
 if(w.playing)w.stages=stages
 if(!x.irregular&&(w.status==='未开始'||w.status==='待确认'&&!w.start)){
  const today=zone(now).slice(0,7)
  const h=[{month:w.start?.slice(0,7),source:x.source||x.site},{month:x.historyMonth,source:x.historySource||x.source||x.site},...(x.archive||[]).filter(a=>a.closed)].filter(a=>a.month&&a.source&&a.month<=today).sort((a,b)=>b.month.localeCompare(a.month))[0]
  if(h){
   w.estimate={month:h.month,source:h.source}
   const m=h.month.slice(5,7)
   w.target=Math.max(+today.slice(0,4)+(m<today.slice(5)?1:0),+h.month.slice(0,4)+1)+'-'+m
   if(w.status==='待确认')w.status='未开始'
  }
 }
 return w
}
export const disciplines=x=>Object.keys(groups).filter(k=>groups[k].some(s=>x.tags.includes(s)))

export function eligible(x,{region}){
 if(region==='全部地区')return true
 if(x.accessSource&&x.allowedRegions?.length)return x.allowedRegions.includes(region)
 return x.province==='全国'||region===x.province||!!(x.accessSource&&x.nationalAccess)
}
export function feeText(f){
 if(f?.currency==='USD')return f.team+' 美元/队'
 if(f?.free)return '免费'
 return [f?.person>0?f.person+' 元/人':'',f?.team>0?f.team+' 元/队':''].filter(Boolean).join(' + ')||'费用待确认'
}
export function charges(x){
 return [...(x.fee?[{fee:x.fee,name:''}]:[]),...x.tracks.filter(t=>t.fee).map(t=>({fee:t.fee,name:t.name}))]
}
export const metrics=['竞争范围','选拔轮次','作品要求','现场评审']
export const factors=metrics
export const presets={hard:{name:'获奖难度',weights:[30,30,25,15]}}
export function score(x,weights=presets.hard.weights){
 const s=[x.name,x.profile?.[0],x.guide,...x.tracks.map(t=>t.name)].join(' ')
 const stages=[/初赛|初评|资格赛|初审/,/复赛|复评|半决赛|省赛|省级选拔/,/决赛|终评|终审/].filter(r=>r.test(s)).length
 const values=[x.province==='全国'?90:60,stages?Math.min(100,stages*30+10):50,
 /样机|原型|实物|芯片|机器人|硬件|实验|系统开发|科研/.test(s)?95:/设计|建模|程序|论文|报告|方案|项目|作品|创业/.test(s)?75:50,
 /答辩|路演|现场评审|现场演示/.test(s)?95:/现场|限时|实操/.test(s)?75:50]
 const sum=weights.reduce((a,b)=>a+b,0)
 const rule=sum?weights.reduce((v,w,i)=>v+w*values[i],0)/sum:0
 const a=x.awards,actual=a?.total>0&&a.winners>=0&&a.winners<=a.total
 return {points:Math.round(10*(actual?0.7*100*(1-a.winners/a.total)+0.3*rule:rule))/10,values,sum,actual}
}
export function ranked(events,mode,weights,unit='person'){
 if(mode==='fee')return events.flatMap(x=>{
  const rows=[]
  for(const {fee,name} of charges(x)){
   if(fee.currency==='USD')continue
   const amount=fee.free?0:fee[unit]
   if(amount==null)continue
   const prev=rows.find(r=>r.points===amount&&r.fee.note===fee.note&&feeText(fee)===feeText(r.fee))
   if(prev)prev.track+='/'+name
   else rows.push({x,points:amount,track:name,fee})
  }
  return rows
 }).sort((a,b)=>a.points-b.points)
 const timed=mode==='start'||mode==='end'
 return events.flatMap(x=>{
  if(!timed)return [{x,...score(x,weights)}]
  const rows=[]
  for(const w of windowsOf(x)){
   const when=status(w)==='未开始'||!w[mode]||instant(w[mode],mode==='end')<Date.now()?'':w[mode]
   const prior=rows.find(row=>row.when===when)
   if(prior)prior.track+='、'+w.name
   else rows.push({x,when,track:w.name})
  }
  return rows
 }).sort((a,b)=>timed?(instant(a.when,mode==='end')||Infinity)-(instant(b.when,mode==='end')||Infinity):b.points-a.points)
}

// Keep the original record for editing and directory lookups. Each round has its own bookmark and dates.
export function cards(x){
 const singles=x.tracks.filter(t=>t.split)
 if(!singles.length)return [x]
 const rest=x.tracks.filter(t=>!t.split)
 return [...(rest.length?[{...x,tracks:rest}]:[]),...singles.map(t=>{
  const profile=[...x.profile]
  const n=t.team?.match(/^(\d+)(?:[–—\-至](\d+))?\s*(?:名选手|人|名学生)/)
  if(n){profile[1]=+n[1];profile[2]=+(n[2]||n[1])}
  if(t.team)profile[4]=t.team
  return {...x,profile,id:x.id+'~'+encodeURIComponent(t.name).replaceAll("'","%27"),root:x.id,
   name:x.name+' · '+t.name,grade:'',school:null,fee:t.fee||x.fee,favorite:!!x.starredTracks?.includes(t.name),tracks:[t],
   historyMonth:t.historyMonth,historySource:t.historySource,archive:t.archive,stages:t.stages||x.stages?.filter(v=>v.track===t.name),start:windowFor(x,t).start,end:windowFor(x,t).end,tags:t.tags?.length?t.tags:x.tags}
 })]
}
export function forecast(w){
 if(w.estimate){
  const month=w.target.slice(0,4)+' 年 '+Number(w.target.slice(5))+' 月'
  return '据往年预计 · '+month
 }
 if(w.closed)return '本届报名已截止'
 return w.status==='未开始'?'下届时间未公布':''
}
// The issuer determines the public section. Academic status and topic tags
// are independent, so a department's contest can still be found by discipline.
export function kindOf(x){
 const orgs=x.orgs||[]
 if(x.kind==='地方政府'||orgs.includes('地方政府'))return '地方政府'
 if(x.listed&&x.academic&&orgs.includes('教育部门'))return '学科竞赛'
 if([x.source,x.site].some(s=>{
  if(!s)return false
  try{return /(?:^|\.)gov\.(?:cn|hk|mo|tw)$/.test(new URL(s).hostname.replace(/\.$/,''))}catch{return false}
 }))return '地方政府'
 const issuer=[x.organizer,x.hostUnit,x.publisher].filter(Boolean).join('、').replace(/\s/g,'')
 if(/人民政府|[市省区县镇州]政府|管委会|管理委员会|教育(?:委员会|厅|局|部)|教委|党工委|市委宣传部|纪委监委|民政事务处|康乐及文化事务署|政务服务局|(?:文化|文旅|旅游|文物|文广|文体|教育|发展改革|人社|商务|科技|自然资源|生态环境|广播电视|广电|人力资源|农业农村|应急管理|市场监管|经济和信息化|工业和信息化|住房和城乡建设)[\u4e00-\u9fa5]{0,9}(?:厅|局|委员会|委办)|文旅委|文化旅游委|文化和旅游部|人力资源和社会保障部/.test(issuer))return '地方政府'
 if(orgs.some(o=>['博物馆','文旅机构','大厂','企业'].includes(o))||/博物馆|博物院|纪念馆|有限公司|股份公司|集团公司|企业主办/.test(issuer))return '社会赛事'
 return x.kind||'学科竞赛'
}
export function category(x,state){
 const civic=x.tags?.some(t=>['思政教育','红色文化','乡村振兴','基层治理'].includes(t))
 const kind=kindOf(x)
 const matches=!state.kind||state.kind==='全部'||state.kind===kind||state.kind==='学科竞赛'&&(x.academic||x.kind==='学科竞赛')||state.kind==='团学赛事'&&(x.youthEvent||x.kind==='团学赛事')
 return !!(matches&&(!state.org||state.org==='全部'||(state.org==='思政类'?civic:state.org==='地方政府'?kind==='地方政府':x.orgs?.includes(state.org))))
}
