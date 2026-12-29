import fs from 'node:fs'
import assert from 'node:assert/strict'
import {assets,output,read,directory,catalog,validate,auditOutput} from './audit.js'
import {snapshot} from './refresh.js'

const args=process.argv.slice(2)
assert(!args.length||args.length===1&&args[0]==='--refresh','使用 node build.js [--refresh]')
directory('web')
const input=catalog()
validate(input)
const site=await snapshot(input,args.includes('--refresh'))
validate(site.events)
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
