import {current,windowsOf,instant,zone} from './model.js'
import {awardRows} from './awards.js'

const clean=s=>/^20\d\d-(0[1-9]|1[0-2])(?:-\d\d(?:T\d\d:\d\d)?)?$/.test(s)&&(s.length===7||Number.isFinite(instant(s))&&zone(instant(s)).slice(0,s.length)===s)
const monthAt=(year,month)=>year+'-'+String(+month).padStart(2,'0')
export const scheduleTypes=['全部','公告','报名','比赛','交作品','出奖','其他']
export function timeline(x,region='全部地区',now=Date.now()){
 const out=new Map()
 const add=(kind,label,start,end,source,basis='已公布',period='')=>{
  if(!start&&!end||start&&!clean(start)||end&&!clean(end)||start&&end&&start.slice(0,10)>end.slice(0,10))return
  if(!x.personal&&!/^https?:\/\//.test(source))return
  if(x.personal)basis='本机填写'
  const from=start||end,to=end||start
  if(!start)label+=kind==='比赛'?'最迟结束':'截止'
  const key=[kind,label,from,to,basis].join('|')
  if(!out.has(key))out.set(key,{kind,label,from,to,source,basis,period})
 }
 const relevant=t=>!t.region||region==='全部地区'||region===t.region
 const source=x.source||x.site
 if(x.published)add('公告','公告发布',x.published,'',source)
 for(const w of windowsOf(x)){
  const kind=x.dateType==='征集'?'交作品':'报名'
  add(kind,[w.name,kind].filter(Boolean).join(' · '),w.start,w.end,w.source||source)
 }
 const p=x.competitionPeriod
 if(p)add('比赛',[p.label,'比赛时间'].filter(Boolean).join(' · '),p.start,p.end,p.source)
 const phases=[...(x.stages||[]),...(x.tracks||[]).flatMap(t=>(t.stages||[]).map(s=>({...s,track:t.name})))]
 for(const s of phases){
  if(!s.source||!relevant(s)||s.cancelled||s.postponed)continue
  const kind=/提交材料截止/.test(s.note)||/交稿|作品提交|提交作品|上传|报送|征稿/.test(s.name)?'交作品':/获奖|出奖|公布结果/.test(s.name)?'出奖':/评审|资格|颁奖/.test(s.name)?'其他':/比赛|竞赛|决赛|赛$|答辩|笔试/.test(s.name)?'比赛':'其他'
  const label=[s.track,s.name].filter(Boolean).join(' · ')
  if(s.start||s.end)add(kind,label,s.start,s.end,s.source)
  else{
   const m=s.period?.match(/^(20\d\d)\s*年\s*(\d{1,2})(?:\s*[–—至-]\s*(\d{1,2}))?\s*月(?:上旬|中旬|下旬)?$/)
   if(m)add(kind,label,monthAt(m[1],m[2]),monthAt(m[1],m[3]||m[2]),s.source,'已公布',s.period)
  }
 }
 for(const r of x.rounds||[])if(!r.open)add('其他',r.label,r.start,r.end,r.site)
 const seen=x.root?x.tracks?.[0]?.name:''
 for(const t of x.resultEvidence||[]){
  if(!relevant(t)||seen&&!t.tracks?.includes(seen)||!['published','plan'].includes(t.type))continue
  add('出奖',[t.level,t.region,t.label||'出奖'].filter(Boolean).join(' · '),t.date,'',t.source)
 }
 const w=current(x,now)
 if(w.estimate)add('报名','预计报名',w.target,'',w.estimate.source,'历届推算',w.target+(w.estimate.part||''))
 for(const a of awardRows(x,region,now))if(a.basis==='往年预计')add('出奖',a.level+'预计出奖',a.when,'',a.source,'历届推算')
 for(const t of [...(x.cycles||[]),...(x.history||[])])if(!t.postponed&&!t.cancelled)add('报名',t.name||'往届报名',t.start,t.end,t.source||t.site,'历史参考')
 for(const t of x.archive||[])if(t.closed&&relevant(t)&&!t.postponed&&!t.cancelled&&(!t.kind||t.kind==='报名'))add('报名',t.track||'往届报名',t.month,'',t.source,'历史参考')
 if(x.historyMonth)add('报名','往届报名',x.historyMonth,'',x.historySource,'历史参考')
 return [...out.values()].sort((a,b)=>a.from.localeCompare(b.from))
}
export function inRange(t,start,end,kind,basis){
 return t.from.slice(0,7)<=end&&t.to.slice(0,7)>=start&&
   (kind==='全部'||kind===t.kind)&&(basis==='全部'||basis===t.basis||basis==='含推算'&&['已公布','历届推算'].includes(t.basis))
}
export function conflicts(entries){
 const times=entries.filter(t=>t.basis!=='历届推算'&&t.basis!=='历史参考'&&t.kind==='比赛'&&!t.label.endsWith('最迟结束')&&t.from.length>=10)
 const ids=new Set()
 for(const [i,t] of times.entries())for(const u of times.slice(i+1)){
  if(t.x.id!==u.x.id&&instant(t.from)<=instant(u.to,true)&&instant(u.from)<=instant(t.to,true)){ids.add(t);ids.add(u)}
 }
 return ids
}
export function updates(x){
 return (x.changes||[]).map(t=>({...t,note:t.kind+' · '+(t.before==='未记录'?'':t.before+' → ')+t.after})).sort((a,b)=>b.at-a.at)
}
export function recent(events,days,now=Date.now()){
 const first=instant(zone(now).slice(0,10))-(days-1)*86400000
 return events.flatMap(x=>updates(x).filter(t=>t.at>=first&&t.at<=now).map(t=>({...t,x}))).sort((a,b)=>b.at-a.at)
}
export function unread(x,seen){
 return Number.isSafeInteger(seen)&&updates(x).some(t=>t.at>seen)
}
