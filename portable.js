// Portable snapshots have no access to the sync transport. Only the host can
// commit a merge. Keep this factory self-contained for downloaded HTML readers.
const Portable=(function makePortable(){
 'use strict'
 const MiB=1024*1024, limit=16*MiB, maxRows=10000
 const fields={
  id:'观影记录 ID。同一电影可有多次记录。',name:'中文片名或主标题',en:'英文名',
  year:'上映年份',date:'本地观影日期 YYYY-MM-DD，空为想看',time:'观影时间，不含时区',
  city:'城市',place:'影院或场所',coords:'经度,纬度。新地图使用 WGS84，旧手填坐标系未标注。',
  venue:'门店 code、名称 name、地址 address',unmapped:'暂不标记',note:'观影回忆',
  poster:'当前海报，内嵌图或公开引用',originalPoster:'可还原的海报，内嵌图或公开引用',
  photos:'票根与回忆照片按原顺序混存，包含保存时的图像字节',minutes:'片长（分钟）',
  created:'创建时间戳（毫秒）',_v:'源记录版本。导入配对库时生成新的本地版本。',
  cast:'主演',director:'导演',douban:'豆瓣编号',imdb:'IMDb 编号',maoyan:'猫眼编号',
  catalogKey:'片库键',pic:'豆瓣图片索引',preview:'候选海报信息',listing:'海报预览地址',
  releaseDate:'发行日期',sync:'仅在导出时记录来源、最近所见版本、待上传及待删除 ID，不会执行删除。'
 }
 const has=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k)
 const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
 const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_:-]{1,128}$/.test(s)&&!(s in Object.prototype)
 function check(ok,msg){if(!ok)throw Error(msg)}
 function shape(o,keys,msg){
  check(object(o)&&Object.keys(o).every(k=>keys.includes(k)),msg+'包含无法安全处理的字段')
 }
 function noSecrets(s,secret,title=false){
  // In a film title 密码 can end a compound noun before a Chinese subtitle.
  // Elsewhere even a password label embedded in a sentence stays blocked.
  const subtitle=title&&/^[\p{Script=Han}]{2,}密码[：:]\p{Script=Han}{2,}$/u.test(s)
  const password=!subtitle&&/密码\s*[:：=]\s*\S+/.test(s)
  check(!(secret&&s.toLowerCase().includes(secret.toLowerCase()))&&
   !password&&!/(?:sb_(?:publishable|secret)_|-----BEGIN [^\n]*PRIVATE KEY|\bBearer\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|(?:api[_-]?key|access[_-]?token|authorization|password|配对码)\s*[:：=]\s*\S+)/i.test(s),
   '发现疑似凭据，已停止处理。请检查文字或海报地址。')
 }
 function reference(value,at){
  if(!value||/^posters\/[\w.-]+\.(jpg|png|webp|jpeg)$/i.test(value))return
  let u
  try{u=new URL(value)}catch{}
  check(u&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&value.length<=4096&&
    /^(?:[a-z0-9-]+\.)*(?:impawards\.com|doubanio\.com|douban\.com|pipi\.cn|meituan\.net|metahub\.space|weserv\.nl|jamesroggie\.github\.io|gkids\.com|contentstack\.io|dx35vtwkllhj9\.cloudfront\.net|api-asset-production\.s3\.amazonaws\.com|warnerbros\.co\.uk|sonypictures\.com|wellgousa\.com|images\.squarespace-cdn\.com|image\.tmdb\.org|media-amazon\.com)$/.test(u.hostname),
    at+'的海报来源不受支持，请换用本机图片')
  for(const [k,v] of u.searchParams){
   check((/^(?:q|width|height|w|h|quality|itok|format|fit|auto|fm|ver|v|size|crop|dpr|resize|f|c|s)$/.test(k)&&/^[\w.,-]{1,40}$/.test(v))||
    (k==='url'&&/^www\.impawards\.com\/[\w%+&./-]+\.jpg$/i.test(v))||
    (k.startsWith('imageMogr2/')&&/^[\w/!>.<-]+$/.test(k)&&!v),at+'含无法确认安全的海报参数')
  }
 }
 // Called before using either browser cache or a remote snapshot. Reading
 // existing data must never rewrite it or infer a migration.
 function rowsOK(rows){
  check(Array.isArray(rows)&&rows.length<=maxRows,'片单格式或数量异常')
  const used=new Set()
  for(const [i,r] of rows.entries()){
   const label='第 '+(i+1)+' 条'
   check(object(r)&&id(r.id)&&!used.has(r.id),label+'的 ID 缺失、无效或重复')
   used.add(r.id)
   check(typeof r.name==='string'&&r.name.trim()&&
    ['date','time','place','city','coords','poster','originalPoster','note','en','_v'].every(k=>r[k]==null||typeof r[k]==='string')&&
    (r.photos==null||Array.isArray(r.photos)&&r.photos.every(v=>typeof v==='string')),label+'字段损坏')
  }
  return rows
 }
 function vaultOK(v){
  check(object(v)&&typeof v.pin==='string'&&!!v.pin&&Number.isSafeInteger(v.rev)&&v.rev>=0&&object(v.dirty)&&
    Object.entries(v.dirty).every(([k,s])=>id(k)&&typeof s==='string'),'配对缓存格式异常')
  rowsOK(v.rows)
  if(v.flight!==undefined)check(object(v.flight)&&Object.keys(v.flight).length>0&&
    Object.entries(v.flight).every(([k,s])=>has(v.dirty,k)&&(s===null||typeof s==='string'&&s.length>0)),'待确认提交异常')
  if(v.conflicts!==undefined)check(Array.isArray(v.conflicts)&&v.conflicts.every(c=>object(c)&&id(c.id)&&
    (c.copy===''||id(c.copy))&&typeof c.name==='string'&&typeof c.message==='string'),'冲突提示异常')
  return v
 }
 function checkRow(r,i,secret){
  const at='第 '+(i+1)+' 条'
  shape(r,Object.keys(fields).filter(k=>k!=='sync'),at)
  for(const [k,v] of Object.entries(r)){
   if(v==null||['photos','venue','preview','poster','originalPoster'].includes(k))continue
   if(k==='unmapped')check(typeof v==='boolean',at+'的定位标志无效')
   else if(k==='created')check(Number.isSafeInteger(v)&&v>=0,at+'的创建时间无效')
   else check(typeof v==='string'&&v.length<=(k==='note'?200000:4096)||
    ['year','minutes','douban','maoyan'].includes(k)&&Number.isFinite(v),at+'的 '+k+' 格式无效')
  }
  if(r.venue!=null){
   shape(r.venue,['code','name','address'],at+'场所')
   check(Object.values(r.venue).every(v=>typeof v==='string'&&v.length<2048),at+'场所格式无效')
  }
  if(r.preview!=null){
   shape(r.preview,['url','width','height'],at+'预览')
   check(typeof r.preview.url==='string'&&['width','height'].every(k=>Number.isSafeInteger(r.preview[k])&&r.preview[k]>0),at+'预览无效')
   reference(r.preview.url,at)
  }
  if(r.listing)reference(r.listing,at)
  if(r.date)check(/^\d{4}-\d\d-\d\d$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().startsWith(r.date),at+'日期无效')
  if(r.time)check(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(r.time),at+'时间无效')
  if(r.coords){
   const parts=r.coords.normalize('NFKC').split(',')
   check(parts.length===2&&parts.every(p=>p.trim()&&Number.isFinite(+p))&&Math.abs(parts[0])<=180&&Math.abs(parts[1])<=90,at+'经纬度无效')
  }
  if(r.minutes!==undefined&&r.minutes!==null)check(Number.isFinite(+r.minutes)&&+r.minutes>=0,at+'片长无效')
  for(const k of ['douban','maoyan'])if(r[k])check(/^\d+$/.test(r[k]),at+'的影片编号异常')
  if(r.imdb)check(/^tt\d+$/.test(r.imdb),at+'的 IMDb 编号异常')
  // Do not scan compressed binary as prose. Every omitted field is decoded below.
  const meta={...r}
  noSecrets(meta.name,secret,true)
  delete meta.name
  delete meta.photos
  for(const k of ['poster','originalPoster'])if(meta[k]?.startsWith('data:'))delete meta[k]
  noSecrets(JSON.stringify(meta),secret)
  for(const k of ['name','en','note','city','place','director','cast']){
   check(!/\b[0-9a-f]{32}\b/i.test(r[k]||''),'文字中可能有配对码，已停止处理')
  }
 }
 function dimensions(s,type){
  const byte=i=>s.charCodeAt(i),be=i=>byte(i)*256+byte(i+1)
  const le=i=>byte(i)+256*byte(i+1)+65536*byte(i+2)
  if(type==='jpeg'&&be(0)===65496&&be(s.length-2)===65497){
   for(let i=2;i<s.length-8&&byte(i)===255;){
    if(byte(i+1)===255){i++;continue}
    if([192,193,194].includes(byte(i+1)))return [be(i+7),be(i+5)]
    if(byte(i+1)===218||be(i+2)<2)break
    i+=be(i+2)+2
   }
  }
  if(type==='png'&&s.startsWith('\x89PNG\r\n\x1a\n')&&s.slice(12,16)==='IHDR'&&s.slice(-8,-4)==='IEND'&&!s.includes('acTL'))
   return [be(16)*65536+be(18),be(20)*65536+be(22)]
  if(type==='webp'&&s.startsWith('RIFF')&&s.slice(8,12)==='WEBP'&&le(4)+8===s.length){
   if(s.slice(12,16)==='VP8X'&&!(byte(20)&2))return [le(24)+1,le(27)+1]
   if(s.slice(12,16)==='VP8 ')return [le(26)&16383,le(28)&16383]
   if(s.slice(12,16)==='VP8L')return [(le(21)&16383)+1,((le(22)>>6)&16383)+1]
  }
  return [0,0]
 }
 async function imageOK(value,at){
  const type=/^data:image\/(jpeg|png|webp);base64,/.exec(value)?.[1]
  check(type,at+'必须是内嵌的 JPEG、PNG 或 WebP 静态图片，不能只有链接')
  try{
   const base=value.slice(value.indexOf(',')+1)
   const s=atob(base)
   check(s.length<=4*MiB&&btoa(s)===base,'size')
   const [w,h]=dimensions(s,type)
   check(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=16000000,'dimensions')
   const img=new Image()
   img.src=value
   await img.decode()
   check(img.naturalWidth*img.naturalHeight===w*h,'decode')
  }catch{throw Error(at+'损坏、格式不符或超过 4 MiB / 1600 万像素')}
 }
 async function inspect(rows,secret){
  rowsOK(rows)
  let photos=0,linked=0,watched=0,images=0
  const tested=new Set()
  async function test(s,at){
   check(++images<=2000,'图片超过 2000 张，已停止')
   if(!tested.has(s)){await imageOK(s,at);tested.add(s)}
  }
  for(const [i,r] of rows.entries()){
   checkRow(r,i,secret)
   const at='第 '+(i+1)+' 条'
   if(r.date)watched++
   for(const x of r.photos||[]){photos++;await test(x,at+'的票根或照片')}
   for(const k of ['poster','originalPoster']){
    const x=r[k]
    if(!x)continue
    if(x.startsWith('data:'))await test(x,at+'的海报')
    else{reference(x,at);linked++}
   }
  }
  return {total:rows.length,watched,wanted:rows.length-watched,photos,linked}
 }
 const bytes=s=>new TextEncoder().encode(s)
 async function hash(s){
  check(globalThis.crypto?.subtle,'当前环境不支持完整性校验，请使用 Safari 的正式 HTTPS 网页')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(s))),n=>n.toString(16).padStart(2,'0')).join('')
 }
 function validateSync(s,rows){
  shape(s,['state','rev','pendingIds','pendingDeletes'],'同步摘要')
  const paired=['pending','cached'].includes(s.state)
  check((paired?Number.isSafeInteger(s.rev)&&s.rev>=0:['local','snapshot'].includes(s.state)&&s.rev===null)
   &&Array.isArray(s.pendingIds)&&Array.isArray(s.pendingDeletes),'同步摘要无效')
  const all=s.pendingIds.concat(s.pendingDeletes),ids=new Set(rows.map(r=>r.id))
  check(all.every(id)&&all.length===new Set(all).size&&s.pendingIds.every(k=>ids.has(k))&&
    s.pendingDeletes.every(k=>!ids.has(k))&&!!all.length===(s.state==='pending'),'待同步清单与记录不一致')
 }
 function state(rows,v,copy=false){
  const ids=new Set(rows.map(r=>r.id)),dirty=Object.keys(v?.dirty||{})
  return {state:v?dirty.length?'pending':'cached':copy?'snapshot':'local',rev:v?.rev??null,
   pendingIds:dirty.filter(k=>ids.has(k)),pendingDeletes:dirty.filter(k=>!ids.has(k))}
 }
 async function pack(records,sync,secret){
  const counts=await inspect(records,secret)
  validateSync(sync,records)
  noSecrets(JSON.stringify(sync),secret)
  const doc={format:'TWO SEATS',formatVersion:1,exportedAt:new Date().toISOString(),fields,sync,counts,records}
  const sha256=await hash(JSON.stringify(doc))
  const raw=JSON.stringify({...doc,sha256})
  check(bytes(raw).length<=limit,'文件超过 16 MiB，未生成不完整备份')
  return {raw,counts}
 }
 function json(s){
  try{return JSON.parse(s)}catch{throw Error('JSON 损坏或文件不完整，请换一份副本')}
 }
 function legacyHTML(text){
  // Treat HTML as untrusted text. No DOM parser, iframe, scripts or URL loads.
  const tags=[...text.matchAll(/(?:^|>|\n)\s*<script\b([^>]{1,500})>/gi)]
   .filter(m=>/\bid\s*=\s*["']archive["']/i.test(m[1])&&/\btype\s*=\s*["']application\/json["']/i.test(m[1]))
  check(tags.length===1,'不能唯一识别网页中的片单，未执行网页')
  const start=tags[0].index+tags[0][0].length,end=text.indexOf('<\/script>',start)
  check(end>start,'网页副本缺少完整片单')
  return json(text.slice(start,end))
 }
 async function readFile(file,secret){
  check(file&&file.size>0&&file.size<=limit,'文件为空或大于 16 MiB')
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).trim()}catch{throw Error('文件读取失败或不是 UTF-8 编码')}
  const html=text.startsWith('<')
  const doc=html?legacyHTML(text):json(text)
  if(Array.isArray(doc)){
   const counts=await inspect(doc,secret)
   return {records:doc,counts,legacy:true}
  }
  check(!html&&object(doc)&&doc.format==='TWO SEATS','无法识别此备份')
  check(doc.formatVersion===1,'不支持这个备份版本，请保留原件')
  shape(doc,['format','formatVersion','exportedAt','fields','sync','counts','records','sha256'],'备份')
  check(typeof doc.exportedAt==='string'&&Number.isFinite(Date.parse(doc.exportedAt))&&object(doc.fields)&&
   Object.keys(fields).every(k=>typeof doc.fields[k]==='string'),'备份信息不完整')
  const {sha256,...payload}=doc
  check(await hash(JSON.stringify(payload))===sha256,'文件完整性校验失败，内容已变化或部分损坏')
  const counts=await inspect(doc.records,secret)
  check(object(doc.counts)&&Object.keys(counts).every(k=>counts[k]===doc.counts[k]),'记录数量或图片统计不一致')
  validateSync(doc.sync,doc.records)
  return doc
 }
 function canonical(v){
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
  if(object(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'
  return JSON.stringify(v)
 }
 function content({id,_v,...r}){return canonical(r)}
 async function plan(current,doc){
  const local=new Map(rowsOK(current).map(r=>[r.id,r]))
  const used=new Set([...local.keys(),...doc.records.map(r=>r.id)])
  const added=[],conflicts=[]
  for(const r of doc.records){
   const old=local.get(r.id)
   if(!old){added.push(r);continue}
   const payload=content(r)
   if(content(old)===payload)continue
   const copyId='copy-'+await hash(r.id+'\n'+payload)
   if(local.has(copyId)&&content(local.get(copyId))===payload)continue
   check(!used.has(copyId),'检测到重复的冲突副本编号，请核对数据')
   used.add(copyId)
   conflicts.push({old,row:{...r,id:copyId}})
  }
  return {added,conflicts}
 }
 function differences(a,b){
  return [...new Set([...Object.keys(a),...Object.keys(b)])]
   .filter(k=>k!=='_v'&&k!=='id'&&canonical(a[k])!==canonical(b[k]))
   .map(k=>fields[k].split(/[，。]/)[0]).join('、')
 }
 function describe(s){
  if(!s)return '旧版文件没有同步摘要，无法核实来源。'
  if(s.state==='local')return '仅本机片单，未核对云端。'
  if(s.state==='snapshot')return '网页快照，无法核实云端状态。'
  const info='配对缓存 · 最近所见版本 '+s.rev+'。'
  return info+(s.state==='pending'?'待上传 '+s.pendingIds.length+' 条，待删除 '+s.pendingDeletes.length+' 条。含未同步修改，不含已删除内容。':'本机没有待上传项，未重新核对云端。')
 }
 function summary(n){
  return n.total+' 条记录，已看 '+n.watched+' 场，想看 '+n.wanted+' 部，票根和照片共 '+n.photos+' 张。'+
    (n.linked?'有 '+n.linked+' 个海报字段只保存引用，离线或链接失效时可能无法显示。':'')
 }
 function download(content,name,type){
  const url=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download=name;document.body.append(a)
  try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 function homepage(){
  // Only the current trusted app template goes through the HTML serializer.
  // Nothing from an import is ever parsed as a web page.
  const doc=document.implementation.createHTMLDocument('')
  doc.documentElement.innerHTML=source
  doc.documentElement.lang='zh-CN'
  doc.querySelectorAll('script[src],link[rel=stylesheet],#sync-config').forEach(x=>x.remove())
  const slot=doc.querySelector('script#archive[type="application/json"]')
  check(slot&&doc.querySelectorAll('#archive').length===1,'无法定位网页中的片单，已停止下载')
  const code=doc.createElement('script')
  code.textContent='const Portable=('+makePortable.toString()+')()'
  slot.before(code)
  return {doc,slot}
 }
 async function webpage(){
  const rows=JSON.parse(JSON.stringify(records))
  await inspect(rows,vault?.pin)
  const {doc,slot}=homepage()
  const title='双人座-'+Date.now()
  doc.title=title
  slot.setAttribute('data-snapshot','1')
  slot.textContent=JSON.stringify(rows).replaceAll('<','\\u003c')
  const raw='<!doctype html>'+doc.documentElement.outerHTML
  check(!raw.includes('sb_'+'publishable_')&&(!vault?.pin||!raw.includes(vault.pin))&&
   JSON.stringify(legacyHTML(raw))===JSON.stringify(rows),'网页副本自检失败，未下载')
  check(bytes(raw).length<=limit,'网页副本超过 16 MiB，请使用数据备份')
  return {raw,title}
 }
 function button(label,id){return '<button class="btn" id="'+id+'">'+label+'</button>'}
 function explain(err){return err?.name==='QuotaExceededError'?'本机可用空间不足':err?.message||'文件处理失败'}
 function controls(){
  return '<button class="row" id="dataBackup" onclick="Portable.open()">数据备份'+(isCopy?'':'与恢复')+'</button>'
 }
 function open(){
  const sync=state(records,vault,isCopy)
  show('<h2>数据备份'+(isCopy?'':'与恢复')+'</h2><div id="port"><p>'+esc(describe(sync))+'</p>'+
   '<p>当前片单 '+records.length+' 条。文件含私人照片、票根和地点，请存入自己的「文件」，不要公开分享。</p>'+
   button('导出当前片单 · JSON','exportData')+
   (vault&&localRaw!==null?button('单独导出配对前片单','exportLocal'):'')+
   (isCopy?'':'<hr><label>导入备份或旧版网页副本<input id="inFile" type="file" accept=".json,.html,.htm,application/json,text/html"></label><small>最多 16 MiB。先预览，确认前不写入。</small>')+
   '<p role="status" id="portMsg"></p><div id="portResult"></div></div>')
  const msg=$('#portMsg'),result=$('#portResult')
  let seq=0
  function active(n){return seq===n&&d.open&&msg.isConnected}
  function begin(s){result.replaceChildren();msg.textContent=s;return ++seq}
  function ready(file,n){
   msg.textContent=summary(file.counts)+'\n'+describe(file.sync)
   result.innerHTML=button('下载数据备份','savePortable')
   $('#savePortable').onclick=()=>{
    if(!active(n))return
    download(file.raw,'双人座-'+Date.now()+'.json','application/json')
    msg.textContent+='\n已请求下载，请在「文件」中确认保存成功。'
   }
   result.scrollIntoView({block:'nearest'})
  }
  async function output(local){
   const n=begin('正在核对记录与图片…')
   try{
    verifyCurrent()
    const rows=json(local?localRaw:JSON.stringify(records))
    const sync=state(rows,local?null:vault,isCopy)
    const file=await pack(rows,sync,vault?.pin)
    if(active(n))ready({...file,sync},n)
   }catch(e){if(active(n))msg.textContent='未导出。'+explain(e)}
  }
  $('#exportData').onclick=()=>output(false)
  if($('#exportLocal'))$('#exportLocal').onclick=()=>output(true)
  if(!$('#inFile'))return
  $('#inFile').onchange=async function(){
   const file=this.files[0]
   this.value=''
   if(!file)return
   const n=begin('正在校验文件、记录和图片…')
   try{
    verifyCurrent()
    const current=records,cache=vault,raw=localRaw
    const target=!cache&&raw===null?[]:current
    const doc=await readFile(file,cache?.pin)
    const {added,conflicts}=await plan(target,doc)
    if(!active(n))return
    msg.textContent=(doc.legacy?'旧版文件没有校验值，请核对数量与来源。':'导出时间 '+new Date(doc.exportedAt).toLocaleString())+'\n'+
     summary(doc.counts)+'\n'+describe(doc.sync)+'\n不会执行备份中的删除或恢复配对关系。'
    const label=r=>esc([r.name,r.date||'想看',r.time,r.city,r.place].filter(Boolean).join(' · '))
    result.innerHTML='<h3>恢复预览</h3><p>目标片单 '+target.length+' 条，新增 '+added.length+' 条，相同 '+(doc.records.length-added.length-conflicts.length)+' 条，冲突 '+conflicts.length+' 条。</p>'+
     (!cache&&raw===null?'<p>本机还没有保存片单，内置示例不计入恢复目标。</p>':'')+
     (conflicts.length?'<details open><summary>同编号，内容不同</summary><div class="conflictRows">'+conflicts.map(({old,row})=>'<p><small>'+esc(old.id)+'</small><br>已有　'+label(old)+'<br>文件　'+label(row)+'<br>差异　'+esc(differences(old,row))+'</p>').join('')+'</div></details>'+
       '<label>冲突处理<select id="policy"><option value="keep">保留已有，跳过冲突</option><option value="copy">保留已有，另存冲突副本</option></select></label>':'')+
     (cache?'<label class="agree"><input type="checkbox" id="shareOK">我确认将新增记录加入双人片单，稍后会同步到另一部手机。</label>':'')+
     button('确认恢复','applyBackup')+button('取消','cancelBackup')+'<p role="status" id="previewError"></p>'
    $('#cancelBackup').onclick=open
    const apply=$('#applyBackup'),error=$('#previewError')
    const blocked=cache&&Object.keys(cache.dirty).length
    if(blocked){apply.disabled=true;error.textContent='本机仍有待同步修改，请同步成功后重新选择文件。'}
    apply.onclick=async()=>{
     if(!active(n)||apply.disabled)return
     if(cache&&!$('#shareOK').checked){error.textContent='请先确认要加入双人片单。';return}
     const extra=added.concat($('#policy')?.value==='copy'?conflicts.map(c=>c.row):[])
     const skipped=doc.records.length-extra.length
     const images=extra.reduce((sum,r)=>sum+(r.photos?.length||0),0)
     try{
      check(records===current&&vault===cache&&localRaw===raw,'片单已变化，请重新预览')
      verifyCurrent()
      if(extra.length){
       const next=target.concat(extra)
       rowsOK(next)
       // No await between last comparison and one write. Only new rows
       // acquire a new shared version, via the existing outbox.
       apply.disabled=true
       await persist(next,true)
      }
     }catch(e){
      apply.disabled=true
      error.textContent='未写入，原数据保留。新增 0，跳过 '+skipped+'，冲突 '+conflicts.length+'，失败 '+extra.length+'，照片 0 张。'+explain(e)
      return
     }
     ++seq
     show('<h2>恢复结果</h2><p id="receipt">新增 '+extra.length+' 条，跳过 '+skipped+' 条，冲突 '+conflicts.length+' 条，失败 0 条。新增票根和照片 '+images+' 张。</p><p>冲突数已包含在新增或跳过中。'+(cache&&extra.length?'新增已保存在本机，关闭窗口后尝试同步，云端尚未确认。':'已有记录未被覆盖。')+'</p>')
    }
    result.scrollIntoView({block:'start'})
   }catch(e){if(active(n))msg.textContent='文件校验失败，整份拒绝，未写入。新增 0，照片 0 张，失败 1 份。'+explain(e)}
  }
 }
 return {hash,content,rowsOK,vaultOK,pack,inspect,state,describe,readFile,plan,open,webpage,controls,download}
})()
