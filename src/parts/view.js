/* ---- pestaña Visualización: estructura de una tabla sin cargarla entera ---- */
let vw=null;
const PQT=e=>{const lt=e.logical_type&&e.logical_type.type,ct=e.converted_type;
  if(lt==='TIMESTAMP'||lt==='DATE'||ct==='DATE'||/TIMESTAMP/.test(ct||'')||e.type==='INT96')return'Fecha';
  if(lt==='STRING'||ct==='UTF8'||lt==='ENUM'||ct==='ENUM')return'Texto';if(lt==='DECIMAL'||ct==='DECIMAL')return'Número decimal';
  return{INT32:'Número entero',INT64:'Número entero',FLOAT:'Número decimal',DOUBLE:'Número decimal',BOOLEAN:'Sí / No',BYTE_ARRAY:'Texto',FIXED_LEN_BYTE_ARRAY:'Texto'}[e.type]||e.type||'Grupo'};
function guessT(vals){const nn=vals.filter(v=>v!=null&&v!=='');if(!nn.length)return'Vacía';
  if(nn.every(v=>v instanceof Date))return'Fecha';if(nn.every(v=>typeof v==='boolean'))return'Sí / No';
  if(nn.every(v=>typeof v==='number'))return nn.every(Number.isInteger)?'Número entero':'Número decimal';
  if(nn.every(v=>/^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}( |$)|^\d{4}-\d{2}-\d{2}/.test(String(v).trim())))return'Fecha';return'Texto'}
/* pasos de transformación (como un Power Query sencillo) */
const TOPS=[['cols','Elegir columnas'],['rename','Cambiar nombre de una columna'],['filter','Filtrar filas'],['dedup','Quitar filas duplicadas'],['empty','Quitar filas vacías'],
  ['replace','Reemplazar valores'],['type','Cambiar el tipo de una columna'],['case','Mayúsculas, minúsculas o espacios'],['fixed','Columna nueva con un valor fijo'],
  ['concat','Unir columnas en una nueva'],['calc','Columna calculada (sumar, restar, multiplicar, dividir)'],['split','Dividir una columna'],['sort','Ordenar filas']];
const TFORM={cols:[['cols','cols','Columnas que se quedan']],rename:[['col','col','Columna'],['to','text','Nombre nuevo']],
  filter:[['col','col','Columna'],['fop','sel','Condición',OPS.filter(o=>!/in$/.test(o[0]))],['val','text','Valor'],['val2','text','Hasta (solo para «está entre»)']],
  dedup:[['cols','cols','Comparar solo estas columnas (si no marcas ninguna, se compara la fila entera)']],empty:[['col','col0','Quitar la fila si está vacía']],
  replace:[['col','col','Columna'],['find','text','Buscar (déjalo vacío para rellenar las celdas vacías)'],['repl','text','Reemplazar por']],
  type:[['col','col','Columna'],['to','sel','Pasar a',[['num','Número'],['text','Texto'],['date','Fecha']]]],
  case:[['col','col','Columna'],['mode','sel','Cambio',[['trim','Quitar espacios sobrantes'],['upper','MAYÚSCULAS'],['lower','minúsculas'],['title','Primera Letra En Mayúscula']]]],
  fixed:[['name','text','Nombre de la columna nueva'],['val','text','Valor']],concat:[['cols','cols','Columnas a unir (en este orden)'],['sep','text','Separador (por ejemplo « - »)'],['name','text','Nombre de la columna nueva']],
  calc:[['a','col','Columna'],['cop','sel','Operación',[['+','+ sumar'],['-','− restar'],['*','× multiplicar'],['/','÷ dividir']]],['b','colnum','Con la columna (o un número)'],['n','text','Número (si eliges «un número»)'],['name','text','Nombre de la columna nueva']],
  split:[['col','col','Columna'],['sep','text','Separador (por ejemplo «/» o «-»)']],sort:[['col','col','Columna'],['dir','sel','Orden',[['asc','De menor a mayor (A-Z)'],['desc','De mayor a menor (Z-A)']]]]};
