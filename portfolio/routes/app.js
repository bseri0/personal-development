const R=window.ROUTES,$=id=>document.getElementById(id),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),uniq=a=>[...new Set(a)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),mi=n=>n.toFixed(1)+' mi',hrs=m=>(m/60).toFixed(1)+' hr';
const dayName=(d,o)=>new Date(d+'T12:00').toLocaleDateString('en-US',o),clock=s=>new Date(2026,0,1,0,0,s).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const days=uniq(R.trips.map(t=>t.day)),vans=uniq(R.trips.map(t=>t.van)).sort(),total=k=>sum(R.trips,t=>t[k].miles);
const customers=sum(R.trips,t=>t.actual.order.length-2),odd=R.trips.flatMap(t=>t.stops).filter(s=>!s.name).length;
$('head').textContent=`Same stops, ${Math.round(100*(1-total('better')/total('actual')))}% fewer miles.`;
$('lede').textContent=`Three vans made ${customers} customer stops in a week. In a better order, the same stops take ${Math.round(total('better'))} miles instead of ${Math.round(total('actual'))}. Pick a day and a van to compare.`;
// Open on the trip with the most to gain.
const first=[...R.trips].sort((a,b)=>(b.actual.miles-b.better.miles)-(a.actual.miles-a.better.miles))[0];
const at={day:first.day,van:first.van,view:'driven'};
const map=L.map('map',{preferCanvas:true,scrollWheelZoom:false,zoomSnap:.25,minZoom:10,maxZoom:17});
map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>').addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
map.on('focus',()=>map.scrollWheelZoom.enable());map.on('blur',()=>map.scrollWheelZoom.disable());
const color=v=>{const e=document.createElement('i');e.style.color=`var(${v})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
const base=L.layerGroup().addTo(map),over=L.layerGroup().addTo(map);let van,timer;
function drawStreets(){base.clearLayers();for(const w of[0,1,2,3])L.polyline(R.streets.filter(s=>s[0]===w).map(s=>s[1]),{color:color(w>1?'--soft':'--rule'),opacity:w>1?.55:1,weight:[1,1.6,1.8,3][w],interactive:false}).addTo(base)}
function buttons(id,list,key){$(id).insertAdjacentHTML('beforeend',list.map(([v,t])=>`<button data-v="${v}">${t}</button>`).join(''));$(id).onclick=e=>{const b=e.target.closest('button');if(b){at[key]=b.dataset.v;show(key!=='view')}}}
buttons('days',days.map(d=>[d,dayName(d,{weekday:'short'})]),'day');buttons('vans',vans.map(v=>[v,v]),'van');buttons('views',[['driven','As driven'],['better','Better order']],'view');
function show(fit){stopPlay();const t=R.trips.find(t=>t.day===at.day&&t.van===at.van),driven=at.view==='driven';over.clearLayers();
 for(const[id,k]of[['days','day'],['vans','van'],['views','view']])document.querySelectorAll(`#${id} button`).forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===at[k]));
 const line=driven?t.track.map(p=>[p[0],p[1]]):t.better.line;
 L.polyline(line,{color:color('--white'),weight:8,opacity:.9,interactive:false}).addTo(over);L.polyline(line,{color:driven?color('--line2'):color('--line'),weight:4,interactive:false}).addTo(over);
 const known=Object.fromEntries(t.stops.filter(s=>s.name).map(s=>[s.name,s]));let n=0;
 const list=driven?t.stops.map(s=>({...s,label:s.name?++n:'?'})):t.better.order.slice(1,-1).map((c,i)=>({...known[c],label:i+1}));
 const tag=(p,cls,text,tip)=>L.marker(p,{icon:L.divIcon({className:'',html:`<div class="n ${cls}">${text}</div>`,iconSize:cls==='shop'?[52,26]:[26,26],iconAnchor:cls==='shop'?[26,40]:[13,13]}),keyboard:false}).bindTooltip(tip).addTo(over);
 tag(R.shop,'shop','Shop','Start and finish');
 list.forEach(s=>tag(s.at,s.name?at.view:'odd',s.label,s.name?`${esc(s.name)}, ${s.min} min`:`Unplanned stop, ${s.min} min`));
 $('tname').textContent=`${at.van}, ${dayName(at.day,{weekday:'long'})}`;
 const saved=t.actual.miles-t.better.miles,extra=t.gps_miles-t.actual.miles;
 $('ttext').textContent=driven?`${mi(t.actual.miles)} between customers, about ${Math.round(t.actual.min)} minutes of driving.${t.unknown_min?` An unplanned stop added more.`:''}`:saved<.05?`This day was already in the best order: ${mi(t.better.miles)}.`:`${mi(t.better.miles)} for the same stops. That's ${mi(saved)} and about ${Math.round(t.actual.min-t.better.min)} minutes less driving.`;
 $('stops').innerHTML=list.map(s=>`<li><span class="n ${s.name?at.view:'odd'}">${s.label}</span><span>${s.name?esc(s.name):'Unplanned stop'}<small>${driven?`${clock(s.arrive*60)}, `:''}${s.min} min${s.idle>=5?`, engine on for ${s.idle}`:''}</small></span></li>`).join('');
 $('play').hidden=!driven;$('play').style.display=driven?'':'none';van=null;
 if(driven){const r=$('time');r.min=t.track[0][2];r.max=t.track.at(-1)[2];r.step=15;r.value=r.min;van=L.marker(t.track[0],{icon:L.divIcon({className:'',html:'<div class="van"></div>',iconSize:[18,18]}),zIndexOffset:999,interactive:false}).addTo(over);move()}
 if(fit)map.fitBounds(L.latLngBounds([...line,...t.better.line,...t.track.map(p=>[p[0],p[1]])]),{padding:[26,26],animate:false})}
