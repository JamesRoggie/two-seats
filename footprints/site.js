// The movie records remain the only persistent store. Grouping on read never
// changes localStorage or starts a write to the shared vault.
const SeatMap=(()=>{
 const supported=()=>typeof Finder!=='undefined'&&typeof VenuePicker!=='undefined'&&
  typeof Atlas!=='undefined'&&typeof L!=='undefined'&&typeof MapTile!=='undefined'&&typeof coordtransform!=='undefined'
 let view,picker,focusId,addAt,toastTimer,generation=0
 const cityOf=m=>Finder.cityKey(String(m.city||''))
 const placeOf=m=>String(m.place||'').trim()
 function coordinate(m){
  // Historical records used "longitude,latitude". Leaflet uses [latitude,longitude].
  const parts=String(m.coords||'').normalize('NFKC').split(',')
  if(parts.length!==2||parts.some(v=>!v.trim()))return null
  const [lng,lat]=parts.map(Number)
  return Math.abs(lng)<=180&&Math.abs(lat)<85&&(lng||lat)?[lat,lng]:null
 }
 const preferredCity=()=>cityOf(data.find(m=>m.date&&cityOf(m))||{})||'广州'
 async function catalog(c){
  if(!c)return []
  try{return await Finder.library(c,[])}catch{return null}
 }
 function group(rows,books){
  const groups=new Map(),matches=new Map()
  for(const m of rows){
   if(!m.date)continue
   const city=cityOf(m),name=placeOf(m),at=coordinate(m)
   if(!name&&!at)continue
   const list=books.get(city)||[],key=JSON.stringify([city,name])
   if(!matches.has(key))matches.set(key,city&&name?Finder.search(list,name,city).match:null)
   const stored=m.venue,ref=stored?.code?list.find(r=>r.code===stored.code):matches.get(key)
   // Keep old user-entered pins independent from catalogue guesses.
   const code=m.unmapped?null:stored?.code||(at?'pin-'+at.join(','):ref?.code)
   const id=JSON.stringify([city,code||'unresolved-'+m.id])
   if(!groups.has(id))groups.set(id,{
    ...ref,code,city,id:groups.size+1,name:stored?.name||ref?.name||name||'观影地点',
    address:stored?.address||ref?.address||'',at:null,visits:[],aliases:new Set(),saved:false
   })
   const g=groups.get(id)
   g.visits.push(m)
   if(name&&name!==g.name)g.aliases.add(name)
   if(at&&!g.saved){g.at=at;g.saved=true}
   else if(!g.at&&ref?.at&&!m.unmapped)g.at=ref.at
  }
  return [...groups.values()].map(g=>({...g,alias:[...new Set([...(g.alias||[]),...g.aliases])]}))
 }
 function disposePicker(){picker?.remove();picker=null}
 function reset(){
  generation++
  view?.remove();view=null
  clearTimeout(toastTimer)
  $('#mapToast')?.remove()
  $('#mapActions')?.remove()
  document.body.classList.remove('withMap')
 }
 function fields(optional=true){
  return '<div class="venueFields"><label>城市<input id="town" name="city" autocomplete="off" maxlength="40" placeholder="输入城市"></label>'+VenuePicker.fields(optional)+'</div>'
 }
 function editor(entry,m,venue=null,optional=true){
  const town=entry.querySelector('#town'),name=entry.querySelector('#name')
  const existing=coordinate(m)
  town.value=venue?.city||m.city||preferredCity()
  name.value=venue?.name||placeOf(m)||(existing?'观影地点':'')
  let groups=[]
  const lookup=async c=>{
   const library=await catalog(c)
   const local=data.filter(m=>m.date&&cityOf(m)===c)
   const here=group(local,new Map([[c,library]]))
   if(Finder.cityKey(town.value)===c)groups=here
   const saved=here.filter(g=>g.at).map(({visits,aliases,...g})=>g)
   if(!library&&!saved.length)throw Error('没有可用的影院目录')
   return Finder.combine(c,library||[],saved)
  }
  const initial=venue||(existing?{
   id:m.id,code:m.venue?.code||'pin-'+existing.join(','),city:town.value,
   name:m.venue?.name||name.value||'观影地点',address:m.venue?.address,at:existing
  }:null)
  const control=picker=VenuePicker.mount(entry,d,esc,lookup,initial)
  if(m.unmapped&&optional&&!initial){
   const skip=entry.querySelector('#skipMap')
   skip.checked=true;skip.onchange()
  }
  function read(){
   const result=control.read(optional)
   if(!result)return null
   const {c,label,pin,point}=result
   if(!pin)return {fields:{city:c,place:label,coords:'',venue:null,unmapped:!!label},others:[]}
   const same=point?.code&&(groups.find(g=>g.code===point.code&&g.city===c)||point)
   const code=point?.code||'user-'+crypto.randomUUID()
   const loc={coords:pin[1]+','+pin[0],venue:{code,name:point?.name||label,address:point?.address||''},unmapped:false}
   // An explicit position confirmation also resolves legacy visits to the
   // same identified branch. Ambiguous names have no shared branch code.
   const others=(same?.visits||[]).filter(v=>v.id!==m.id&&v.coords!==loc.coords).map(v=>v.id)
   return {fields:{city:c,place:label,...loc},others,loc}
  }
  return {read,resize:control.resize}
 }
 function patch(rows,selection){
  if(!selection?.others.length)return rows
  const ids=new Set(selection.others)
  return rows.map(m=>ids.has(m.id)?{...m,...selection.loc}:m)
 }
 function open(id){
  focusId=id
  if(d.open)d.close()
  tab=2;grid=false;pos=0;render()
 }
 function feedback(id,located){
  focusId=located?id:null
  const button=document.createElement('button')
  button.id='mapToast'
  button.textContent=located?'足迹已更新　查看地图 ›':'已保存　补标位置 ›'
  button.onclick=()=>open(id)
  document.body.append(button)
  toastTimer=setTimeout(()=>button.remove(),4400)
 }
 function options(){
  show('<h2>足迹</h2><p class="mapInfo">每颗光点代表一场电影。轻点光点回看那天的电影，双指可以缩放地图。</p><div id="tools"><button class="row" id="pair" onclick="pair()">'+esc(notice||(vault?'双人同步 · 检查中':'双人同步 · 点击连接'))+'</button><button class="row" onclick="backup()">保存网页副本</button>'+(records.some(v=>v.id.startsWith('demo'))?'<button class="row" onclick="clean();d.close()">清除示例</button>':'')+'</div>')
 }
 function credits(){
  show('<h2>地图来源</h2><p class="mapInfo">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · OpenFreeMap · OpenMapTiles<br>影院信息参考猫眼及 OpenStreetMap，门店可能更名或迁址。</p><a class="mapLink" href="footprints/credits.html?v=6" target="_blank" rel="noreferrer">查看来源与许可 ↗</a>')
 }
 function choose(list){
  if(list.length===1)return venue(list[0])
  show('<h2>选择影院</h2>'+list.map(g=>'<button class="row venueChoice">'+esc(g.name)+'<span>'+g.visits.length+' 场　›</span></button>').join(''))
  d.querySelectorAll('.venueChoice').forEach((b,i)=>b.onclick=()=>venue(list[i]))
 }
 function venue(g){
  show('<h2>'+esc(g.name)+'</h2><p class="mapInfo">'+esc([g.city,g.address,g.visits.length+' 场'].filter(Boolean).join(' · '))+'</p><button class="btn primary" id="watchHere">在这里再看一场</button>'+gallery(g.visits)+'<button class="btn" id="adjustVenue">校准影院位置</button>')
  $('#adjustVenue').onclick=()=>mark(g)
  $('#watchHere').onclick=()=>{addAt=g;$('#add').click()}
 }
 function pending(list){
  if(list.length===1)return mark(list[0])
  show('<h2>待定位</h2>'+list.map(g=>'<button class="row venueChoice"><span>›</span>'+esc([g.city,g.name].filter(Boolean).join(' · '))+'<small>'+esc(g.visits[0].name)+(g.visits.length>1?' 等 '+g.visits.length+' 场':' · '+esc(g.visits[0].date))+'</small></button>').join(''))
  d.querySelectorAll('.venueChoice').forEach((b,i)=>b.onclick=()=>mark(list[i]))
 }
 function mark(g){
  const m=g.visits[0]
  show('<h2>'+(g.at?'校准影院位置':'补标位置')+'</h2><form id="positionOnly"><p class="mapInfo">'+esc(m.place||g.name)+' · '+g.visits.length+' 场</p>'+fields(false)+'<button class="btn primary" id="applyPlace">确认位置</button></form>')
  const form=$('#positionOnly')
  const input=editor(form,m,g.at||g.near&&g.code?g:null,false)
  form.onsubmit=e=>{
   e.preventDefault()
   const picked=input.read()
   if(!picked)return
   const {fields:change}=picked
   const groupIds=new Set(g.visits.map(v=>v.id))
   const same=change.venue.code===g.code&&change.city===g.city
   if(!same&&groupIds.size>1&&!confirm('将这 '+groupIds.size+' 场观影一起改为「'+change.place+'」？'))return
   const next=records.map(v=>groupIds.has(v.id)?{...v,...change,place:same&&v.place?v.place:change.place}:v)
   try{
    const rows=patch(next,picked)
    persist(rows);records=rows
   }catch(err){alert('位置未保存，原记录已保留。'+err.message);return}
   d.close();focusId=m.id;snapshot='';sync()
  }
 }
 function takeVenue(){const g=addAt;addAt=null;return g}
 async function draw(){
  const current=++generation,selected=focusId
  focusId=null
  const watched=items
  const total=watched.reduce((n,m)=>n+(Number(m.minutes)||0),0)
  main.innerHTML='<div id="stats"><div><b>'+watched.length+'</b><small>观影场次</small></div><div><b>'+Number((total/60).toFixed(1))+'</b><small>观影小时</small></div></div>'+
   '<div class="mapFrame"><div id="map" role="region" aria-label="观影足迹地图，可拖动和缩放"></div><div class="shade"></div>'+
   '<div class="zoom" role="group" aria-label="地图缩放"><button type="button" data-zoom="in" aria-label="放大地图"></button><button type="button" data-zoom="out" aria-label="缩小地图"></button></div>'+
   '<button class="credits" aria-label="地图来源与版权"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="10" cy="10" r="8.2"/><path d="M10 8.5v6"/><circle cx="10" cy="5.8" r=".95" fill="currentColor" stroke="none"/></svg></button></div>'
  document.body.classList.add('withMap')
  $('body>header').insertAdjacentHTML('beforeend','<div id="mapActions"><button id="pending" hidden></button><button id="mapOptions" aria-label="足迹设置与双人同步"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button></div>')
  $('#mapOptions').onclick=options
  $('.credits').onclick=credits
  const cities=new Set(watched.filter(m=>placeOf(m)||m.coords).map(cityOf))
  const books=new Map(await Promise.all([...cities].map(async c=>[c,await catalog(c)])))
  if(current!==generation||tab!==2)return
  const places=group(watched,books)
  const missing=places.filter(g=>!g.at)
  if(missing.length){
   const button=$('#pending')
   button.hidden=false
   button.textContent=missing.length+' 处待定位'
   button.onclick=()=>pending(missing)
  }
  const target=selected&&places.find(g=>g.visits.some(m=>m.id===selected))
  view=Atlas.footprints($('#map'),places.filter(g=>g.at),choose,target?.id,true)
  if(target&&!target.at&&!d.open)mark(target)
 }
 return {supported,reset,draw,fields,editor,patch,disposePicker,feedback,open,takeVenue}
})()
