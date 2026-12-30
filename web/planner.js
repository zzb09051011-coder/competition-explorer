import {disciplines,current,instant,score,zone} from './model.js'
import {variants,matchOptions,feeFor,prep} from './advisor.js'
import {awardMatches,awardRows,hasAwardFilter} from './awards.js'

export const bands=['优先准备','可以尝试','时间紧张','等新公告']
const DAY=86400000
export function perPerson(v,n){
 const count=+n||(v.min===v.max?v.min:0)
 if(v.fee?.free)return 0
 if(!v.fee||v.fee.currency==='USD'||!v.fee.person&&!v.fee.team||v.fee.team&&!count)return null
 return Math.ceil(((v.fee.person||0)*100+(v.fee.team||0)*100/(count||1))-.000001)/100
}
export function trackFacts(x,v,region,now=Date.now(),user={},weights){
 const branch={...x,start:v.start,end:v.end,tracks:[],finished:v.finished}
 const track=x.tracks[variants(x).indexOf(v)]
 const p=prep({...branch,tracks:track?[track]:[]})
 const w=current({...branch,stages:[]},now)
 const deadline=[...(track?.stages||[]),...(x.stages||[])].filter(s=>s.source&&s.end&&
  (!s.track||s.track===v.name)&&(!s.region||region===s.region)&&
  /交稿|提交作品|作品提交|作品上传|作品报送|初赛提交|初赛交稿/.test(s.name)&&
  !/决赛|复赛|国赛|省赛|专项|选做/.test(s.name+s.note)&&(!v.start||s.end>=v.start.slice(0,10))
 ).map(s=>s.end).sort()[0]
 const due=w.status!=='未开始'&&deadline||''
 const until=due?Math.ceil((instant(due,true)-now)/DAY):null
 const total=feeFor(v,+user.people||v.min===v.max&&v.min||0)
 const share=perPerson(v,user.people)
 const awards=(hasAwardFilter(user)?awardMatches(x,{...user,region},now):awardRows(x,region,now))
  .filter(r=>(!r.tracks?.length||r.tracks.includes(v.name))&&(!v.end||r.when>=v.end.slice(0,7))&&(!w.target||r.when>=w.target))
 const onsite=v.venue==='全程线上'?'全程线上':v.venue==='线下'?'含线下环节':v.venue==='线上初赛'?'初赛线上':''
 return {x,v,w,p,due,until,total,share,awards,onsite,hard:score(x,weights).points}
}
export function planEvents(events,u,now=Date.now(),weights){
 const result=[]
 const sort=(a,b)=>a.band-b.band||b.points-a.points||Number(b.specific)-Number(a.specific)||a.time-b.time
 for(const x of events){
  if(u.subject&&u.subject!=='不限'&&!disciplines(x).includes(u.subject))continue
  const options=[]
  for(const m of matchOptions(x,u,now,true,weights)){
   const {v,st,unknown,reasons}=m
   const facts=trackFacts(x,v,u.region,now,u,weights)
   const {p,w,due,until,share,awards}=facts
   if(hasAwardFilter(u)&&!awards.length||until!==null&&until<=0)continue
   if(u.venue&&u.venue!=='不限'&&v.venue!==u.venue)continue
   const limited=u.cap!==''&&u.cap!=null
   if(limited){
    if(share!=null&&share>+u.cap||+u.cap===0&&v.cost==='收费'||v.fee?.currency!=='USD'&&v.fee?.person>+u.cap)continue
    if(share===null)unknown.push('人均费用待核实')
    else reasons.push('人均约 '+share+' 元')
   }
   if(st==='未开始'&&(!w.target||+w.estimate.month.slice(0,4)<+zone(now).slice(0,4)-3))continue
   if(u.live&&st!=='报名中')continue
   if(v.entry&&v.entry!=='自由报名')unknown.push(v.entry)
   if(v.cross)reasons.push(v.cross)
   if(v.teacher==='必须有')unknown.push('需指导老师')
   if(v.major==='限定专业')unknown.push('有专业要求')
   const tight=u.days&&+u.days<p.low||due&&until<p.low
   const wait=st==='未开始'||st==='待确认'
   const band=wait?3:tight?2:st==='报名中'&&!unknown.length&&m.points>=75?0:1
   const time=wait?Date.parse(w.target+'-01')||Infinity:instant(v.end,true)||Infinity
   const action=wait?(w.target?'预计 '+w.target+' 开放报名，留意新公告':'报名安排待公布，先核对参赛资格'):
    due?'交稿 '+due.slice(0,10)+'，建议 '+zone(instant(due,true)-p.low*DAY).slice(0,10)+' 前开始':
    v.end?'报名截止 '+v.end.slice(0,10)+'，交稿时间另行核对':'先核对报名与交稿时间'
   options.push({...m,...facts,band,time,action})
  }
  if(options.length)result.push(options.sort(sort)[0])
 }
 return result.sort(sort)
}
