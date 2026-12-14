import path from 'node:path'
import {expand,list,stat,idOf,iso} from './common.mjs'
export default function files(){
  const handles=new Map()
  function recent(dir,shots){
    const rows=[]
    for(const e of list(expand(dir))){
      if(!e.isFile()||shots&&!/\.(png|jpe?g)$/i.test(e.name))continue
      const f=path.join(e.parentPath,e.name),s=stat(f)
      if(s)rows.push({f,s})
    }
    return rows.sort((a,b)=>b.s.mtime-a.s.mtime).slice(0,6).map(({f,s})=>{
      const id=idOf(f),name=path.basename(f),modified=iso(s.mtime)
      handles.set(id,{f,shot:shots})
      return shots?{id,name,modified,thumb:'/api/files/thumb/'+id}:{id,name,modified,size:s.size,kind:path.extname(name).slice(1).toLowerCase()||'other'}
    })
  }
  return {ok:true,downloads:recent('~/Downloads',false),screenshots:recent('~/Pictures/Screenshots',true),handles}
}
