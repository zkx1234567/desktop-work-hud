import {init} from './lib/common.mjs'
import {collect,collectors} from './lib/collect.mjs'
init()
for(const key of Object.keys(collectors)){
  const start=performance.now(),block=await collect(key)
  const count=Object.values(block).reduce((n,v)=>n+(Array.isArray(v)?v.length:0),0)
  console.log(key,'ok='+block.ok,'count='+count,Math.round(performance.now()-start)+'ms')
  if(!block.ok)process.exitCode=1
}
