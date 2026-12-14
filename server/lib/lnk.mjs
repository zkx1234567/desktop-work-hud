import fs from 'node:fs'
import path from 'node:path'
export function link(f){
  const b=fs.readFileSync(f),u=i=>b.readUInt32LE(i),short=i=>b.readUInt16LE(i)
  if(u(0)!==76)return
  const flags=u(20)
  let i=76
  if(flags&1)i+=2+short(i)
  function str(pos,wide,len){
    if(pos>=b.length)return ''
    let end=pos
    if(len!=null)end+=len*(wide?2:1)
    else while(end<b.length&&(wide?short(end):b[end]))end+=wide?2:1
    return new TextDecoder(wide?'utf-16le':'gb18030').decode(b.subarray(pos,end))
  }
  if(flags&2){
    if(u(i+8)&1){
      const wide=u(i+4)>=36&&u(i+28)
      const base=str(i+(wide||u(i+16)),wide)
      const suffix=str(i+(wide&&u(i+32)||u(i+24)),wide&&u(i+32))
      if(base)return suffix&&!base.endsWith(suffix)?path.join(base,suffix):base
    }
    i+=u(i)
  }
  const wide=flags&128
  if(flags&4)i+=2+short(i)*(wide?2:1)
  if(flags&8)return path.resolve(path.dirname(f),str(i+2,wide,short(i)))
}
