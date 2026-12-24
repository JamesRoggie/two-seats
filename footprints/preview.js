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
let city='广州',recent=false,atlas,picker,timer
const sheet=$('#sheet'),content=$('#content')
const format=d=>d.replaceAll('-','.')
const ordered=rows=>rows.slice().sort((a,b)=>b.date.localeCompare(a.date))
const activeVenues=c=>venues.filter(v=>v.city===c).map(v=>({...v,visits:ordered(visits.filter(t=>t.place===v.id))}))
const image=(f,cl='')=>f.poster?'<img alt="" class="'+cl+'" src="'+(cl==='detailPoster'?f.poster:f.small)+'">':'<span class="noCover '+cl+'">双人座</span>'
function toast(s){
 clearTimeout(timer)
 $('#toast').textContent=s;$('#toast').classList.add('on')
 timer=setTimeout(()=>$('#toast').classList.remove('on'),2400)
}
function openSheet(title,body){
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
 '<button class="block primary" id="fromMovie">'+(p?'回到这家影院':'记录观影')+'</button>')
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
 openSheet('选择观影地点',group.map(v=>'<button class="choice inline"><b>'+html(v.name)+'</b><span>'+v.visits.length+' 场　›</span></button>').join(''))
 content.querySelectorAll('.choice').forEach((b,i)=>b.onclick=()=>venue(group[i]))
}
function drawPlaces(locations){
 locations.sort((a,b)=>(!recent&&b.visits.length-a.visits.length)||b.visits[0].date.localeCompare(a.visits[0].date))
 $('#order').textContent=recent?'最近去过':'最常去'
 $('#places').innerHTML=locations.map(v=>{
  const [last,other]=v.visits
  return '<button class="venue"><div class="stack">'+(other?image(other.film,'spine'):'')+image(last.film,'mini')+'</div><div class="where"><strong>'+html(v.name)+'</strong><small>'+format(last.date)+' · '+html(last.film.name)+'</small></div><div class="times"><b>'+v.visits.length+'</b>次<span class="arrow"></span></div></button>'
 }).join('')
 document.querySelectorAll('.venue').forEach((b,i)=>b.onclick=()=>venue(locations[i]))
}
function drawMap(fresh,focus){
 atlas?.remove()
 const locations=activeVenues(city)
 $('#city').textContent=city
 const counters=[[visits.length,'观影场次'],[+(visits.reduce((a,t)=>a+(t.film.minutes||0),0)/60).toFixed(1),'观影小时'],[new Set(venues.map(v=>v.city)).size,'到访城市']]
 $('#stats').innerHTML=counters.map(([n,l])=>'<div><b>'+n+'</b><small>'+l+'</small></div>').join('')
 drawPlaces(locations)
 atlas=Atlas.footprints($('#map'),city,locations,choosePlace,fresh,focus)
}
function switchTab(i,fresh,focus){
 document.querySelectorAll('nav button').forEach((b,j)=>{
  if(i===j)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 $('#traces').hidden=i!==2
 $('#shelf').hidden=i===2
 if(i===2)drawMap(fresh,focus)
 else{
  atlas?.remove();atlas=null
  const rows=i===0?ordered(visits):films.filter(f=>!visits.some(v=>v.film===f)).map(f=>({film:f}))
  if(rows.length)shelf($('#shelf'),rows)
  else $('#shelf').innerHTML='<p class="info">想看的示例影片都看过了。</p>'
 }
 window.scrollTo(0,0)
}
$('#city').onclick=()=>{
 const cities=Object.keys(Atlas.cities)
 openSheet('到访城市',cities.map(c=>{
  const loc=activeVenues(c)
  return '<button class="choice inline '+(city===c?'positive':'')+'"><b>'+c+'</b><span>'+loc.length+' 个地点 · '+loc.reduce((n,v)=>n+v.visits.length,0)+' 场　›</span></button>'
 }).join(''))
 content.querySelectorAll('.choice').forEach((b,i)=>b.onclick=()=>{city=cities[i];sheet.close();drawMap()})
}
$('#fit').onclick=()=>atlas.fit()
$('#order').onclick=()=>{recent=!recent;drawPlaces(activeVenues(city))}
$('#explain').onclick=()=>openSheet('足迹预览','<p class="info">每场电影在影院的位置留下一点光。点开这簇光，就能看到曾经在这里看过的电影。<br><br>点右上角的 ＋ 试着再记一场，或在地图上标记新地点。点城市名切换广州和上海。<br><br>这里用的是示例场次和虚构影院，仅开放两座城市的部分街区。所有操作只在当前页面生效，刷新就会还原。</p><a class="block" href="../">回到双人座 ↗</a>')
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>switchTab(i))
$('#add').onclick=()=>add()
function add(venue=null,film=null){
 const start=venue||activeVenues(city)[0]
 const today=new Date()
 const iso=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const newFilm=film||films.find(f=>!visits.some(t=>t.film===f))||films[0]
 openSheet('记录一场电影','<p class="info">仅供预览，刷新后恢复示例。</p><form id="entry"><label>片名<select id="film">'+films.map((f,i)=>'<option value="'+i+'" '+(newFilm===f?'selected':'')+'>'+html(f.name)+'</option>').join('')+'</select></label><label>观影日期<input type="date" id="date" required value="'+iso+'" max="'+iso+'"></label><div class="split"><label>城市<select id="town"><option>广州</option><option>上海</option></select></label><label>观影地点<select id="cinema"></select></label></div>'+
 '<div id="newVenue" hidden><label>新地点名称<input maxlength="35" placeholder="输入影院名称" id="name"></label><p class="info">轻点或拖动地图，把光点移到影院位置。</p><div id="pickFrame"><div id="pickMap" aria-label="选取影院位置"></div><div class="aim"></div></div></div><button class="block primary" id="commit">添加到足迹</button></form>')
 const town=$('#town'),place=$('#cinema'),name=$('#name')
 town.value=start.city
 function loadVenues(){
  place.replaceChildren(...activeVenues(town.value).map(v=>new Option(v.name,v.id)),new Option('＋ 新地点','new'))
  if(town.value===start.city)place.value=start.id
  change()
 }
 function change(){
  const custom=place.value==='new'
  $('#newVenue').hidden=!custom;name.required=custom;name.setCustomValidity('')
  picker?.remove();picker=null
  if(custom){
   picker=Atlas.setup($('#pickMap'),town.value,null,14)
   picker.on('click',e=>picker.panTo(e.latlng,{animate:false}))
   requestAnimationFrame(()=>{if(sheet.open)sheet.scrollTop=sheet.scrollHeight})
  }
 }
 town.onchange=loadVenues;place.onchange=change;loadVenues()
 name.oninput=()=>name.setCustomValidity('')
 $('#entry').onsubmit=e=>{
  e.preventDefault()
  const c=town.value
  let chosen=venues.find(v=>v.id===+place.value)
  if(place.value==='new'){
   const label=name.value.trim(),xy=picker.getCenter()
   if(!label){name.setCustomValidity('请填写地点名称');name.reportValidity();return}
   chosen=venues.find(v=>v.city===c&&v.name.replace(/\s/g,'')===label.replace(/\s/g,''))
   if(!chosen){
    chosen={id:venues.length+1,name:label,city:c,at:[xy.lat,xy.lng]}
    venues.push(chosen)
   }
  }
  visits.unshift({date:$('#date').value,film:films[+$('#film').value],place:chosen.id})
  city=c
  sheet.close()
  switchTab(2,chosen.id)
  toast('已点亮第 '+visits.filter(t=>t.place===chosen.id).length+' 场 · 仅预览')
 }
}
switchTab(2)