const tnum=v=>{if(typeof v==='number')return v;const x=asNum(v);return isNaN(x)?null:x};
function tdate(v){if(v instanceof Date||v==null||v==='')return v===''?null:v;const s=String(v).trim();let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);if(m){let y=+m[3];if(y<100)y+=2000;return new Date(Date.UTC(y,m[2]-1,+m[1]))}
  m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return new Date(Date.UTC(+m[1],m[2]-1,+m[3]));return null}
function tsum(s){const q=x=>'«'+x+'»';switch(s.op){case'cols':return'Elegir '+s.cols.length+' columnas';case'rename':return'Renombrar '+q(s.col)+' a '+q(s.to);
  case'filter':return'Filtrar '+q(s.col)+' '+(OPS.find(o=>o[0]===s.fop)||['',''])[1]+(s.val?' '+q(s.val):'')+(s.val2?' y '+q(s.val2):'');case'dedup':return'Quitar duplicados'+(s.cols&&s.cols.length?' por '+s.cols.map(q).join(', '):'');
  case'empty':return s.col?'Quitar filas con '+q(s.col)+' vacía':'Quitar filas totalmente vacías';case'replace':return'Reemplazar '+(s.find?q(s.find):'vacíos')+' por '+q(s.repl||'')+' en '+q(s.col);
  case'type':return q(s.col)+' a '+({num:'número',text:'texto',date:'fecha'})[s.to];case'case':return({trim:'Quitar espacios',upper:'Mayúsculas',lower:'Minúsculas',title:'Tipo Título'})[s.mode]+' en '+q(s.col);
  case'fixed':return'Columna '+q(s.name)+' = '+q(s.val);case'concat':return'Columna '+q(s.name)+' = '+s.cols.map(q).join(' + ');case'calc':return'Columna '+q(s.name)+' = '+q(s.a)+' '+s.cop+' '+(s.b==='#'?s.n:q(s.b));
  case'split':return'Dividir '+q(s.col)+' por '+q(s.sep)+' en '+s.n+' columnas';case'sort':return'Ordenar por '+q(s.col)+(s.dir==='desc'?' (Z-A)':' (A-Z)')}return s.op}
