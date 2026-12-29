import {instant,current} from './model.js'
const day=86400000
export function remaining(ms){
 if(ms<=0)return '不足 1 分钟'
 if(ms<60000)return '不足 1 分钟'
 if(ms<3600000)return Math.ceil(ms/60000)+' 分钟'
 if(ms<day)return Math.ceil(ms/3600000)+' 小时'
 return Math.ceil(ms/day)+' 天'
}
export function phase(w,now=Date.now()){
 const left=instant(w.end,true)-now,near=left>=0&&left<7*day
 if(w.closed)return ['closed','CalendarCheck2','报名已截止','本届报名已结束，仍有后续赛程']
 if(w.status==='报名中')return near?['near','Timer','报名即将截止','报名还剩 '+remaining(left)]:['live','Send','报名中','已开放报名，距截止还有 '+remaining(left)]
 if(w.status==='已公布截止')return [near?'near':'deadline','CalendarClock',near?'即将截止':'截止日已定','已公布截止日，起始时间尚未公布']
 if(w.status==='即将报名')return ['soon','Bell','即将报名','距开放报名还有 '+remaining(instant(w.start)-now)]
 if(w.status==='进行中')return ['race','Flag','进行中','比赛仍在进行']
 if(w.status==='未开始')return ['waiting','Clock3','未开始',w.estimate?'下届月份参考本赛事往年报名时间':'下届时间尚未公布']
 return ['unknown','Radar',w.start?'截止待公布':'时间未公布','官方报名时间尚不完整']
}
// A deadline-only announcement has no reliable elapsed fraction.
export function countdown(w,now=Date.now()){
 const ms=instant(w.end,true)-now
 if(w.status!=='已公布截止'||!(ms>=0)||w.start)return
 const text=remaining(ms)
 return {text,percent:Math.max(0,100*(1-ms/(30*day))),urgent:ms<7*day}
}
// Equal visual space per milestone. Interpolate only between known date boundaries.
export function course(x,now=Date.now(),region='重庆'){
 const w=current(x,now)
 if(!w.playing||!w.end||now<instant(w.start))return
 const events=w.stages.filter(t=>!t.region||t.region===region)
 const nodes=[{name:w.start?'报名':'起始未公布',end:w.start,source:x.source},{name:'报名截止',end:w.end,source:x.source},
  ...events.filter(t=>t.end&&instant(t.end,true)>instant(w.end,true)).sort((a,b)=>a.end.localeCompare(b.end)),...events.filter(t=>!t.end)]
 const time=i=>instant(nodes[i].end,i!==0)
 const i=nodes.findIndex((t,i)=>i>0&&time(i)>=now)
 if(i<1)return
 const ratio=Math.max(0,Math.min(1,(now-time(i-1))/(time(i)-time(i-1))))
 const percent=(i-1+ratio)*100/(nodes.length-1)
 const v=nodes[i]
 const next=i===1?'报名中':instant(v.start)>now?'下一步 · '+v.name:v.start?v.name+'进行中':'下一节点 · '+v.name
 return {nodes,i,percent,next,w}
}
export function progress(x,region,esc,link,full=false,now=Date.now()){
 const window=current(x,now),due=countdown(window,now)
 if(due){
  const date=esc(window.end.replace('T',' ')),left=esc(due.text)
  return `<section class="pathway countdown tone-${due.urgent?'near':'deadline'} ${due.urgent?'near':''} ${full?'wide':''}" aria-label="距截止还剩 ${left}，起始时间未公布" title="只公布了截止时间。进度条显示截止前 30 天，起始时间未公布。">
  <div class="pathtext"><b>距截止</b><span>起始时间未公布</span><strong>${left}</strong></div>
  <div class="rail" aria-hidden="true"><svg width="100%" height="16" class="courseLine">
  <line x1="0" x2="100%" y1="8" y2="8" stroke="#dde2ef" stroke-width="5" stroke-linecap="round"/>
  <line x1="0" x2="${due.percent.toFixed(2)}%" y1="8" y2="8" stroke="var(--hue)" stroke-width="5" stroke-linecap="round"/>
  <circle cx="100%" cy="8" r="4" fill="white" stroke="var(--hue)" stroke-width="2"/>
  <circle cx="${due.percent.toFixed(2)}%" cy="8" r="6" fill="var(--hue)" stroke="white" stroke-width="2"/></svg></div>
  <div class="pathLabels"><span>截止前 30 天</span><span>${date} 截止</span></div>
  ${full?'<small>仅公布截止时间，是否可以报名请以官方公告为准。</small>':''}</section>`
 }
 const c=course(x,now,region)
 if(!c)return ''
 const {nodes,i,percent,next,w}=c
 const style=i===1?phase(w,now)[0]:'race'
 const delta=instant(nodes[i].end,true)-now
 const pad=v=>v?.slice(5,10).replace('-','.')||''
 const label=t=>esc(t.name)+(t.end?' '+esc(t.end.replace('T',' ')):'')
 const title=nodes.map(label).join(' → ')
 return `<section class="pathway tone-${style} ${full?'wide':''}" aria-label="赛事进度 ${title}" title="${title}">
 <div class="pathtext"><b>进行中</b><span>${esc(i===1?'距报名截止':next)}</span><strong>${esc(i===1?remaining(delta):pad(nodes[i].end))}</strong></div>
 <div class="rail"><svg width="100%" height="16" class="courseLine"><line x1="0" x2="100%" y1="8" y2="8" stroke="#d7e2f2" stroke-width="4"/><line x1="0" x2="${percent.toFixed(2)}%" y1="8" y2="8" stroke="var(--hue)" stroke-width="4"/>
 ${nodes.map((t,j)=>`<circle cx="${100*j/(nodes.length-1)}%" cy="8" r="4" stroke="${j<=i?'var(--hue)':'#c7d3e5'}" fill="${j<i?'var(--hue)':'white'}"/>`).join('')}<circle cx="${percent.toFixed(2)}%" cy="8" r="6" fill="var(--hue)" stroke="white"/></svg></div>
 <div class="pathLabels">${nodes.map((t,j)=>`<span class="${j===i?'at':''}">${esc(t.name)}<small>${esc(pad(t.end))}</small></span>`).join('')}</div>
 ${full?`<div class="steps">${nodes.slice(1).map((t,j)=>`<div class="${i===j+1?'at':''}"><b>${esc(t.name)}</b><span>${esc(t.period||[j?t.start:w.start,t.end].filter(Boolean).join(' 至 ').replaceAll('T',' '))}</span>${t.source?link(t.source,'公告'):''}${t.note?'<small>'+esc(t.note)+'</small>':''}</div>`).join('')}</div>`:''}
 </section>`
}
