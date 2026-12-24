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
let city='广州',atlas,picker,timer,centers
const sheet=$('#sheet'),content=$('#content')
const format=d=>d.replaceAll('-','.')
const ordered=rows=>rows.slice().sort((a,b)=>b.date.localeCompare(a.date))
const activeVenues=c=>venues.filter(v=>!c||v.city===c).map(v=>({...v,visits:ordered(visits.filter(t=>t.place===v.id))}))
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
 document.querySelectorAll('nav button').forEach((b,j)=>{
  if(i===j)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 document.body.classList.toggle('mapView',i===2)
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
$('#fit').onclick=()=>atlas.fit()
$('#explain').onclick=()=>openSheet('足迹预览','<p class="info">一颗光点代表一场电影。点城市的光点放大，再点影院查看你们在这里看过的电影。<br><br>双指缩放地图，单指拖动。点「全部足迹」可回到全景。点右上角的 ＋ 可以再记一场，也可以选新城市、标记新影院。<br><br>影院与场次都是示例，刷新后恢复。地图会按显示区域向 OpenFreeMap 加载底图，不发送影院名、电影或照片。</p><a class="block" href="../">回到双人座 ↗</a>')
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>switchTab(i))
$('#add').onclick=()=>add()
function add(venue=null,film=null){
 const view=atlas?.view()
 const nearby=view&&venues.filter(v=>view.bounds.contains(v.at)).sort((a,b)=>view.center.distanceTo(a.at)-view.center.distanceTo(b.at))
 const start=venue||(view?.zoom>=10&&nearby[0])||activeVenues(city)[0]
 const towns=[...new Set(venues.map(v=>v.city))]
 const today=new Date()
 const iso=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const newFilm=film||films.find(f=>!visits.some(t=>t.film===f))||films[0]
 openSheet('记录一场电影','<p class="info">仅供预览，刷新后恢复示例。</p><form id="entry"><label>片名<select id="film">'+films.map((f,i)=>'<option value="'+i+'" '+(newFilm===f?'selected':'')+'>'+html(f.name)+'</option>').join('')+'</select></label><label>观影日期<input type="date" id="date" required value="'+iso+'" max="'+iso+'"></label><div class="split"><label>城市<select id="town"></select></label><label>影院<select id="cinema"></select></label></div>'+
 '<label id="newTown" hidden>城市名称<input maxlength="30" placeholder="例如，杭州" id="townName"></label><div id="newVenue" hidden><label>新地点名称<input maxlength="35" placeholder="输入影院名称" id="name"></label><p class="info">缩放、拖动地图，把中央光点对准影院。</p><div id="pickFrame"><div id="pickMap" aria-label="选取影院位置"></div><div class="zoom"><button type="button" data-zoom="in" aria-label="放大地图"></button><button type="button" data-zoom="out" aria-label="缩小地图"></button></div><div class="aim"></div></div></div><button class="block primary" id="commit">添加到足迹</button></form>')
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
  place.replaceChildren(...options,new Option('＋ 新地点','new'))
  if(town.value===start.city)place.value=start.id
  change()
 }
 function change(){
  const custom=place.value==='new'
  $('#newVenue').hidden=!custom;name.required=custom;name.setCustomValidity('')
  picker?.remove();picker=null
  if(custom){
   const local=town.value&&activeVenues(town.value)[0]
   const useView=view&&(!local||view.bounds.contains(local.at)&&view.zoom>=11)
   const center=useView?view.center:local?local.at:[30.6,114.3]
   const zoom=useView?view.zoom:local?13.4:5
   picker=Atlas.setup($('#pickMap'),center,zoom)
   picker.on('click',e=>picker.panTo(e.latlng,{animate:false}))
   requestAnimationFrame(()=>{if(sheet.open)sheet.scrollTop=sheet.scrollHeight})
  }
 }
 // City names stay on this device. Keep the final pin under manual control.
 const cityKey=()=>townName.value.trim().replace(/市$/,'')
 let typedAt=0
 townName.oninput=()=>{
  townName.setCustomValidity('')
  clearTimeout(typedAt)
  const target=picker
  typedAt=setTimeout(async()=>{
   const table=await centers,key=cityKey()
   if(!target||picker!==target||town.value||!Object.hasOwn(table,key))return
   target.setView(table[key],11,{animate:false})
  },300)
 }
 town.onchange=loadVenues;place.onchange=change;loadVenues()
 name.oninput=()=>name.setCustomValidity('')
 $('#entry').onsubmit=e=>{
  e.preventDefault()
  const c=town.value||cityKey()
  if(!c){townName.setCustomValidity('请填写城市名称');townName.reportValidity();return}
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
