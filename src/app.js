const input=document.querySelector('#files');
const list=document.querySelector('#activity-list');
const notice=document.querySelector('#notice');
const map=document.querySelector('#route-map');
const empty=document.querySelector('#map-empty');
let activities=[];
const $=id=>document.getElementById(id);
const rad=x=>x*Math.PI/180;
const monthNames=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
const monthFull=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const haversine=(a,b)=>{
  const d1=rad(b.lat-a.lat),d2=rad(b.lon-a.lon);
  const v=Math.sin(d1/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(d2/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(v),Math.sqrt(1-v));
};
function parseGPX(xml,name){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('XML no válido');
  const nodes=[...doc.getElementsByTagNameNS('*','trkpt'),...doc.getElementsByTagNameNS('*','rtept')];
  const pts=nodes.map(p=>({
    lat:Number(p.getAttribute('lat')),lon:Number(p.getAttribute('lon')),
    ele:Number(p.getElementsByTagNameNS('*','ele')[0]?.textContent||0),
    time:p.getElementsByTagNameNS('*','time')[0]?.textContent||''
  })).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon));
  if(pts.length<2)throw Error('No contiene suficientes puntos GPS');
  let meters=0,up=0;
  for(let i=1;i<pts.length;i++){meters+=haversine(pts[i-1],pts[i]);up+=Math.max(0,pts[i].ele-pts[i-1].ele);}
  const dates=pts.map(p=>Date.parse(p.time)).filter(Number.isFinite);
  const metaTime=Date.parse(doc.getElementsByTagNameNS('*','time')[0]?.textContent||'');
  const timestamp=dates.length?dates[0]:(Number.isFinite(metaTime)?metaTime:null);
  const t0=dates.length?Math.min(...dates):NaN,t1=dates.length?Math.max(...dates):NaN;
  const seconds=Number.isFinite(t0)&&Number.isFinite(t1)&&t1>t0?(t1-t0)/1000:0;
  return{name,pts,meters,up,seconds,timestamp};
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function formatKm(m){return (m/1000).toFixed(2);}
function render(){
  const km=activities.reduce((s,a)=>s+a.meters,0)/1000;
  const sec=activities.reduce((s,a)=>s+a.seconds,0);
  const up=activities.reduce((s,a)=>s+a.up,0);
  $('distance').innerHTML=km.toFixed(2)+' <small>km</small>';
  $('activities').textContent=activities.length;
  $('duration').innerHTML=(sec/3600).toFixed(1)+' <small>h</small>';
  $('elevation').innerHTML=Math.round(up)+' <small>m</small>';
  $('route-count').textContent=activities.length+' rutas';
  $('clear').disabled=!activities.length;
  list.innerHTML=activities.map(a=>`<div class="activity"><span>${esc(a.name)}<br><small>${a.pts.length.toLocaleString('es')} puntos GPS</small></span><b>${formatKm(a.meters)} km</b></div>`).join('');
  notice.textContent=activities.length?`${activities.length} actividad(es) importada(s). Estadísticas calculadas a partir de los puntos GPS.`:'Aún no has importado actividades. Puedes seleccionar varios GPX a la vez.';
  drawMap();updateVideoControls();
}
function drawMap(){
  if(!activities.length){map.hidden=true;empty.hidden=false;return;}
  map.hidden=false;empty.hidden=true;
  const all=activities.flatMap(a=>a.pts);
  const minLat=Math.min(...all.map(p=>p.lat)),maxLat=Math.max(...all.map(p=>p.lat));
  const minLon=Math.min(...all.map(p=>p.lon)),maxLon=Math.max(...all.map(p=>p.lon));
  const dx=maxLon-minLon||.0001,dy=maxLat-minLat||.0001;
  map.innerHTML='';
  for(const a of activities){
    const points=a.pts.map(p=>`${35+(p.lon-minLon)/dx*930},${485-(p.lat-minLat)/dy*450}`).join(' ');
    const pl=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    pl.setAttribute('points',points);pl.setAttribute('fill','none');pl.setAttribute('stroke','#ed873f');
    pl.setAttribute('stroke-width','2.5');pl.setAttribute('stroke-linecap','round');pl.setAttribute('stroke-linejoin','round');
    map.appendChild(pl);
  }
}
function groupedByMonth(year){
  const groups=Array.from({length:12},()=>[]);
  for(const activity of activities){
    const time=activity.timestamp;
    if(time===null)continue;
    const d=new Date(time);
    if(d.getFullYear()===year)groups[d.getMonth()].push(activity);
  }
  return groups;
}
function availableYears(){
  const years=activities.map(a=>a.timestamp===null?null:new Date(a.timestamp).getFullYear()).filter(Boolean);
  return [...new Set(years)].sort((a,b)=>b-a);
}
function updateVideoControls(){
  const years=availableYears();
  const yearSelect=$('video-year');
  const old=Number(yearSelect.value);
  yearSelect.innerHTML='';
  if(!years.length){
    const option=document.createElement('option');option.value=String(new Date().getFullYear());option.textContent=String(new Date().getFullYear())+' · fechas GPX no detectadas';
    yearSelect.append(option);
  }else{
    years.forEach(y=>{const o=document.createElement('option');o.value=String(y);o.textContent=String(y);yearSelect.append(o);});
    if(years.includes(old))yearSelect.value=String(old);
  }
  const ready=activities.length>0;
  $('preview-video').disabled=!ready;$('export-video').disabled=!ready;
  $('video-status').textContent=ready?'Listo para crear tu resumen. Las actividades sin fecha GPS no aparecerán agrupadas por mes.':'Importa tus archivos GPX para habilitar el estudio.';
}
const canvas=$('recap-canvas'),ctx=canvas.getContext('2d');
let previewRAF=null,exporting=false;
function setupCanvas(){
  const portrait=$('video-format').value==='portrait';
  canvas.width=portrait?540:960;canvas.height=portrait?960:540;
}
function ease(t){return 1-Math.pow(1-t,3);}
function fitPoints(points,box){
  if(!points.length)return [];
  const lats=points.map(p=>p.lat),lons=points.map(p=>p.lon);
  const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLon=Math.min(...lons),maxLon=Math.max(...lons);
  const dx=maxLon-minLon||.0001,dy=maxLat-minLat||.0001;
  const scale=Math.min(box.w/dx,box.h/dy);
  const w=dx*scale,h=dy*scale,ox=box.x+(box.w-w)/2,oy=box.y+(box.h-h)/2;
  return points.map(p=>({x:ox+(p.lon-minLon)*scale,y:oy+h-(p.lat-minLat)*scale}));
}
function roundedRect(c,x,y,w,h,r){
  c.beginPath();c.roundRect(x,y,w,h,r);
}
function drawRoute(c,pts,box,progress,color='#22221f',width=1.4){
  const coords=fitPoints(pts,box);if(coords.length<2)return;
  const end=Math.max(2,Math.floor((coords.length-1)*Math.max(0,Math.min(1,progress)))+1);
  c.save();c.beginPath();c.rect(box.x,box.y,box.w,box.h);c.clip();
  c.beginPath();c.moveTo(coords[0].x,coords[0].y);
  for(let i=1;i<end;i++)c.lineTo(coords[i].x,coords[i].y);
  c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();c.restore();
}
function drawMonthlyScene(year,t){
  const W=canvas.width,H=canvas.height,portrait=H>W;
  ctx.fillStyle='#eeeade';ctx.fillRect(0,0,W,H);
  const pad=portrait?28:42;
  ctx.fillStyle='#171714';ctx.font=`700 ${portrait?22:26}px Arial`;ctx.fillText(String(year),pad,pad+22);
  ctx.fillStyle='#77756d';ctx.font=`${portrait?9:12}px Arial`;ctx.textAlign='right';ctx.fillText('RUNARCHIVE  /  YEAR IN MOTION',W-pad,pad+20);ctx.textAlign='left';
  const groups=groupedByMonth(year);
  const top=portrait?pad+62:pad+64;
  const bottom=H-(portrait?185:132);
  const gap=portrait?14:18;
  const cols=3,rows=4;
  const cellW=(W-pad*2-gap*(cols-1))/cols,cellH=(bottom-top-gap*(rows-1))/rows;
  const activeIndex=Math.min(11,Math.floor(t*12));
  for(let i=0;i<12;i++){
    const col=i%3,row=Math.floor(i/3),x=pad+col*(cellW+gap),y=top+row*(cellH+gap);
    const delay=i/12,local=Math.max(0,Math.min(1,(t-delay)*12));
    ctx.fillStyle='#25241f';ctx.font=`700 ${portrait?11:13}px Arial`;ctx.fillText(monthNames[i],x,y+10);
    ctx.strokeStyle='#d2cec2';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y+18);ctx.lineTo(x+cellW,y+18);ctx.stroke();
    const routeBox={x:x+3,y:y+25,w:cellW-6,h:cellH-42};
    if(groups[i].length){
      const monthPts=groups[i].flatMap(a=>a.pts);
      drawRoute(ctx,monthPts,routeBox,ease(local),'#292821',portrait?0.75:1);
    }else{
      ctx.fillStyle='#b6b1a5';ctx.font=`${portrait?8:10}px Arial`;ctx.fillText('SIN ACTIVIDAD',x+3,y+43);
    }
    const km=groups[i].reduce((s,a)=>s+a.meters,0)/1000;
    ctx.fillStyle='#77746b';ctx.font=`${portrait?8:10}px Arial`;ctx.fillText(km?km.toFixed(1)+' KM':'—',x,y+cellH-7);
    if(i===activeIndex&&t<1){
      ctx.strokeStyle='#d87937';ctx.lineWidth=1.6;roundedRect(ctx,x-4,y-4,cellW+8,cellH+4,5);ctx.stroke();
    }
  }
  const total=activities.filter(a=>a.timestamp!==null&&new Date(a.timestamp).getFullYear()===year);
  const totalKm=total.reduce((s,a)=>s+a.meters,0)/1000;
  const totalHours=total.reduce((s,a)=>s+a.seconds,0)/3600;
  const statsY=H-(portrait?122:88);
  ctx.fillStyle='#11110f';ctx.font=`900 ${portrait?57:64}px Arial`;ctx.fillText(Math.round(totalKm).toLocaleString('en-US'),pad,statsY);
  ctx.font=`700 ${portrait?15:18}px Arial`;ctx.fillText('KM',pad+(portrait?155:180),statsY-5);
  ctx.fillStyle='#444139';ctx.font=`${portrait?10:12}px Arial`;
  ctx.fillText(`${total.length} ACTIVIDADES`,pad,statsY+25);
  ctx.fillText(`${Math.round(totalHours)} HORAS`,pad+(portrait?150:190),statsY+25);
  ctx.textAlign='right';ctx.fillText('YOUR RUNNING HISTORY. YOUR STORY.',W-pad,H-25);ctx.textAlign='left';
}
function projectGlobe(lat,lon,rotation){
  const la=rad(lat),lo=rad(lon+rotation);
  const x=Math.cos(la)*Math.sin(lo),y=Math.sin(la),z=Math.cos(la)*Math.cos(lo);
  return {x,y,z,visible:z>-.05};
}
function drawGlobeScene(year,t){
  const W=canvas.width,H=canvas.height,portrait=H>W;
  ctx.fillStyle='#111a18';ctx.fillRect(0,0,W,H);
  const cx=W/2,cy=portrait?H*.47:H*.52,r=Math.min(W*(portrait?.39:.29),H*(portrait?.31:.43));
  ctx.fillStyle='#e9e5d9';ctx.font=`700 ${portrait?20:25}px Arial`;ctx.fillText(String(year),32,45);
  ctx.fillStyle='#8d9a90';ctx.font=`${portrait?9:11}px Arial`;ctx.textAlign='right';ctx.fillText('RUNARCHIVE  /  THE WORLD IS YOURS',W-32,43);ctx.textAlign='left';
  const entrance=ease(Math.min(1,t*2.5));
  ctx.save();
  ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle='#1d2b28';ctx.fill();
  ctx.strokeStyle='#65766c';ctx.lineWidth=1.2;ctx.stroke();
  ctx.beginPath();ctx.arc(cx,cy,r*.72,0,Math.PI*2);ctx.strokeStyle='#60726855';ctx.stroke();
  ctx.beginPath();ctx.ellipse(cx,cy,r*.43,r,0,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(cx,cy,r*.76,r,0,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(cx,cy,r,r*.36,0,0,Math.PI*2);ctx.stroke();
  const all=activities.filter(a=>a.timestamp!==null&&new Date(a.timestamp).getFullYear()===year);
  const flat=all.flatMap(a=>a.pts);
  const step=Math.max(1,Math.floor(flat.length/5000));
  for(const a of all){
    ctx.beginPath();let started=false;
    for(let i=0;i<a.pts.length;i+=Math.max(1,Math.floor(a.pts.length/500))){
      const p=projectGlobe(a.pts[i].lat,a.pts[i].lon,(t*55)%360);
      if(!p.visible){started=false;continue;}
      const px=cx+p.x*r*.96,py=cy-p.y*r*.96;
      if(!started){ctx.moveTo(px,py);started=true;}else ctx.lineTo(px,py);
    }
    ctx.strokeStyle='#e17d3c';ctx.globalAlpha=.2+.75*entrance;ctx.lineWidth=portrait?1:1.4;ctx.stroke();
  }
  ctx.globalAlpha=1;
  ctx.restore();
  const totalKm=all.reduce((s,a)=>s+a.meters,0)/1000;
  const statY=portrait?H*.83:H*.88;
  ctx.textAlign='center';ctx.fillStyle='#f0ede4';ctx.font=`900 ${portrait?53:58}px Arial`;ctx.fillText(Math.round(totalKm).toLocaleString('en-US'),cx,statY);
  ctx.fillStyle='#e17d3c';ctx.font=`700 ${portrait?15:17}px Arial`;ctx.fillText('KILÓMETROS RECORRIDOS',cx,statY+27);
  ctx.fillStyle='#aab5ac';ctx.font=`${portrait?11:13}px Arial`;ctx.fillText(`${all.length} ACTIVIDADES  ·  ${Math.round(all.reduce((s,a)=>s+a.seconds,0)/3600)} HORAS`,cx,statY+53);
  ctx.fillStyle='#8d9a90';ctx.font=`${portrait?9:11}px Arial`;ctx.fillText('YOUR RUNNING HISTORY. YOUR STORY.',cx,H-28);
  ctx.textAlign='left';
}
function renderFrame(seconds,totalSeconds,year){
  const split=totalSeconds*.58;
  if(seconds<split)drawMonthlyScene(year,seconds/split);
  else drawGlobeScene(year,(seconds-split)/(totalSeconds-split));
}
function stopPreview(){
  if(previewRAF)cancelAnimationFrame(previewRAF);
  previewRAF=null;
}
function startPreview(){
  if(!activities.length)return;
  stopPreview();setupCanvas();
  $('preview-overlay').hidden=true;
  const year=Number($('video-year').value)||new Date().getFullYear();
  const duration=18,start=performance.now();
  const frame=now=>{
    const elapsed=Math.min(duration,(now-start)/1000);
    renderFrame(elapsed,duration,year);
    if(elapsed<duration)previewRAF=requestAnimationFrame(frame);
    else previewRAF=null;
  };
  previewRAF=requestAnimationFrame(frame);
}
function supportedMime(){
  const types=['video/mp4;codecs=h264','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
  return types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||'';
}
async function exportVideo(){
  if(exporting||!activities.length)return;
  if(!canvas.captureStream||!window.MediaRecorder){
    $('video-status').textContent='Tu navegador no permite grabar el video directamente. Prueba con Chrome o Edge actualizado.';
    return;
  }
  stopPreview();setupCanvas();
  const mime=supportedMime();
  if(!mime){$('video-status').textContent='Este navegador no ofrece un formato de grabación compatible.';return;}
  const year=Number($('video-year').value)||new Date().getFullYear();
  const total=18,fps=30,stream=canvas.captureStream(fps);
  let recorder;
  const chunks=[];
  try{
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});
  }catch(e){
    $('video-status').textContent='No se pudo iniciar el exportador de video en este navegador.';return;
  }
  exporting=true;$('export-video').disabled=true;$('preview-video').disabled=true;
  $('video-status').textContent='Preparando animación…';
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>{$('video-status').textContent='Ocurrió un error durante la grabación.';exporting=false;updateVideoControls();};
  recorder.onstop=()=>{
    const blob=new Blob(chunks,{type:mime});
    const ext=mime.includes('mp4')?'mp4':'webm';
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=`RUNARCHIVE-${year}.${ext}`;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    stream.getTracks().forEach(track=>track.stop());
    exporting=false;updateVideoControls();
    $('video-status').textContent=`Video generado: RUNARCHIVE-${year}.${ext}.`;
  };
  recorder.start(250);
  const start=performance.now();
  const draw=now=>{
    const elapsed=Math.min(total,(now-start)/1000);
    renderFrame(elapsed,total,year);
    $('video-status').textContent=`Generando video… ${Math.round(elapsed/total*100)}%`;
    if(elapsed<total)requestAnimationFrame(draw);
    else setTimeout(()=>recorder.state==='recording'&&recorder.stop(),250);
  };
  requestAnimationFrame(draw);
}
input.addEventListener('change',async e=>{
  const files=[...e.target.files];notice.textContent=`Procesando ${files.length} archivo(s)…`;
  let ok=0,errors=[];
  for(const f of files){
    try{activities.push(parseGPX(await f.text(),f.name));ok++;}
    catch(err){errors.push(`${f.name}: ${err.message}`);}
  }
  render();
  notice.textContent=`${ok} actividad(es) importada(s). ${errors.length?'Errores: '+errors.join(' · '):'Todo listo.'}`;
  input.value='';
});
$('clear').addEventListener('click',()=>{activities=[];render();ctx.clearRect(0,0,canvas.width,canvas.height);$('preview-overlay').hidden=false;});
$('preview-video').addEventListener('click',startPreview);
$('export-video').addEventListener('click',exportVideo);
$('video-format').addEventListener('change',()=>{setupCanvas();$('preview-overlay').hidden=false;});
$('video-year').addEventListener('change',()=>{$('preview-overlay').hidden=false;});
setupCanvas();
