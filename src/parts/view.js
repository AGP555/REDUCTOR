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
    vw={f,k,sheets,total,exact,ptypes,sheet:0};viewDraw()}
  catch(e){out.innerHTML=errHtml(friendly(e))}}
function viewDraw(){const{f,sheets,ptypes,exact}=vw,S=sheets[vw.sheet],rows=S.rows,h=headers(rows[0]||[]),n=v=>v.toLocaleString('es-ES');
  const tot=vw.total!=null&&sheets.length===1?vw.total:rows.length-1,sample=rows.length-1;
  let html=`<div class="card" style="display:block"><div class="nm" style="padding-right:0">${esc(f.name)}</div><div class="meta">${LABEL[vw.k]} · ${fmt(f.size)}</div>
    <div class="vstats"><div><b>${exact?'':'≈ '}${n(tot)}</b><span>filas${exact?'':' (aprox.)'}</span></div><div><b>${h.length}</b><span>columnas</span></div>${sheets.length>1?`<div><b>${sheets.length}</b><span>hojas</span></div>`:''}</div>
    ${sample<tot?`<p class="note" style="margin-top:8px">Para no llenar la memoria, el análisis usa las primeras ${n(sample)} filas.</p>`:''}
    ${sheets.length>1?`<label class="fl">Hoja<select id="vsheet">${sheets.map((s,i)=>`<option value="${i}"${i===vw.sheet?' selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`:''}
    <div class="acts"><button class="btn sm" id="vedit">Quitar filas o columnas</button></div></div>`;
  const st=h.map((c,i)=>{const vals=[];let empty=0;const dist=new Set();let ex='',mn=Infinity,mx=-Infinity;
    for(let r=1;r<rows.length;r++){const v=rows[r][i];if(v==null||v===''){empty++;continue}vals.push(v);if(dist.size<=1000)dist.add(show1(v));if(!ex)ex=typeof v==='number'?v.toLocaleString('es-ES'):show1(v);if(typeof v==='number'){if(v<mn)mn=v;if(v>mx)mx=v}}
    const t=ptypes&&sheets.length===1?ptypes[i]:guessT(vals.slice(0,2000));
    return[c,t,sample?Math.round(empty/sample*100)+' %':'',dist.size>1000?'más de 1.000':n(dist.size),mn<=mx?n(mn)+' a '+n(mx):'',ex.length>40?ex.slice(0,40)+'…':ex]});
  html+=`<h2>Estructura</h2><div class="scroll prev"><table><thead><tr><th>Columna</th><th>Tipo</th><th>Vacíos</th><th>Valores distintos</th><th>Rango</th><th>Ejemplo</th></tr></thead><tbody>${st.map(r=>'<tr>'+r.map((v,j)=>`<td${j===0?' style="font-weight:700"':''}>${esc(v)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`;
  html+=`<h2>Primeras filas</h2><div class="scroll prev"><table><thead><tr>${h.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1,101).map(r=>'<tr>'+h.map((_,i)=>{const v=r[i];return`<td>${esc(typeof v==='number'?v.toLocaleString('es-ES'):show1(v))}</td>`}).join('')+'</tr>').join('')}</tbody></table></div>`;
  $('vout').innerHTML=html;
  const vs=$('vsheet');if(vs)vs.addEventListener('change',e=>{vw.sheet=+e.target.value;viewDraw()});
  $('vedit').addEventListener('click',()=>{let d=docs.find(x=>x.file===vw.f);if(!d){dadd([vw.f]);d=docs.find(x=>x.file===vw.f)}if(!d)return;show('docs');dsub('g');openFv(d);toast('Elige las filas y columnas que quieres y pulsa «Aplicar». Luego «Convertir» en Gestión.')})}
$('vpick').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(f)viewOpen(f);setTimeout(()=>{e.target.value=''},0)});
{const vd=$('vdrop');['dragenter','dragover'].forEach(t=>vd.addEventListener(t,e=>{e.preventDefault();vd.classList.add('over')}));['dragleave','drop'].forEach(t=>vd.addEventListener(t,e=>{e.preventDefault();vd.classList.remove('over')}));vd.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f)viewOpen(f)})}
