// Shared by the standalone preview and the movie record editor.
// No movie data or pairing credentials are sent to the venue directory.
const VenuePicker=(()=>{
 function fields(optional=false){
  return `
   <label for="name" id="nameLabel">${optional?'观影地址':'影院'}</label>
   <div id="nameRow">
    <input ${optional?'':'required'} id="name" name="place"  maxlength="100" placeholder="输入影院名、商场或附近地标" autocomplete="off" enterkeyhint="search" aria-controls="matches">
    <button type="button" id="clearSite" hidden aria-label="清空影院">×</button>
   </div>
   <div id="placeHint" role="status"></div>
   <div id="matches"></div>
   <div id="placeCard" hidden></div>
   <div id="pickFrame" hidden>
    <div id="pickMap" aria-label="核对影院位置"></div>
    <div class="zoom"><button type="button" data-zoom="in" aria-label="放大地图"></button><button type="button" data-zoom="out" aria-label="缩小地图"></button></div>
    <div class="aim"></div>
   </div>
   <p id="pinStatus" role="status" hidden></p>
   <div id="manualActions" hidden>
    <button type="button" id="manual">地图选点</button>
    ${optional?'':`<button type="button" id="paste">输入坐标</button>
    <a id="checkMap" target="_blank" rel="noreferrer noopener">高德核对 ↗</a>`}
   </div>
   ${optional?'':`<div id="pasteBox" hidden>
    <label>坐标来源<select id="coordType"><option value="gcj">高德 / 腾讯</option><option value="baidu">百度地图</option><option value="gps">GPS / OpenStreetMap</option></select></label>
    <label>经纬度或含坐标的地图标记链接<input id="coord" placeholder="如 113.326866, 23.131580" autocomplete="off"></label>
    <button class="block" type="button" id="applyCoords">在地图上核对</button>
   </div>`}
   ${optional?'<label class="skipMap" hidden><input type="checkbox" id="skipMap">只记录名称，暂不标记位置</label>':''}`
 }
 function mount(entry,sheet,html,lookup,initial){
 const $=q=>entry.querySelector(q),skip=$('#skipMap')
 let picker
 const town=$('#town'),name=$('#name'),hint=$('#placeHint'),matches=$('#matches'),card=$('#placeCard')
 const frame=$('#pickFrame'),status=$('#pinStatus'),manual=$('#manual'),actions=$('#manualActions')
 const pasteBox=$('#pasteBox'),checkMap=$('#checkMap'),coord=$('#coord')
 const townKey=()=>Finder.cityKey(town.value)
 let options=[],rows=[],point=null,pin=null,version=0,ready=false,missing=false,positionVersion=0
 let disposed=false
 const active=()=>!disposed&&sheet.open&&entry.isConnected
 function resetPin(){
  if(skip)skip.checked=false
  positionVersion++
  point=null;pin=null
  picker?.remove();picker=null
  frame.hidden=card.hidden=status.hidden=true
  if(pasteBox){
   pasteBox.hidden=true
   coord.value=''
   coord.setCustomValidity('')
  }
  status.textContent=''
  manual.hidden=false
  name.setCustomValidity('')
 }
 function updateActions(){
  $('#clearSite').hidden=!name.value
  actions.hidden=!name.value.trim()||!townKey()
  if(skip)skip.parentElement.hidden=!name.value.trim()
  if(checkMap)checkMap.href='https://uri.amap.com/search?keyword='+encodeURIComponent(point?.name||name.value.trim())+'&city='+encodeURIComponent(townKey())+'&src=two-seats&callnative=1'
 }
 function note(text){
  status.hidden=false
  status.textContent=text
 }
 function setPin(at,reason){
  if(skip)skip.checked=false
  pin=at
  name.setCustomValidity('')
  frame.querySelector('.aim').classList.remove('unsigned')
  note(reason)
 }
 function clearPin(reason){
  pin=null
  frame.querySelector('.aim').classList.add('unsigned')
  note(reason)
 }
 function showExits(instance,exits){
  const group=L.layerGroup()
  for(const [label,lat,lng] of exits){
   const text=document.createElement('span')
   text.textContent=label
   const icon=L.divIcon({className:'stationExit',iconSize:[18,18],html:text})
   L.marker([lat,lng],{icon,interactive:false,keyboard:false}).addTo(group)
  }
  const update=()=>instance.getZoom()>=15?group.addTo(instance):group.remove()
  instance.on('zoomend',update)
  update()
 }
 function displayMap(center,zoom,confirmed=false){
  positionVersion++
  frame.hidden=false
  manual.hidden=true
  if(!picker){
   const instance=picker=Atlas.setup($('#pickMap'),center,zoom)
   if(point?.exits)showExits(instance,point.exits)
   const adjust=()=>{
    if(instance!==picker)return
    const xy=instance.getCenter()
    if(instance.getZoom()<14){
     clearPin('请放大到街道，再点选影院的位置。')
     return
    }
    setPin([xy.lat,xy.lng],point?.id?'已调整位置。保存后会更新这家影院的所有光点。':'已手动标记此位置，可继续微调。')
   }
   instance.on('click',e=>{
    if(instance.getZoom()<14){
     instance.setView(e.latlng,Math.min(15,instance.getZoom()+3),{animate:false})
     clearPin('请轻点实际影院位置，确认落点。')
    }else{
     instance.panTo(e.latlng,{animate:false})
     adjust()
    }
   })
   instance.on('dragend',()=>{
    if(pin)adjust()
    else note(instance.getZoom()<14?'请放大到街道，再点选影院的位置。':'请轻点影院的实际位置，确认落点。')
   })
   instance.on('zoomend',()=>{
    if(pin&&instance.getCenter().distanceTo(pin)>5)clearPin('请轻点影院的实际位置，确认落点。')
   })
  }else picker.setView(center,zoom,{animate:false})
  frame.querySelector('.aim').classList.toggle('unsigned',!confirmed)
 }
 async function locate(){
  const guard=++positionVersion
  const center=await Finder.centers().then(t=>Object.hasOwn(t,townKey())?t[townKey()]:null).catch(()=>null)
  if(!active()||guard!==positionVersion)return
  displayMap(center||[33,108],center?12:5)
  note('放大并点选影院所在位置。城市中心不会自动保存。')
 }
 function choose(site,explicit=true){
  resetPin()
  point=site
  if(explicit){name.value=site.name;name.blur()}
  matches.replaceChildren()
  hint.textContent=''
  card.hidden=false
  const info=site.address||site.area||site.city
  card.innerHTML='<b>'+html(site.name)+'</b><small>'+html(info)+'</small>'
  updateActions()
  if(site.at){
   displayMap(site.at,15.5,true)
   setPin(site.at,site.id?'已关联看过的影院。拖动地图可以调整位置。':'已匹配影院位置，请核对门店和落点。')
  }else if(site.near){
   displayMap(site.near,site.districtOnly?11:16)
   note(site.districtOnly?'当前仅定位到'+site.area+'。请放大后点选影院位置。':site.exits?'字母标记为板桥站出口。请轻点影院的实际位置。':'这里只显示'+site.landmark+'附近。请点选影院的实际位置。')
  }else locate()
  if(explicit)requestAnimationFrame(()=>{if(active())card.scrollIntoView({block:'center'})})
 }
 function render(){
  const value=name.value.trim()
  matches.replaceChildren()
  if(!townKey()){hint.textContent='请先输入城市。';return}
  // Keep saved cinema coordinates available for matching after the user types.
  if(entry.id==='record'&&!Finder.key(value)){rows=[];hint.textContent='';return}
  const result=Finder.search(options,value,townKey())
  rows=result.rows
  if(ready&&result.match){
   choose(result.match,false)
   return
  }
  hint.textContent=!ready?'正在加载影院…':!value?(rows.length?'去过的影院':'输入影院名称或商场名。'):
   rows.length?'请按地址选择门店。':missing?'影院目录暂时不可用，请手动选点。':entry.id==='record'?'':'没有匹配的门店，可换个关键词或在地图上选点。'
  for(const v of rows.slice(0,40)){
   const row=document.createElement('button')
   row.type='button'
   const label=v.id?'去过':v.at?'有定位':v.landmark&&!v.districtOnly?'附近':'核对位置'
   const address=v.address||v.area||(v.at?v.city+' · '+v.at.map(n=>n.toFixed(4)).join(', '):v.city)
   row.innerHTML=html(v.name)+'<em>'+label+'</em><small>'+html(address)+'</small>'
   row.onclick=()=>choose(v)
   matches.append(row)
  }
 }
 function query(){
  resetPin()
  updateActions()
  render()
 }
 async function load(){
  const id=++version,c=townKey()
  ready=false;missing=false
  options=[]
  query()
  if(!c)return
  let data
  try{data=await lookup(c)}catch{data=options;if(id===version)missing=true}
  if(!active()||version!==id)return
  options=data;ready=true
  if(!point&&!picker&&!skip?.checked&&(!pasteBox||pasteBox.hidden))render()
 }
 town.oninput=()=>{town.setCustomValidity('');load()}
 name.oninput=query
 name.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){
   e.preventDefault()
   name.blur()
   if(rows.length===1&&!point)choose(rows[0])
  }
 }
 $('#clearSite').onclick=()=>{name.value='';query();name.focus()}
 manual.onclick=()=>{name.blur();locate()}
 if(pasteBox){
  $('#paste').onclick=()=>{
   pasteBox.hidden=!pasteBox.hidden
   coord.setCustomValidity('')
   if(!pasteBox.hidden){coord.focus();pasteBox.scrollIntoView({block:'center'})}
  }
  coord.oninput=()=>coord.setCustomValidity('')
  $('#applyCoords').onclick=()=>{
   const pair=Finder.getCoordinates(coord.value,$('#coordType').value)
   if(!pair){
    coord.setCustomValidity('无法识别坐标。请粘贴经纬度数字，每组至少 4 位小数，中间加逗号。地图短链接不含坐标。')
    coord.reportValidity();return
   }
   coord.blur()
   pasteBox.hidden=true
   displayMap(pair,16,true)
   setPin(pair,'已按输入坐标定位，请核对地图。')
   frame.scrollIntoView({block:'center'})
  }
 }
 function read(allowEmpty=false){
  const c=townKey(),label=name.value.trim()
  if(skip?.checked||allowEmpty&&!label)return {c,label,pin:null,point:null}
  if(!c){town.setCustomValidity('请填写城市名称');town.reportValidity();return}
  if(!ready&&!point&&!picker&&label){hint.textContent='正在查询影院，请稍候再保存。';hint.scrollIntoView({block:'center'});return}
  if(label&&!pin&&!frame.hidden){
   clearPin(picker.getZoom()<14?'请放大到街道，再点选影院的位置。':'请先轻点影院所在位置，确认后再保存。')
   frame.scrollIntoView({block:'center'})
   return
  }
  if(!label||!pin){
   name.setCustomValidity(!label?'请填写影院名称':point?'请在地图上标记影院位置，再保存。':'请选择具体门店或在地图上标记位置。')
   name.reportValidity();return
  }
  return {c,label,pin,point}
 }
 if(skip)skip.onchange=()=>{
  if(skip.checked){
   resetPin()
   skip.checked=true
   matches.replaceChildren()
   actions.hidden=true
   hint.textContent='已保留名称，之后可从足迹补标位置。'
  }else query()
 }
 load()
 if(initial)choose(initial,false)
 return {read,remove(){disposed=true;picker?.remove();picker=null},getCenter(){return picker?.getCenter()},resize(){picker?.invalidateSize({animate:false})}}
 }
 return {fields,mount}
})()
