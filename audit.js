import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

export const assets='index.html style.css suite.css planner.css app.js advisor.js model.js schedule.js briefs.js awards.js local.js notice.js intake.js planner.js progress.js resources.js icons.svg logo.svg trophy.png lucide-LICENSE.txt'.split(' ')
export const output=[...assets,'events.json'].sort()
const files=['.gitignore .gitattributes .github/workflows/pages.yml README.md package.json official.json catalog.json curate.js track-notices.js build.js audit.js refresh.js preview.js test.js'.split(' '),assets.map(f=>'web/'+f)].flat().sort()
const digest='3475132e13ea2b655f2aa1ffcd48b58a021eb50c74dab5951739212c8c75e4d5'

export function read(file){
 const st=fs.lstatSync(file)
 assert(st.isFile()&&st.nlink===1,'禁止链接或特殊文件 '+file)
 if(file.endsWith('/trophy.png')){
  const bytes=fs.readFileSync(file)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'760c490fe82d7306f4a90fdbfb7bf9037cdbe5564396cf953aa63dca0d4c365d','奖杯插图已变化，请先重新审核')
  return bytes
 }
 const text=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')
 assert(!/(?:[A-Z]:[\\/]Users[\\/]|(?<![\w.])\/home\/[^/\s]+\/|-----BEGIN [A-Z ]*PRIVATE KEY|github_pat_\w{12}|gh[pousr]_\w{20}|AKIA[A-Z0-9]{16}|Bearer\s+[\w.-]{16}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:password|token|api[_-]?key|secret)\s*["']?\s*[:=]\s*["'][^"']{6,})/i.test(text),'疑似私有信息 '+file)
 return text
}
export function directory(dir){
 assert(fs.lstatSync(dir).isDirectory(),'不允许目录链接 '+dir)
}
export function catalog(){
 const text=read('catalog.json')
 assert(createHash('sha256').update(text).digest('hex')===digest,'基础目录变更，需要先审核公开字段并更新摘要')
 return JSON.parse(text)
}
export function validate(events,report={}){
 const ids=new Set()
 for(const x of events){
  assert(/^[\w-]+$/.test(x.id)&&!ids.has(x.id)&&x.name&&x.source&&Array.isArray(x.tracks)&&Array.isArray(x.tags)&&Array.isArray(x.profile),'无效赛事')
  ids.add(x.id)
 }
 JSON.stringify({events,report},(key,v)=>{
  assert(!/^(?:folders?|plans?|favorite|starredTracks|registered|members|mentor|notes|tasks|logs|grade|reward|unit|school|feed|check|credentials|password|token|cookie|__proto__|constructor)$/i.test(key),'检测到非公开字段 '+key)
  if(typeof v==='string'){
   assert(!/[<>@]|(?:^|\D)1[3-9]\d{9}(?!\d)/.test(v.replace(/^https?:\/\/.*/i,'')),'检测到可疑文本 '+key)
   if(/^(?:url|site|source|signup|basis|accessSource|rankSource|historySource)$/.test(key)){
    const u=new URL(v)
    assert(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!u.port&&/\.[a-z]{2,}$/i.test(u.hostname)&&!/[?&](?:token|key|secret|password|auth|signature)=/i.test(v),'链接需要核查')
   }
  }
  return v
 })
}

export function auditOutput(){
 directory('dist')
 assert.deepEqual(fs.readdirSync('dist').sort(),output)
 for(const file of assets)assert(Buffer.from(read('dist/'+file)).equals(Buffer.from(read('web/'+file))),'静态文件不匹配 '+file)
 const {events,report,...extra}=JSON.parse(read('dist/events.json'))
 assert.deepEqual(Object.keys(extra),[])
 validate(events,report)
 assert.equal(events.length,report.base+report.sources.reduce((sum,s)=>sum+(s.added||0),0))
 console.log('发布文件',output.length,'赛事',events.length)
}

if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 for(const dir of ['.github','.github/workflows','web'])directory(dir)
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'})
 const tracked=git('ls-files','-z').split('\0').filter(Boolean).sort()
 assert.deepEqual(tracked,files,'Git 文件清单不匹配')
 for(const file of files){
  const text=read(file)
  if(Buffer.isBuffer(text)){
   assert(execFileSync('git',['show',':'+file],{maxBuffer:2000000}).equals(text),'暂存插图不匹配')
   continue
  }
  assert(git('show',':'+file).replaceAll('\r\n','\n')===text,'暂存内容不一致 '+file)
 }
 validate(catalog())
 console.log('已检查 Git 清单和内容',files.length)
 if(process.argv.includes('--dist'))auditOutput()
}
