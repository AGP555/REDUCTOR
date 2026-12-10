/* ---- cruzar y resumir tablas (como BUSCARX y SUMAR.SI.CONJUNTO) ---- */
const CXK='reductor-cruces';
const cxSaved=()=>{try{return JSON.parse(localStorage.getItem(CXK))||[]}catch(e){return[]}};
const cxStore=l=>{try{localStorage.setItem(CXK,JSON.stringify(l))}catch(e){toast('No se pudo guardar en este navegador.')}};
const CXOPS=[['count','Nº de filas'],['sum','Suma de'],['avg','Media de'],['min','Mínimo de'],['max','Máximo de']];
const kv=v=>{if(v==null)return'';if(typeof v==='number')return String(v);let s=(v instanceof Date?csvCell(v):String(v)).trim();if(/[^\x00-\x7f]/.test(s))s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');s=s.toLowerCase();if(/\s\s/.test(s))s=s.replace(/\s+/g,' ');return /^\d+$/.test(s)?s.replace(/^0+(?=\d)/,''):s};
const kOf=(r,ix)=>ix.map(i=>kv(r[i])).join('\u0001');
const show1=v=>v==null?'':v instanceof Date?csvCell(v):String(v);
let cx=null,cxRes=null,cxT=null;
async function cxTables(){const out=[];
  for(const d of docs){if(!TAB.includes(d.kind)||d.status==='err')continue;
    try{await loadSheets(d)}catch(e){d.status='err';d.err=friendly(e);continue}
    if(!d.filters&&!d.notpl){const t=matchTpl(d);if(t)useTpl(d,t)}
    for(const sh of d.sheets){const f=d.filters&&d.filters[sh.name],rows=applyF(sh.rows,f);if(!rows.length||!rows[0].length)continue;
      out.push({label:base(d.file.name)+(d.sheets.length>1?' · '+sh.name:'')+(d.partial?' (muy grande)':''),file:d.file.name,rows,h:headers(rows[0]),big:!!d.partial,mem:[{d,sh:sh.name,f}]})}}
  const g=new Map();for(const t of out){const k=t.h.join('|').toLowerCase();if(!g.has(k))g.set(k,[]);g.get(k).push(t)}
  for(const l of g.values())if(l.length>1){const big=l.some(t=>t.big);
    out.push({label:'Todas juntas: '+l.length+' tablas con las mismas columnas ('+l.map(t=>t.label.replace(' (muy grande)','')).slice(0,3).join(', ')+(l.length>3?'…':'')+')',file:l[0].file,h:l[0].h,big,all:true,
      rows:big?l[0].rows:[l[0].rows[0],...l.flatMap(t=>t.rows.slice(1))],mem:l.flatMap(t=>t.mem)})}
  return out}
const KEYW=/(^id$|^id[ _]|[ _]id$|cod|c[oó]digo|nif|dni|cif|paciente|cliente|clave|ref|n[uú]mero|^n[ºo°]|expediente|historia|episodio|factura|liquidaci|lote|albar)/i;
function guessKey(ha,hb){const nb=hb.map(nrm);let best=null;
  for(const a of ha){const j=nb.indexOf(nrm(a));if(j<0)continue;const p={a,b:hb[j]};if(KEYW.test(a))return p;if(!best)best=p}
  return best||{a:ha[0],b:hb[0]}}
function newJoin(t,head){const B=cx.T[t],k=guessKey(head,B.h);return{t,keys:[k],cols:B.h.filter(x=>x!==k.b)}}
function heads(){const M=cx.T[cx.main],out=[];let head=[...M.h];
  for(const j of cx.joins){out.push(head);const B=cx.T[j.t];head=head.concat(j.cols.filter(c=>B.h.includes(c)).map(c=>head.includes(c)?c+' ('+B.label+')':c));if((j.dup||'agg')==='agg'&&j._dup)head.push('Nº de filas en '+B.label)}
  return{per:out,final:head}}
async function openCx(){
  const btn=$('cxopen');btn.disabled=true;
  try{const T=await cxTables();drender();
    if(!T.length){toast('Primero elige arriba tus tablas (Excel, CSV…).');return}
    cx={T,main:0,joins:[],sum:{on:false,by:[],calcs:[{op:'count',col:''}]}};
    let mi=T.findIndex(t=>t.big&&t.all);if(mi<0)mi=T.findIndex(t=>t.big);if(mi<0)mi=0;cx.main=mi;
    const o=T.findIndex((t,i)=>i!==mi&&!t.big&&!(t.all&&T[mi].all));if(o>=0)cx.joins.push(newJoin(o,T[mi].h));
    $('cxname').value='cruce';$('cxsname').value='';cxDraw();$('cx').hidden=false;document.body.style.overflow='hidden';
  }finally{btn.disabled=false}}
function opts(list,sel){return list.map(c=>`<option${c===sel?' selected':''}>${esc(c)}</option>`).join('')}
function cxDraw(){const T=cx.T,M=T[cx.main],H=heads();
  const tOpts=(sel,skip,nb)=>T.map((t,i)=>i===skip||(nb&&t.big&&i!==sel)?'':`<option value="${i}"${i===sel?' selected':''}>${esc(t.label)}</option>`).join('');
  let h=`<label class="fl">Tabla principal: el resultado tiene una fila por cada fila suya<select data-a="main">${tOpts(cx.main)}</select></label>`;
  h+=`<h3>Traer datos de otras tablas</h3><p class="note" style="margin:0 0 8px">Como BUSCARX: para cada fila de la principal busca su clave en la otra tabla y trae las columnas que marques.</p>`;
  if(T.length<2)h+=`<p class="note">Solo tienes una tabla. Elige más arriba otra tabla para poder cruzarlas, o usa solo «Resumir».</p>`;
  cx.joins.forEach((j,k)=>{const B=T[j.t],hd=H.per[k];
    h+=`<div class="cond" data-k="${k}"><div class="crow" style="grid-template-columns:minmax(0,1fr) 44px"><select data-a="jt" aria-label="Tabla de la que traes datos">${tOpts(j.t,cx.main,true)}</select><button class="x" style="position:static" data-a="jdel" aria-label="Quitar esta tabla">✕</button></div>`;
    j.keys.forEach((p,q)=>{h+=`<div class="two" data-q="${q}"><label class="fl">${q?'y además':'Unir por'} la columna de la principal<select data-a="ka">${opts(hd,p.a)}</select></label><label class="fl">igual a la columna de «${esc(B.label)}»<select data-a="kb">${opts(B.h,p.b)}</select></label></div>`});
    h+=`<div class="acts" style="margin-top:6px"><button class="btn ghost sm" data-a="kadd">＋ Otra columna clave</button>${j.keys.length>1?'<button class="btn ghost sm" data-a="kdel">Quitar la última clave</button>':''}</div>`;
    const dm=j.dup||'agg';h+=`<label class="fl">Si una clave se repite en «${esc(B.label)}»${j._dup?` (pasa con ${j._dup.toLocaleString('es-ES')})`:''}<select data-a="jd">${[['agg','Resumir en una fila: sumar importes y juntar textos (recomendado)'],['first','Traer solo la primera (como BUSCARX)'],['all','Traer todas (repite filas de la tabla principal)']].map(([v,l])=>`<option value="${v}"${v===dm?' selected':''}>${l}</option>`).join('')}</select></label>`;
    h+=`<p class="note" style="margin:8px 0 6px">Columnas que traes de «${esc(B.label)}»:</p><div class="chips">${B.h.map(c=>`<label class="chip"><input type="checkbox" data-a="jc" value="${esc(c)}"${j.cols.includes(c)?' checked':''}>${esc(c)}</label>`).join('')}</div></div>`});
  if(T.length>1)h+=`<button class="btn ghost sm" data-a="jadd">＋ Traer datos de otra tabla</button>`;
  h+=`<h3>Resumir (opcional)</h3><label class="chk" style="margin-top:0"><input type="checkbox" data-a="son"${cx.sum.on?' checked':''}> Hacer totales por grupos (como SUMAR.SI.CONJUNTO)</label>`;
  if(cx.sum.on){const F=H.final,num=numCols(F);
    h+=`<p class="note" style="margin:6px 0">Agrupar por (una fila por cada combinación):</p><div class="chips">${F.map(c=>`<label class="chip"><input type="checkbox" data-a="sby" value="${esc(c)}"${cx.sum.by.includes(c)?' checked':''}>${esc(c)}</label>`).join('')}</div>`;
    h+=`<p class="note" style="margin:10px 0 6px">Qué calcular:</p>`;
    cx.sum.calcs.forEach((c,i)=>{h+=`<div class="crow" data-c="${i}" style="margin-bottom:6px"><select data-a="cop" aria-label="Cálculo">${CXOPS.map(([v,l])=>`<option value="${v}"${v===c.op?' selected':''}>${l}</option>`).join('')}</select>${c.op==='count'?'<span></span>':`<select data-a="ccol" aria-label="Columna">${opts(num.length?num:F,c.col)}</select>`}<button class="x" style="position:static" data-a="cdel" aria-label="Quitar cálculo">✕</button></div>`});
    h+=`<button class="btn ghost sm" data-a="cadd">＋ Añadir cálculo</button>`}
  $('cxbody').innerHTML=h;
  const sv=cxSaved();$('cxsavedw').hidden=!sv.length;$('cxsaved').innerHTML=sv.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  cxPrev()}
function numCols(F){const r=cxRes&&cxRes.full;if(!r||r.length<2)return[];return F.filter((c,i)=>{let n=0;for(let k=1;k<Math.min(r.length,200);k++){const v=r[k][i];if(v==null||v==='')continue;if(isNaN(asNum(v))||v instanceof Date)return false;n++}return n>0})}
function mkJoiner(Mh,Mlabel){let head=[...Mh];const st=[];
  const datos=r=>r.slice(0,4).map(show1).filter(Boolean).join(' · ');
  for(const j of cx.joins){const B=cx.T[j.t];
    const ia=j.keys.map(k=>head.indexOf(k.a)),ib=j.keys.map(k=>B.h.indexOf(k.b));
    if(B.big||ia.includes(-1)||ib.includes(-1)){st.push({bad:true,txt:B.big?`«${B.label}» es demasiado grande para traer datos de ella. Úsala como tabla principal, o fíltrala antes en Gestión.`:`No encuentro la columna clave para «${B.label}». Elígela de nuevo.`});continue}
    const cols=j.cols.filter(c=>B.h.includes(c)),ic=cols.map(c=>B.h.indexOf(c));
    const mode=j.dup||'agg',map=new Map();let dup=0,dupK=0;
    for(let i=1;i<B.rows.length;i++){const r=B.rows[i],k=kOf(r,ib);if(!k.replace(/\u0001/g,''))continue;const m=map.get(k);if(m){m.rs.push(r);dup++;if(m.rs.length===2)dupK++}else map.set(k,{r,rs:[r],used:false})}
    j._dup=dupK;const cnt=mode==='agg'&&dupK>0;
    const isNumCol=ic.map((i,x)=>!KEYW.test(cols[x])&&B.rows.slice(1,300).some(r=>typeof r[i]==='number')&&B.rows.slice(1,300).every(r=>r[i]==null||r[i]===''||typeof r[i]==='number'));
    const aggOf=m=>{if(m.agg)return m.agg;const v=ic.map((i,x)=>{const vs=m.rs.map(r=>r[i]).filter(v=>v!=null&&v!=='');if(!vs.length)return null;if(m.rs.length===1)return vs[0];
        if(isNumCol[x])return Math.round(vs.reduce((s,v)=>s+(+v||0),0)*1e6)/1e6;return[...new Set(vs.map(show1))].join(' / ')});if(cnt)v.push(m.rs.length);return m.agg=v};
    const blank=ic.map(()=>null).concat(cnt?[0]:[]);
    st.push({B,j,ia,ib,ic,map,mode,cnt,aggOf,blank,dup,dupK,miss:0,empty:0,emptyEx:'',extra:0,mrep:0,seen:new Set(),mk:new Map(),mkMore:0,n:0,kd:r=>ia.map(i=>show1(r[i])).join(' | ')});
    head=head.concat(cols.map(c=>head.includes(c)?c+' ('+B.label+')':c));if(cnt)head.push('Nº de filas en '+B.label)}
  const join=body=>{for(const s of st){if(s.bad)continue;const nb=[];
      for(const row of body){const k=kOf(row,s.ia);s.n++;if(s.seen.size<1e6){if(s.seen.has(k))s.mrep++;else s.seen.add(k)}
        if(!k.replace(/\u0001/g,'')){s.empty++;if(!s.emptyEx)s.emptyEx=datos(row);nb.push(row.concat(s.blank));continue}
        const m=s.map.get(k);
        if(m){m.used=true;if(s.mode==='all'){m.rs.forEach(r=>nb.push(row.concat(s.ic.map(i=>r[i]??null))));s.extra+=m.rs.length-1}
          else if(s.mode==='first')nb.push(row.concat(s.ic.map(i=>m.r[i]??null)));else nb.push(row.concat(s.aggOf(m)))}
        else{s.miss++;const e=s.mk.get(k);if(e)e.n++;else if(s.mk.size<AVMAX)s.mk.set(k,{kd:s.kd(row),n:1,ex:datos(row)});else s.mkMore++;nb.push(row.concat(s.blank))}}
      body=nb}return body};
  const finish=()=>{const warns=[],av=[];
    for(const s of st){if(s.bad){warns.push(s);continue}const B=s.B;
      for(const e of s.mk.values())av.push([B.label,Mlabel,e.kd,e.n,e.ex]);
      if(s.empty)av.push(['(clave vacía)',Mlabel,'',s.empty,s.emptyEx]);
      let orph=0;const ox=[];for(const m of s.map.values())if(!m.used){orph++;const kk=s.ib.map(i=>show1(m.r[i])).join(' | ');if(ox.length<3)ox.push(kk);if(av.length<AVMAX*2)av.push([Mlabel,B.label,kk,m.rs.length,datos(m.r)])}
      warns.push({B:B.label,M:Mlabel,miss:s.miss,nk:s.mkMore?-1:s.mk.size,empty:s.empty,orph,dup:s.dup,dupK:s.dupK,mode:s.mode,extra:s.extra,mrep:s.mrep,keyN:s.j.keys.map(k=>k.a).join(' + '),ex:[...s.mk.values()].slice(0,3).map(e=>e.kd),ox,n:s.n})}
    return{warns,av}};
  return{head,join,finish}}
function mkSummer(head){const by=cx.sum.by.map(c=>head.indexOf(c)).filter(i=>i>=0),cs=cx.sum.calcs.map(c=>({...c,i:head.indexOf(c.col)})).filter(c=>c.op==='count'||c.i>=0),g=new Map();
  return{add(body){for(const r of body){const k=by.map(i=>kv(r[i])).join('\u0001');let e=g.get(k);if(!e){e={v:by.map(i=>r[i]),a:cs.map(()=>({s:0,n:0,c:0,mn:Infinity,mx:-Infinity}))};g.set(k,e)}
      cs.forEach((c,x)=>{const a=e.a[x];a.c++;if(c.op==='count')return;const v=asNum(r[c.i]);if(isNaN(v))return;a.s+=v;a.n++;if(v<a.mn)a.mn=v;if(v>a.mx)a.mx=v})}},
    result(){const rd=v=>Math.round(v*1e6)/1e6;
      const rows=[...g.values()].map(e=>[...e.v,...cs.map((c,x)=>{const a=e.a[x];return c.op==='count'?a.c:!a.n?null:c.op==='sum'?rd(a.s):c.op==='avg'?rd(a.s/a.n):c.op==='min'?a.mn:a.mx})]);
      rows.sort((a,b)=>{for(let i=0;i<by.length;i++){const x=show1(a[i]),y=show1(b[i]);const c=x.localeCompare(y,'es',{numeric:true});if(c)return c}return 0});
      return[[...by.map(i=>head[i]),...cs.map(c=>c.op==='count'?'Nº de filas':CXOPS.find(o=>o[0]===c.op)[1]+' '+c.col)],...rows]}}}
function cxCompute(){const M=cx.T[cx.main],J=mkJoiner(M.h,M.label),body=J.join(M.rows.slice(1)),full=[J.head,...body];let out=full;
  if(cx.sum.on){const S=mkSummer(J.head);S.add(body);out=S.result()}
  const{warns,av}=J.finish();return{full,out,warns,av,preview:M.big}}
function warnHtml(warns){const n=v=>v.toLocaleString('es-ES'),q=s=>'«'+esc(s)+'»';
  let w='';for(const x of warns){if(x.bad){w+=`<p class="cxw bad">${esc(x.txt)}</p>`;continue}
    if(!x.miss&&!x.empty)w+=`<p class="cxw ok">✓ Las ${n(x.n)} filas de ${q(x.M)} encuentran su dato en ${q(x.B)}.</p>`;
    if(x.miss)w+=`<p class="cxw bad">⚠ ${n(x.miss)} fila${x.miss>1?'s':''} de ${q(x.M)} no encuentra${x.miss>1?'n':''} su clave en ${q(x.B)}${x.nk<0?' (más de '+n(AVMAX)+' claves distintas)':x.nk<x.miss?' ('+n(x.nk)+' clave'+(x.nk>1?'s':'')+' distinta'+(x.nk>1?'s':'')+')':''}: <b>falta en ${q(x.B)}</b>. Por ejemplo: ${esc(x.ex.join(', '))}. Esas columnas quedan vacías.</p>`;
    if(x.empty)w+=`<p class="cxw bad">⚠ ${n(x.empty)} fila${x.empty>1?'s':''} de ${q(x.M)} tiene${x.empty>1?'n':''} la clave vacía.</p>`;
    if(x.orph)w+=`<p class="cxw">ℹ ${n(x.orph)} clave${x.orph>1?'s':''} de ${q(x.B)} no está${x.orph>1?'n':''} en ${q(x.M)}: <b>pendiente${x.orph>1?'s':''} en ${q(x.M)}</b>. Por ejemplo: ${esc(x.ox.join(', '))}.</p>`;
    if(x.mrep&&x.mode!=='all')w+=`<p class="cxw">ℹ «${esc(x.keyN)}» también se repite en ${q(x.M)} (${n(x.mrep)} filas repetidas): lo que traes de ${q(x.B)} aparece en cada una de esas filas. Para cuadrar totales, primero haz un cruce que solo resuma ${q(x.M)} por «${esc(x.keyN)}» y luego cruza ese resultado.</p>`;
    if(x.dupK){const c=`${n(x.dupK)} clave${x.dupK>1?'s':''} se repite${x.dupK>1?'n':''} en ${q(x.B)}`;
      if(x.mode==='agg')w+=`<p class="cxw">ℹ ${c}: se ha resumido cada una en una sola fila (importes sumados, textos juntos con « / » y una columna con cuántas filas había). Las filas de ${q(x.M)} no se duplican.</p>`;
      else if(x.mode==='first')w+=`<p class="cxw">ℹ ${c}: se usa solo la primera, como hace BUSCARX. Las demás se ignoran.</p>`;
      else w+=`<p class="cxw bad">⚠ ${c}: se han traído todas, así que salen ${n(x.extra)} filas más. <b>Cuidado:</b> si sumas columnas de ${q(x.M)} (por ejemplo el importe facturado), saldrán dobles.</p>`}}
  return w}
function cxPrev(){clearTimeout(cxT);cxT=setTimeout(()=>{
  try{cxRes=cxCompute()}catch(e){$('cxwarn').innerHTML=errHtml(friendly(e));return}
  const{out,warns,av}=cxRes,n=v=>v.toLocaleString('es-ES');
  const w=(cxRes.preview?'<p class="cxw">ℹ La tabla principal es muy grande: estos avisos y la vista previa salen solo de sus primeras filas. Al pulsar «Crear tabla» se procesa entera, por partes.</p>':'')+warnHtml(warns);
  $('cxwarn').innerHTML=w;
  if(cx.joins.some(j=>j._dup!==j._dupS)){cx.joins.forEach(j=>{j._dupS=j._dup});cxDraw();return}$('cxav').hidden=!av.length;$('cxav').textContent='Descargar la lista de avisos ('+n(av.length)+' clave'+(av.length>1?'s':'')+')';
  $('cxcount').textContent=n(out.length-1)+' filas · '+out[0].length+' columnas'+(out.length>31?' · se ven las 30 primeras':'');
  $('cxtable').innerHTML='<thead><tr>'+out[0].map(c=>`<th>${esc(c)}</th>`).join('')+'</tr></thead><tbody>'+out.slice(1,31).map(r=>'<tr>'+r.map(v=>`<td>${esc(typeof v==='number'?v.toLocaleString('es-ES'):show1(v))}</td>`).join('')+'</tr>').join('')+'</tbody>';
},150)}
const AVMAX=250000;
const AVH=['Falta en','Está en','Clave','Nº de filas','Ejemplo de la fila'];
function vdoc(name,sheet,rows){let sz=0;for(let i=0;i<Math.min(rows.length,1000);i++)sz+=rows[i].join(';').length+2;if(rows.length>1000)sz=Math.round(sz*rows.length/1000);return{id:++dseq,kind:'sheet',status:'pend',file:{name:name+'.xlsx',size:sz},sheets:[{name:sheet,rows}]}}
function closeCx(){$('cx').hidden=true;document.body.style.overflow='';cx=null;cxRes=null}
function cxSig(t){return{h:t.h.join('|').toLowerCase(),f:fkey(t.file)}}
function cxFind(s){const T=cx.T;let i=T.findIndex(t=>t.h.join('|').toLowerCase()===s.h);if(i<0)i=T.findIndex(t=>fkey(t.file)===s.f);return i}
$('cxopen').addEventListener('click',openCx);
$('cxx').addEventListener('click',closeCx);$('cxx2').addEventListener('click',closeCx);
$('cx').addEventListener('click',e=>{if(e.target.id==='cx')closeCx()});
$('cxbody').addEventListener('change',e=>{const el=e.target,a=el.dataset.a;if(!a)return;const box=el.closest('[data-k]'),j=box?cx.joins[+box.dataset.k]:null;
  if(a==='main'){cx.main=+el.value;cx.joins=[];const o=cx.T.findIndex((t,i)=>i!==cx.main&&!t.big);if(o>=0)cx.joins.push(newJoin(o,cx.T[cx.main].h));cx.sum.by=[]}
  else if(a==='jt'){const k=+box.dataset.k;cx.joins[k]=newJoin(+el.value,heads().per[k])}
  else if(a==='ka'||a==='kb'){const p=j.keys[+el.closest('[data-q]').dataset.q];p[a==='ka'?'a':'b']=el.value;if(a==='kb'){const B=cx.T[j.t];if(!j.cols.length)j.cols=B.h.filter(x=>x!==el.value)}}
  else if(a==='jd'){j.dup=el.value}
  else if(a==='jc'){j.cols=[...box.querySelectorAll('[data-a=jc]')].filter(x=>x.checked).map(x=>x.value);cxPrev();return}
  else if(a==='son'){cx.sum.on=el.checked;if(el.checked&&!cx.sum.by.length){cx.sum.by=[heads().final[0]]}}
  else if(a==='sby'){cx.sum.by=[...$('cxbody').querySelectorAll('[data-a=sby]')].filter(x=>x.checked).map(x=>x.value);cxPrev();return}
  else if(a==='cop'||a==='ccol'){const c=cx.sum.calcs[+el.closest('[data-c]').dataset.c];if(a==='cop'){c.op=el.value;if(c.op!=='count'&&!c.col){const nc=numCols(heads().final);c.col=nc[0]||heads().final[0]}}else c.col=el.value}
  cxDraw()});
$('cxbody').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const a=b.dataset.a,box=b.closest('[data-k]'),k=box?+box.dataset.k:-1;
  if(a==='jadd'){const used=new Set([cx.main,...cx.joins.map(j=>j.t)]);let t=cx.T.findIndex((x,i)=>!used.has(i)&&!x.big);if(t<0)t=cx.T.findIndex((x,i)=>i!==cx.main&&!x.big);if(t<0){toast('No hay otra tabla de la que traer datos.');return}cx.joins.push(newJoin(t,heads().final))}
  else if(a==='jdel')cx.joins.splice(k,1);
  else if(a==='kadd'){const j=cx.joins[k];j.keys.push({a:heads().per[k][0],b:cx.T[j.t].h[0]})}
  else if(a==='kdel')cx.joins[k].keys.pop();
  else if(a==='cadd'){const nc=numCols(heads().final);cx.sum.calcs.push({op:'sum',col:nc[0]||heads().final[0]})}
  else if(a==='cdel')cx.sum.calcs.splice(+b.closest('[data-c]').dataset.c,1);
  else return;cxDraw()});
