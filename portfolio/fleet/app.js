const F=window.FLEET,$=id=>document.getElementById(id),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const day=d=>new Date(d.slice(0,10)+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
const sign=v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1)+'%';
const METRICS={trim_pct:{name:'Fuel trim',sub:'Extra fuel the engine is adding, per trip',fmt:sign,pad:1.5},
 volts:{name:'Charging voltage',sub:'Average while running, per trip',fmt:v=>v.toFixed(1)+' V',pad:.15},
 coolant_c:{name:'Coolant temperature',sub:'Average once warm, per trip',fmt:v=>Math.round(v*9/5+32)+'\u00b0F',pad:1},
 idle_pct:{name:'Time spent idling',sub:'Share of each trip',fmt:v=>Math.round(v)+'%',pad:5}};
const flagsFor=id=>F.flags.filter(f=>f.vehicle_id===id);
const vans=F.vehicles.map(v=>{const mins=sum(v.trips,t=>t.minutes);return{...v,mins,gal:sum(v.trips,t=>t.idle_gal),idle:sum(v.trips,t=>t.idle_pct*t.minutes)/mins,flags:flagsFor(v.id)}});
const flagged=vans.filter(v=>v.flags.length),words=['No','One','Two','Three','Four','Five','Six'];
$('head').textContent=`${words[flagged.length]} of ${(words[vans.length]||String(vans.length)).toLowerCase()} vans ${flagged.length===1?'has':'have'} changed.`;
$('kpis').innerHTML=[[sum(vans,v=>v.trips.length),'trips over 12 weeks'],[F.rows.toLocaleString(),'rows read'],[sum(vans,v=>v.gal).toFixed(1)+' gal','burned while parked']].map(k=>`<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join('');
const says={trim_pct:f=>`Fuel trim has moved from about ${sign(f.baseline)} to ${sign(f.recent)}. A rise like this can come from an air leak, a dirty airflow sensor or weak fuel delivery. It's worth a look at the next service.`,
 volts:f=>`Charging voltage has fallen from about ${f.baseline.toFixed(1)} V to ${f.recent.toFixed(1)} V. The alternator, belt and battery connections are the first things to check.`,
 coolant_c:()=>'Warm running temperature has moved outside its normal range.'};
$('vans').innerHTML=vans.map(v=>`<button data-id="${v.id}" aria-pressed="false"><b>${v.id}</b>${v.flags.length?`<span class="chg">\u25b2 ${METRICS[v.flags[0].metric].name} changed</span>`:'<span class="fine">\u2713 No change</span>'}</button>`).join('');
$('vans').onclick=e=>{const b=e.target.closest('button');if(b)show(b.dataset.id)};
function show(id){const v=vans.find(x=>x.id===id);
 document.querySelectorAll('#vans button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===id));
 $('vname').textContent=id;
 $('vtext').textContent=v.flags.length?v.flags.map(f=>says[f.metric](f)+(f.since?` It was clear by ${day(f.since)}.`:'')).join(' '):`Recent trips match this van's own normal. It idled ${Math.round(v.idle)}% of its running time.`;
 $('charts').innerHTML='';for(const m in METRICS)chart(v,m);
 $('vtable').innerHTML='<tr><th>Trip</th>'+Object.values(METRICS).map(m=>`<th class="num">${m.name}</th>`).join('')+'</tr>'+v.trips.map(t=>`<tr><td>${day(t.d)}</td>`+Object.keys(METRICS).map(m=>`<td class="num">${t[m]==null?'n/a':METRICS[m].fmt(t[m])}</td>`).join('')+'</tr>').join('')}
function chart(v,m){const M=METRICS[m],W=440,H=190,L=54,R=62,T=14,B=28,pts=v.trips.filter(t=>t[m]!=null),lim=v.limits[m];
 const all=vans.flatMap(x=>x.trips.map(t=>t[m]).filter(n=>n!=null).concat(x.limits[m]||[]));
 const lo=m==='idle_pct'?0:Math.min(...all)-M.pad,hi=Math.max(...all)+M.pad;
 const x=i=>L+i*(W-L-R)/(pts.length-1),y=n=>T+(hi-n)*(H-T-B)/(hi-lo);
 let s='';for(const n of [lo+(hi-lo)*.1,(lo+hi)/2,hi-(hi-lo)*.1])s+=`<line x1="${L}" x2="${W-R}" y1="${y(n)}" y2="${y(n)}" stroke="var(--rule)"/><text x="${L-8}" y="${y(n)+4}" text-anchor="end">${M.fmt(n)}</text>`;
 if(lim)s+=`<rect x="${L}" width="${W-L-R}" y="${y(lim[2])}" height="${y(lim[1])-y(lim[2])}" fill="var(--line)" opacity=".12"/><text x="${L+6}" y="${y(lim[2])+15}">normal range</text>`;
 s+=`<polyline fill="none" stroke="var(--line)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((t,i)=>x(i)+','+y(t[m])).join(' ')}"/>`;
 const e=pts.at(-1);s+=`<circle class="dot" cx="${x(pts.length-1)}" cy="${y(e[m])}" r="5" fill="var(--line)" stroke="var(--white)" stroke-width="2"/><text class="val" x="${x(pts.length-1)+9}" y="${y(e[m])+4}">${M.fmt(e[m])}</text>`;
 s+=`<text x="${L}" y="${H-6}">${day(pts[0].d)}</text><text x="${W-R}" y="${H-6}" text-anchor="end">${day(e.d)}</text>`;
 const d=document.createElement('div');d.innerHTML=`<h3>${M.name}</h3><p>${M.sub}</p><svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${M.name} for ${v.id}: first trip ${M.fmt(pts[0][m])}, latest trip ${M.fmt(e[m])}">${s}</svg>`;
 const g=d.querySelector('svg'),dot=g.querySelector('.dot'),tip=$('tip');
 g.onpointermove=ev=>{const r=g.getBoundingClientRect(),i=Math.max(0,Math.min(pts.length-1,Math.round(((ev.clientX-r.left)*W/r.width-L)/(W-L-R)*(pts.length-1))));
  dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(pts[i][m]));tip.textContent=`${day(pts[i].d)}: ${M.fmt(pts[i][m])}`;tip.style.display='block';
  tip.style.left=Math.min(innerWidth-tip.offsetWidth-8,ev.clientX+14)+'px';tip.style.top=ev.clientY-40+'px'};
 g.onpointerleave=()=>{tip.style.display='none';dot.setAttribute('cx',x(pts.length-1));dot.setAttribute('cy',y(e[m]))};
 $('charts').append(d)}
