import office from './office.mjs'
import mail from './mail-imap.mjs'
import agents from './agents.mjs'
import calendar from './calendar-ics.mjs'
import todo from './todo.mjs'
import system from './system.mjs'
import weather from './weather.mjs'
import files from './files.mjs'
import {parentPort,workerData} from 'node:worker_threads'
export const collectors={office,mail,agents,calendar,todo,system,weather,files}
export async function collect(key){
  try{return await collectors[key]()}
  catch{return {ok:false,error:'采集失败，请检查配置或访问权限'}}
}
if(parentPort)parentPort.on('message',async()=>parentPort.postMessage(await collect(workerData)))