function tcomp(s,ctx){const I=(h,c)=>h.indexOf(c),cell=(r,i,v)=>{const o=r.slice();o[i]=v;return o};
  switch(s.op){
  case'cols':return(h,b)=>{const id=s.cols.map(c=>I(h,c)).filter(i=>i>=0);return[id.map(i=>h[i]),b.map(r=>id.map(i=>r[i]))]};
  case'rename':return(h,b)=>[h.map(c=>c===s.col?s.to:c),b];
  case'filter':return(h,b)=>{const i=I(h,s.col),t=i<0?null:mkTest({op:s.fop,val:s.val,val2:s.val2,vals:[]},i);return t?[h,b.filter(t)]:[h,b]};
  case'dedup':ctx.seen=ctx.seen||new Set();return(h,b)=>{const id=(s.cols&&s.cols.length?s.cols:h).map(c=>I(h,c)).filter(i=>i>=0);
      return[h,b.filter(r=>{const k=id.map(i=>kv(r[i])).join('\u0001');if(ctx.seen.has(k))return false;if(ctx.seen.size<5e6)ctx.seen.add(k);return true})]};
  case'empty':return(h,b)=>{const i=s.col?I(h,s.col):-1,e=v=>v==null||String(v).trim()==='';return[h,b.filter(r=>i>=0?!e(r[i]):r.some(v=>!e(v)))]};
  case'replace':return(h,b)=>{const i=I(h,s.col);if(i<0)return[h,b];const f=String(s.find||''),rp=s.repl||'';
      return[h,b.map(r=>{const v=r[i];if(f===''){return v==null||String(v).trim()===''?cell(r,i,rp):r}if(v==null)return r;const sv=show1(v);if(!sv.includes(f))return r;return cell(r,i,sv.split(f).join(rp))})]};
  case'type':return(h,b)=>{const i=I(h,s.col);if(i<0)return[h,b];const fn=s.to==='num'?tnum:s.to==='date'?tdate:v=>v==null?null:typeof v==='number'?String(v).replace('.',','):show1(v);return[h,b.map(r=>cell(r,i,fn(r[i])))]};
  case'case':return(h,b)=>{const i=I(h,s.col);if(i<0)return[h,b];const fn={trim:x=>x.trim().replace(/\s+/g,' '),upper:x=>x.toUpperCase(),lower:x=>x.toLowerCase(),title:x=>x.toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase())}[s.mode];
      return[h,b.map(r=>typeof r[i]==='string'?cell(r,i,fn(r[i])):r)]};
  case'fixed':{const v=/^-?\d+([.,]\d+)?$/.test(String(s.val).trim())?tnum(s.val):s.val;return(h,b)=>[h.concat(s.name||'Nueva'),b.map(r=>r.concat(v))]}
  case'concat':return(h,b)=>{const id=s.cols.map(c=>I(h,c)).filter(i=>i>=0);return[h.concat(s.name||'Unida'),b.map(r=>r.concat(id.map(i=>show1(r[i])).filter(Boolean).join(s.sep??' ')))]};
  case'calc':return(h,b)=>{const ia=I(h,s.a),ib=s.b==='#'?-1:I(h,s.b),nb=s.b==='#'?tnum(s.n):null;
      return[h.concat(s.name||'Cálculo'),b.map(r=>{const x=tnum(r[ia]),y=ib>=0?tnum(r[ib]):nb;let z=null;if(x!=null&&y!=null){z=s.cop==='+'?x+y:s.cop==='-'?x-y:s.cop==='*'?x*y:y===0?null:x/y;if(z!=null)z=Math.round(z*1e9)/1e9}return r.concat(z)})]};
  case'split':return(h,b)=>{const i=I(h,s.col),n=s.n||2;if(i<0)return[h,b];const names=Array.from({length:n},(_,k)=>s.col+'_'+(k+1));
      return[h.concat(names),b.map(r=>{const p=show1(r[i]).split(s.sep||' ');const o=p.slice(0,n-1);o.push(p.slice(n-1).join(s.sep||' '));while(o.length<n)o.push(null);return r.concat(o.map(x=>x===''?null:x))})]};
  case'sort':return(h,b)=>{const i=I(h,s.col),d=s.dir==='desc'?-1:1;if(i<0)return[h,b];return[h,b.slice().sort((x,y)=>{const a=x[i],c=y[i];if(a==null||a==='')return 1;if(c==null||c==='')return-1;
      if(typeof a==='number'&&typeof c==='number')return(a-c)*d;return show1(a).localeCompare(show1(c),'es',{numeric:true})*d})]}}
  return(h,b)=>[h,b]}
