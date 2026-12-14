import fs from 'node:fs'
import {inflateRawSync} from 'node:zlib'
export function zip(file,parse){
  const fd=fs.openSync(file,'r')
  function read(at,n){
    if(n>32*1024**2||at<0)throw Error()
    const b=Buffer.alloc(n)
    if(fs.readSync(fd,b,0,n,at)!==n)throw Error()
    return b
  }
  try{
    const size=fs.fstatSync(fd).size,len=Math.min(size,65557)
    const tail=read(size-len,len),end=tail.lastIndexOf(Buffer.from('504b0506','hex'))
    if(end<0)throw Error()
    const cd=read(tail.readUInt32LE(end+16),tail.readUInt32LE(end+12)),entries=new Map()
    for(let i=0;i<cd.length&&cd.readUInt32LE(i)===0x02014b50;){
      const n=cd.readUInt16LE(i+28)
      entries.set(cd.toString('utf8',i+46,i+46+n),i)
      i+=46+n+cd.readUInt16LE(i+30)+cd.readUInt16LE(i+32)
    }
    return parse((name,raw=false)=>{
      const i=entries.get(name)
      if(i==null)return raw?null:''
      const at=cd.readUInt32LE(i+42),h=read(at,30),method=cd.readUInt16LE(i+10)
      if(h.readUInt32LE()!==0x04034b50||![0,8].includes(method)||cd.readUInt16LE(i+8)&1)throw Error()
      let b=read(at+30+h.readUInt16LE(26)+h.readUInt16LE(28),cd.readUInt32LE(i+20))
      if(method)b=inflateRawSync(b,{maxOutputLength:32*1024**2})
      return raw?b:b.toString()
    },[...entries.keys()])
  }finally{fs.closeSync(fd)}
}
