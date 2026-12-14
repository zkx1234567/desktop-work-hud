import os from 'node:os'
import fs from 'node:fs'
import {win} from './common.mjs'
let prev,network
function cpu(){
  const cpus=os.cpus(),idle=cpus.reduce((v,c)=>v+c.times.idle,0)
  const total=cpus.reduce((v,c)=>v+Object.values(c.times).reduce((a,b)=>a+b),0)
  const usage=prev&&total>prev.total?100*(1-(idle-prev.idle)/(total-prev.total)):0
  prev={idle,total}
  return {cpu:Math.max(0,Math.min(100,+usage.toFixed(1))),cpuName:cpus[0].model,cores:cpus.length}
}
cpu()
export default async function system(){
  let battery=null,net={up:0,down:0}
  const disks=[]
  for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
    const name=letter+':'
    try{
      const s=fs.statfsSync(name+'\\')
      if(s.blocks)disks.push({name,free:s.bavail*s.bsize,total:s.blocks*s.bsize})
    }catch{}
  }
  try{
    const raw=await win('WindowsPowerShell\\v1.0\\powershell.exe',['-NoProfile','-NonInteractive','-Command',
      '$u=$d=0;foreach($a in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()){if($a.OperationalStatus -eq "Up" -and $a.NetworkInterfaceType -ne "Loopback"){$s=$a.GetIPv4Statistics();$u+=$s.BytesSent;$d+=$s.BytesReceived}};Add-Type -AssemblyName System.Windows.Forms;$b=[Windows.Forms.SystemInformation]::PowerStatus;@{u=$u;d=$d;p=[int]($b.BatteryLifePercent*100);c=[bool]($b.BatteryChargeStatus -band 8);has=([int]$b.BatteryChargeStatus -lt 128)}|ConvertTo-Json -Compress'])
    const {u,d,p,c,has}=JSON.parse(raw.toString()),t=Date.now()
    if(network){
      const rate=n=>Math.max(0,Math.round(n*1000/(t-network.t)))
      net={up:rate(u-network.u),down:rate(d-network.d)}
    }
    network={u,d,t}
    if(has&&p<=100)battery={percent:p,charging:c}
  }catch{}
  return {ok:true,...cpu(),mem:{used:os.totalmem()-os.freemem(),total:os.totalmem()},disks,net,uptime:os.uptime(),battery,host:os.hostname()}
}
