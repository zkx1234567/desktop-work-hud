import {config,iso} from './common.mjs'
export default async function weather(){
  const w=config.weather,latitude=w.latitude??w.lat,longitude=w.longitude??w.lon
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude))return {ok:true,configured:false}
  const q=new URLSearchParams({latitude,longitude,timezone:'auto',timeformat:'unixtime',forecast_days:2,
    current:'temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m',
    daily:'temperature_2m_max,temperature_2m_min',hourly:'temperature_2m,weather_code,precipitation_probability'})
  const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error()
  const {current:c,daily:d,hourly:h}=await res.json()
  return {ok:true,configured:true,city:w.city??'',temp:c.temperature_2m,code:c.weather_code,wind:c.wind_speed_10m,
    humidity:c.relative_humidity_2m,high:d.temperature_2m_max[0],low:d.temperature_2m_min[0],
    hourly:h.time.map((t,i)=>({t:iso(t*1000),temp:h.temperature_2m[i],code:h.weather_code[i],
      pop:h.precipitation_probability[i]})).filter(x=>Date.parse(x.t)>Date.now()).slice(0,12)}
}
