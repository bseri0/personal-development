const START=[['12/3','Miller Plumbing','Brakes, van 2','$420','pd'],['Dec 3','Tom Oakly','Oil change','89.50','owes'],['12/4','Millar Plumbing','Tires x4','$ 612','bill'],
['12-4-26','Reyes Landscaping','Truck wipers','75','y'],['12/4','Reyes','Trailer lights','140','N'],['Dec. 5','Karen Hill','Battery','$210','paid'],
['12/5','Tom Oakley','Alternator','38?','no'],['12/5','Dave Kowalski','Rebuilt starter, clutch','$1,065.00','unpaid'],['12/5','Dave Kowalski','Rebuilt starter, clutch','1065','unpaid'],
['12/8','Miller Plumbng','Wipers','32','Y'],['12/8','Karen Hill','Brake line','$185','?']];
const HEAD=['Date','Customer','Job','Amount','Paid?'],$=id=>document.getElementById(id),usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),plural=(n,w)=>`${n} ${n===1?w[0]:w[1]}`;
let rows,answers,out;
function drawLog(){$('log').innerHTML='<tr>'+HEAD.map(h=>`<th>${h}</th>`).join('')+'</tr>'+rows.map((r,i)=>'<tr>'+r.map((c,j)=>`<td><input value="${esc(c)}" data-r="${i}" data-c="${j}" aria-label="${HEAD[j]}, line ${i+1}"></td>`).join('')+'</tr>').join('')}
const ASK={date:a=>[`The date "${esc(a.raw)}" isn't clear.`,`<input type="date" aria-label="Date"><button data-in="date">Save date</button>`],
 customer:a=>[a.guess?`Is "${esc(a.raw)}" the customer ${esc(a.guess)}?`:`"${esc(a.raw)}" isn't on the customer list.`,(a.guess?`<button data-v="${esc(a.guess)}">Yes, ${esc(a.guess)}</button>`:'')+(a.raw.trim()?`<button class="quiet" data-v="${esc(a.raw.trim())}">No, add as new</button>`:'<input aria-label="Customer name"><button data-in="text">Save name</button>')],
 amount:a=>[`The amount "${esc(a.raw)}" isn't clear. What was it?`,`<input inputmode="decimal" placeholder="e.g. 380" aria-label="Amount in dollars"><button data-in="money">Save amount</button>`],
 paid:a=>['Has this been paid?','<button data-v="true">Paid</button><button class="quiet" data-v="false">Still owed</button>'],
 dup:a=>[`This looks the same as line ${a.of}. Was it written down twice?`,'<button data-v="same">Yes, count it once</button><button class="quiet" data-v="both">No, two jobs</button>']};
function run(){out=process(rows,answers);const{jobs,asks,fixes}=out,total=rows.filter(r=>r.some(c=>c.trim())).length;
 $('count').textContent=`${total} entries came in. `+(asks.length?`${plural(asks.length,['question needs','questions need'])} a person.`:'Everything is settled.');
 $('fixes').innerHTML=fixes.length?`<h3>Fixed automatically</h3><ul>${fixes.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>`:'';
 $('asks').innerHTML=asks.map(a=>{const[q,c]=ASK[a.field](a),r=rows[a.row];return`<div class="ask" data-key="${a.row}:${a.field}"><p>Line ${a.row+1}, ${esc(r[1])}, ${esc(r[2])}<br><b>${q}</b></p><div class="row">${c}</div></div>`}).join('');
 const by={};jobs.forEach(j=>{const c=by[j.customer]??={n:0,billed:0,owed:0};c.n++;c.billed+=j.amount;if(!j.paid)c.owed+=j.amount});
 const list=Object.entries(by).sort((a,b)=>b[1].owed-a[1].owed||a[0].localeCompare(b[0])),owed=list.reduce((s,c)=>s+c[1].owed,0),n=list.filter(c=>c[1].owed).length;
 $('sofar').textContent=asks.length?'Owed, from the settled entries':'Owed to the shop';$('owed').textContent=usd(owed);
 $('owedtext').textContent=asks.length?`Answer the ${plural(asks.length,['question','questions'])} above to finish the total.`:`${plural(n,['customer owes','customers owe'])} money, across ${plural(jobs.filter(j=>!j.paid).length,['job','jobs'])}.`;
 $('cust').innerHTML='<tr><th>Customer</th><th class="num">Jobs</th><th class="num">Billed</th><th class="num">Owed</th></tr>'+list.map(([k,c])=>`<tr><td>${esc(k)}</td><td class="num">${c.n}</td><td class="num">${usd(c.billed)}</td><td class="num">${c.owed?`<b>${usd(c.owed)}</b>`:usd(0)}</td></tr>`).join('')}
