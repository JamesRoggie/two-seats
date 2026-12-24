// All examples live in memory. This page never accesses the main site's storage or sync service.
const $=q=>document.querySelector(q)
const html=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const films=[
 ['爱乐之城','La La Land',128,'3783958'],['她','Her',126,'1798709'],['布达佩斯大饭店','The Grand Budapest Hotel',99,'2278388'],
 ['泰坦尼克号','Titanic',194,'0120338'],['花样年华','In the Mood for Love',98,'0118694'],['楚门的世界','The Truman Show',103,'0120382'],
 ['怦然心动','Flipped',90,'0817177'],['阿凡达','Avatar',162,'0499549'],['疯狂动物城','Zootopia',108,'2948356'],
 ['傲慢与偏见','Pride & Prejudice',129,'0414387'],['肖申克的救赎','The Shawshank Redemption',142,'0111161'],['阿甘正传','Forrest Gump',142,'0109830'],
 ['穿普拉达的女王','The Devil Wears Prada',109,'0458352'],['哈利·波特与魔法石',"Harry Potter and the Sorcerer's Stone",152,'0241527'],
 ['新蝙蝠侠','The Batman',176,'1877830'],['阿凡达：水之道','Avatar: The Way of Water',192,'1630029'],['疯狂动物城2','Zootopia 2',108,'26443597'],
 ['阿凡达：火与烬','Avatar: Fire and Ash',197,'1757678'],['复仇者联盟5','Avengers: Doomsday',151,'21357150'],['穿普拉达的女王2','The Devil Wears Prada 2',119,'33612209']
].map(([name,en,minutes,id])=>({name,en,minutes,small:'covers/tt'+id+'.webp',poster:'../posters/tt'+id+'.jpg'}))
const venues=[
 {id:1,city:'广州',name:'星汇影城',at:[23.1254,113.3167]},
 {id:2,city:'广州',name:'东山电影院',at:[23.1301,113.2945]},
 {id:3,city:'广州',name:'江畔影厅',at:[23.1071,113.306]},
 {id:4,city:'广州',name:'云幕影城',at:[23.1178,113.3266]},
 {id:5,city:'上海',name:'梧桐影城',at:[31.219,121.461]},
 {id:6,city:'上海',name:'外滩电影院',at:[31.232,121.488]}
]
const visits=[1,2,3,1,1,2,4,1,3,1,5,2,6,1,1,5].map((place,i)=>({
 film:films[i],date:['2026-05-20','2026-05-09','2026-04-30','2026-04-25','2026-04-10','2026-03-21','2026-03-14','2026-02-28','2026-02-14','2026-01-17','2025-12-27','2025-12-12','2025-11-20','2025-10-10','2025-10-01','2025-09-25'][i],
 place
}))
let city='广州',atlas,picker,timer,centers,nextPlace,directory
const sheet=$('#sheet'),content=$('#content')
const format=d=>d.replaceAll('-','.')
const ordered=rows=>rows.slice().sort((a,b)=>b.date.localeCompare(a.date))
// Each watched screening links to one venue. The map and history use the same rows.
function activeVenues(c){
 const groups=new Map()
 for(const t of ordered(visits)){
  if(!groups.has(t.place))groups.set(t.place,[])
  groups.get(t.place).push(t)
 }
 return venues.filter(v=>(!c||v.city===c)&&groups.has(v.id))
  .map(v=>({...v,visits:groups.get(v.id)}))
}
const image=(f,cl='')=>f.poster?'<img alt="" class="'+cl+'" src="'+(cl==='detailPoster'?f.poster:f.small)+'">':'<span class="noCover '+cl+'">双人座</span>'
function toast(s,place){
 clearTimeout(timer)
 const action=$('#toast button')
 $('#toast span').textContent=s
 action.hidden=!place
 action.onclick=()=>switchTab(2,place)
 $('#toast').classList.add('on')
 timer=setTimeout(()=>$('#toast').classList.remove('on'),place?4200:2400)
}
function openSheet(title,body){
 $('#toast').classList.remove('on')
 picker?.remove();picker=null
 content.innerHTML='<div class="titleBar"><h2>'+html(title)+'</h2><button aria-label="关闭">×</button></div>'+body
 if(!sheet.open)sheet.showModal()
 $('.titleBar button').onclick=()=>sheet.close()
 sheet.scrollTop=0
}
sheet.onclose=()=>{picker?.remove();picker=null}
sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()}
function shelf(el,rows){
 el.innerHTML='<div class="filmGrid">'+rows.map(({film:f,date})=>'<button>'+image(f)+'<b>'+html(f.name)+'</b><small>'+html(date?format(date):f.en)+'</small></button>').join('')+'</div>'
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>movie(rows[i]))
}
function movie(t){
 const f=t.film,p=venues.find(v=>v.id===t.place)
 openSheet(f.name,image(f,'detailPoster')+'<p class="info">'+html([f.en,f.minutes&&f.minutes+' 分钟'].filter(Boolean).join(' · '))+'</p>'+
 (p?'<p class="info">'+format(t.date)+' · '+html(p.city+' · '+p.name)+'</p>':'')+
 (p?'<button class="block primary" id="filmMap">在足迹中查看</button>':'')+
 '<button class="block '+(p?'':'primary')+'" id="fromMovie">'+(p?'这家影院看过的电影':'记录观影')+'</button>')
 if(p)$('#filmMap').onclick=()=>{sheet.close();switchTab(2,p.id,true)}
 $('#fromMovie').onclick=()=>p?venue(activeVenues(p.city).find(g=>g.id===p.id)):add(null,f)
}
function venue(v){
 openSheet(v.name,'<p class="info">'+html(v.city)+'　·　'+v.visits.length+' 场　·　'+(v.visits.length>1?format(v.visits.at(-1).date)+' 至 ':'')+format(v.visits[0].date)+'</p><button class="block primary" id="again">在这里再看一场</button><div id="history"></div><button class="block" id="showOnMap">在地图上查看</button>')
 shelf($('#history'),v.visits)
 $('#again').onclick=()=>add(v)
 $('#showOnMap').onclick=()=>{city=v.city;sheet.close();switchTab(2,v.id,true)}
}
function choosePlace(group){
 if(group.length===1)return venue(group[0])
 openSheet('选择影院',group.map(v=>'<button class="choice inline"><b>'+html(v.name)+'</b><span>'+v.visits.length+' 场　›</span></button>').join(''))
 content.querySelectorAll('.choice').forEach((b,i)=>b.onclick=()=>venue(group[i]))
}
function drawMap(fresh,focus){
 const previous=atlas?.view()
 atlas?.remove()
 const counters=[[visits.length,'观影场次'],[+(visits.reduce((a,t)=>a+(t.film.minutes||0),0)/60).toFixed(1),'观影小时']]
 $('#stats').innerHTML=counters.map(([n,l])=>'<div><b>'+n+'</b><small>'+l+'</small></div>').join('')
 atlas=Atlas.footprints($('#map'),activeVenues(),choosePlace,fresh,focus,previous)
}
function switchTab(i,fresh,focus){
 $('#toast').classList.remove('on')
 $('#add').hidden=i===2
 document.querySelectorAll('nav button').forEach((b,j)=>{
  if(i===j)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 document.body.classList.toggle('mapView',i===2)
 $('#traces').hidden=i!==2
 $('#shelf').hidden=i===2
 if(i===2){drawMap(fresh??nextPlace,focus);nextPlace=undefined}
 else{
  atlas?.remove();atlas=null
  const rows=i===0?ordered(visits):films.filter(f=>!visits.some(v=>v.film===f)).map(f=>({film:f}))
  if(rows.length)shelf($('#shelf'),rows)
  else $('#shelf').innerHTML='<p class="info">想看的示例影片都看过了。</p>'
 }
 window.scrollTo(0,0)
}
$('#explain').onclick=()=>openSheet('足迹预览','<p class="info">地图默认展示广州。每看一场电影，影院就会多一颗光点。双指缩放，单指拖动，点光点回看电影。<br><br>在「看过」点右上角的 ＋ ，选好城市和影院后保存，地点就会自动加入足迹。首次遇到找不到的影院，在保存时标记一次即可。<br><br>初始记录和影院均为示例，刷新后恢复。影院搜索使用广州、上海的部分公开地点，可能有遗漏或更名。地图会按显示区域向 OpenFreeMap 加载底图，不发送影院名、电影或照片。</p><a class="block" href="../">回到双人座 ↗</a>')
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>switchTab(i))
$('#add').onclick=()=>add()
function add(venue=null,film=null){
 const view=atlas?.view()
 const nearby=view&&venues.filter(v=>view.bounds.contains(v.at)).sort((a,b)=>view.center.distanceTo(a.at)-view.center.distanceTo(b.at))
 const start=venue||(view?.zoom>=10&&nearby[0])||activeVenues(city)[0]
 if(!directory)directory=fetch('cinemas.json').then(r=>r.json()).catch(()=>[])
 const towns=[...new Set(venues.map(v=>v.city))]
 const today=new Date()
 const iso=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const newFilm=film||films.find(f=>!visits.some(t=>t.film===f))||films[0]
 openSheet('添加到看过','<p class="info">保存后自动更新足迹。预览记录刷新后清除。</p><form id="entry"><label>片名<select id="film">'+films.map((f,i)=>'<option value="'+i+'" '+(newFilm===f?'selected':'')+'>'+html(f.name)+'</option>').join('')+'</select></label><label>观影日期<input type="date" id="date" required value="'+iso+'" max="'+iso+'"></label><div class="split"><label>城市<select id="town"></select></label><label>影院<select id="cinema"></select></label></div>'+
 '<label id="newTown" hidden>城市名称<input maxlength="30" placeholder="例如，杭州" id="townName"></label><div id="newVenue" hidden><label>影院名称<input maxlength="64" placeholder="输入影院或门店名" id="name" autocomplete="off"></label><div id="matches"></div><p id="placeHint" role="status"></p><div id="pickFrame"><div id="pickMap" aria-label="选取影院位置"></div><div class="zoom"><button type="button" data-zoom="in" aria-label="放大地图"></button><button type="button" data-zoom="out" aria-label="缩小地图"></button></div><div class="aim"></div></div></div><button class="block primary" id="commit">保存观影记录</button></form>')
 const town=$('#town'),place=$('#cinema'),name=$('#name')
 const townName=$('#townName')
 town.replaceChildren(...towns.map(c=>new Option(c,c)),new Option('＋ 新城市',''))
 town.value=start.city
 function loadVenues(){
  const customTown=!town.value
  if(customTown&&!centers)centers=fetch('centers.json').then(r=>r.json()).catch(()=>({}))
  $('#newTown').hidden=!customTown
  townName.required=customTown
  townName.setCustomValidity('')
  const options=customTown?[]:activeVenues(town.value).map(v=>new Option(v.name,v.id))
  place.replaceChildren(...options,new Option('＋ 新影院','new'))
  if(town.value===start.city)place.value=start.id
  change()
 }
 const hint=$('#placeHint'),matches=$('#matches')
 const cityKey=()=>town.value||townName.value.trim().replace(/市$/,'')
 const key=s=>s.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
 let point=null,manual=false,options=[],typedAt
 function selectedSite(site){
  point=site
  manual=false
  name.setCustomValidity('')
  matches.replaceChildren()
  picker.setView(site.at,15,{animate:false})
  hint.textContent=site.id?'已关联之前去过的影院。':'已定位到'+(site.area||cityKey())+'，可以在地图上微调。'
 }
 function findSite(){
  if(!picker)return
  matches.replaceChildren()
  name.setCustomValidity('')
  point=null
  const query=key(name.value)
  const currentCity=cityKey()
  const prior=venues.filter(v=>v.city===currentCity)
  const known=prior.find(v=>key(v.name)===query)
  if(known){selectedSite(known);return}
  const candidates=options.filter(v=>v.city===currentCity&&!prior.some(p=>key(p.name)===key(v.name)))
  const exact=candidates.find(v=>key(v.name)===query)
  if(exact&&!manual){selectedSite(exact);return}
  const possible=query?[...prior,...candidates].filter(v=>key(v.name+' '+(v.area||'')).includes(query)):[]
  if(!manual)hint.textContent=possible.length?'选择影院，或直接在地图上点选位置。':
   query?'未匹配到影院，请轻点或拖动地图标记位置。':'搜索影院名，或轻点地图标记新地点。'
  for(const v of possible.slice(0,6)){
   const row=document.createElement('button')
   row.type='button'
   row.textContent=v.name
   if(v.id||v.area&&!v.name.includes(v.area)){
    const area=document.createElement('small')
    area.textContent=v.id?'去过':v.area
    row.append(area)
   }
   row.onclick=()=>{
    name.value=v.name
    name.blur()
    selectedSite(v)
   }
   matches.append(row)
  }
 }
 function mark(){
  if(point?.id){
   picker.setView(point.at,picker.getZoom(),{animate:false})
   hint.textContent='已沿用原位置。其他分店请填写不同的名称。'
   return
  }
  matches.replaceChildren()
  name.setCustomValidity('')
  manual=true
  hint.textContent='已标记位置，下次选择这家影院即可。'
 }
 function change(){
  const custom=place.value==='new'
  $('#newVenue').hidden=!custom;name.required=custom;name.setCustomValidity('')
  picker?.remove();picker=null
  point=null;manual=false
  clearTimeout(typedAt)
  if(!custom)return
  const local=town.value&&activeVenues(town.value)[0]
  const useView=view&&(!local||view.bounds.contains(local.at)&&view.zoom>=11)
  const center=useView?view.center:local?local.at:[30.6,114.3]
  const zoom=useView?view.zoom:local?13.4:5
  const target=picker=Atlas.setup($('#pickMap'),center,zoom)
  target.on('click',e=>{target.panTo(e.latlng,{animate:false});mark()})
  target.on('dragend',mark)
  findSite()
  directory.then(rows=>{
   if(target!==picker)return
   options=rows
   if(!manual&&!point)findSite()
  })
  requestAnimationFrame(()=>{if(picker===target&&sheet.open)sheet.scrollTop=sheet.scrollHeight})
 }
 // Only the map area is requested online. Place names are matched locally.
 townName.oninput=()=>{
  townName.setCustomValidity('')
  clearTimeout(typedAt)
  point=null;manual=false
  findSite()
  const target=picker
  typedAt=setTimeout(async()=>{
   const table=await centers,city=cityKey()
   if(!target||picker!==target||town.value||point||manual||!Object.hasOwn(table,city))return
   target.setView(table[city],11,{animate:false})
  },300)
 }
 town.onchange=()=>{townName.value='';name.value='';loadVenues()}
 place.onchange=change
 loadVenues()
 name.oninput=()=>{
  if(point)manual=false
  findSite()
 }
 $('#entry').onsubmit=e=>{
  e.preventDefault()
  const c=cityKey()
  if(!c){townName.setCustomValidity('请填写城市名称');townName.reportValidity();return}
  let chosen=venues.find(v=>v.id===+place.value)
  if(place.value==='new'){
   const label=name.value.trim(),xy=picker.getCenter()
   if(!label){name.setCustomValidity('请填写地点名称');name.reportValidity();return}
   chosen=venues.find(v=>v.city===c&&key(v.name)===key(label))
   if(!chosen){
    if(!point&&!manual){
     name.setCustomValidity('请选择匹配的影院，或在地图上点一下影院位置。')
     name.reportValidity()
     return
    }
    chosen={id:venues.length+1,name:point?.name||label,city:c,at:manual?[xy.lat,xy.lng]:point.at}
    venues.push(chosen)
   }
  }
  visits.unshift({date:$('#date').value,film:films[+$('#film').value],place:chosen.id})
  city=c
  sheet.close()
  if(atlas){
   switchTab(2,chosen.id)
   toast('这里已看 '+visits.filter(t=>t.place===chosen.id).length+' 场 · 仅预览')
  }else{
   nextPlace=chosen.id
   switchTab(0)
   toast('已加入看过，足迹已更新',chosen.id)
  }
 }
}
switchTab(2)