function idle(){const p=Math.max(0,+$('price').value||0),rows=[...vans].sort((a,b)=>b.gal-a.gal),usd=n=>'$'+n.toFixed(2);
 $('idle').innerHTML='<tr><th>Van</th><th class="num">Time idling</th><th class="num">Fuel, 12 weeks</th><th class="num">Cost, 12 weeks</th></tr>'+rows.map(v=>`<tr><td>${v.id}</td><td class="num">${Math.round(v.idle)}%</td><td class="num">${v.gal.toFixed(1)} gal</td><td class="num">${usd(v.gal*p)}</td></tr>`).join('')+`<tr><th>Fleet</th><td></td><td class="num"><b>${sum(vans,v=>v.gal).toFixed(1)} gal</b></td><td class="num"><b>${usd(sum(vans,v=>v.gal)*p)}</b></td></tr>`}
$('price').oninput=idle;idle();
$('qtext').textContent=`${F.rows.toLocaleString()} rows came in. ${F.kept.toLocaleString()} passed every check and ${(F.rows-F.kept).toLocaleString()} were set aside.`;
$('rej').innerHTML='<tr><th>Why it was set aside</th><th class="num">Rows</th></tr>'+F.rejects.map(r=>`<tr><td>${r.reason}</td><td class="num">${r.n}</td></tr>`).join('');
{const D=[['Under 900',6,6.1],['900\u20131,500',2.5,3.1],['1,500\u20132,200',-1.8,1.7],['2,200\u20133,000',-1.2,-.7]],y=v=>30+(7-v)*18.5;let s='';
 for(const v of [6,3,0,-3])s+=`<line x1="44" x2="436" y1="${y(v)}" y2="${y(v)}" stroke="var(--${v?'rule':'soft'})"/><text x="36" y="${y(v)+4}" text-anchor="end">${v>0?'+':v<0?'\u2212':''}${Math.abs(v)}%</text>`;
 D.forEach((d,i)=>{const c=93+i*98;[1,2].forEach(k=>{const v=d[k],l=k===1?c-23:c+1,h=Math.abs(v)*18.5,t=v>0?y(v):y(0);
  s+=`<path fill="var(--line${k===2?2:''})" d="${v>0?`M${l} ${y(0)}v${-h+4}q0-4 4-4h14q4 0 4 4v${h-4}z`:`M${l} ${y(0)}v${h-4}q0 4 4 4h14q4 0 4-4v${-h+4}z`}"><title>${k===1?'Elantra':'Mazda 5'}, ${d[0]} rpm: ${sign(v)}</title></path>`;
  s+=`<text class="val" text-anchor="${k===1?'end':'start'}" x="${k===1?c-1:c+1}" y="${v>0?t-6:y(0)+h+15}">${sign(v)}</text>`});s+=`<text x="${c}" y="244" text-anchor="middle">${d[0]}</text>`});
 $('real').innerHTML=s}
show(flagged.length?flagged[0].id:vans[0].id);
