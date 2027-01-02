import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'
import {assets,catalog,output,validate} from './audit.js'
import {snapshot,sources} from './refresh.js'
import {base,preview} from './preview.js'
import {current,eligible,disciplines,instant} from './web/model.js'
import {updateFolders} from './web/local.js'
import {planEvents} from './web/planner.js'

const rows=catalog()
const inputs=['<a href="/html_cn/node/'+'a'.repeat(32)+'.html">数学建模测试公告</a>','<a href="info/1041/123.htm"><h3>计算机设计大赛测试公告</h3></a>']
const sample=url=>inputs[sources.findIndex(s=>s.url===url)]||''

test('离线构建不发出请求，个人字段和非公开链接不得进入快照',async()=>{
 let calls=0
 const result=await snapshot(rows,false,()=>{calls++})
 assert.equal(calls,0)
 assert.equal(result.report.live,false)
 assert.deepEqual(result.events,rows)
 validate(rows)
 for(const extra of [{favorite:false},{folders:[]},{tracks:[{notes:'private'}]},{source:'file:///x'},{site:'http://127.0.0.1/'}]){
  assert.throws(()=>validate([{...rows[0],...extra}]))
 }
})
test('仅请求审核中的四组列表，重复公告不改基础目录',async()=>{
 const requested=new Set()
 const a=await snapshot(rows,true,u=>{requested.add(u);return sample(u)+sample(u)})
 assert.deepEqual(sources.map(s=>s.id),['mcm','calc','design','campus'])
 assert.deepEqual(requested,new Set(sources.map(s=>s.url)))
 assert.deepEqual(a.report.sources.map(s=>s.count),[1,1,0,0])
 assert.equal(a.events.length,rows.length)
 for(const id of ['mcm','calc']){
  const x=a.events.find(t=>t.id===id),original=rows.find(t=>t.id===id)
  assert.equal(x.end,original.end)
  assert.equal(original.news,undefined)
  assert.equal(x.news.length,1)
 }
 validate(a.events,a.report)
})
test('部分失败、错误日期、站外链接、空页面和全失败',async()=>{
 const partial=await snapshot(rows,true,u=>sample(u).replace('info/1041','//invalid.example'))
 assert.deepEqual(partial.report.sources.map(s=>s.ok),[true,false,false,false])
 await assert.rejects(snapshot(rows,true,()=>''),/全部公开来源失败/)
 await assert.rejects(snapshot(rows,true,()=>{throw Error()}),/全部公开来源失败/)
})
test('数学建模来源区分临时超时、首页版式变化与访问限制',async()=>{
 const mcm=sources.find(s=>s.id==='mcm')
 for(const mode of ['timeout','format','blocked','dns','tls']){
  const calls=[]
  const result=await snapshot(rows,true,url=>{
   if(!url.startsWith(mcm.url))return sample(url)
   calls.push(url)
   if(mode==='dns'||mode==='tls')throw Error('PRIVATE_SENTINEL',{cause:{code:mode==='dns'?'ENOTFOUND':'CERT_HAS_EXPIRED'}})
   if(mode==='blocked')return '<title>安全验证</title>'
   if(calls.length===1){
    if(mode==='format')return '<html></html>'
    throw new DOMException('PRIVATE_SENTINEL','TimeoutError')
   }
   return inputs[0].replace('/html_cn/','html_cn/')
  })
  const report=result.report.sources.find(s=>s.id==='mcm')
  assert.equal(calls.length,['blocked','tls'].includes(mode)?1:2)
  assert.equal(report.ok,['timeout','format'].includes(mode))
  if(mode==='format')assert.equal(report.url,'https://www.mcm.edu.cn/index_cn.html')
  if(mode==='timeout')assert.match(report.firstFailure,/超时/)
  if(mode==='blocked')assert.match(report.reason,/验证/)
  if(mode==='dns')assert.match(report.reason,/DNS/)
  if(mode==='tls')assert.match(report.reason,/TLS/)
  assert(!JSON.stringify(result).includes('PRIVATE_SENTINEL'))
  assert.equal(result.events.find(x=>x.id==='mcm').news?.length||0,report.ok?1:0)
 }
})
test('筛选、规划及本地收藏增删与进度',()=>{
 const item=rows.find(x=>x.id==='mcm')
 assert(eligible(item,{region:'重庆'}))
 assert(disciplines(item).includes('数学与建模类'))
 assert(planEvents(rows,{region:'全部地区',skills:[]},instant('2026-12-20')).length>0)
 const db={events:rows,folders:[]}
 const {id:folderId}=updateFolders(db,{op:'create',name:'Demo',eventId:item.id})
 updateFolders(db,{op:'plan',folderId,eventId:item.id,plan:{stage:'备赛中',notes:'demo'}})
 assert.equal(db.folders[0].plans[item.id].stage,'备赛中')
 updateFolders(db,{op:'remove',folderId,eventId:item.id})
 assert.deepEqual(db.folders[0].items,[])
 assert.deepEqual(db.folders[0].plans,{})
})
test('工作流命令、文档、版本和脚本一致',()=>{
 const read=name=>fs.readFileSync(name,'utf8')
 const workflow=read('.github/workflows/pages.yml'),doc=read('README.md')
 const pkg=JSON.parse(read('package.json'))
 assert.equal(pkg.engines.node,'>=22.16')
 assert.equal(pkg.name,'dreams-set-sail')
 assert.equal(base,'/dreams-set-sail/')
 assert(doc.includes('https://zzb09051011-coder.github.io'+base))
 assert(doc.includes('http://127.0.0.1:4173'+base))
 for(const command of ['node audit.js','node --test test.js','node build.js --refresh','node audit.js --dist']){
  assert(workflow.includes(command)&&doc.includes(command))
 }
 for(const term of ['0 0,4,12 * * *','workflow_dispatch','>=22.16','zzb09051011-coder/dreams-set-sail']){
  assert(workflow.includes(term)&&doc.includes(term))
 }
 assert(workflow.includes('path: dist'))
 assert(workflow.includes('push:\n    branches: [main]\n    paths:'))
 for(const pattern of ['web/**','*.js','catalog.json','official.json','.github/workflows/pages.yml'])assert(workflow.includes("      - '"+pattern+"'"))
 for(const file of assets.filter(x=>x.endsWith('.js')))execFileSync(process.execPath,['--check','web/'+file])
})
test('在隔离目录构建并通过项目子路径读取所有发布文件',async t=>{
 const tmp=fs.mkdtempSync(path.resolve('.test-'))
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 fs.mkdirSync(path.join(tmp,'web'))
 for(const name of ['package.json','catalog.json','official.json','curate.js','track-notices.js','audit.js','build.js','refresh.js','preview.js',...assets.map(f=>'web/'+f)]){
  fs.copyFileSync(name,path.join(tmp,name))
 }
 fs.mkdirSync(path.join(tmp,'data'))
 for(const name of ['data/events.json','.env','web/extra.txt'])fs.writeFileSync(path.join(tmp,name),'PRIVATE_SENTINEL')
 const run=()=>execFileSync(process.execPath,['build.js'],{cwd:tmp,stdio:'pipe',env:{...process.env,RADAR_DATA:path.join(tmp,'data')}})
 run()
 const server=preview(path.join(tmp,'dist')).listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 const redirect=await fetch(origin+base.slice(0,-1),{redirect:'manual'})
 assert.equal(redirect.status,301)
 assert.equal(redirect.headers.get('location'),base)
 for(const name of output){
  const res=await fetch(origin+base+(name==='index.html'?'':name))
  assert.equal(res.status,200)
  const body=await res.text()
  assert(!body.includes('PRIVATE_SENTINEL'))
  if(name==='events.json')assert.deepEqual(JSON.parse(body).events.map(x=>x.id),rows.filter(x=>x.id!=='cmb').map(x=>x.id))
 }
 for(const name of ['/','/api/state',base+'api/state',base+'data/events.json',base+'.env',base+'catalog.json',base+'extra.txt']){
  assert.equal((await fetch(origin+name)).status,404)
 }
 assert.equal((await fetch(origin+base+'events.json',{method:'POST'})).status,404)
 fs.writeFileSync(path.join(tmp,'dist','unexpected.txt'),'PRIVATE_SENTINEL')
 assert.throws(run)
})
test('专项赛去重、无效日期、部分失败保留与七天过期',async()=>{
 const now=instant('2026-12-10T12:00')
 const design='<li class="match-item"><a href="/articleDetail/999999"><div class="name fnt_20">青年创想专项赛</div></a><div>截稿：2027-06-01 17:00</div></li>'
 const pages=[...inputs,design+design+design.replace('999999','999998').replace('06-01','02-30')]
 const first=await snapshot(rows,true,url=>pages[sources.findIndex(s=>s.url===url)],null,now)
 assert.deepEqual(first.report.sources.map(s=>s.count),[1,1,1,0])
 const get=id=>first.events.find(x=>x.id===id)
 assert.equal(get('design-999999').end,'2027-06-01T17:00')
 validate(first.events,first.report)
 const onlyOne=url=>url===sources[1].url?inputs[1]:''
 const second=await snapshot(rows,true,onlyOne,first,now+60000)
 assert.equal(second.report.sources[0].ok,false)
 assert.equal(second.report.sources[0].count,0)
 assert.equal(second.report.sources[0].retainedAt,now)
 assert(second.events.some(x=>x.id==='design-999999'))
 const expired=await snapshot(rows,true,onlyOne,second,now+8*86400000)
 assert(!expired.events.some(x=>x.id==='design-999999'))
 await assert.rejects(snapshot(rows,true,()=>'',first,now+60000),/全部公开来源失败/)
})

