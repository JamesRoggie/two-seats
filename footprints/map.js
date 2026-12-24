// Two local OpenFreeMap extracts. Leaflet zoom 13 uses 512px tiles at source zoom 12.
const Atlas=(()=>{
 const cities={
  广州:{tiles:[3336,1777,3338,1778],center:[23.119,113.308]},
  上海:{tiles:[3429,1673,3431,1675],center:[31.229,121.48]}
 }
 const cache=new Map()
 const paintOrder=['landcover','park','landuse','waterway','water','transportation']
 async function vectorTile(x,y){
  const key=x+'-'+y
  if(!cache.has(key))cache.set(key,fetch('maps/'+key+'.pbf').then(async r=>{
   if(!r.ok)throw Error('Map unavailable')
   return new MapTile.VectorTile(new MapTile.Pbf(await r.arrayBuffer()))
  }).catch(e=>{cache.delete(key);throw e}))
  return cache.get(key)
 }
 function streets(canvas,tile){
  const ctx=canvas.getContext('2d')
  const px=canvas.width/512
  ctx.scale(px,px)
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.fillStyle='#11151c'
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
    if(name==='water')color='#1f384e'
    if(name==='transportation'){
     if(!Object.hasOwn(roadStyles,k))continue
     ;[color,width]=roadStyles[k]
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
     ctx.strokeStyle=color;ctx.lineWidth=width
     ctx.stroke(path)
    }
   }
  }
 }
 const Streets=L.GridLayer.extend({
  createTile(coords,done){
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=512*Math.min(3,Math.ceil(devicePixelRatio||1))
   // A zoom or a new selection can replace the tile before its data arrives.
   vectorTile(coords.x,coords.y).then(tile=>{
    if(canvas.discarded||!this._map)return
    try{
     streets(canvas,tile)
     canvas.vectorData=tile
    }catch(err){done(err,canvas);return}
    done(null,canvas)
   },err=>{if(!canvas.discarded&&this._map)done(err,canvas)})
   return canvas
  }
 })
 // Use the names in the same map data for orientation, prioritizing cinema lights.
 function addLabels(map,base,picking){
  const labels=L.layerGroup().addTo(map),candidateCache=new WeakMap()
  function candidates(tile,x,y){
   if(candidateCache.has(tile))return candidateCache.get(tile)
   const list=[]
   for(const key of ['waterway','transportation_name']){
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
      list.push({name,river,angle,len,at:map.unproject(point,13)})
     }
    }
   }
   candidateCache.set(tile,list)
   return list
  }
  function update(){
   labels.clearLayers()
   if(!picking&&map.getZoom()<14.3)return
   const options=[],size=map.getSize(),seen=new Set()
   const exclude=picking?[size.divideBy(2)]:[]
   map.eachLayer(l=>{if(l instanceof L.Marker&&l.options.interactive)exclude.push(map.latLngToContainerPoint(l.getLatLng()))})
   for(const {tile,x,y} of visible.values())options.push(...candidates(tile,x,y))
   options.sort((a,b)=>Number(b.river)-Number(a.river)||b.len-a.len)
   for(const {name,at,len,angle,river} of options){
    if(seen.has(name)||len*map.getZoomScale(map.getZoom(),13)<name.length*12)continue
    const point=map.latLngToContainerPoint(at)
    if(point.x<31||point.y<15||point.x>size.x-31||point.y>size.y-15)continue
    if(exclude.some(p=>p.distanceTo(point)<(picking?56:80)))continue
    exclude.push(point);seen.add(name)
    const span=document.createElement('span')
    span.textContent=name
    span.style.transform='rotate('+angle+'deg)'
    const icon=L.divIcon({className:'roadLabel'+(river?' water':''),html:span,iconSize:[0,0]})
    L.marker(at,{icon,interactive:false,keyboard:false,pane:'overlayPane'}).addTo(labels)
   }
  }
  const visible=new Map()
  base.on('tileload',({tile,coords:{x,y}})=>{
   if(tile.vectorData)visible.set(x+'-'+y,{x,y,tile:tile.vectorData})
  })
  base.on('tileunload',({tile,coords:{x,y}})=>{
   tile.discarded=true
   visible.delete(x+'-'+y)
  })
  base.on('load',update)
  map.on('moveend',update)
 }
 function setup(el,city,center,zoom=13.5){
  const config=cities[city], [x,y,x2,y2]=config.tiles
  const map=L.map(el,{zoomControl:false,attributionControl:false,zoomSnap:.1,zoomDelta:.6,
    touchZoom:true,boxZoom:false,scrollWheelZoom:false,maxBoundsViscosity:1,
    fadeAnimation:false,zoomAnimation:false,markerZoomAnimation:false,
    maxZoom:16,minZoom:13,worldCopyJump:false})
  const corner=(x,y)=>map.unproject([x*512,y*512],13)
  const bounds=L.latLngBounds(corner(x,y),corner(x2,y2))
  map.setMaxBounds(bounds)
  map.setView(center||config.center,zoom)
  delete el.dataset.error
  const base=new Streets({tileSize:512,maxNativeZoom:13,minNativeZoom:13,noWrap:true,bounds,keepBuffer:0})
   .on('tileerror',()=>{el.dataset.error='1'})
  addLabels(map,base,el.id==='pickMap')
  base.addTo(map)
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
 function footprints(el,city,places,choose,fresh,focus){
  const selected=places.find(p=>p.id===fresh)
  const map=focus?setup(el,city,selected.at,14.5):setup(el,city)
  const layer=L.layerGroup().addTo(map)
  function fit(){
   if(!places.length)return
   const opts={paddingTopLeft:[60,94],paddingBottomRight:[60,81],maxZoom:14.3,animate:false}
   if(places.length===1)map.setView(places[0].at,14.2,opts)
   else map.fitBounds(places.map(p=>p.at),opts)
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
    const title=multi?g.members.length+' 家影院':venue.name
    const short=title.length>10?title.slice(0,9)+'…':title
    const glow=Math.round(48+span*2.35)
    const half=short.length*6.5+4
    const shift=Math.round(Math.min(Math.max(g.pos.x,half+6),size.x-half-6)-g.pos.x)
    let label=''
    for(const sign of [1,-1]){
     const center=L.point(g.pos.x+shift,g.pos.y+sign*(span+18))
     const rect=L.bounds(center.subtract([half,9]),center.add([half,9]))
     if(center.y<50||center.y>size.y-35||occupied.some(b=>b.intersects(rect)))continue
     if(entries.some(other=>other!==g&&rect.pad(.35).contains(other.pos)))continue
     occupied.push(rect)
     label='<span class="caption '+(sign===-1?'above ':'')+(multi?'multi':'')+'" style="--below:'+(34+span)+'px;transform:translateX('+shift+'px)"></span>'
     break
    }
    const icon=L.divIcon({className:'beacon'+(g.members.some(p=>p.id===fresh)?' new':''),iconSize:[48,48],iconAnchor:[24,24],html:svg+label})
    const marker=L.marker(multi?map.containerPointToLatLng(g.pos):venue.at,{icon,riseOnHover:true,keyboard:true,autoPanOnFocus:false})
    marker.on('click',()=>{
     if(multi&&map.getZoom()<15.9){
      map.fitBounds(g.members.map(p=>p.at),{padding:[80,80],maxZoom:16,animate:false})
     }else choose(g.members)
    }).addTo(layer)
    const button=marker.getElement()
    button.style.setProperty('--halo',glow+'px')
    button.setAttribute('aria-label',title+'，'+g.n+' 场电影')
    if(label)button.querySelector('.caption').textContent=short
   }
   fresh=null
  }
  if(!focus)fit()
  if(selected&&!focus){
   const xy=map.latLngToContainerPoint(selected.at),size=map.getSize()
   if(xy.x<32||xy.y<65||xy.x>size.x-32||xy.y>size.y-72)
    map.setView(selected.at,14.5,{animate:false})
  }
  plot()
  map.on('moveend',plot)
  let size=map.getSize()
  const resize=new ResizeObserver(()=>{
   if(size.x===el.clientWidth&&size.y===el.clientHeight)return
   map.invalidateSize({pan:false})
   size=map.getSize()
   fit()
   plot()
  })
  resize.observe(el)
  return {fit(){fit();plot()},remove(){resize.disconnect();map.remove()}}
 }
 return {setup,footprints,cities}
})()
