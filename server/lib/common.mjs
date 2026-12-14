import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

export const home=os.homedir(), root=fileURLToPath(new URL('../',import.meta.url))
export const iso=t=>new Date(t??Date.now()).toISOString()
export const data=path.join(root,'data'), todoFile=path.join(data,'todo.md')
export const idOf=f=>createHash('sha1').update(f).digest('hex').slice(0,8)
export const expand=f=>path.resolve(f.replace(/^~(?=[\\/])/,home).replace(/%([^%]+)%/g,(m,k)=>process.env[k]??m))
export const list=d=>{try{return fs.readdirSync(d,{withFileTypes:true})}catch{return []}}
export const stat=f=>{try{return fs.statSync(f)}catch{return null}}
export const win=async(exe,args)=> (await promisify(execFile)(path.join((process.env.SystemRoot??process.env.SYSTEMROOT),'System32',exe),args,
  {timeout:8000,windowsHide:true,encoding:'buffer',maxBuffer:4194304})).stdout
export function safeTodo(){
  const s=fs.lstatSync(todoFile)
  if(!s.isFile()||s.nlink!==1||fs.realpathSync(todoFile)!==path.join(fs.realpathSync(root),'data','todo.md'))throw Error()
}
function merge(a,b){
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(b))return b
  for(const [k,v] of Object.entries(b))if(!['__proto__','constructor','prototype'].includes(k))a[k]=merge(a[k],v)
  return a
}
const read=name=>{try{return JSON.parse(fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,''))}catch{throw Error('配置文件读取失败')}}
export const localFile=path.join(root,'config.local.json')
const load=()=>merge(read('config.json'),fs.existsSync(localFile)?read('config.local.json'):{})
export const config=load()
export function reloadConfig(){const c=load();for(const k of Object.keys(config))delete config[k];Object.assign(config,c);return config}
export function init(){
  fs.mkdirSync(data,{recursive:true})
  if(fs.lstatSync(data).isSymbolicLink())throw Error()
  if(!fs.existsSync(todoFile))fs.writeFileSync(todoFile,'# 待办\r\n\r\n- [ ] 整理今日计划 #工作\r\n',{flag:'wx'})
}