import {extract,officialURL,byLink} from './web/intake.js'
import {officialSources} from './refresh.js'

test('链接规范化、同站不同公告与受限网址',()=>{
 const link='https://example.org/c?id=5'
 assert.equal(officialURL(link+'&utm_source=preview#top'),link)
 assert.equal(byLink([{site:link},{site:link+'1'}],link+'#notice').length,1)
 for(const u of ['file:///x','https://127.0.0.1/','https://localhost/','https://example.org/?%74oken=x','http://example.org/','https://example.org:444/'])assert.throws(()=>officialURL(u))
 assert.throws(()=>officialSources(rows,['https://www.mcm.edu.cn/']),/原赛事编号/)
 assert.throws(()=>officialSources(rows,[link,link+'1']),/重复/)
 assert.equal(officialSources(rows,JSON.parse(fs.readFileSync('official.json'))).length,8)
})
test('只读取赛事文本，识别主办、届次与报名窗口，排除错误和冲突日期',()=>{
 const html='<title>关于举办第七届全国大学生英语竞赛的通知</title><script>报名截止：2026-01-01</script><p>主办单位：大学外语协会</p><p>报名时间：2026年12月31日 9:00 至 2027年3月15日 18:00</p>'
 const x=extract(html)
 assert.equal(x.name,'全国大学生英语竞赛')
 assert.equal(x.edition,'第七届')
 assert.equal(x.organizer,'大学外语协会')
 assert.deepEqual([x.start,x.end],['2026-12-31T09:00','2027-03-15T18:00'])
 assert.equal(extract(html+'<p>报名截止：2027-03-19</p>').end,'')
 assert.equal(extract('全国数学建模竞赛\n报名截止：2027-02-29').end,'')
 assert.equal(extract('全国数学建模竞赛\n比赛日期：2027-01-02').start,'')
 assert.throws(()=>extract('<title>访问受限</title><h1>全国数学建模竞赛</h1>'))
 assert.throws(()=>extract('<title>官网首页</title>'))
 assert.equal(extract('全国外语能力大赛（原名：全国大学生英语竞赛）').previous,'全国大学生英语竞赛')
})
test('单链接建立独立赛事，确认更名保留编号与旧名，歧义和故障不覆盖',async()=>{
 const url='https://example.org/race',t=instant('2027-01-01')
 const run=(text,prior,dt=0)=>snapshot(rows,true,u=>u===url?text:sample(u),prior,t+dt,[url])
 const first=await run('<title>全国算法创新大赛</title><p>报名截止：2027-03-01</p>')
 const original=first.events.at(-1)
 assert.equal(original.name,'全国算法创新大赛')
 assert.equal(original.end,'2027-03-01')
 const next=await run('<title>全国智能编程挑战赛</title><p>“全国算法创新大赛”正式更名为“全国智能编程挑战赛”</p>',first,100)
 const item=next.events.at(-1)
 assert.equal(item.id,original.id)
 assert.equal(item.name,'全国智能编程挑战赛')
 assert(item.aliases.includes(original.name))
 assert.equal(next.events.filter(x=>x.site===url).length,1)
 validate(next.events,next.report)
 const repeat=await run('<title>全国智能编程挑战赛</title>',next,200)
 assert(repeat.events.at(-1).aliases.includes(original.name))
 const bad=await run('<title>全国美术大赛</title>',repeat,300)
 assert.equal(bad.report.sources.at(-1).ok,false)
 assert.match(bad.report.sources.at(-1).reason,/更名/)
 assert.equal(bad.events.at(-1).name,item.name)
 const failed=await run('',bad,400)
 assert.equal(failed.report.sources.at(-1).retainedAt,t+200)
 const stale=await run('',failed,8*86400000)
 assert(!stale.events.some(x=>x.id===item.id))
 const duplicate=await run('<title>全国大学生广告艺术大赛</title>')
 assert.equal(duplicate.report.sources.at(-1).ok,false)
 assert.equal(duplicate.events.filter(x=>x.name==='全国大学生广告艺术大赛').length,1)
})
test('已有赛事绑定官网更名不破坏收藏、赛道和审核日期，复用公告页请求',async()=>{
 const ad=rows.find(x=>x.id==='ad')
 const calc=rows.find(x=>x.id==='calc')
 let requests=0
 const result=await snapshot(rows,true,u=>{
  if(u===calc.site){requests++;return '<title>中国大学生计算机设计大赛</title>'+inputs[1]}
  if(u===ad.site)return '<title>全国大学生广告创意大赛</title><p>全国大学生广告艺术大赛更名为全国大学生广告创意大赛</p>'
  return sample(u)
 },null,Date.now(),[ad.site,calc.site])
 assert.equal(requests,1)
 const updated=result.events.find(x=>x.id===ad.id)
 assert.equal(updated.name,'全国大学生广告创意大赛')
 assert(updated.aliases.includes(ad.name))
 assert.deepEqual(updated.tracks,ad.tracks)
 assert.equal(updated.end,ad.end)
 assert.equal(result.report.sources.at(-1).ok,true)
 assert.equal(result.events.filter(x=>x.site===ad.site).length,1)
})

