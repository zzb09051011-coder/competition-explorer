import {zone} from './model.js'

export const levels=['市级','省级','国家级']
export const resultDefaults={awardLevel:'不限',awardMonth:'',awardBasis:'全部',awardInclusive:false}
export const hasAwardFilter=f=>!!(f.awardMonth||f.awardLevel&&f.awardLevel!=='不限'||f.awardBasis&&f.awardBasis!=='全部')
export function awardLabel(f){
 const date=f.awardMonth?f.awardMonth.replace('-',' 年 ')+' 月'+(f.awardInclusive?'底前':'前'):''
 return [date,f.awardLevel!=='不限'?f.awardLevel+(f.awardLevel==='国家级'?'':'及以上'):'',f.awardBasis!=='全部'?f.awardBasis:''].filter(Boolean).join(' · ')
}
export function awardRows(x,region,now=Date.now()){
 const today=zone(now).slice(0,10),month=today.slice(0,7),year=+today.slice(0,4)
 const evidence=x.resultEvidence||[]
 const groups=new Map()
 for(const t of evidence){
  if(!t.source||!levels.includes(t.level)||!/^20\d\d-(0[1-9]|1[0-2])/.test(t.date))continue
  if(t.region&&region!=='全部地区'&&region!==t.region)continue
  if(x.root&&(!t.tracks?.length||!t.tracks.includes(x.tracks[0]?.name)))continue
  const k=[t.level,t.region||'',t.group||''].join('|')
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push(t)
 }
 const rows=[]
 for(const list of groups.values()){
  const ranked=list.sort((a,b)=>b.date.localeCompare(a.date))
  const t=ranked[0]
  const matches=(x.tracks||[]).filter(r=>t.tracks?.includes(r.name))
  const anchor=matches.map(r=>r.end||r.start).filter(Boolean).sort()[0]||x.end||x.start
  const lastStage=(x.stages||[]).filter(s=>s.source&&s.end&&(!s.region||s.region===region)&&
    (t.level==='国家级'?/国赛|全国|总决赛/:t.level==='省级'?/省赛|省级/:/市赛|市级/).test(s.name)).map(s=>s.end.slice(0,7)).sort().at(-1)
  const floor=[anchor?.slice(0,7),lastStage].filter(Boolean).sort().at(-1)||''
  const when=t.date.slice(0,7)
  if(t.type==='plan'&&(t.date.length===10?t.date>=today:when>=month)&&when>=floor){
   rows.push({...t,when,basis:'官方公布'})
   continue
  }
  // A past schedule alone is not evidence that awards were published.
  const previous=ranked.find(v=>v.type==='published'&&v.date<=today)
  if(!previous||x.irregular)continue
  const y=+previous.date.slice(0,4),m=previous.date.slice(5,7)
  if(year-y>3)continue
  let target=Math.max(year,y+1,+floor.slice(0,4)||0)
  if(target+'-'+m<month)target++
  if(target+'-'+m<floor){
   // A published cycle can run across the new year, e.g. a January notice.
   if(+m<=3&&+floor.slice(5,7)>=9)target++
   else continue
  }
  if(target>year+2)continue
  rows.push({...previous,when:target+'-'+m,basis:'往年预计'})
 }
 // A dated official announcement supersedes a generic projection of the same level.
 return rows.filter(t=>t.basis==='官方公布'||t.group||!rows.some(r=>r.level===t.level&&r.basis==='官方公布'&&r.region===t.region)).sort((a,b)=>a.when.localeCompare(b.when)||levels.indexOf(b.level)-levels.indexOf(a.level))
}
export function awardMatches(x,f,now=Date.now()){
 const min=levels.indexOf(f.awardLevel)
 return awardRows(x,f.region,now).filter(r=>
  levels.indexOf(r.level)>=min&&(!f.awardBasis||f.awardBasis==='全部'||r.basis===f.awardBasis)&&
  (!f.awardMonth||r.when<f.awardMonth||f.awardInclusive&&r.when===f.awardMonth))
}
