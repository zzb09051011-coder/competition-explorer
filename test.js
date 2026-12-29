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
const race='<div class="platform-item-cont"><h4><a href="/acm/contest/123">牛客测试赛</a></h4><ul><li>报名时间：2026-12-01 10:00 至 2026-12-20 20:00</li><li>比赛时间：2026-12-20 19:00 至 2026-12-20 21:00</li><li>主办方：nowcoder.com</li></ul></div>'
const inputs=[race,'<a href="/html_cn/node/'+'a'.repeat(32)+'.html">数学建模测试公告</a>','<a href="info/1041/123.htm"><h3>计算机设计大赛测试公告</h3></a>']
const sample=url=>inputs[sources.findIndex(s=>s.url===url)]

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
test('抓取实际影响报名窗口，公告只更新相关赛事，不改基础目录',async()=>{
 const a=await snapshot(rows,true,u=>sample(u)+sample(u))
 const b=await snapshot(rows,true,u=>sample(u).replace('12-20 20:00','12-19 20:00'))
 assert.deepEqual(a.report.sources.map(s=>s.count),[1,1,1])
 assert.equal(a.events.length,rows.length+1)
 const item=a.events.at(-1)
 assert.equal(item.id,'nc-123')
 assert.equal(item.end,'2026-12-20T20:00')
 assert.equal(b.events.at(-1).end,'2026-12-19T20:00')
 assert.equal(current(item,instant('2026-12-15')).status,'报名中')
 assert.equal(current(item,instant('2026-12-20T20:30')).status,'进行中')
 for(const id of ['mcm','calc']){
  const x=a.events.find(t=>t.id===id),original=rows.find(t=>t.id===id)
  assert.equal(x.end,original.end)
  assert.equal(original.news,undefined)
  assert.equal(x.news.length,1)
 }
 validate(a.events,a.report)
})
test('部分失败、错误日期、站外链接、空页面和全失败',async()=>{
 const partial=await snapshot(rows,true,u=>sample(u).replace('12-01','02-30').replace('info/1041','//invalid.example'))
 assert.deepEqual(partial.report.sources.map(s=>s.ok),[false,true,false])
 await assert.rejects(snapshot(rows,true,()=>''),/全部公开来源失败/)
 await assert.rejects(snapshot(rows,true,()=>{throw Error()}),/全部公开来源失败/)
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
 assert.equal(JSON.parse(read('package.json')).engines.node,'>=22.16')
 for(const command of ['node audit.js','node --test test.js','node build.js --refresh','node audit.js --dist']){
  assert(workflow.includes(command)&&doc.includes(command))
 }
 for(const term of ['0 0 * * *','workflow_dispatch','>=22.16','zzb09051011-coder/competition-explorer']){
  assert(workflow.includes(term)&&doc.includes(term))
 }
 assert(workflow.includes('path: dist'))
 assert(!workflow.includes('push:'))
 for(const file of assets.filter(x=>x.endsWith('.js')))execFileSync(process.execPath,['--check','web/'+file])
})
test('在隔离目录构建并通过项目子路径读取所有发布文件',async t=>{
 const tmp=fs.mkdtempSync(path.resolve('.test-'))
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 fs.mkdirSync(path.join(tmp,'web'))
 for(const name of ['package.json','catalog.json','audit.js','build.js','refresh.js','preview.js',...assets.map(f=>'web/'+f)]){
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
 for(const name of output){
  const res=await fetch(origin+base+(name==='index.html'?'':name))
  assert.equal(res.status,200)
  const body=await res.text()
  assert(!body.includes('PRIVATE_SENTINEL'))
  if(name==='events.json')assert.deepEqual(JSON.parse(body).events,rows)
 }
 for(const name of ['/','/api/state',base+'api/state',base+'data/events.json',base+'.env',base+'catalog.json',base+'extra.txt']){
  assert.equal((await fetch(origin+name)).status,404)
 }
 assert.equal((await fetch(origin+base+'events.json',{method:'POST'})).status,404)
 fs.writeFileSync(path.join(tmp,'dist','unexpected.txt'),'PRIVATE_SENTINEL')
 assert.throws(run)
})