test('全国目录各编号唯一，商挑分项与新旧名称指向同一官网',()=>{
 assert.deepEqual(rows.filter(x=>x.number).map(x=>x.number).sort((a,b)=>a-b),Array.from({length:84},(_,i)=>i+1))
 const travel=rows.find(x=>x.id==='contest-fb51ee208c5339cf')
 assert.equal(travel.name,'全国大学生文化旅游与会展竞赛')
 assert.equal(travel.site,'https://ccpit.moocollege.com/')
 assert(travel.aliases.includes('全国高校商业精英挑战赛文旅与会展创新创业实践竞赛'))
 assert.equal(rows.find(x=>x.number===47).tracks.find(t=>t.target===travel.id).name,travel.name)
 const tax=rows.find(x=>x.number===72)
 assert.equal(tax.name,'全国本科院校税收风险管控案例大赛')
 assert.equal(tax.site,'https://ssfkds.moocollege.com/')
 assert.equal(rows.find(x=>x.number===84).listScope,'仅职业院校赛道')
 assert.equal(extract(travel.name+'（原“'+travel.aliases[0]+'”）').previous,travel.aliases[0])
})
test('官网迁移保留原编号，校内通知仅核对入口，不改写全国截止日',async()=>{
 const ad=rows.find(x=>x.id==='ad'),tax=rows.find(x=>x.number===72)
 const url='https://example.org/new/',noticeUrl='https://example.org/new/notice'
 const spec=[{id:ad.id,url,noticeUrl},{id:tax.id,url:tax.source,evidence:true}]
 const run=site=>snapshot(rows,true,u=>u===url?'<title>'+ad.name+'</title>':u===tax.source?tax.name+'<a href="'+site+'">赛事官网</a>报名截止：2027-05-01':sample(u),null,Date.now(),spec)
 const first=await run(tax.site.replace('https:','http:'))
 assert.equal(first.events.find(x=>x.id===ad.id).site,url)
 assert.equal(first.events.find(x=>x.id===ad.id).source,noticeUrl)
 assert.equal(first.events.find(x=>x.id===tax.id).end,'')
 assert(first.report.sources.at(-1).ok)
 assert.equal((await run('https://example.org/')).report.sources.at(-1).ok,false)
})
test('高校通知匹配新旧名、去重，未匹配只作线索，拒绝站外地址',async()=>{
 const campus=sources.find(s=>s.id==='campus')
 const item=(key,name)=>'<a href="'+key+'.htm">关于组织我校学生参加'+name+'的通知</a>'
 const old=item('a'.repeat(32),'全国高校商业精英挑战赛文旅与会展创新创业实践竞赛')
 const page=old+old+item('c'.repeat(32),'中国传统文化知识竞赛').replace('组织我校学生参加','举办')+item('b'.repeat(32),'全国软件创意小组大赛')+item('https://example.org/1','全国数学竞赛')
 const result=await snapshot(rows,true,u=>u===campus.url?page:'')
 assert.equal(result.events.length,rows.length)
 assert.equal(result.report.sources.at(-1).leads.length,1)
 assert.equal(result.events.find(x=>x.site==='https://ccpit.moocollege.com/').bulletins.length,1)
 validate(result.events,result.report)
})

