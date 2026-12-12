(() => {
'use strict';
const $=id=>document.getElementById(id);
const base=new URL('../',location.href);
const savedKey='wny-v32-archive-saved', checkKey='wny-v32-publish-checks';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch(_){return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(_){return false;}}
const slugOK=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=120;
const photoOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s)&&!s.startsWith('.');
const clean=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const initial=read(savedKey,[]);
let saved=new Set(Array.isArray(initial)?initial.filter(slugOK).slice(0,500):[]);
let rows=[],loaded=false,pending=null;
const photoURL=p=>new URL('photos/'+p.slug+'.html',base).href;
function options(select,values,label){const old=select.value;select.replaceChildren(new Option(label,''),...values.map(v=>new Option(v,v)));if(values.includes(old))select.value=old;}
function populate(){
  const unique=key=>[...new Set(rows.map(p=>p[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  options($('lib-dept'),unique('department'),'All departments');
  options($('lib-credit'),unique('credit'),'All photographers');
  const old=$('creator-photo').value;
  $('creator-photo').replaceChildren(new Option('Select a photo',''),...rows.map(p=>new Option(p.title,p.slug)));
  if(rows.some(p=>p.slug===old))$('creator-photo').value=old;
  updateCredit();
}
function stat(label,n){const d=el('div',null,'v3-tile');d.append(el('strong',String(n)),el('small',label));return d;}
function render(){
  if(!loaded)return;
  $('lib-stats').replaceChildren(stat('Archived photos',rows.length),stat('Departments / teams',new Set(rows.map(p=>p.department).filter(Boolean)).size),stat('Photographer credits',new Set(rows.map(p=>p.credit)).size),stat('Saved archive photos',rows.filter(p=>saved.has(p.slug)).length));
  const terms=$('lib-query').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches=rows.filter(p=>terms.every(t=>[p.title,p.department,p.credit].join(' ').toLowerCase().includes(t))&&(!$('lib-dept').value||p.department===$('lib-dept').value)&&(!$('lib-credit').value||p.credit===$('lib-credit').value)&&(!$('lib-saved').checked||saved.has(p.slug)));
  const sort=$('lib-sort').value;matches.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):sort==='credit'?a.credit.localeCompare(b.credit)||a.title.localeCompare(b.title):b.published.localeCompare(a.published)||a.title.localeCompare(b.title));
  $('lib-status').textContent=matches.length+' of '+rows.length+' public archive photos.';
  $('lib-results').replaceChildren(...matches.map(p=>{
    const card=el('article',null,'card v32-photo');
    const link=el('a');link.href=photoURL(p);link.setAttribute('aria-label','Open '+p.title);
    const img=el('img');img.src=new URL('images/'+(p.thumbnail?'optimized/'+p.thumbnail:p.file),base).href;img.alt=p.title;img.loading='lazy';img.decoding='async';img.width=640;img.height=480;
    img.addEventListener('error',()=>{img.hidden=true;},{once:true});link.append(img);
    const body=el('div',null,'v32-photo-body');body.append(el('h2',p.title),el('p','Photo: '+p.credit),el('p',p.department||'Department not catalogued','fine-print'),el('p','Archive page added '+p.published,'fine-print'));
    const actions=el('div',null,'v3-actions'),open=el('a','View photo ↗','inline-link');open.href=photoURL(p);
    const button=el('button',saved.has(p.slug)?'Saved ✓':'Save photo','button');button.type='button';button.setAttribute('aria-pressed',String(saved.has(p.slug)));
    button.addEventListener('click',()=>{if(saved.has(p.slug))saved.delete(p.slug);else saved.add(p.slug);const ok=write(savedKey,[...saved]);$('lib-save-status').textContent=ok?'Saved collection updated on this device.':'Storage unavailable; selection lasts for this session.';render();const next=[...$('lib-results').querySelectorAll('button')].find(x=>x.dataset.slug===p.slug);if(next)next.focus();else $('lib-saved').focus();});button.dataset.slug=p.slug;
    actions.append(open,button);body.append(actions);card.append(link,body);return card;
  }));
  if(!matches.length)$('lib-results').append(el('p','No photos match these filters. Try clearing them.','card settings-card'));
}
async function load(){
  if(pending)return pending;
  $('lib-refresh').disabled=true;$('lib-status').textContent='Loading the public archive…';
  pending=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const r=await fetch(new URL('photo-catalog.json',base),{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!r.ok)throw Error('Archive unavailable');const data=await r.json();if(!Array.isArray(data))throw Error('Invalid archive');
      const valid=new Map();
      for(const p of data.slice(0,1000)){if(!p||!slugOK(p.slug)||!photoOK(p.file)||!dateOK(p.published)||!clean(p.title,240)||!clean(p.credit,100))continue;valid.set(p.slug,{slug:p.slug,file:p.file,title:clean(p.title,240),credit:clean(p.credit,100),department:clean(p.department,160),published:p.published,thumbnail:photoOK(p.thumbnail)&&p.thumbnail.endsWith('.webp')?p.thumbnail:''});}
      rows=[...valid.values()];loaded=true;populate();render();
    }catch(_){$('lib-status').textContent=loaded?'Could not refresh. Showing the last catalog loaded during this session.':'Archive unavailable. Reconnect and try again.';if(!loaded)$('creator-copy-status').textContent='Archive unavailable. Reconnect or use Photo library > Refresh archive.';}
    finally{clearTimeout(timer);$('lib-refresh').disabled=false;pending=null;}
  })();return pending;
}
for(const id of ['lib-query','lib-dept','lib-credit','lib-sort','lib-saved'])$(id).addEventListener(id==='lib-query'?'input':'change',render);
$('lib-refresh').onclick=load;
$('lib-reset').onclick=()=>{$('lib-query').value='';$('lib-dept').value='';$('lib-credit').value='';$('lib-sort').value='recent';$('lib-saved').checked=false;render();};
const checklist=['I own the photograph or have permission to use it.','I checked for private details, sensitive information and identifiable bystanders.','I verified the caption and photographer credit.','I kept the original and reviewed the exported copy.','I reviewed the public photography policy before sharing.'];
const stored=read(checkKey,[]);let checks=checklist.map((_,i)=>Array.isArray(stored)&&stored[i]===true);
function checkStatus(persist){const n=checks.filter(Boolean).length;$('creator-progress').value=n;const ok=!persist||write(checkKey,checks);$('creator-check-status').textContent=n+' of '+checklist.length+' reviewed. '+(ok?'Checklist stays on this device.':'Storage unavailable; changes last for this session.');}
checklist.forEach((text,i)=>{const label=el('label'),input=el('input');input.type='checkbox';input.checked=checks[i];input.addEventListener('change',()=>{checks[i]=input.checked;checkStatus(true);});label.append(input,document.createTextNode(text));$('creator-checks').append(label);});
$('creator-reset').onclick=()=>{checks=checklist.map(()=>false);$('creator-checks').querySelectorAll('input').forEach(x=>x.checked=false);checkStatus(true);};checkStatus(false);
function updateCredit(){const p=rows.find(x=>x.slug===$('creator-photo').value);$('creator-credit').value=p?p.title+'\nPhoto: '+p.credit+'\nWNY 3RD ALARM\n'+photoURL(p):'';$('creator-copy').disabled=!p;$('creator-copy-status').textContent='A credit does not grant permission to reuse a photograph.';}
$('creator-photo').addEventListener('change',updateCredit);
$('creator-copy').onclick=async()=>{const field=$('creator-credit');if(!field.value)return;try{await navigator.clipboard.writeText(field.value);$('creator-copy-status').textContent='Credit copied. Obtain permission before reuse.';}catch(_){field.focus();field.select();$('creator-copy-status').textContent='Select and copy the credit manually.';}};
function opened(){if(['#library','#creator'].includes(location.hash)&&!loaded)load();}
window.addEventListener('hashchange',opened);window.addEventListener('online',opened);opened();
})();
