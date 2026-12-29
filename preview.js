import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {output,auditOutput} from './audit.js'

export const base='/dreams-set-sail/'
export function preview(dir='dist'){
 const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',png:'image/png',txt:'text/plain'}
 return http.createServer((req,res)=>{
  const route=req.url.split('?')[0]
  if(route===base.slice(0,-1)){res.writeHead(301,{Location:base});res.end();return}
  const file=route===base?'index.html':route.slice(base.length)
  if(!['GET','HEAD'].includes(req.method)||!route.startsWith(base)||!output.includes(file)){
   res.writeHead(404);res.end();return
  }
  const name=path.join(dir,file)
  if(!fs.lstatSync(name).isFile()){res.writeHead(403);res.end();return}
  res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store'})
  res.end(fs.readFileSync(name))
 })
}
if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 auditOutput()
 preview().listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'+base))
}