import {decision,curate,inspectLink,rotateLinks,track,archiveRows,joinSeries,publicRounds,collectSeries} from './curate.js'
import {recognition,valueMatches} from './web/model.js'
import {timeline,conflicts,recent,inRange,unread} from './web/schedule.js'
import {awardRows} from './web/awards.js'

test('按系列归档，新增月赛更新原卡，评审不开放报名，过期数据不续期',async()=>{
 const html='<li><a href="/competition/details?id=901">2027 · 【3月月赛】快手·AI未来创造者挑战赛</a> 报名时间：2027-03-01 至 2027-03-31</li>'
 const now=instant('2027-03-15T12:00')
 const snap=at=>({events:structuredClone(rows),report:{live:true,at,base:rows.length,sources:[]}})
 const find=s=>s.events.find(x=>x.id==='ican-326aa502f23e5c48e9')
 const site=snap(now)
 await collectSeries(site,null,async()=>html+html)
 curate(site,rows,[])
 const x=find(site)
 assert.equal(x.name,'快手·AI未来创造者挑战赛')
 assert.equal(x.rounds.length,6)
 const phase=timeline(x).find(t=>t.kind==='比赛')
 assert.equal(phase.from,'2026-11-23')
 assert(phase.source.endsWith('id=158'))
 assert.equal(site.events.filter(t=>t.competitionPeriod).length,25)
 assert.equal(site.report.sources[0].count,1)
 assert.equal(current(x,now).status,'报名中')
 assert.equal(current(x,now).source,'https://www.g-ican.com/competition/details?id=901')
 assert.equal(byLink(site.events,x.rounds[3].site)[0].id,x.id)
 assert.equal(current(x,instant('2026-11-15')).status,'即将报名')
 assert.equal(site.events.find(t=>t.name==='爱奇艺AI短视频创作挑战赛').rounds.length,7)
 for(const bad of [html.replace('03-31','02-31'),html.replace('挑战赛','挑战赛保获奖'),html.replace('/competition','https://example.org/competition'),html.replace('报名时间','评审时间'),html.replace('3月月赛','4月月赛')])assert.equal(publicRounds(bad).length,0)
 assert.throws(()=>publicRounds(html+html.replace('03-31','03-25')),/冲突/)
 for(const days of [2,8]){
  const later=snap(now+days*86400000)
  joinSeries(later,site)
  assert.equal(find(later).rounds.length,days===2?6:5)
 }
})
test('公开收录保留全国目录，将普通训练与未核实场次分开',()=>{
 const site={events:structuredClone(rows),report:{sources:[],base:rows.length}}
 joinSeries(site)
 curate(site,rows,[])
 assert.equal(site.events.filter(t=>t.number).length,84)
 assert.equal(site.report.quality.archived.some(x=>x.id==='cmb'),true)
 const x={name:'高校赛道',source:'https://example.org/',site:'https://example.org/',fee:{person:100}}
 assert.equal(decision(x,x),'保留')
 assert.equal(decision({...x,name:'模拟赛'}),'训练或校内')
 assert.equal(decision({...x,name:'付费领证'}),'拒收')
})
test('仅同站永久跳转且标题吻合时修复，失败不误报',async()=>{
 const url='https://example.org/contest',name='全国大学生数学建模竞赛'
 const get=async u=>u===url?{code:301,location:'/new'}:{code:200,title:name}
 assert.equal((await inspectLink(url,[name],get)).state,'已修复')
 assert.equal((await inspectLink(url,['其他比赛'],get)).state,'待核对')
 for(const location of ['/login','https://example.net/a','/a?token=bad'])assert.equal((await inspectLink(url,[name],async()=>({code:308,location}))).state,'待核对')
 for(const [code,state] of [[404,'失效'],[403,'访问受限'],[429,'访问受限'],[302,'待核对']])assert.equal((await inspectLink(url,[name],async()=>({code}))).state,state)
 const x={id:'t',site:url,source:url,name}
 const make=()=>({events:[{...x}],report:{sources:[],at:Date.now()}})
 const a=make(),b=make()
 await rotateLinks(a,[x],null,get)
 await rotateLinks(b,[x],a,async()=>{throw Error()})
 assert.equal(b.events[0].site,'https://example.org/new')
})
test('按年追踪，历史档案校验来源，单年不推算，跨年不滚动补日期',()=>{
 const source='https://example.org/a',at=instant('2027-01-01')
 const x={id:'e',tracks:[],name:'新赛事',start:'2026-04-03',end:'2026-05-22',source}
 const t={events:[x],report:{at}}
 assert.equal(current(x,at).target,undefined)
 track(t,{report:{at:at-60000},events:[{...x,name:'旧赛事',start:'2025-04-02',end:'2025-05-22'}]})
 assert.equal(x.changes[0].kind,'更名')
 assert.equal(current(x,at).target,'2027-04')
 x.cycles.push({start:'2024-04-03',end:'2024-05-22',source})
 assert.equal(current(x,at).estimate.part,'上旬')
 assert.equal(current(x,instant('2028-01-01')).target,undefined)
 x.cycles[1].start='2024-03-21'
 assert.equal(current(x,at).target,undefined)
 const html='<a href="/html_cn/node/'+'a'.repeat(32)+'.html">2025年高教社杯全国大学生数学建模竞赛赛题</a>'
 assert.equal(archiveRows(html+html,'赛题').length,1)
 assert.equal(archiveRows(html.replace('/html','https://example.org/html'),'赛题').length,0)
 const item={type:'published',date:'2026-05-11',level:'国家级',source}
 x.resultEvidence=[item]
 assert.equal(awardRows(x,'全部地区',at).length,0)
 x.resultEvidence.push({...item,date:'2025-05-10'})
 assert.equal(awardRows(x,'全部地区',at)[0].when,'2027-05')
})

