import {stages} from './advisor.js'
import {cards} from './model.js'

const prefix='competition-explorer:v1:'
export const folderKey=prefix+'folders'
export function setting(key, fallback){
 try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}
}
export function persist(key,value){
 try{localStorage.setItem(prefix+key,JSON.stringify(value))}
 catch{throw Error('无法写入此浏览器，请允许本地存储或检查可用空间。')}
}

export function readFolders(){
 let value
 try{value=localStorage.getItem(folderKey)}catch{throw Error('浏览器禁用了本地存储，收藏不可用。')}
 try{
  const folders=JSON.parse(value??'[]')
  if(!Array.isArray(folders)||folders.some(f=>!f||typeof f.name!=='string'||!/^[a-f0-9-]{36}$/.test(f.id)||
   !Array.isArray(f.items)||f.items.some(id=>typeof id!=='string'||!/^[-\w]+$/.test(id))))throw Error()
  return folders
 }catch{throw Error('无法读取本地收藏。已保留原数据，暂停写入。')}
}

export function saveFolder(events,body){
 const db={events,folders:readFolders()}
 const result=updateFolders(db,body)
 persist('folders',db.folders)
 return result
}
export function updateFolders(db,{op,folderId,name,eventId,plan}){
 const folder=db.folders.find(t=>t.id===folderId)
 if(!folder&&op!=='create')throw Error('文件夹已不存在，请刷新')
 if(op!=='remove'&&(eventId||op==='add'||op==='plan')){
  if(!db.events.some(t=>cards(t).some(c=>c.id===eventId)))throw Error('找不到这项赛事')
 }
 const suggested=eventId&&plan?.stage==='感兴趣'&&['add','create'].includes(op)
 if(suggested&&folder?.items.includes(eventId))throw Error('此文件夹已有该赛事，原有进度已保留')
 let id=folderId
 if(op==='create'||op==='rename'){
  const title=String(name??'').trim().replace(/\s+/g,' ')
  if(!title||title.length>32)throw Error('请输入 1 至 32 个字的文件夹名称')
  if(db.folders.some(t=>(op==='create'||t!==folder)&&t.name.toLowerCase()===title.toLowerCase()))throw Error('这个名字已使用，请换一个名称')
  if(op==='create'){
   id=crypto.randomUUID()
   db.folders.push({id,name:title,items:eventId?[eventId]:[],registered:eventId?{[eventId]:Date.now()}:{}})
  }else folder.name=title
 }else if(op==='add'){
  if(!folder.items.includes(eventId)){folder.items.unshift(eventId);folder.registered??={};folder.registered[eventId]=Date.now()}
 }else if(op==='plan'){
  if(!folder.items.includes(eventId)||!stages.includes(plan?.stage))throw Error('请选择已报名的比赛和有效进度')
  const date=String(plan.deadline||'')
  if(date&&(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(date)||!Number.isFinite(Date.parse(date+'Z'))||new Date(date+'Z').toISOString().slice(0,16)!==date))throw Error('请检查作品截止时间')
  const fields=Object.fromEntries(['members','mentor','tasks','notes','track'].map(k=>[k,String(plan[k]??'').trim().slice(0,1500)]))
  folder.plans??={}
  folder.plans[eventId]={stage:plan.stage,deadline:date,...fields,updated:Date.now()}
 }else if(op==='remove'){
  if(folder.plans)delete folder.plans[eventId]
  if(folder.registered)delete folder.registered[eventId]
  folder.items=folder.items.filter(v=>v!==eventId)
 }else if(op==='delete'){
  if(folder.items.length)throw Error('只能删除空文件夹')
  db.folders=db.folders.filter(t=>t!==folder)
 }else throw Error('未知报名操作')
 if(suggested){
  const target=db.folders.find(v=>v.id===id)
  target.plans??={}
  target.plans[eventId]={stage:'感兴趣',track:String(plan.track||'').slice(0,180),tasks:String(plan.tasks||'').slice(0,500),notes:String(plan.notes||'').slice(0,900),updated:Date.now()}
 }

 return {id}
}
