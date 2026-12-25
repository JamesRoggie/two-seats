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
 {
  "code": "m207",
  "city": "广州",
  "name": "飞扬影城（正佳IMAX店）",
  "area": "天河区",
  "address": "天河区天河南街道天河路228号正佳购物广场7楼",
  "at": [
   23.134176,
   113.32145
  ],
  "id": 1
 },
 {
  "code": "m209",
  "city": "广州",
  "name": "中华广场电影城（CINITY店）",
  "area": "越秀区",
  "address": "越秀区中山三路33号中华广场8楼",
  "at": [
   23.12869,
   113.277213
  ],
  "id": 2
 },
 {
  "code": "m7256",
  "city": "广州",
  "name": "飞扬影城IMAX激光（乐峰店）",
  "area": "海珠区",
  "address": "海珠区工业大道北106号乐峰广场L2层-S31",
  "at": [
   23.090939,
   113.253444
  ],
  "id": 3
 },
 {
  "code": "m16769",
  "city": "广州",
  "name": "万达影城（万胜围IMAX店）",
  "area": "海珠区",
  "address": "海珠区新港东路1236号万胜广场5层",
  "at": [
   23.099382,
   113.376606
  ],
  "osm": true,
  "id": 4
 },
 {
  "code": "m234",
  "city": "上海",
  "name": "和平影都",
  "area": "黄浦区",
  "address": "黄浦区西藏中路290号",
  "at": [
   31.234645,
   121.471654
  ],
  "osm": true,
  "id": 5
 },
 {
  "code": "m220",
  "city": "上海",
  "name": "曹杨影城（曹杨店）",
  "area": "普陀区",
  "address": "普陀区兰溪路125号",
  "at": [
   31.240501,
   121.401583
  ],
  "osm": true,
  "id": 6
 }
]
const visits=[1,2,3,1,1,2,4,1,3,1,5,2,6,1,1,5].map((place,i)=>({
 film:films[i],date:['2026-05-20','2026-05-09','2026-04-30','2026-04-25','2026-04-10','2026-03-21','2026-03-14','2026-02-28','2026-02-14','2026-01-17','2025-12-27','2025-12-12','2025-11-20','2025-10-10','2025-10-01','2025-09-25'][i],
 place
}))
let city='广州',atlas,picker,timer,nextPlace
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
 openSheet(v.name,(v.address?'<p class="info">'+html(v.address)+'</p>':'')+'<p class="info">'+html(v.city)+'　·　'+v.visits.length+' 场　·　'+(v.visits.length>1?format(v.visits.at(-1).date)+' 至 ':'')+format(v.visits[0].date)+'</p><button class="block primary" id="again">在这里再看一场</button><div id="history"></div><button class="block" id="showOnMap">在地图上查看</button>')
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
$('.credits').onclick=()=>openSheet('地图来源','<p class="info">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · OpenFreeMap · OpenMapTiles<br>影院名称和位置参考猫眼及 OpenStreetMap 公开资料，门店可能更名或迁址。</p><a class="block" href="credits.html?v=5" target="_blank" rel="noreferrer">查看来源与许可 ↗</a>')
$('#explain').onclick=()=>openSheet('足迹预览','<p class="info">地图默认展示广州。每看一场电影，影院就会多一颗光点。双指缩放，单指拖动，点光点回看电影。<br><br>在「看过」点右上角的 ＋ ，选好城市和影院后保存，地点就会自动加入足迹。首次遇到找不到的影院，在保存时标记一次即可。<br><br>观影记录为示例，刷新后恢复。影院名在本机匹配。只有附近位置时，请核对地图再标记。地图会按显示区域向 OpenFreeMap 加载底图，不发送影院名、电影或照片。</p><a class="block" href="../">回到双人座 ↗</a>')
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>switchTab(i))
$('#add').onclick=()=>add()
function add(venue=null,film=null){
 const today=new Date()
 const iso=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const initialFilm=film||films.find(f=>!visits.some(t=>t.film===f))||films[0]
 openSheet('添加到看过',`
  <form id="entry">
   <p class="info">保存后自动更新足迹。预览记录刷新后清除。</p>
   <label>片名<select id="film">${films.map((f,i)=>'<option value="'+i+'" '+(initialFilm===f?'selected':'')+'>'+html(f.name)+'</option>').join('')}</select></label>
   <div class="split">
    <label>观影日期<input type="date" id="date" required value="${iso}" max="${iso}"></label>
    <label>城市<input type="text" id="town" required maxlength="30" placeholder="输入城市" value="${html(venue?.city||city)}" autocomplete="off"></label>
   </div>
   ${VenuePicker.fields()}
   <button class="block primary" id="commit">保存观影记录</button>
  </form>`)
 const entry=$('#entry')
 picker=VenuePicker.mount(entry,sheet,html,c=>Finder.library(c,venues),venue)
 entry.onsubmit=e=>{
  e.preventDefault()
  const selection=picker.read()
  if(!selection)return
  const {c,label,point,pin}=selection
  let chosen=point?.id?venues.find(v=>v.id===point.id):null
  if(!chosen&&point?.code)chosen=venues.find(v=>v.code===point.code&&v.city===c)
  if(!chosen&&!point){
   chosen=venues.find(v=>v.city===c&&Finder.key(v.name)===Finder.key(label)&&L.latLng(v.at).distanceTo(pin)<40)
  }
  if(!chosen){
   chosen={id:venues.length+1,code:point?.code,name:point?.name||label,city:c,at:pin,address:point?.address,area:point?.area}
   venues.push(chosen)
  }else chosen.at=pin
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