test('目录、地方标记和获奖依据独立，不靠名称、收费和赛制评分',()=>{
 assert.equal(rows.filter(x=>valueMatches(x,{value:'全国目录'})).length,84)
 assert.equal(rows.filter(x=>valueMatches(x,{value:'地方重点'})).length,16)
 assert.equal(recognition(rows.find(x=>x.number===84)).scope,'仅职业院校赛道')
 const x={name:'全国大赛',province:'全国',fee:{person:200},guide:'三轮答辩',resultEvidence:[{type:'plan',source:'https://example.org/'}]}
 assert.deepEqual(recognition(x).tags,['待补依据'])
 x.resultEvidence[0].type='published'
 assert.ok(valueMatches(x,{value:'有获奖公示'}))
 assert.ok(valueMatches(x,{value:'有获奖记录'}))
 x.awards={total:20,winners:30,note:'上届',source:'https://example.org/'}
 assert.ok(!valueMatches(x,{value:'有获奖统计'}))
 x.awards.winners=2
 assert.ok(valueMatches(x,{value:'有获奖统计'}))
 assert(!fs.readFileSync('web/app.js','utf8').match(/获奖难度|设置公式|saveWeights/))
})
test('按起止月份查询，报名、交稿、比赛、出奖分列，跨月和仅月份均保留',()=>{
 const source='https://example.org/a'
 const x={source,tracks:[],start:'2026-12-12',end:'2027-02-10',stages:[
  {source,name:'作品提交',end:'2027-02-15'},
  {source,name:'总决赛',start:'2027-03-31',end:'2027-04-01'},
  {source,name:'现场决赛',period:'2027 年 5 月上旬'},
  {name:'省赛',start:'2027-01-30'}
 ],resultEvidence:[{type:'plan',level:'国家级',source,date:'2027-06'}]}
 const list=timeline(x,'全部地区',instant('2027-01-01'))
 const find=(m,k)=>list.filter(t=>inRange(t,m,m,k,'已公布'))
 assert.equal(find('2027-01','报名').length,1)
 assert.equal(find('2027-01','比赛').length,0)
 assert.equal(find('2027-02','交作品').length,1)
 assert.equal(find('2027-04','比赛').length,1)
 assert.equal(find('2027-05','比赛')[0].from,'2027-05')
 assert.equal(find('2027-06','出奖').length,1)
 const race=find('2027-04','比赛')[0]
 const pair=[{...race,x:{id:'a'}},{...race,x:{id:'b'}}]
 assert.equal(conflicts(pair).size,2)
 pair[0].basis='历届推算'
 assert.equal(conflicts(pair).size,0)
})
test('有证据的同期推算不落在具体日期，历史参考可分开检索',()=>{
 const source='https://example.org/contest'
 const x={start:'2026-03-12',end:'2026-04-21',source,tracks:[],cycles:[{source,start:'2025-03-19',end:'2025-04-30'}]}
 const list=timeline(x,'全部地区',instant('2027-01-12'))
 const est=list.find(t=>t.basis==='历届推算')
 assert.equal(est.from,'2027-03')
 assert(!inRange(est,'2027-03','2027-06','报名','已公布'))
 assert(inRange(est,'2027-03','2027-06','报名','含推算'))
 assert(list.some(t=>t.basis==='历史参考'&&t.from==='2025-03-19'))
})
test('变更按发现日过滤，首轮静默，重复采集不再次提醒，保留旧记录时不误报',()=>{
 const source='https://example.org/',at=instant('2027-01-03T23:55')
 const make=(time,extra)=>({report:{at:time,sources:[]},events:[{id:'a',name:'学科挑战赛',site:source,source,tracks:[],...extra}]})
 const old=make(at-60000,{end:'2027-04-20',news:[]})
 const fresh=make(at,{end:'2027-04-25',news:[{title:'关于发布新赛题的公告',url:source+'a'}],rounds:[{year:'2027',label:'3月月赛',site:source+'c',start:'2027-03-01',end:'2027-03-31',seen:at}]})
 track(old)
 assert.equal(recent(old.events,7,at).length,0)
 const annual=make(at,{end:'2027-04-25'})
 track(annual,old)
 assert.equal(recent(annual.events,1,at)[0].kind,'报名截止')
 track(fresh,old)
 assert.deepEqual(recent(fresh.events,1,at).map(t=>t.kind),['新增公告','新增场次'])
 const next=structuredClone(fresh)
 next.report.at+=600000
 track(next,fresh)
 assert.equal(recent(next.events,1,next.report.at).length,0)
 assert.equal(recent(next.events,3,next.report.at).length,2)
 assert(unread(next.events[0],at-1))
 assert(!unread(next.events[0],at))
 assert(!unread(next.events[0],undefined))
 const stale=make(at+600000,{retainedAt:at,end:'2027-05-12'})
 track(stale,fresh)
 assert(!unread(stale.events[0],at))
})
test('移除平台不从旧快照恢复',async()=>{
 const at=Date.now()
 const ids=['nowcoder','cf','atcoder']
 const prior={report:{at:at-10000,sources:ids.map(id=>({id,ok:true}))},events:ids.map(feedId=>({feedId,id:feedId+'-1'}))}
 const data=await snapshot(rows,true,u=>sample(u),prior,at)
 assert(!data.events.some(t=>ids.includes(t.feedId)))
 assert(!data.report.sources.some(s=>ids.includes(s.id)))
})

