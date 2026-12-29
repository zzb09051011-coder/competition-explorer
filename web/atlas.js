import {current,eligible,provinces,forecast,kindOf} from './model.js'
import {variants} from './advisor.js'
export const state={host:'重庆',layer:'全部',remote:false,limit:8}
const layers=['全部','报名中','进行中','我能参加','跨省开放','地方政府','社会赛事','近30天公告','连续举办']
const national=x=>x.province==='全国'
const cross=x=>!!(x.accessSource&&(x.nationalAccess||x.allowedRegions?.some(p=>p!==x.province)))
const remote=x=>variants(x).some(t=>t.venue==='全程线上'&&!/实地|取景|现场答辩|线下决赛|须到场/.test(t.text))
const title=(x,region)=>x.accessNote|| (x.allowedRegions?.length&&x.accessSource?'限'+x.allowedRegions.join('、'):national(x)||x.nationalAccess&&x.accessSource?'全国开放':x.province===region?'本地赛事':'跨省资格未核实')
export function atlasRows(events,region,filter=state,now=Date.now()){
 return events.filter(x=>{
  const w=current(x,now)
  if(filter.remote&&(!eligible(x,{region})||!remote(x)))return false
  switch(filter.layer){
   case '报名中':return w.status==='报名中'
   case '进行中':return w.playing
   case '我能参加':return eligible(x,{region})
   case '跨省开放':return !national(x)&&cross(x)
   case '地方政府':case '社会赛事':return kindOf(x)===filter.layer
   case '近30天公告':return x.published&&Date.parse(x.published)>=now-30*86400000&&Date.parse(x.published)<=now
   case '连续举办':return x.annual
   default:return true
  }
 })
}
function graphic(count){
 return '<div class="places">'+provinces.map(name=>`<button data-act="host" data-id="${name}" aria-pressed="${name===state.host}"><span>${name}</span><b>${count(name)}</b></button>`).join('')+'</div>'
}
export function drawAtlas(el,db,region,{act,esc,link,locationBtn,badgeStatus}){
 const s=state,all=atlasRows(db.events,region),p=s.host
 const byPlace=Map.groupBy(all,x=>x.province)
 const count=v=>byPlace.get(v)?.length||0
 const local=(byPlace.get(p)||[]).slice().sort((a,b)=>Number(current(b).playing)-Number(current(a).playing)||Number(eligible(b,{region}))-Number(eligible(a,{region}))||(b.published||'').localeCompare(a.published||''))
 const num=region==='全部地区'?'全部地区':region
 const available=local.filter(x=>eligible(x,{region}))
 el.innerHTML=`<div class="sectionTop"><h1>赛事地区分布</h1>${locationBtn()}</div>
 <div class="atlasPanel">
 <div class="mapFilters">${layers.map(k=>act('layer',k==='我能参加'?num+'可参加':k,'','chip '+(s.layer===k?'selected':''),k)).join('')}
 ${act('remote','仅全程线上','','chip '+(s.remote?'selected':''))}</div>
 <div class="mapLayout"><div class="mapStage"><div class="mapHead"><div><small>各地赛事</small><b>${all.filter(x=>!national(x)).length}</b></div><div><small>有赛事的地区</small><b>${provinces.filter(count).length}</b></div><button data-act="host" data-id="全国" class="wideLink"><small>全国性赛事 ↗</small><b>${count('全国')}</b></button></div>
 ${graphic(count)}
 <p class="mapCredit">按赛事归属地统计，全国性赛事单列。</p></div>
 <div class="mapSide"><div class="sideTitle"><label>赛事归属地<select id="mapHost">${['全国',...provinces].map(v=>`<option ${p===v?'selected':''}>${v}</option>`).join('')}</select></label>
 </div>
 <h2>${p==='全国'?'全国性':p}赛事 <strong>${local.length}</strong></h2>
 <p>${local.filter(x=>current(x).status==='报名中').length} 项报名中　·　${available.length} 项符合${num}地区条件</p>
 <div class="mapItems">${local.slice(0,s.limit).map(x=>{
  const w=current(x)
  return `<button class="mapItem" data-act="detail" data-id="${esc(x.id)}"><span>${esc(x.name)}</span><small>${badgeStatus(w)}${esc(title(x,region))}</small><small>${esc(w.closed?'进行中 · 报名截止 '+w.end.replace('T',' '):forecast(w)|| (w.end?'报名截止 '+w.end.replace('T',' '):'报名时间未公布'))}</small></button>`
 }).join('')||'<div class="atlasEmpty">此条件下暂无已收录赛事。<br>可切换到全国性赛事或调整条件。</div>'}
 ${s.limit<local.length?act('mapMore','继续查看','','text'):''}</div>
 ${p!=='全国'?act('setHome','查看'+p+'可参加的全部赛事','ArrowUpRight','btn secondary',p):''}
 </div></div></div>`
}