$('log').oninput=e=>{const{r,c}=e.target.dataset;rows[r][c]=e.target.value;Object.keys(answers).filter(k=>k.startsWith(r+':')||k.endsWith(':dup')).forEach(k=>delete answers[k]);run()};
$('asks').onclick=e=>{const b=e.target.closest('button');if(!b)return;const box=b.closest('.ask'),input=box.querySelector('input');let v=b.dataset.v;
 if(b.dataset.in){v=b.dataset.in==='money'?parseMoney(input.value):b.dataset.in==='date'?parseDate(input.value.replace(/^(\d+)-(\d+)-(\d+)$/,'$2/$3/$1')):input.value.trim();if(v==null||v===''){input.focus();input.setCustomValidity('Please enter a value like the example.');input.reportValidity();input.oninput=()=>input.setCustomValidity('');return}}
 if(v==='true'||v==='false')v=v==='true';const at=[...$('asks').children].indexOf(box);answers[box.dataset.key]=v;run();
 const next=$('asks').children[Math.min(at,$('asks').children.length-1)]?.querySelector('button,input');(next||$('xlsx')).focus({preventScroll:!!next})};
$('asks').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.target.parentNode.querySelector('[data-in]').click()};
$('reset').onclick=()=>{rows=START.map(r=>[...r]);answers={};drawLog();run()};
function save(data,name,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
$('csv').onclick=()=>{save(toCSV(out.jobs),'job-table.csv','text/csv');$('did').textContent='Downloaded job-table.csv.'};
$('xlsx').onclick=()=>{save(toXLSX(out.jobs),'job-table.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');$('did').textContent='Downloaded job-table.xlsx. Open it from your downloads to see it in Excel.'};
if(SHEET_MAKER_URL)$('sheetnote').textContent='opens a view-only sheet filled with your table. Anyone with its link can see it, and it is deleted after about a day.';
async function makeSheet(){const b=$('sheets'),tab=window.open('','_blank');b.disabled=true;$('did').textContent='Making your Google Sheet. This takes a few seconds.';
 if(tab)tab.document.body.textContent='Making your Google Sheet...';
 try{const r=await fetch(SHEET_MAKER_URL,{method:'POST',body:JSON.stringify({jobs:out.jobs}),signal:AbortSignal.timeout(30000)}),{url}=await r.json();
  if(!/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url))throw 0;
  const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent='Open it here';
  $('did').replaceChildren('Your Google Sheet is ready. ',a);if(tab){tab.opener=null;tab.location.replace(url)}
 }catch{tab?.close();$('did').textContent="The sheet couldn't be made right now. The Excel and CSV buttons still work."}
 b.disabled=false}
$('sheets').onclick=()=>{if(!out.jobs.length)return;if(SHEET_MAKER_URL)return makeSheet();let ok=false;const put=e=>{e.preventDefault();e.clipboardData.setData('text/plain',toTSV(out.jobs));ok=true};
 document.addEventListener('copy',put);document.execCommand('copy');document.removeEventListener('copy',put);
 if(!ok){$('did').textContent="Your browser didn't allow copying. Download the CSV, then use File > Import in Google Sheets.";return}
 $('did').textContent='The table is copied. In the new sheet, click cell A1 and paste.';window.open('https://docs.google.com/spreadsheets/create','_blank','noopener')};
$('reset').click();