import {briefFor} from './web/briefs.js'
import {noticeFacts,prepareTracks,collectTrackNotices,attachFacts} from './track-notices.js'
test('每场比赛和每个已知赛道都有站内任务和备赛示例，公告要求单列',async()=>{
 const site=await snapshot(rows,false)
 joinSeries(site)
 curate(site,rows,[])
 prepareTracks(site.events)
 prepareTracks(site.events)
 for(const x of site.events)for(const t of x.tracks.length?x.tracks:[{}]){
  const b=briefFor(x,t)
  assert(b.task&&b.example,x.name)
  assert.doesNotMatch([b.task,b.example,...b.info].join(' '),/https?:|www\.|<script/i)
  assert.deepEqual(b.facts,[])
 }
 for(const [id,count] of [['ad',9],['contest-99ff6e271b18145a',24]]){
  const x=site.events.find(v=>v.id===id)
  assert.equal(x.tracks.length,count)
  assert.equal(new Set(x.tracks.map(t=>briefFor(x,t).example)).size,count)
 }
 site.report.live=true
 await collectTrackNotices(site,async()=>{throw Error('网络失败')},()=>({message:'网络失败'}))
 assert.equal(site.report.sources.filter(t=>t.kind==='赛道要求'&&!t.ok&&t.reason).length,3)
 assert(site.events.find(t=>t.id==='ad').tracks.every(t=>!t.noticeSpec))
})
test('核对届次、分段和子类别，丢弃无关文字及受限页面',()=>{
 const ad=structuredClone(rows.find(x=>x.id==='ad'))
 prepareTracks([ad])
 const doc=`第18届全国大学生广告艺术大赛参赛指南
 四、作品规格及提交要求
 A.平面类
 线上提交：jpg格式，单个文件不大于5MB；
 <script>线上提交：MP4格式，文件不超过9MB</script>
 B.视频类
 线上提交：mp4格式，影视广告、短视频广告文件大小不超过30MB，微电影广告文件大小不超过50MB；
 D.互动类
 Db 线下互动广告：不限。mp4格式文件，视频时长180秒以内（含180秒），大小不超过50MB。
 E.广播类
 联系电话：线上提交：PDF格式`
 assert.deepEqual(noticeFacts(ad,doc.replace('18','17')),[])
 assert.deepEqual(noticeFacts(ad,'<title>访问受限</title>'+doc),[])
 assert.equal(attachFacts(ad,doc,ad.source,1),3)
 const read=name=>briefFor(ad,ad.tracks.find(t=>t.name===name)).facts.join()
 assert.equal(read('平面类'),'线上文件 JPG，上限 5 MB')
 assert.match(read('视频类'),/30 MB.*微电影.*50 MB/)
 assert.match(read('互动类'),/^线下互动广告/)
 assert.equal(read('动画类'),'')
 const design=rows.find(x=>x.id==='contest-99ff6e271b18145a')
 const txt='智慧感知穿戴类\n作品要求：视频长度2-10分钟，清晰度不低于1080P，视频格式:MP4，并提交作品宣传图4张。'
 assert.equal(noticeFacts(design,txt,'智慧感知穿戴类')[0][1].length,4)
 assert.deepEqual(noticeFacts(design,txt,'动画短片类'),[])
 const event={name:'测试大赛',edition:'2026',tracks:[{name:'产品赛道'},{name:'设计赛道'}]}
 const html='<h1>2026测试大赛</h1><p>产品赛道</p><p>提交要求：报告不超过20页</p><p>设计赛道</p><p>提交：PDF格式</p>'
 assert.deepEqual(noticeFacts(event,html),[['产品赛道',['报告最多 20 页']],['设计赛道',['文件格式 PDF']]])
 assert.deepEqual(noticeFacts(event,html.replace('2026','2025')),[])
})