function tpipe(steps){const ctxs=steps.map(()=>({})),fns=steps.map((s,k)=>tcomp(s,ctxs[k]));return(h,b)=>{for(const f of fns)[h,b]=f(h,b);return[h,b]}}
function trun(steps,rows){if(!rows.length)return rows;const[h,b]=tpipe(steps)(headers(rows[0]),rows.slice(1));return[h,...b]}
const RK='reductor-recetas';const recs=()=>{try{return JSON.parse(localStorage.getItem(RK))||[]}catch(e){return[]}};const recSave=l=>{try{localStorage.setItem(RK,JSON.stringify(l))}catch(e){toast('No se pudo guardar en este navegador.')}};
const vBig=()=>vw&&(vw.k==='parquet'&&vw.f.size>PQBIG||isCsvF(vw.f)&&vw.f.size>BIG);
async function viewOpen(f){
  const k=kindOf(f),out=$('vout');
  if(!TAB.includes(k)){out.innerHTML=`<div class="errbox"><b>«${esc(f.name)}» no es una tabla.</b><br>Aquí se ven Parquet, CSV, Excel y JSON. Para PDF o Word usa la pestaña Documentos.</div>`;return}
  out.innerHTML=`<p class="note">Abriendo «${esc(f.name)}»…</p>`;
  try{let sheets,total=null,exact=true,ptypes=null,cols=null;
    if(k==='parquet'){const PQ=await getPq(),buf=await f.arrayBuffer(),meta=PQ.parquetMetadata(buf),sc=PQ.parquetSchema(meta);
      cols=sc.children.map(c=>c.element.name);ptypes=sc.children.map(c=>c.children&&c.children.length?'Grupo':PQT(c.element));total=Number(meta.num_rows);
      const rows=await new Promise((res,rej)=>{PQ.parquetRead({file:buf,metadata:meta,rowStart:0,rowEnd:Math.min(total,20000),compressors:PQ.compressors,onComplete:res}).catch(rej)});
      sheets=[{name:base(f.name),rows:[cols,...rows.map(r=>r.map(pqv))]}]}
    else if(isCsvF(f)&&f.size>BIG){const p=await bigPreview(f);sheets=[{name:base(f.name),rows:p.rows}];exact=false;total=Math.round((p.rows.length-1)*f.size/PREV)}
    else{sheets=await sheetsOf({file:f,kind:k})}
    if(!sheets.length)throw Object.assign(new Error('empty'),{que:'Este archivo no tiene datos.'});
    vw={f,k,sheets,total,exact,ptypes,sheet:0,steps:[],form:null};
    const hk=headers(sheets[0].rows[0]||[]).join('|').toLowerCase(),m=recs().find(r=>r.h===hk);if(m){vw.steps=JSON.parse(JSON.stringify(m.steps));vw.rec=m.name}
    viewDraw()}
  catch(e){out.innerHTML=errHtml(friendly(e))}}