async function dl(o){const u=URL.createObjectURL(o.blob),a=document.createElement('a');a.href=u;a.download=o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
$('cxav').addEventListener('click',async()=>{if(!cxRes)return;const nm=safe($('cxname').value||'cruce');const o=(await tableOut(nm+'_avisos',[{name:'Avisos',rows:[AVH,...cxRes.av]}],'xlsx'))[0];dl(o);toast('Guardado en la carpeta Descargas.')});
$('cxok').addEventListener('click',async()=>{if(!cxRes||!cx)return;const nm=safe($('cxname').value||'cruce'),R=cxRes,sum=cx.sum.on,M=cx.T[cx.main];
  if(M.big){let dir=null;if(!sum&&window.showDirectoryPicker){try{dir=await showDirectoryPicker({mode:'readwrite',id:'reductor-grandes'})}catch(e){if(e&&e.name==='AbortError')return}}
    const btn=$('cxok');btn.disabled=true;btn.textContent='Procesando…';try{await cxStream(nm,M,sum,dir)}catch(e){$('cxwarn').innerHTML=errHtml(friendly(e))}finally{btn.disabled=false;btn.textContent='Crear tabla'}return}
  closeCx();
  const add=async(n,sh,rows)=>{const d=vdoc(n,sh,rows);d.notpl=true;d.outs=await tableOut(n,d.sheets,'xlsx');d.status='done';docs.push(d)};
  try{await add(nm,sum?'Resumen':'Cruce',R.out);if(R.av.length)await add(nm+'_avisos','Avisos',[AVH,...R.av])}catch(e){toast(errText(e))}
  drender();toast('Tabla «'+nm+'» creada'+(R.av.length?' junto con sus avisos':'')+'. Ya la puedes descargar.')});
$('cpick').addEventListener('change',e=>{const fs=[...(e.target.files||[])];if(fs.length){const ok=fs.filter(f=>TAB.includes(kindOf(f)));if(ok.length<fs.length)toast('Aquí solo valen tablas (Excel, CSV, Parquet o JSON).');dadd(ok)}setTimeout(()=>{e.target.value=''},0)});
{const cd=$('cdrop');['dragenter','dragover'].forEach(t=>cd.addEventListener(t,e=>{e.preventDefault();cd.classList.add('over')}));['dragleave','drop'].forEach(t=>cd.addEventListener(t,e=>{e.preventDefault();cd.classList.remove('over')}));cd.addEventListener('drop',e=>dadd([...e.dataTransfer.files].filter(f=>TAB.includes(kindOf(f)))))}
$('cgo').addEventListener('click',()=>runDocs());
function dsub(s){for(const b of $('dsub').children)b.setAttribute('aria-pressed',b.dataset.s===s);$('dG').hidden=s!=='g';$('dC').hidden=s!=='c';try{localStorage.setItem('reductor-dsub',s)}catch(e){}}
$('dsub').addEventListener('click',e=>{const b=e.target.closest('button');if(b)dsub(b.dataset.s)});
try{dsub(localStorage.getItem('reductor-dsub')==='c'?'c':'g')}catch(e){dsub('g')}
$('cxsave').addEventListener('click',()=>{const name=$('cxsname').value.trim();if(!name){toast('Escribe un nombre para el cruce.');$('cxsname').focus();return}
  const s={name,main:cxSig(cx.T[cx.main]),joins:cx.joins.map(j=>({t:cxSig(cx.T[j.t]),keys:j.keys,cols:j.cols,dup:j.dup||'agg'})),sum:cx.sum};
  const l=cxSaved().filter(x=>x.name!==name);l.push(s);cxStore(l);toast('Cruce «'+name+'» guardado. La próxima vez, ábrelo y pulsa «Usar».');cxDraw()});
$('cxuse').addEventListener('click',()=>{const s=cxSaved()[+$('cxsaved').value];if(!s)return;
  const m=cxFind(s.main);if(m<0){toast('No encuentro una tabla como la principal de «'+s.name+'». Elígela arriba primero.');return}
  const js=[];for(const j of s.joins){const t=cxFind(j.t);if(t<0){toast('Falta una de las tablas de «'+s.name+'». Elígela arriba primero.');return}js.push({t,keys:j.keys.map(k=>({...k})),cols:[...j.cols],dup:j.dup||'agg'})}
  cx.main=m;cx.joins=js;cx.sum=JSON.parse(JSON.stringify(s.sum));$('cxname').value=safe(s.name).replace(/\s+/g,'_');$('cxsname').value=s.name;cxDraw();toast('Cruce «'+s.name+'» aplicado.')});
$('cxdel').addEventListener('click',()=>{const l=cxSaved(),i=+$('cxsaved').value;if(!l[i])return;const n=l[i].name;l.splice(i,1);cxStore(l);cxDraw();toast('Cruce «'+n+'» borrado.')});

async function cxStream(nm,M,sum,dir){
  const J=mkJoiner(M.h,M.label),S=sum?mkSummer(J.head):null,tot=M.mem.reduce((a,m)=>a+(m.d.file.size||0),0)||1;let sink=null,rowsOut=0,done=0;
  const prog=p=>{$('cxcount').textContent='Procesando por partes… '+Math.min(100,Math.round(p/tot*100))+'%. No cierres esta ventana.'};
  $('cxwarn').innerHTML='';prog(0);
  if(!S){sink=await mkSink(dir,nm+'.csv');await sink.write('﻿'+toCsv([J.head]))}
  const key=M.h.join('|').toLowerCase();
  for(const m of M.mem){const f=m.d.file,base0=done,on=p=>prog(base0+p*(f.size||0));
    const it=isPq(m.d)?pqChunks(f,on):isCsvF(f)?csvChunks(f,on):(async function*(){const sh=m.d.sheets.find(x=>x.name===m.sh);yield{rows:sh.rows,typed:true}})();
    let hdr=null;
    for await(const ch of it){let rows=ch.rows;if(!hdr){hdr=rows[0];rows=rows.slice(1)}
      const fr=applyF([hdr,...rows],m.f);if(headers(fr[0]).join('|').toLowerCase()!==key)throw Object.assign(new Error('cols'),{que:'«'+f.name+'» no tiene las mismas columnas que las demás tablas.',hacer:'Quita ese archivo o úsalo por separado.'});
      let body=fr.slice(1);if(!ch.typed&&ch.d&&ch.d!==';')body=body.map(decFix);
      body=J.join(body);if(S)S.add(body);else{await sink.write(toCsv(body));rowsOut+=body.length}}
    done+=f.size||0;prog(done)}
  const{warns,av}=J.finish();
  if(S){const res=S.result();$('cxtable').innerHTML='<thead><tr>'+res[0].map(c=>`<th>${esc(c)}</th>`).join('')+'</tr></thead><tbody>'+res.slice(1,31).map(r=>'<tr>'+r.map(v=>`<td>${esc(typeof v==='number'?v.toLocaleString('es-ES'):show1(v))}</td>`).join('')+'</tr>').join('')+'</tbody>';const d=vdoc(nm,'Resumen',res);d.notpl=true;d.outs=await tableOut(nm,d.sheets,'xlsx');d.status='done';docs.push(d);rowsOut=d.sheets[0].rows.length-1}
  else{const blob=await sink.close();docs.push({id:++dseq,kind:'sheet',status:'done',notpl:true,nofv:true,file:{name:nm+'.csv',size:blob?blob.size:0},sheets:[{name:'Cruce',rows:[J.head]}],
    outs:[blob?{name:nm+'.csv',blob}:{name:nm+'.csv',saved:sink.where}],note:'Cruce de la tabla entera: '+rowsOut.toLocaleString('es-ES')+' filas.'})}
  if(av.length){const d=vdoc(nm+'_avisos','Avisos',[AVH,...av]);d.notpl=true;d.outs=await tableOut(nm+'_avisos',d.sheets,av.length>100000?'csv':'xlsx');if(av.length>=AVMAX)d.note='Hay muchísimos avisos: la lista incluye los primeros '+AVMAX.toLocaleString('es-ES')+' por tipo.';d.status='done';docs.push(d)}
  cxRes.av=av;$('cxav').hidden=!av.length;
  $('cxwarn').innerHTML='<p class="cxw ok">✓ Hecho con todas las filas'+(M.mem.length>1?' de los '+M.mem.length+' archivos':'')+'. La tabla «'+esc(nm)+'» está en tu lista'+(av.length?', junto con sus avisos':'')+'.</p>'+warnHtml(warns);
  $('cxcount').textContent='Resultado: '+rowsOut.toLocaleString('es-ES')+' filas.';drender();toast('Tabla «'+nm+'» creada.')}
