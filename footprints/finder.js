// Match within one city. A name or an address is never itself a coordinate.
const Finder=(()=>{
 const key=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9一-鿿]/g,'')
 const cityKey=value=>value.trim().replace(/市$/,'')
 const plain=value=>key(value).replace(/电影院|电影城|影院|影城|影剧院|电影|激光|巨幕|cinity|imax|杜比|4dx|led|店/g,'')
 const branded=/^(万达|金逸|飞扬|百丽宫|横店|cgv|中影|华夏|上影|博纳|星汇|大地|保利|幸福蓝海|嘉禾|卢米埃)(国际)?$/
 const files=new Map()
 const assets=new URL('.',document.currentScript.src)
 function json(path){
  if(!files.has(path)){
   const p=fetch(new URL(path,assets),{credentials:'omit',signal:AbortSignal.timeout?.(10000)}).then(r=>{
    if(!r.ok)throw Error('影院目录加载失败')
    return r.json()
   }).catch(err=>{files.delete(path);throw err})
   files.set(path,p)
  }
  return files.get(path)
 }
 async function library(city,saved){
  const rows=await json(['广州','上海'].includes(city)?'cinemas.json?v=5':'more-cinemas.json?v=5')
  return combine(city,rows,saved)
 }
 function combine(city,rows,saved){
  const sites=new Map()
  for(const r of [...rows,...saved]){
   if(cityKey(r.city)!==city)continue
   const uid=r.code||'manual-'+r.id
   sites.set(uid,{...sites.get(uid),...r})
  }
  return [...sites.values()]
 }
 function covers(q,list){
  // Accept a reversed order of two meaningful parts, like 正佳 + 飞扬.
  if(q.length<4)return false
  for(let i=2;i<=q.length-2;i++){
   if(list.some(v=>v.includes(q.slice(0,i)))&&list.some(v=>v.includes(q.slice(i))))return true
  }
  return false
 }
 function search(rows,raw,city){
  const q=key(raw),local=q.startsWith(city)&&q.length>city.length?q.slice(city.length).replace(/^市/,''):q
  if(!q)return {rows:rows.filter(v=>v.id)}
  if(!local)return {rows:[]}
  const stripped=plain(local)||local
  const results=[]
  for(const r of rows){
   const name=key(r.name),aliases=(r.alias||[]).map(key)
   const addr=key((r.area||'')+(r.address||''))
   const parts=[plain(name),...aliases.map(plain),plain(addr)]
   const py=(r.py||'').split(/\s+/).map(key)
   let score=0
   if(q===name||local===name)score=100
   else if(aliases.includes(local))score=96
   else if(stripped.length>=3&&parts[0]===stripped)score=90
   else if(py.includes(local))score=88
   else if(name.includes(local)||aliases.some(a=>a.includes(local)))score=82
   else if(stripped.length>=2&&parts[0].includes(stripped))score=75
   else if(addr.includes(local))score=72
   else if(covers(stripped,parts))score=65
   else if(/^[a-z]{2,}$/.test(local)&&py.some(v=>v.includes(local)))score=55
   if(score)results.push({r,score})
  }
  results.sort((a,b)=>b.score-a.score||Number(!!b.r.id)-Number(!!a.r.id)||Number(!!b.r.at)-Number(!!a.r.at))
  const [first,second]=results
  // Never infer a branch from brand alone, even if the local index contains just one.
  const distinct=first&&(!second||first.score>second.score&&second.score<88)
  const exact=distinct&&first.score>=88&&(stripped.length>=2||first.score===100&&q.length>=3)&&!branded.test(stripped)&&!(first.score===88&&branded.test(plain(first.r.name)))
  return {rows:results.map(t=>t.r),match:exact?first.r:null}
 }
 function getCoordinates(raw,kind){
  let text=raw.trim().normalize('NFKC').replace(/，/g,',')
  // Read only explicit marker coordinates. A map centre or a short link
  // does not identify a venue, and we never follow a pasted URL.
  if(/^https?:\/\//i.test(text)){
   let url
   try{url=new URL(text)}catch{return null}
   const path=(url.hostname+url.pathname).replace(/\/$/,'')
   const params=url.searchParams
   if(path==='uri.amap.com/marker'){
    text=params.get('position')
    kind=params.get('coordinate')==='wgs84'?'gps':'gcj'
   }else if(path==='apis.map.qq.com/uri/v1/marker'){
    text=params.get('marker')?.match(/(?:^|;)coord:([^;|]+)/)?.[1]
    kind='gcj'
   }else if(path==='api.map.baidu.com/marker'){
    text=params.get('location')
    kind=({wgs84ll:'gps',gcj02ll:'gcj',bd09ll:'baidu'})[params.get('coord_type')||'bd09ll']
    if(!kind)return null
   }else return null
   if(!text)return null
  }
  const hit=text.match(/^(-?\d{1,3}\.\d{4,})\s*[,\s]\s*(-?\d{1,3}\.\d{4,})$/)
  if(!hit)return null
  let x=+hit[1],y=+hit[2]
  if(Math.abs(x)<Math.abs(y))[x,y]=[y,x]
  if(x<72||x>137||y<15||y>55)return null
  if(kind==='baidu')[x,y]=coordtransform.bd09togcj02(x,y)
  if(kind!=='gps')[x,y]=coordtransform.gcj02towgs84(x,y)
  return [y,x]
 }
 return {key,cityKey,library,combine,search,getCoordinates,centers:()=>json('centers.json')}
})()
