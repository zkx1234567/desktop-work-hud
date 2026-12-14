import fs from 'node:fs'
import {todoFile as file,safeTodo} from './common.mjs'
const pattern=/^(\s*-\s+\[)([ xX])\]\s*(.*)$/
export default function todo(line){
  safeTodo()
  const parts=fs.readFileSync(file,'utf8').split(/(\r\n|\n|\r)/),items=[]
  if(line!==undefined){
    const i=(line-1)*2
    if(!Number.isSafeInteger(line)||!pattern.test(parts[i]))throw Error()
    parts[i]=parts[i].replace(pattern,(_,a,b)=>a+(b===' '?'x':' ')+parts[i].slice(a.length+1))
    fs.writeFileSync(file,parts.join(''))
  }
  for(let i=0;i<parts.length;i+=2){
    const m=pattern.exec(parts[i])
    if(!m)continue
    const due=m[3].match(/@(\d{4}-\d\d-\d\d)/),tag=m[3].match(/#([^\s#]+)/)
    items.push({line:i/2+1,text:m[3].replace(due?.[0]??'','').replace(tag?.[0]??'','').trim(),
      done:m[2]!==' ',due:due?.[1]??null,tag:tag?.[1]??null})
  }
  return {ok:true,file,items}
}
