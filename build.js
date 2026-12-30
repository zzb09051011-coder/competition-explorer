import fs from 'node:fs'
import assert from 'node:assert/strict'
import {assets,output,read,directory,catalog,validate,auditOutput} from './audit.js'
import {curate,track,collectArchives,rotateLinks,collectSeries} from './curate.js'
import {snapshot,request} from './refresh.js'

const args=process.argv.slice(2)
assert(['','--refresh','--refresh --previous-public'].includes(args.join(' ')),'使用 node build.js [--refresh [--previous-public]]')
directory('web')
const input=catalog()
validate(input)
async function previousPublic(){
 if(!args.includes('--previous-public')||process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='zzb09051011-coder/dreams-set-sail')return
 try{
  const res=await fetch('https://zzb09051011-coder.github.io/dreams-set-sail/events.json',{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error()
  let size=0
  const chunks=[]
  for await(const part of res.body){
   if((size+=part.length)>2500000)throw Error()
   chunks.push(part)
  }
  const prior=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  validate(prior.events,prior.report)
  return prior
 }catch{console.warn('::warning::上次公开快照不可用，仅使用基础目录和本次成功来源')}
}
const previous=await previousPublic(),approved=JSON.parse(read('official.json'))
const site=await snapshot(input,args.includes('--refresh'),undefined,previous,Date.now(),approved)
await collectSeries(site,previous,request)
curate(site,input,approved)
if(site.report.live){
 assert(site.report.sources.some(s=>s.ok&&!['nowcoder','cf','atcoder'].includes(s.id)&&s.kind!=='既有公告与入口核对'),'目录更新来源均未成功，停止发布')
 await collectArchives(site,request)
 track(site,previous)
 await rotateLinks(site,input,previous)
}
console.log('收录检查',site.report.quality.excluded,'项排除，',site.report.quality.held,'项待审核')
for(const s of site.report.sources)if(s.held||s.excluded)console.log(s.name,'本轮未纳入', (s.held||0)+(s.excluded||0),'项')
validate(site.events,site.report)
for(const s of site.report.sources)console.log(s.name,s.ok?s.count+' 条':site.report.live?'失败':'离线未请求')
const files=new Map(assets.map(f=>[f,read('web/'+f)]))
files.set('events.json',JSON.stringify(site)+'\n')
if(!fs.existsSync('dist'))fs.mkdirSync('dist')
directory('dist')
for(const name of fs.readdirSync('dist')){
 assert(output.includes(name),'输出目录有额外文件，拒绝打包')
 read('dist/'+name)
}
for(const [file,text] of files)fs.writeFileSync('dist/'+file,text)
auditOutput()
