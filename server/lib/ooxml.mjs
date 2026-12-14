import path from 'node:path'
import fs from 'node:fs'
import {zip} from './zip.mjs'
const decode=s=>s.replace(/&(amp|lt|gt|quot|apos|#x[\da-f]+|#\d+);/gi,(_,k)=>({
  amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k]??String.fromCodePoint(Number(k.slice(1).replace(/^x/,'0x')))))
const attr=(s,k)=>decode(s?.match(new RegExp('\\s'+k+'=["\']([^"\']*)'))?.[1]??'')
const tags=(s,k)=>s.match(new RegExp('<'+k+'(?=[\\s/>])[^>]*?(?:/>|>[\\s\\S]*?</'+k+'>)','g'))??[]
const plain=s=>decode(s.replace(/<[^>]+>/g,'')).trim()
const first=(s,k)=>plain(tags(s,k)[0]??'')
const runs=(s,k)=>tags(s,k).map(t=>decode(t.replace(/<[^>]+>/g,''))).join('').trim()
function word(get){
  const core=get('docProps/core.xml'),app=get('docProps/app.xml'),doc=get('word/document.xml')
  if(!doc)throw Error()
  const headings=[],paragraphs=[]
  let title=first(core,'dc:title')
  for(const p of tags(doc,'w:p')){
    const text=runs(p,'w:t')
    if(!text)continue
    const style=attr(p.match(/<w:pStyle\b[^>]+>/)?.[0],'w:val'),level=style.match(/^(?:heading|标题)?\s*([1-9])$/i)
    if(level&&headings.length<60)headings.push({level:+level[1],text:text.slice(0,160)})
    else if(/^(title|标题)$/i.test(style))title||=text
    else if(paragraphs.length<6)paragraphs.push(text.slice(0,160))
  }
  return {title:title||headings[0]?.text||paragraphs[0]||'',headings,paragraphs,words:+first(app,'Words'),
    pages:+first(app,'Pages'),author:first(core,'dc:creator'),lastModifiedBy:first(core,'cp:lastModifiedBy')}
}
function rels(get,file){
  const dir=path.posix.dirname(file)
  return new Map(tags(get(dir+'/_rels/'+path.posix.basename(file)+'.rels'),'Relationship').map(r=>{
    const t=attr(r,'Target')
    return [attr(r,'Id'),path.posix.resolve('/',dir,t).slice(1)]
  }))
}
function excel(get){
  const file='xl/workbook.xml',book=get(file),tabs=tags(book,'sheet'),sheets=tabs.map(x=>attr(x,'name'))
  const xml=get(rels(get,file).get(attr(tabs[0],'r:id'))||'xl/worksheets/sheet1.xml')
  if(!xml)throw Error()
  const strings=tags(get('xl/sharedStrings.xml'),'si').map(s=>runs(s,'t'))
  const grid=Array.from({length:10},()=>Array(6).fill('')),columns=new Map()
  let rows=0,cols=0
  function position(ref){
    const [,letters,num]=ref.match(/([A-Z]+)(\d+)$/)??[]
    if(!letters)return []
    const c=[...letters].reduce((v,x)=>v*26+x.charCodeAt(0)-64,0)
    rows=Math.max(rows,+num);cols=Math.max(cols,c)
    return [+num,c]
  }
  position(attr(tags(xml,'dimension')[0],'ref'))
  for(const [cell] of xml.matchAll(/<c(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)){
    const [r,c]=position(attr(cell,'r'))
    if(!r)continue
    const type=attr(cell,'t'),v=first(cell,'v')
    const value=type==='s'?strings[+v]??'':type==='inlineStr'?runs(cell,'t'):type==='b'?(v==='1'?'TRUE':'FALSE'):v
    if(r<=10&&c<=6)grid[r-1][c-1]=value
    if(!columns.has(c))columns.set(c,{name:'',values:[],count:0})
    const col=columns.get(c)
    if(!value||col.count>=80)continue
    if(r===1&&!Number.isFinite(+value))col.name=value
    else {col.count++;if(Number.isFinite(+value))col.values.push(+value)}
  }
  let series=null
  for(const [i,c] of [...columns].sort(([a],[b])=>a-b))if(c.values.length>c.count/2){
    series={name:c.name||'列 '+i,values:c.values.slice(0,40)};break
  }
  return {sheets,activeSheet:sheets[+attr(tags(book,'workbookView')[0],'activeTab')]||sheets[0],grid,series,rows,cols}
}
function ppt(get,names){
  const file='ppt/presentation.xml',links=rels(get,file)
  let paths=tags(get(file),'p:sldId').map(x=>links.get(attr(x,'r:id'))).filter(Boolean)
  if(!paths.length)paths=names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  if(!paths.length)throw Error()
  const slides=paths.slice(0,12).map(n=>{
    const lines=tags(get(n),'a:p').map(p=>runs(p,'a:t').slice(0,200)).filter(Boolean)
    return {title:lines.shift()||'',bullets:lines.slice(0,4)}
  })
  return {slides,slideCount:paths.length}
}
export function preview(f,ext,id){
  if(ext==='pdf'){
    const fd=fs.openSync(f,'r')
    try{
      const b=Buffer.alloc(Math.min(fs.fstatSync(fd).size,16*1024**2))
      fs.readSync(fd,b)
      const str=b.toString('latin1')
      let pages=0
      for(const [obj] of str.matchAll(/<<[^<>]{0,2048}\/Type\s*\/Pages\b[^<>]{0,2048}>>/g))pages=Math.max(pages,+(obj.match(/\/Count\s+(\d+)/)?.[1]||0))
      pages||=str.match(/\/Type\s*\/Page\b/g)?.length
      return {preview:pages?{pages}:null}
    }finally{fs.closeSync(fd)}
  }
  if(!['pptx','xlsx','docx'].includes(ext))return {preview:null}
  return zip(f,(get,names)=>{
    const thumb=get(names.find(n=>/^docProps\/thumbnail\.jpe?g$/i.test(n)),true)
    let preview=null
    try{preview=ext==='docx'?word(get):ext==='xlsx'?excel(get):ppt(get,names)}catch{}
    if(preview&&thumb)preview.thumb='/api/office/thumb/'+id
    return {thumb,preview}
  })
}