function viewDraw(){const{f,sheets,ptypes,exact}=vw,S=sheets[vw.sheet],n=v=>v.toLocaleString('es-ES');
  const SAMPLE=20000,src=S.rows.length>SAMPLE+1?S.rows.slice(0,SAMPLE+1):S.rows;let rows,terr='';
  try{rows=trun(vw.steps,src)}catch(e){rows=src;terr=errText(e)}
  const h=headers(rows[0]||[]),tot=vw.total!=null&&sheets.length===1?vw.total:S.rows.length-1,sample=src.length-1,stp=vw.steps.length;
  let html=`<div class="card" style="display:block"><div class="nm" style="padding-right:0">${esc(f.name)}</div><div class="meta">${LABEL[vw.k]} · ${fmt(f.size)}</div>
    <div class="vstats"><div><b>${exact?'':'≈ '}${n(tot)}</b><span>filas${exact?'':' (aprox.)'}</span></div><div><b>${h.length}</b><span>columnas${stp?' tras los pasos':''}</span></div>${stp?`<div><b>${n(rows.length-1)}</b><span>filas tras los pasos${sample<tot?' (en la muestra)':''}</span></div>`:''}${sheets.length>1?`<div><b>${sheets.length}</b><span>hojas</span></div>`:''}</div>
    ${sample<tot?`<p class="note" style="margin-top:8px">Para no llenar la memoria, aquí se ven las primeras ${n(sample)} filas. Al guardar se procesa el archivo entero.</p>`:''}
    ${sheets.length>1?`<label class="fl">Hoja<select id="vsheet">${sheets.map((s,i)=>`<option value="${i}"${i===vw.sheet?' selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`:''}</div>`;
  /* pasos */
  html+=`<h2>Transformar</h2><p class="note" style="margin:0 0 8px">Como un Power Query sencillo: añade pasos y mira el resultado abajo. El archivo original no se toca: al final guardas una copia.</p>`;
  if(vw.rec)html+=`<p class="cxw ok">✓ Se ha aplicado sola la receta «${esc(vw.rec)}» porque este archivo tiene las mismas columnas.</p>`;
  html+=`<div class="steps">${vw.steps.map((s,k)=>`<div class="tpl"><div><b>${k+1}.</b> ${esc(tsum(s))}</div><button class="x" style="position:static" data-vdel="${k}" aria-label="Quitar paso ${k+1}">✕</button></div>`).join('')||'<p class="note">Todavía no hay pasos.</p>'}</div>`;
  if(terr)html+=`<p class="cxw bad">${esc(terr)}</p>`;
  html+=`<label class="fl">Añadir un paso<select id="vop"><option value="">Elige qué quieres hacer…</option>${TOPS.map(([v,l])=>`<option value="${v}"${vw.form===v?' selected':''}>${l}</option>`).join('')}</select></label>`;
  if(vw.form){const opt=l=>l.map(c=>`<option>${esc(c)}</option>`).join('');
    html+=`<div class="cond" id="vform">${TFORM[vw.form].map(([k,t,l,o])=>t==='cols'?`<p class="note" style="margin:6px 0">${l}</p><div class="chips">${h.map(c=>`<label class="chip"><input type="checkbox" data-vk="${k}" value="${esc(c)}"${vw.form==='cols'?' checked':''}>${esc(c)}</label>`).join('')}</div>`:
      `<label class="fl">${l}${t==='text'?`<input data-vk="${k}">`:t==='col'?`<select data-vk="${k}">${opt(h)}</select>`:t==='col0'?`<select data-vk="${k}"><option value="">(la fila entera)</option>${opt(h)}</select>`:t==='colnum'?`<select data-vk="${k}">${opt(h)}<option value="#">(un número)</option></select>`:`<select data-vk="${k}">${o.map(([v,x])=>`<option value="${v}">${esc(x)}</option>`).join('')}</select>`}</label>`).join('')}
      <div class="acts"><button class="btn sm" id="vadd">Añadir paso</button><button class="btn ghost sm" id="vcancel">Cancelar</button></div></div>`}
  /* guardar */
  html+=`<h2>Guardar una copia</h2><div class="tplrow" style="grid-template-columns:minmax(0,1fr) auto auto"><input id="vname" value="${esc(base(f.name)+(stp?'_transformado':'_copia'))}" aria-label="Nombre del archivo"><select id="vfmt" aria-label="Formato">${[['csv','CSV'],['xlsx','Excel'],['parquet','Parquet'],['json','JSON'],['md','Markdown']].map(([v,l])=>`<option value="${v}"${v===(vw.k==='parquet'?'parquet':'csv')?' selected':''}>${l}</option>`).join('')}</select><button class="btn sm" id="vsave">Guardar copia</button></div><p class="note" id="vprog" style="margin-top:6px"></p>`;
  const rl=recs();html+=`<details style="margin-top:12px"><summary>Recetas: guardar estos pasos para repetirlos ${rl.length?'('+rl.length+')':''}</summary><div class="set">
    <div class="tplrow" style="grid-template-columns:minmax(0,1fr) auto"><input id="vrname" placeholder="Nombre, p. ej. Limpieza facturación" value="${esc(vw.rec||'')}"><button class="btn ghost sm" id="vrsave">Guardar receta</button></div>
    ${rl.length?`<div class="tplrow" style="grid-template-columns:minmax(0,1fr) auto auto"><select id="vrsel">${rl.map((r,i)=>`<option value="${i}">${esc(r.name)} (${r.steps.length} pasos)</option>`).join('')}</select><button class="btn ghost sm" id="vruse">Aplicar</button><button class="btn ghost sm" id="vrdel">Borrar</button></div>`:''}
    <p class="note">Cuando abras otro archivo con las mismas columnas (por ejemplo, el del mes siguiente), su receta se aplica sola.</p></div></details>`;
  /* estructura y vista previa */
  const st=h.map((c,i)=>{const vals=[];let empty=0;const dist=new Set();let ex='',mn=Infinity,mx=-Infinity;
    for(let r=1;r<rows.length;r++){const v=rows[r][i];if(v==null||v===''){empty++;continue}if(vals.length<2000)vals.push(v);if(dist.size<=1000)dist.add(show1(v));if(!ex)ex=typeof v==='number'?v.toLocaleString('es-ES'):show1(v);if(typeof v==='number'){if(v<mn)mn=v;if(v>mx)mx=v}}
    const oi=ptypes&&sheets.length===1&&!stp?i:-1,t=oi>=0?ptypes[oi]:guessT(vals);
    return[c,t,rows.length>1?Math.round(empty/(rows.length-1)*100)+' %':'',dist.size>1000?'más de 1.000':n(dist.size),mn<=mx?n(mn)+' a '+n(mx):'',ex.length>40?ex.slice(0,40)+'…':ex]});
  html+=`<h2>Estructura${stp?' (tras los pasos)':''}</h2><div class="scroll prev"><table><thead><tr><th>Columna</th><th>Tipo</th><th>Vacíos</th><th>Valores distintos</th><th>Rango</th><th>Ejemplo</th></tr></thead><tbody>${st.map(r=>'<tr>'+r.map((v,j)=>`<td${j===0?' style="font-weight:700"':''}>${esc(v)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`;
  html+=`<h2>Primeras filas${stp?' (tras los pasos)':''}</h2><div class="scroll prev"><table><thead><tr>${h.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1,101).map(r=>'<tr>'+h.map((_,i)=>{const v=r[i];return`<td>${esc(typeof v==='number'?v.toLocaleString('es-ES'):show1(v))}</td>`}).join('')+'</tr>').join('')}</tbody></table></div>`;
  $('vout').innerHTML=html;vw.h=h;vw.srows=src;
  const vs=$('vsheet');if(vs)vs.addEventListener('change',e=>{vw.sheet=+e.target.value;vw.steps=[];vw.rec=null;viewDraw()});}
$('vout').addEventListener('change',e=>{if(e.target.id==='vop'){vw.form=e.target.value||null;viewDraw();const fm=$('vform');if(fm)fm.scrollIntoView({block:'nearest',behavior:'smooth'})}});
$('vout').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!vw)return;
  if(b.dataset.vdel!=null){vw.steps.splice(+b.dataset.vdel,1);vw.rec=null;viewDraw();return}
  if(b.id==='vcancel'){vw.form=null;viewDraw();return}
  if(b.id==='vadd'){const s={op:vw.form},F=$('vform');
    for(const[k,t]of TFORM[vw.form]){if(t==='cols')s[k]=[...F.querySelectorAll(`[data-vk="${k}"]`)].filter(x=>x.checked).map(x=>x.value);else{const el=F.querySelector(`[data-vk="${k}"]`);s[k]=el?el.value:''}}
    if((s.op==='cols'||s.op==='concat')&&!s.cols.length){toast('Marca al menos una columna.');return}
    if(s.op==='rename'&&!s.to.trim()){toast('Escribe el nombre nuevo.');return}
    if(s.op==='split'){if(!s.sep){toast('Escribe el separador.');return}const i=vw.h.indexOf(s.col),cur=trun(vw.steps,vw.srows);let m=2;for(let r=1;r<cur.length&&r<5000;r++){const p=show1(cur[r][i]).split(s.sep).length;if(p>m)m=p}s.n=Math.min(m,10)}
    if(s.op==='calc'&&s.b==='#'&&tnum(s.n)==null){toast('Escribe el número.');return}
    if(s.op==='sort'&&vBig())toast('Ojo: con un archivo tan grande no se puede ordenar al guardar. Se ve ordenado aquí, pero se guardará sin ordenar.');
    vw.steps.push(s);vw.form=null;vw.rec=null;viewDraw();return}
  if(b.id==='vrsave'){const name=$('vrname').value.trim();if(!name){toast('Escribe un nombre para la receta.');return}if(!vw.steps.length){toast('Añade algún paso antes.');return}
    const hk=headers(vw.sheets[vw.sheet].rows[0]||[]).join('|').toLowerCase(),l=recs().filter(r=>r.name!==name);l.push({name,h:hk,steps:vw.steps});recSave(l);vw.rec=name;toast('Receta «'+name+'» guardada.');viewDraw();return}
  if(b.id==='vruse'){const r=recs()[+$('vrsel').value];if(r){vw.steps=JSON.parse(JSON.stringify(r.steps));vw.rec=r.name;viewDraw()}return}
  if(b.id==='vrdel'){const l=recs(),i=+$('vrsel').value;if(l[i]){const nm=l[i].name;l.splice(i,1);recSave(l);if(vw.rec===nm)vw.rec=null;toast('Receta «'+nm+'» borrada.');viewDraw()}return}
  if(b.id==='vsave'){b.disabled=true;try{await viewSave()}catch(x){$('vprog').innerHTML=errHtml(friendly(x))}finally{const bb=$('vsave');if(bb)bb.disabled=false}}});
async function viewSave(){let to=$('vfmt').value;const nm=safe($('vname').value||base(vw.f.name)+'_copia'),P=$('vprog'),steps=vw.steps;
  if(!vBig()){P.textContent='Preparando…';const full=vw.k==='parquet'?(await sheetsOf({file:vw.f,kind:'parquet'}))[0].rows:vw.sheets[vw.sheet].rows;
    const rows=trun(steps,full),outs=await tableOut(nm,[{name:vw.sheets[vw.sheet].name,rows}],to);for(const o of outs)dl(o);
    P.textContent='Guardado en Descargas: '+outs.map(o=>o.name).join(', ')+' ('+(rows.length-1).toLocaleString('es-ES')+' filas).';return}
  if(to!=='parquet'&&to!=='csv'){to='csv';toast('Con un archivo tan grande la copia sale en CSV.')}
  let dir=null;if(window.showDirectoryPicker){try{dir=await showDirectoryPicker({mode:'readwrite',id:'reductor-grandes'})}catch(e){if(e&&e.name==='AbortError')return}}
  const run=tpipe(steps.filter(s=>s.op!=='sort')),sink=await mkSink(dir,nm+'.'+to),pw=to==='parquet'?await mkPqWriter(sink):null;let first=true,n=0;
  const it=vw.k==='parquet'?pqChunks(vw.f,p=>{P.textContent='Procesando por partes… '+Math.round(p*100)+'%'}):csvChunks(vw.f,p=>{P.textContent='Procesando por partes… '+Math.round(p*100)+'%'});
  let hdr=null;
  for await(const ch of it){let rows=ch.rows;if(!hdr){hdr=rows[0];rows=rows.slice(1)}
    let body=!ch.typed&&ch.d&&ch.d!==';'?rows.map(decFix):rows;const[h,b]=run(headers(hdr),body);
    if(first){if(pw)await pw.write(h,[]);else await sink.write('﻿'+toCsv([h]));first=false}
    if(b.length){if(pw)await pw.write(h,b,!!ch.typed);else await sink.write(toCsv(b));n+=b.length}}
  const blob=pw?await pw.close():await sink.close();if(blob)dl({name:nm+'.'+to,blob});
  P.textContent='Hecho: '+n.toLocaleString('es-ES')+' filas en «'+nm+'.'+to+'»'+(blob?' (en Descargas).':' guardado en «'+sink.where+'».')}
$('vpick').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(f)viewOpen(f);setTimeout(()=>{e.target.value=''},0)});
{const vd=$('vdrop');['dragenter','dragover'].forEach(t=>vd.addEventListener(t,e=>{e.preventDefault();vd.classList.add('over')}));['dragleave','drop'].forEach(t=>vd.addEventListener(t,e=>{e.preventDefault();vd.classList.remove('over')}));vd.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f)viewOpen(f)})}
