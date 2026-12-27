// Leaflet zoom n uses OpenFreeMap's 512px tiles at source zoom n-1.
// The overview and both sample neighbourhoods also work without a live tile server.
const Atlas=(()=>{
 const assets=new URL('.',document.currentScript.src)
 const areas={
  0:[[0,0,0,0]],3:[[6,2,7,4]],4:[[12,5,13,7]],5:[[25,12,27,14]],
  8:[[208,110,209,112],[213,104,214,105]],10:[[833,443,834,445],[857,417,858,419]],
  11:[[1667,888,1669,889]],
  12:[[3336,1776,3337,1778],[3429,1673,3430,1674]],
  14:[[13351,7114,13352,7115],[13348,7108,13349,7109]]
 }
 const isLocal=(z,x,y)=>areas[z]?.some(([w,n,e,s])=>x>=w&&x<=e&&y>=n&&y<=s)
 const cache=new Map()
 let leaving=false
 window.addEventListener('beforeunload',()=>{leaving=true})
 window.addEventListener('pagehide',()=>{leaving=true})
 window.addEventListener('pageshow',()=>{leaving=false})
 const paintOrder=['landcover','park','landuse','waterway','water','building','transportation']
 let server
 async function request(url,timeout){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),timeout)
  try{
   const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal})
   if(!r.ok)throw Error('Map unavailable')
   return await r.arrayBuffer()
  }finally{clearTimeout(timer)}
 }
 function endpoint(){
  if(!server)server=request('https://tiles.openfreemap.org/planet',4500).then(bytes=>{
   const template=JSON.parse(new TextDecoder().decode(bytes)).tiles[0]
   if(!template.startsWith('https://tiles.openfreemap.org/planet/'))throw Error('Bad tile URL')
   return template
  }).catch(err=>{server=null;throw err})
  return server
 }
 async function getTile(z,x,y){
  const local=isLocal(z,x,y)
  const url=local?'maps/'+(z===12?'':z+'-')+x+'-'+y+'.pbf':
   (await endpoint()).replace('{z}',z).replace('{x}',x).replace('{y}',y)
  const data=await request(new URL(url,assets).href,local?10000:6500)
  return {tile:new MapTile.VectorTile(new MapTile.Pbf(data)),x,y,z}
 }
 function vectorTile(z,x,y){
  const key=z+'/'+x+'/'+y
  if(!cache.has(key)){
   if(cache.size>=52)cache.delete(cache.keys().next().value)
   cache.set(key,getTile(z,x,y).catch(err=>{cache.delete(key);throw err}))
  }
  return cache.get(key)
 }
 // Reuse a coarser tile while the requested detail is on the way.
 async function parentTile(z,x,y){
  while(z>0&&!leaving){
   z--;x=Math.floor(x/2);y=Math.floor(y/2)
   if(isLocal(z,x,y)||cache.has(z+'/'+x+'/'+y)){
    try{return await vectorTile(z,x,y)}catch{}
   }
  }
  return null
 }
 function streets(canvas,tile,z,ratio,dx,dy){
  const ctx=canvas.getContext('2d')
  const px=canvas.width/512
  ctx.setTransform(px*ratio,0,0,px*ratio,-dx*512*px,-dy*512*px)
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.fillStyle=z<7?'#151b22':'#11151c'
  ctx.fillRect(0,0,512,512)
  const roadStyles={
   minor:['#222933',.65],tertiary:['#2e3641',.95],secondary:['#353e49',1.12],
   primary:['#414956',1.3],trunk:['#465161',1.5],motorway:['#4c5866',1.85],rail:['#2d3541',.8]
  }
  for(const name of paintOrder){
   const layer=tile.layers[name]
   if(!layer)continue
   const all=new Map()
   for(let i=0;i<layer.length;i++){
    const f=layer.feature(i),k=f.properties.class
    let color,width=0
    if(name==='landcover'||name==='park')color='#172024'
    if(name==='landuse')color=['grass','park','cemetery','wood','forest'].includes(k)?'#162225':'#151920'
    if(name==='waterway'){color='#1e344a';width=k==='river'?2.5:.85}
    if(name==='water')color=z<8?'#203a50':'#1f384e'
    if(name==='building'&&f.type===3)color='#202734'
    if(name==='transportation'){
     if(f.type!==2||!Object.hasOwn(roadStyles,k))continue
     const style=roadStyles[k]
     color=z<7?'#2f3a46':style[0]
     width=style[1]*(z<7 ? .34 : z<11 ? .6 : 1)
    }
    if(!color)continue
    if(!all.has(color))all.set(color,{width,path:new Path2D()})
    const path=all.get(color).path,s=512/f.extent
    for(const ring of f.loadGeometry()){
     if(!ring.length)continue
     path.moveTo(ring[0].x*s,ring[0].y*s)
     for(let j=1;j<ring.length;j++)path.lineTo(ring[j].x*s,ring[j].y*s)
     if(!width)path.closePath()
    }
   }
   for(const [color,{width,path}] of Array.from(all).sort((a,b)=>a[1].width-b[1].width)){
    if(!width){ctx.fillStyle=color;ctx.fill(path)}
    else{
     ctx.strokeStyle=color;ctx.lineWidth=width/Math.sqrt(ratio)
     ctx.stroke(path)
    }
   }
  }
 }
 const Streets=L.GridLayer.extend({
  createTile(coords,done){
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=512*Math.min(2,Math.ceil(devicePixelRatio||1))
   const {x,y}=coords,z=coords.z-1
   let finished=false,coarse
   const paint=data=>{
    if(!data||canvas.discarded||!this._map)return
    const ratio=2**(z-data.z)
    streets(canvas,data.tile,data.z,ratio,x-data.x*ratio,y-data.y*ratio)
    canvas.geo=data
    canvas.style.visibility="visible"
   }
   const fallback=()=>coarse??=parentTile(z,x,y)
   const timer=isLocal(z,x,y)?null:setTimeout(async()=>{
    const parent=await fallback()
    if(!finished)paint(parent)
   },450)
   vectorTile(z,x,y).then(data=>{
    if(canvas.discarded||!this._map)return
    clearTimeout(timer);finished=true
    try{paint(data)}catch(e){done(e,canvas);return}
    done(null,canvas)
   },async err=>{
    clearTimeout(timer);finished=true
    // WebKit can reject outstanding requests before dispatching pagehide.
    if(!leaving&&!coarse)await new Promise(resolve=>setTimeout(resolve,100))
    if(leaving||canvas.discarded||!this._map)return
    const parent=await fallback()
    if(canvas.discarded||!this._map)return
    canvas.simplified=true
    if(!parent){done(err,canvas);return}
    paint(parent)
    done(null,canvas)
   })
   return canvas
  }
 })
 // Use the names in the same map data for orientation, prioritizing cinema lights.
 function addLabels(map,base,picking){
  const labels=L.layerGroup().addTo(map),candidateCache=new WeakMap()
  function candidates(tile,x,y,z){
   if(candidateCache.has(tile))return candidateCache.get(tile)
   const list=[]
   if(z<12){
    const layer=tile.layers.place
    for(let i=0;i<(layer?.length||0);i++){
     const f=layer.feature(i),p=f.properties,kind=p.class
     if(f.type!==1)continue
     if(z<2?kind!=='country':!['city','town','suburb'].includes(kind))continue
     if(kind==='town'&&z<8||kind==='suburb'&&z<11)continue
     const name=(p['name:zh-Hans']||p['name:zh']||p.name||'').split(/[;\/]/)[0].trim().replace(/(特别|特別)?市$/,'')
     if(!name||name.length>12)continue
     const point=f.loadGeometry()[0][0]
     if(point.x<0||point.x>=f.extent||point.y<0||point.y>=f.extent)continue
     const at=map.unproject([(x+point.x/f.extent)*512,(y+point.y/f.extent)*512],z+1)
     list.push({name,at,z,len:0,angle:0,place:true,rank:(p.rank||1)+(kind==='town'?25:0)})
    }
   }
   if(z>=10)for(const key of ['waterway','transportation_name']){
    const layer=tile.layers[key]
    if(!layer)continue
    const river=key==='waterway'
    for(let i=0;i<layer.length;i++){
     const f=layer.feature(i),{name, class:kind}=f.properties
     if(!name||name.length>7||name.includes('/')||f.type!==2)continue
     if(river&&kind!=='river')continue
     for(const line of f.loadGeometry()){
      const project=p=>L.point((x+p.x/f.extent)*512,(y+p.y/f.extent)*512)
      const start=project(line[0]),end=project(line.at(-1)),len=start.distanceTo(end)
      if(len<8)continue
      let length=0
      for(let j=1;j<line.length;j++)length+=line[j].dist(line[j-1])
      let distance=length/2,point=start
      for(let j=1;j<line.length;j++){
       const d=line[j].dist(line[j-1])
       if(distance<=d&&d>0){
        const a=project(line[j-1]),b=project(line[j])
        point=a.add(b.subtract(a).multiplyBy(distance/d))
        break
       }
       distance-=d
      }
      let angle=Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI
      if(angle>90)angle-=180
      if(angle< -90)angle+=180
      list.push({name,river,angle,len,z,rank:river?1:10,at:map.unproject(point,z+1)})
     }
    }
   }
   candidateCache.set(tile,list)
   return list
  }
  function update(){
   labels.clearLayers()
   const options=[],size=map.getSize(),seen=new Set(),zoom=map.getZoom()
   const exclude=picking?[size.divideBy(2)]:[]
   map.eachLayer(l=>{if(l instanceof L.Marker&&l.options.interactive)exclude.push(map.latLngToContainerPoint(l.getLatLng()))})
   for(const {geo} of visible.values()){
    if(!geo)continue
    for(const item of candidates(geo.tile,geo.x,geo.y,geo.z))options.push(item)
   }
   options.sort((a,b)=>a.rank-b.rank||b.len-a.len)
   for(const {name,at,len,angle,river,z,place} of options){
    if(seen.has(name))continue
    if(!place&&(zoom<(picking?11.8:14.15)||len*map.getZoomScale(zoom,z+1)<name.length*12))continue
    const point=map.latLngToContainerPoint(at)
    const margin=picking?10:45
    if(point.x<20||point.y<margin||point.x>size.x-20||point.y>size.y-margin)continue
    if(point.x>size.x-135&&point.y<76)continue
    if(exclude.some(p=>p.distanceTo(point)<(picking?54:place?74:78)))continue
    exclude.push(point);seen.add(name)
    const span=document.createElement('span')
    span.textContent=name
    span.style.transform='rotate('+angle+'deg)'
    const icon=L.divIcon({className:'roadLabel'+(river?' water':place?' locality':''),html:span,iconSize:[0,0]})
    L.marker(at,{icon,interactive:false,keyboard:false,pane:'overlayPane'}).addTo(labels)
   }
   map.getContainer().classList.toggle('simplified',[...visible.values()].some(t=>t.simplified))
  }
  const visible=new Set()
  base.on('tileload tileerror',({tile})=>{visible.add(tile)})
  base.on('tileunload',({tile})=>{
   tile.discarded=true
   visible.delete(tile)
  })
  base.on('load',update)
  map.on('moveend',update)
 }
 function setup(el,center,zoom){
  const map=L.map(el,{zoomControl:false,attributionControl:false,zoomSnap:.1,zoomDelta:1,
    touchZoom:true,boxZoom:false,scrollWheelZoom:true,maxBoundsViscosity:1,inertia:el.id!=='pickMap',
    fadeAnimation:false,zoomAnimation:false,markerZoomAnimation:false,bounceAtZoomLimits:false,
    maxZoom:18,minZoom:Math.max(1,Math.ceil(Math.log2(Math.max(el.clientWidth,el.clientHeight)/256)*10)/10),
    maxBounds:[[-85.051128, -180],[85.051128,180]]})
  el.classList.remove('simplified')
  const base=new Streets({tileSize:512,maxNativeZoom:15,minNativeZoom:1,noWrap:true,keepBuffer:0,updateWhenZooming:false})
  addLabels(map,base,el.id==='pickMap')
  base.addTo(map)
  if(center)map.setView(center,zoom,{animate:false})
  const frame=el.parentNode
  const plus=frame.querySelector('[data-zoom="in"]'),minus=frame.querySelector('[data-zoom="out"]')
  plus.onclick=()=>{
   // Keep a visible footprint on screen when a centre zoom would lose all of them.
   const center=map.getSize().divideBy(2),target=Math.min(map.getZoom()+1,map.getMaxZoom())
   const scale=map.getZoomScale(target)
   const anchors=[]
   map.eachLayer(m=>{
    if(!(m instanceof L.Marker)||!m.options.interactive||!map.getBounds().contains(m.getLatLng()))return
    const delta=map.latLngToContainerPoint(m.getLatLng()).subtract(center)
    anchors.push({at:m.getLatLng(),distance:delta.distanceTo([0,0]),inside:
     Math.abs(delta.x)*scale<center.x-27&&Math.abs(delta.y)*scale<center.y-54})
   })
   const pivot=anchors.length&&!anchors.some(a=>a.inside)?anchors.sort((a,b)=>a.distance-b.distance)[0].at:map.getCenter()
   map.setView(pivot,target,{animate:false})
  }
  minus.onclick=()=>map.zoomOut(1,{animate:false})
  const setButtons=()=>{
   plus.disabled=map.getZoom()>=map.getMaxZoom()
   minus.disabled=map.getZoom()<=map.getMinZoom()
  }
  map.on('zoomend',setButtons)
  setButtons()
  return map
 }
 // Arrange a separate light for every screening, in screen pixels only.
 // The geographical anchor never moves as the number of visits grows.
 function lights(n){
  const span=Math.min(20,7.25*Math.pow(n-1,.40))
  const dots=[]
  for(let i=0;i<n;i++){
   const a=2.399963*i-1.34,r=n===1?0:span*Math.sqrt(i/(n-1))
   const x=24+Math.cos(a)*r,y=24+Math.sin(a)*r
   const size=n===1?3.35:Math.max(.55,Math.min(2.8,12/Math.sqrt(n)))
   dots.push('<circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="'+size.toFixed(2)+'" fill="'+(i%4?'#ffd498':'#fff0ce')+'"/>')
  }
  return {span,svg:'<svg viewBox="0 0 48 48" aria-hidden="true" width="48" height="48">'+dots.join('')+'</svg>'}
 }
 const captions={m207:'正佳飞扬',m209:'中华广场',m7256:'乐峰飞扬',m16769:'万胜围万达',m234:'和平影都',m220:'曹杨影城',m41965:'华夏 · 剑桥郡'}
 function caption(venue){
  if(captions[venue.code])return captions[venue.code]
  const name=venue.name
  if(name.length<=8)return name
  const short=name.replace(/IMAX|CINITY|LED|激光|巨幕|国际|电影城|电影院|影城|影院/gi,'')
   .replace(/[（(]/g,' · ').replace(/[）)]/g,'').replace(/店$/,'').replace(/\s+/g,' ').replace(/^[ ·]+|[ ·]+$/g,'')
  const label=short.length>=2?short:name
  return label.length>10?label.slice(0,9).replace(/[（(· ]+$/,'')+'…':label
 }
 function footprints(el,places,choose,fresh,focus,previous){
  const selected=places.find(p=>p.id===fresh)
  const home=places.filter(p=>p.city.replace(/市$/,'')==='广州')
  const map=setup(el)
  const layer=L.layerGroup().addTo(map)
  function fit(group=places,maxZoom=13.4){
   const tight=el.clientHeight<370
   const opts={paddingTopLeft:[52,tight?72:115],paddingBottomRight:[58,tight?55:96],maxZoom,animate:false}
   map.fitBounds(group.map(p=>p.at),opts)
  }
  function plot(){
   layer.clearLayers()
   const entries=[]
   const sorted=places.slice().sort((a,b)=>a.id-b.id)
   for(const p of sorted){
    const xy=map.latLngToContainerPoint(p.at)
    const close=entries.find(g=>xy.distanceTo(g.pos)<51)
    if(close){
     close.pos=close.pos.multiplyBy(close.members.length).add(xy).divideBy(close.members.length+1)
     close.members.push(p);close.n+=p.visits.length
    }else entries.push({pos:xy,members:[p],n:p.visits.length})
   }
   const size=map.getSize(),occupied=[]
   for(const g of entries){
    const multi=g.members.length>1,venue=g.members[0]
    if(g.pos.x<0||g.pos.x>size.x||g.pos.y<0||g.pos.y>size.y)continue
    const {svg,span}=lights(g.n)
    const cities=new Set(g.members.map(v=>v.city))
    const regional=map.getZoom()<10
    const title=regional?(cities.size===1?venue.city+' · ':'')+g.n+' 场':multi?g.members.length+' 家影院':venue.name
    const short=regional||multi?title:caption(venue)
    const glow=Math.round(48+span*2.35)
    const half=short.length*(regional?7.2:6.5)+4
    const shift=Math.round(Math.min(Math.max(g.pos.x,half+6),size.x-half-6)-g.pos.x)
    let label=''
    for(const sign of [1,-1]){
     const center=L.point(g.pos.x+shift,g.pos.y+sign*(span+18))
     const rect=L.bounds(center.subtract([half,9]),center.add([half,9]))
     if(center.y<50||center.y>size.y-35||occupied.some(b=>b.intersects(rect)))continue
     if(entries.some(other=>other!==g&&rect.pad(.35).contains(other.pos)))continue
     occupied.push(rect)
     label='<span class="caption '+(sign===-1?'above ':'')+(regional?'region':multi?'multi':'')+'" style="--below:'+(34+span)+'px;transform:translateX('+shift+'px)"></span>'
     break
    }
    const icon=L.divIcon({className:'beacon'+(g.members.some(p=>p.id===fresh)?' new':''),iconSize:[48,48],iconAnchor:[24,24],html:svg+label})
    const marker=L.marker(multi?map.containerPointToLatLng(g.pos):venue.at,{icon,riseOnHover:true,keyboard:true,autoPanOnFocus:false})
    marker.on('click',()=>{
     if(regional)fit(g.members)
     else if(multi&&map.getZoom()<17.9)fit(g.members,18)
     else choose(g.members)
    }).addTo(layer)
    const button=marker.getElement()
    button.style.setProperty('--halo',glow+'px')
    button.setAttribute('aria-label',regional?title+'，放大查看':title+'，'+g.n+' 场电影')
    if(label)button.querySelector('.caption').textContent=short
   }
   fresh=null
  }
  if(!places.length)map.setView([23.114,113.315],11.9)
  else if(focus&&selected)map.setView(selected.at,15)
  else if(previous&&selected&&previous.zoom>=12&&previous.bounds.pad(-.12).contains(selected.at)){
   map.setView(previous.center,previous.zoom)
  }else if(selected)map.setView(selected.at,13.4)
  else fit(home.length?home:places)
  plot()
  map.on('moveend',plot)
  let size=map.getSize()
  const resize=new ResizeObserver(()=>{
   if(size.x===el.clientWidth&&size.y===el.clientHeight)return
   map.invalidateSize({animate:false})
   size=map.getSize()
   plot()
  })
  resize.observe(el)
  return {
   view(){return {center:map.getCenter(),bounds:map.getBounds(),zoom:map.getZoom()}},
   remove(){
    resize.disconnect()
    map.remove()
    // A delayed moveend after rotation must not redraw a detached map.
    map.off()
   }
  }
 }
 return {setup,footprints}
})()