function move(){if(!van)return;const s=+$('time').value,k=R.trips.find(t=>t.day===at.day&&t.van===at.van).track;let lo=0,hi=k.length-1;while(lo<hi){const m=lo+hi+1>>1;k[m][2]<=s?lo=m:hi=m-1}van.setLatLng([k[lo][0],k[lo][1]]);$('clock').textContent=clock(s)}
function stopPlay(){clearInterval(timer);timer=0;$('go').textContent='Play the day'}
$('time').oninput=()=>{stopPlay();move()};
$('go').onclick=()=>{if(timer)return stopPlay();const r=$('time');if(+r.value>=+r.max)r.value=r.min;$('go').textContent='Pause';timer=setInterval(()=>{r.value=+r.value+60;move();if(+r.value>=+r.max)stopPlay()},50)};
const rows=vans.map(v=>{const t=R.trips.filter(t=>t.van===v),s=f=>sum(t,f);return[v,s(x=>x.actual.miles),s(x=>x.better.miles),s(x=>x.drive_min),s(x=>x.stop_min),s(x=>x.idle_min),t.flatMap(x=>x.stops).filter(x=>!x.name).length]});
const all=['All vans',...[1,2,3,4,5,6].map(i=>sum(rows,r=>r[i]))],row=(r,b)=>`<tr><td>${b}${r[0]}</td>${[mi(r[1]),mi(r[2]),hrs(r[3]),hrs(r[4]),hrs(r[5]),r[6]].map(c=>`<td class="num">${b}${c}</td>`).join('')}</tr>`;
$('week').innerHTML='<tr><th>Van</th>'+['Miles between stops','Better order','Driving','At customers','Engine running while parked','Unplanned stops'].map(h=>`<th class="num">${h}</th>`).join('')+'</tr>'+rows.map(r=>row(r,'')).join('')+row(all,'<b>');
const bad=sum(Object.values(R.set_aside),x=>x);
$('quality').textContent=`Before any of this, ${bad} of ${R.pings.toLocaleString()} GPS rows were set aside: ${R.set_aside['Sent twice']} sent twice, ${R.set_aside['No position']} with no position and ${R.set_aside['Impossible jump']} that jumped impossibly far.`;
drawStreets();show(true);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{drawStreets();show(false)});
let w=innerWidth;addEventListener('resize',()=>{if(innerWidth!==w){w=innerWidth;map.invalidateSize();show(true)}});
