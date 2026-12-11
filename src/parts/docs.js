<script>
{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=b=>b<1024?b+' B':b<1048576?(b/1024).toFixed(0)+' KB':(b/1048576).toFixed(1).replace('.',',')+' MB';
const tok=n=>n<1000?n+'':n<1e6?(n/1000).toFixed(n<1e4?1:0).replace('.',',')+' mil':(n/1e6).toFixed(1).replace('.',',')+' M';
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),3200)}
const base=n=>n.replace(/\.[^.]+$/,'')||'documento';
const safe=s=>String(s).replace(/[\\/:*?"<>|]+/g,'_').trim()||'hoja';

/* ---- pestañas ---- */
const tabs=$('tabs');
function show(t){
  for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.t===t);
  $('tMedia').hidden=t!=='media';$('tDocs').hidden=t!=='docs';$('tView').hidden=t!=='view';$('folder').hidden=t==='view';document.querySelector('.foot').hidden=t!=='media';
  document.body.style.paddingBottom=t==='media'?'':'40px';
  try{localStorage.setItem('reductor-tab',t)}catch(e){}
}
tabs.addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.t)});
try{const t=localStorage.getItem('reductor-tab');if(t==='docs'||t==='view')show(t)}catch(e){}

/* ---- carga perezosa de librerías ---- */
const loaded={};
const VER='__APPVER__';
function script(src){return loaded[src]||(loaded[src]=new Promise((r,j)=>{const s=document.createElement('script');s.src=src+(src.includes('?')?'&':'?')+'v='+VER;s.onload=r;s.onerror=()=>{delete loaded[src];j(new Error('No se pudo cargar una pieza de la app. Comprueba la conexión y prueba otra vez.'))};document.head.appendChild(s)}))}
let pdfjs=null;
async function getPdf(){if(!pdfjs){const u=new URL('lib/pdf.min.mjs',location.href).href;pdfjs=await import(u);pdfjs.GlobalWorkerOptions.workerSrc=new URL('lib/pdf.worker.min.mjs',location.href).href}return pdfjs}
const getXlsx=()=>script('lib/xlsx.js').then(()=>window.XLSX);
const getPq=()=>script('lib/parquet.js').then(()=>window.PQ);
async function getTd(){await script('lib/turndown.js');await script('lib/turndown-gfm.js');const t=new TurndownService({headingStyle:'atx',bulletListMarker:'-',codeBlockStyle:'fenced',emDelimiter:'*'});t.use(turndownPluginGfm.gfm);t.remove(['script','style','img']);return t}

/* ---- tipos ---- */
function kindOf(f){
  const n=f.name.toLowerCase(),t=f.type;
  if(/\.pdf$/.test(n)||t==='application/pdf')return'pdf';
  if(/\.docx$/.test(n))return'docx';
  if(/\.(xlsx|xlsm|xls|ods|xlsb|numbers)$/.test(n))return'sheet';
  if(/\.(csv|tsv)$/.test(n)||t==='text/csv')return'sheet';
  if(/\.parquet$/.test(n))return'parquet';
  if(/\.json$/.test(n))return'json';
  if(/\.html?$/.test(n)||t==='text/html')return'html';
  if(/\.(txt|md|markdown|log|xml)$/.test(n)||/^text\//.test(t))return'text';
  if(/\.(jpe?g|png|webp|heic|heif|bmp|gif|tiff?)$/.test(n)||/^image\//.test(t))return'image';
  if(/\.doc$/.test(n))return'doc';
  return null;
}
const LABEL={image:'Foto con texto',pdf:'PDF',docx:'Word',sheet:'Hoja de cálculo',parquet:'Parquet',json:'JSON',html:'Página web',text:'Texto'};
const CAN={image:['md','txt','json'],pdf:['md','txt','csv','json','xlsx'],docx:['md','txt','csv','xlsx'],sheet:['csv','xlsx','md','json','parquet','txt'],parquet:['csv','xlsx','md','json','txt','parquet'],json:['csv','xlsx','md','parquet','txt','json'],html:['md','txt','csv','xlsx'],text:['md','txt']};
const HINT={md:'Markdown: ideal para PDF, Word y fotos con texto (tickets, apuntes, documentos). Las hojas de cálculo salen como tablas.',csv:'CSV: tablas en el formato más ligero. Se abre bien en Excel en español (columnas separadas por punto y coma). En PDF intenta reconstruir las tablas sencillas.',txt:'Texto: solo el contenido, sin formato.',json:'JSON: datos con el nombre de la columna en cada fila. En PDF, el texto de cada página.',parquet:'Parquet: para tablas grandes que se analizan con código. Solo para Excel, CSV y JSON.',xlsx:'Excel: un .xlsx con cada hoja y cada columna en su sitio, para abrirlo y revisarlo.'};

/* ---- utilidades de texto y tablas ---- */
const tidy=s=>s.replace(/\r\n?/g,'\n').replace(/[ \t ]+\n/g,'\n').replace(/[ \t]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim()+'\n';
const csvCell=v=>{if(v==null)return'';v=v instanceof Date?v.toISOString().slice(0,v.getUTCHours()||v.getUTCMinutes()?16:10):String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
/* CSV pensado para Excel en español: separador ;, coma decimal y BOM (lo añade csvOut) */
const xlCell=v=>{if(v==null)return'';if(typeof v==='number')v=String(v).replace('.',',');else v=v instanceof Date?csvCell(v):String(v);return /[";\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const toCsv=rows=>rows.map(r=>r.map(xlCell).join(';')).join('\r\n')+'\r\n';
const csvOut=(name,text)=>({name,blob:new Blob(['﻿'+text],{type:'text/csv;charset=utf-8'}),text});
async function toXlsx(sheets){const X=await getXlsx(),wb=X.utils.book_new(),used=new Set();
  for(const s of sheets){let n=String(s.name||'Hoja').replace(/[\\\/?*\[\]:]/g,' ').slice(0,31).trim()||'Hoja',k=2;while(used.has(n.toLowerCase()))n=n.slice(0,28)+' '+(k++);used.add(n.toLowerCase());
    const dt=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,rows=s.rows.map((r,i)=>i?r.map(v=>{const m=typeof v==='string'&&v.match(dt);return m&&+m[2]<=12&&+m[1]<=31?new Date(+m[3],m[2]-1,+m[1]):v}):r);
    const ws=X.utils.aoa_to_sheet(rows,{cellDates:true,dateNF:'dd/mm/yyyy'});X.utils.book_append_sheet(wb,ws,n)}
  return new Blob([X.write(wb,{type:'array',bookType:'xlsx',compression:true})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
const mdCell=v=>v==null?'':(v instanceof Date?csvCell(v):String(v)).replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
function toMdTable(rows){
  if(!rows.length)return'';const w=rows.reduce((m,r)=>Math.max(m,r.length),0);const pad=r=>{const o=r.slice();while(o.length<w)o.push('');return o};
  const [h,...b]=rows.map(pad);return['| '+h.map(mdCell).join(' | ')+' |','|'+h.map(()=>'---').join('|')+'|',...b.map(r=>'| '+r.map(mdCell).join(' | ')+' |')].join('\n')+'\n';
}
function trimRows(rows){
  rows=rows.filter(r=>r.some(v=>v!=null&&v!==''));
  let w=0;for(const r of rows)for(let i=r.length-1;i>=0;i--)if(r[i]!=null&&r[i]!==''){w=Math.max(w,i+1);break}
  return rows.map(r=>{const o=r.slice(0,w);while(o.length<w)o.push(null);return o});
}
function headers(row){const seen={};return row.map((v,i)=>{let h=(v==null||v==='')?'columna_'+(i+1):String(v).trim();if(seen[h])h+='_'+(++seen[h]);else seen[h]=1;return h})}
function toObjects(rows){if(!rows.length)return[];const h=headers(rows[0]);return rows.slice(1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i] instanceof Date?csvCell(r[i]):(r[i]??null)])))}
async function toParquet(rows){
  const PQ=await getPq();if(rows.length<1)throw new Error('La tabla está vacía');
  const h=headers(rows[0]),body=rows.slice(1);
  const columnData=h.map((name,i)=>{
    let vals=body.map(r=>r[i] instanceof Date?csvCell(r[i]):(r[i]===''?null:r[i]??null));
    const nn=vals.filter(v=>v!=null);
    let type='STRING';
    if(nn.length&&nn.every(v=>typeof v==='number'))type='DOUBLE';
    else if(nn.length&&nn.every(v=>typeof v==='boolean'))type='BOOLEAN';
    else vals=vals.map(v=>v==null?null:typeof v==='object'?JSON.stringify(v):String(v));
    return{name,data:vals,type};
  });
  return new Blob([PQ.parquetWriteBuffer({columnData})],{type:'application/vnd.apache.parquet'});
}
const textOut=(name,text,mime)=>({name,blob:new Blob([text],{type:(mime||'text/plain')+';charset=utf-8'}),text});

/* ---- PDF ---- */
async function readPdf(file){
  const pdfjs=await getPdf();
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  const pages=[];
  for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p),tc=await page.getTextContent(),H=page.view[3]-page.view[1],Y0=page.view[1];
    const items=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],h:Math.hypot(i.transform[2],i.transform[3])||i.height||10,w:i.width}));
    items.sort((a,b)=>b.y-a.y||a.x-b.x);
    const lines=[];
    for(const it of items){if(!it.s.trim()&&!lines.length)continue;
      const L=lines[lines.length-1];
      if(L&&Math.abs(L.y-it.y)<=Math.max(2,it.h*.35))L.items.push(it);else lines.push({y:it.y,items:[it]});
    }
    for(const L of lines){L.items.sort((a,b)=>a.x-b.x);L.h=Math.max(...L.items.map(i=>i.h));L.x=L.items[0].x;
      let s='',cells=[],cur='',last=null;
      for(const i of L.items){if(last){const gap=i.x-(last.x+last.w);if(gap>L.h*.6){cells.push(cur.trim());cur=''}else if(gap>L.h*.15&&!/\s$/.test(cur)&&!/^\s/.test(i.s))cur+=' '}
        cur+=i.s;last=i}
      cells.push(cur.trim());L.cells=cells.filter((c,k)=>c||k);L.text=L.cells.join(' ').replace(/\s+/g,' ').trim()}
    const ls=lines.filter(l=>l.text);for(const l of ls)l.edge=(l.y-Y0)>H*.93||(l.y-Y0)<H*.07;pages.push(ls);page.cleanup();
  }
  await doc.destroy();
  // quitar cabeceras y pies repetidos y números de página
  if(pages.length>=3){const key=t=>t.replace(/\d+/g,'#').toLowerCase(),cnt={};
    for(const pg of pages){const seen=new Set();for(const l of pg.filter(l=>l.edge)){const k=key(l.text);if(!seen.has(k)){seen.add(k);cnt[k]=(cnt[k]||0)+1}}}
    for(const pg of pages)for(let i=pg.length-1;i>=0;i--){const l=pg[i],k=key(l.text);if(l.edge&&(cnt[k]>=pages.length*.6||/^(p[aá]g(ina)?\.?\s*)?\d+(\s*(de|\/)\s*\d+)?$/i.test(l.text)))pg.splice(i,1)}}
  if(!pages.some(p=>p.length))throw Object.assign(new Error('notext'),{que:'Este PDF no tiene texto: parece escaneado (fotos de páginas).',hacer:'Haz fotos o capturas de las páginas y conviértelas aquí como «fotos con texto».'});
  return pages;
}
function pdfMd(pages,plain){
  const all=pages.flat(),sz={};for(const l of all){const k=Math.round(l.h);sz[k]=(sz[k]||0)+l.text.length}
  const body=+Object.entries(sz).sort((a,b)=>b[1]-a[1])[0][0];
  const blocks=[];let para=null,prev=null;
  const push=(t,kind)=>blocks.push({t,kind});
  const flush=()=>{if(para){push(para.t,para.kind);para=null}};
  const BUL=/^[•▪◦●○■□➢►\-–*]\s*/;
  for(const pg of pages){prev=null;
    for(let i=0;i<pg.length;i++){const l=pg[i],t=l.text,r=l.h/body;
      // tabla: 2+ líneas seguidas con el mismo nº de celdas (>=2)
      if(!plain&&l.cells.length>=2){let j=i;while(j+1<pg.length&&pg[j+1].cells.length===l.cells.length)j++;
        if(j>i){flush();push(toMdTable(pg.slice(i,j+1).map(x=>x.cells)).trim(),'table');i=j;prev=null;continue}}
      if(!plain&&r>=1.15&&t.length<140){flush();push((r>=1.7?'# ':r>=1.35?'## ':'### ')+t,'h');prev=null;continue}
      if(BUL.test(t)){flush();para={t:'- '+t.replace(BUL,''),kind:'li'};prev=l;continue}
      if(/^\d+[.)]\s/.test(t)){flush();para={t,kind:'li'};prev=l;continue}
      const gap=prev?prev.y-l.y:0;
      if(para&&prev&&gap<l.h*1.9&&Math.abs(prev.h-l.h)<1.5){para.t=/[-‐]$/.test(para.t)&&/^[a-záéíóúñ]/.test(t)?para.t.slice(0,-1)+t:para.t+' '+t}
      else{flush();para={t,kind:'p'}}
      prev=l}
    flush()}
  let out='';blocks.forEach((b,k)=>{const p=blocks[k-1];out+=(k?(p.kind==='li'&&b.kind==='li'?'\n':'\n\n'):'')+b.t});
  return tidy(out);
}
function pdfRows(pages){const all=pages.flat(),t=all.filter(l=>l.cells.length>=2);return(t.length>=2?t:all).map(l=>l.cells.length?l.cells:[l.text])}

/* ---- OCR de fotos ---- */
let ocrW=null,ocrLog=null;
async function getOcr(){
  if(!ocrW){await script('lib/ocr/tesseract.min.js');const u=x=>new URL(x,location.href).href;
    ocrW=await Tesseract.createWorker(['spa','eng'],1,{workerPath:u('lib/ocr/worker.min.js'),corePath:u('lib/ocr/'),langPath:u('lib/ocr/lang'),workerBlobURL:false,logger:m=>ocrLog&&ocrLog(m)})}
  return ocrW;
}
async function photoCanvas(file){
  let src,w,h;
  try{const bm=await createImageBitmap(file,{imageOrientation:'from-image'});src=bm;w=bm.width;h=bm.height}
  catch(e){const u=URL.createObjectURL(file),img=new Image();img.src=u;try{await img.decode()}catch(x){throw new Error('No se pudo abrir esta foto. Si es HEIC, pásala antes a JPG con la pestaña «Fotos y vídeos».')}src=img;w=img.naturalWidth;h=img.naturalHeight}
  const s=Math.min(1,2600/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height);if(src.close)src.close();return c;
}
async function ocr(d,to){
  const c=await photoCanvas(d.file);
  ocrLog=m=>{if(m.status==='recognizing text'){d.pct=m.progress;d.step='Leyendo texto'}else d.step='Preparando el lector de texto';dpaint()};
  const w=await getOcr();
  const {data}=await w.recognize(c,{},{text:true,blocks:true});
  c.width=c.height=0;ocrLog=null;d.step='';d.pct=0;
  const paras=[];
  for(const b of data.blocks||[])for(const p of b.paragraphs||[]){
    const lines=(p.lines||[]).map(l=>({t:l.text.replace(/\s+/g,' ').trim(),h:l.bbox.y1-l.bbox.y0,c:l.confidence})).filter(l=>l.t&&l.c>30);
    if(lines.length)paras.push(lines)}
  if(!paras.length){const t=tidy(data.text||'');if(t.trim().length<3)throw new Error('No encontré texto en esta foto.');paras.push(t.split('\n').filter(Boolean).map(t=>({t,h:10,c:data.confidence})))}
  const hs=paras.flat().map(l=>l.h).sort((a,b)=>a-b),med=hs[Math.floor(hs.length/2)]||10;
  const BUL=/^[•▪◦●○■□➢►\-–*·«»©®¢]\s+/,out=[];
  for(const p of paras){
    const ph=p.reduce((s,l)=>s+l.h,0)/p.length,txt=p.map(l=>l.t);
    if(to!=='txt'&&ph>=med*1.25&&txt.join(' ').length<100&&!BUL.test(txt[0])){out.push((ph>=med*1.8?'# ':'## ')+txt.join(' '));continue}
    if(txt.length>1&&txt.every(t=>BUL.test(t)||/^\d+[.)]\s/.test(t))){out.push(txt.map(t=>BUL.test(t)?'- '+t.replace(BUL,''):t).join('\n'));continue}
    let s='';for(const t of txt){if(!s)s=BUL.test(t)?'- '+t.replace(BUL,''):t;else if(BUL.test(t))s+='\n- '+t.replace(BUL,'');else s=/[-‐]$/.test(s)&&/^[a-záéíóúñ]/.test(t)?s.slice(0,-1)+t:s+' '+t}
    out.push(s)}
  d.conf=Math.round(data.confidence||0);
  let joined='';out.forEach((t,i)=>{joined+=(i?(/^- /.test(t)&&/^- /.test(out[i-1])?'\n':'\n\n'):'')+t});
  const text=tidy(joined),b=base(d.file.name);
  if(to==='json')return[textOut(b+'.json',JSON.stringify({archivo:d.file.name,confianza:d.conf,texto:text.trim()}),'application/json')];
  return[textOut(b+(to==='md'?'.md':'.txt'),text,to==='md'?'text/markdown':'text/plain')];
}
function dpaint(){const n=performance.now();if(n-(dpaint.t||0)<400)return;dpaint.t=n;drender()}

/* ---- CSV propio (rápido, detecta separador y codificación) ---- */
async function readText(f){
  const buf=new Uint8Array(await f.arrayBuffer());let t;
  try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){t=new TextDecoder('windows-1252').decode(buf)}
  return t.charCodeAt(0)===0xFEFF?t.slice(1):t;
}
function sniff(text){
  const sample=text.slice(0,20000).split(/\r?\n/).filter(Boolean).slice(0,30);let best=',',score=-1;
  for(const d of [';',',','\t','|']){const c=sample.map(l=>l.split(d).length-1);if(!c[0])continue;const same=c.filter(x=>x===c[0]).length;const sc=same*100+c[0];if(sc>score){score=sc;best=d}}
  return best;
}
function parseCsv(text,d){
  const rows=[];let row=[],cell='',q=false,i=0;const n=text.length,dc=d.charCodeAt(0);
  while(i<n){const c=text.charCodeAt(i);
    if(q){if(c===34){if(text.charCodeAt(i+1)===34){cell+='"';i+=2;continue}q=false;i++;continue}
      const j=text.indexOf('"',i);if(j<0){cell+=text.slice(i);i=n;break}cell+=text.slice(i,j);i=j;continue}
    if(c===34&&cell===''){q=true;i++;continue}
    if(c===dc){row.push(cell);cell='';i++;continue}
    if(c===10||c===13){row.push(cell);cell='';rows.push(row);row=[];if(c===13&&text.charCodeAt(i+1)===10)i++;i++;continue}
    let j=i+1;while(j<n){const k=text.charCodeAt(j);if(k===dc||k===10||k===13||k===34)break;j++}cell+=text.slice(i,j);i=j}
  if(cell!==''||row.length){row.push(cell);rows.push(row)}
  return rows;
}
function typeCols(rows,d){
  if(rows.length<2)return rows;const w=Math.max(...rows.slice(0,1000).map(r=>r.length));
  const es=d===';';
  const num=v=>{v=v.trim();if(!v)return null;
    if(es){if(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v))v=v.replace(/\./g,'');if(/^-?\d+(,\d+)?$/.test(v))return+v.replace(',','.')}
    if(/^-?\d+(\.\d+)?$/.test(v))return+v;return NaN};
  for(let c=0;c<w;c++){let ok=true,any=false;
    for(let r=1;r<rows.length;r++){const v=rows[r][c];if(v==null||v==='')continue;
      if(/^-?0\d/.test(v.trim())){ok=false;break}const x=num(v);if(x===null)continue;if(Number.isNaN(x)||!Number.isFinite(x)){ok=false;break}any=true}
    if(ok&&any)for(let r=1;r<rows.length;r++){const v=rows[r][c];rows[r][c]=v==null||v===''?null:num(v)}
    else for(let r=1;r<rows.length;r++)if(rows[r][c]==='')rows[r][c]=null}
  return rows;
}

/* ---- conversiones ---- */
async function sheetsOf(it){
  const f=it.file,n=f.name.toLowerCase();
  if(it.kind==='parquet'&&f.size>10*1048576){const g=pqChunks(f,null,50000),r=await g.next();await g.return();const rows=r.value?r.value.rows:[[]];it.partial=rows.length-1;return[{name:base(f.name),rows}]}
  if(it.kind==='parquet'){const PQ=await getPq();const buf=await f.arrayBuffer();const objs=await PQ.parquetReadObjects({file:buf,compressors:PQ.compressors});const h=objs.length?Object.keys(objs[0]):[];
    return[{name:base(f.name),rows:[h,...objs.map(o=>h.map(k=>{const v=o[k];return typeof v==='bigint'?Number(v):v instanceof Date?v:(v!=null&&typeof v==='object')?JSON.stringify(v):v}))]}]}
  if(it.kind==='json'){let j=JSON.parse(await f.text());if(!Array.isArray(j)){const arr=Object.values(j).find(Array.isArray);if(arr)j=arr;else j=[j]}
    if(j.every(Array.isArray))return[{name:base(f.name),rows:j}];
    const h=[...new Set(j.flatMap(o=>o&&typeof o==='object'?Object.keys(o):['valor']))];
    return[{name:base(f.name),rows:[h,...j.map(o=>h.map(k=>{const v=o&&typeof o==='object'?o[k]:o;return v!=null&&typeof v==='object'?JSON.stringify(v):v??null}))]}]}
  if((/\.(csv|tsv)$/.test(n)||f.type==='text/csv')&&f.size>150*1048576){const p=await bigPreview(f);it.partial=p.rows.length-1;return[{name:base(f.name),rows:p.rows}]}
  if(/\.(csv|tsv)$/.test(n)||f.type==='text/csv'){const text=await readText(f),d=/\.tsv$/.test(n)?'\t':sniff(text);return[{name:base(f.name),rows:typeCols(trimRows(parseCsv(text,d)),d)}]}
  const X=await getXlsx(),bytes=new Uint8Array(await f.arrayBuffer());
  if(/\.(xlsx|xlsm|xlsb|ods|numbers)$/.test(n)&&!(bytes[0]===0x50&&bytes[1]===0x4B))throw Object.assign(new Error('notzip'),{que:'Esta hoja de cálculo está dañada o no es un Excel de verdad.',hacer:'Ábrela en Excel, guárdala de nuevo como .xlsx y vuelve a probar.'});
  const wb=X.read(bytes,{type:'array',cellDates:true,dense:true});
  return wb.SheetNames.map(s=>({name:s,rows:trimRows(X.utils.sheet_to_json(wb.Sheets[s],{header:1,raw:true,defval:null,blankrows:false}))})).filter(s=>s.rows.length);
}
async function convert(it,to){
  const f=it.file,k=it.kind;let b=base(f.name);
  if(!CAN[k].includes(to))throw new Error(LABEL[k]+' no se puede pasar a '+to.toUpperCase()+'. Prueba con '+CAN[k].map(x=>x.toUpperCase()).join(', ')+'.');
  if(k==='image')return ocr(it,to);
  if(k==='pdf'){const pages=await readPdf(f);
    if(to==='md')return[textOut(b+'.md',pdfMd(pages,false),'text/markdown')];
    if(to==='txt')return[textOut(b+'.txt',pdfMd(pages,true))];
    if(to==='json')return[textOut(b+'.json',JSON.stringify(pages.map((p,i)=>({pagina:i+1,texto:pdfMd([p],true).trim()}))),'application/json')];
    if(to==='csv')return[csvOut(b+'.csv',toCsv(pdfRows(pages)))];
    if(to==='xlsx')return[{name:b+'.xlsx',blob:await toXlsx([{name:'Tabla',rows:pdfRows(pages)}])}]}
  if(k==='docx'||k==='html'){
    let html;if(k==='docx'){await script('lib/mammoth.js');html=(await mammoth.convertToHtml({arrayBuffer:await f.arrayBuffer()})).value}else html=await f.text();
    const dom=new DOMParser().parseFromString(html,'text/html');
    if(to==='csv'||to==='xlsx'){const ts=[...dom.querySelectorAll('table')];if(!ts.length)throw new Error('Este documento no tiene tablas para pasar a '+(to==='csv'?'CSV':'Excel')+'.');
      const tr=ts.map(t=>[...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim())));
      if(to==='xlsx')return[{name:b+'.xlsx',blob:await toXlsx(tr.map((rows,i)=>({name:'Tabla '+(i+1),rows})))}];
      return tr.map((rows,i)=>csvOut(b+(ts.length>1?'_tabla'+(i+1):'')+'.csv',toCsv(rows)))}
    if(to==='txt'){let t;if(k==='docx')t=(await mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value;
      else{dom.querySelectorAll('script,style').forEach(e=>e.remove());dom.querySelectorAll('td,th').forEach(e=>e.append('\t'));dom.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr,br,section,article,header,footer,blockquote,pre').forEach(e=>e.append('\n'));t=dom.body.textContent||''}
      return[textOut(b+'.txt',tidy(t))]}
    const td=await getTd(),tabs=[];
    for(const t of [...dom.querySelectorAll('table')].reverse()){const rows=[...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()));const ph=dom.createElement('p');ph.textContent='TABLA'+tabs.length+'XQZ';tabs.push(toMdTable(trimRows(rows)).trim());t.replaceWith(ph)}
    let md=td.turndown(dom.body.innerHTML);tabs.forEach((m,i)=>{md=md.replace('TABLA'+i+'XQZ',m)});
    return[textOut(b+'.md',tidy(md),'text/markdown')]}
  if(k==='text'){const t=tidy(await f.text());return[textOut(b+(to==='md'?'.md':'.txt'),t,to==='md'?'text/markdown':'text/plain')]}
  // tablas
  await loadSheets(it);if(!it.filters&&!it.notpl){const t=matchTpl(it);if(t)useTpl(it,t)}
  const sheets=it.sheets.map(s=>({name:s.name,rows:applyF(s.rows,it.filters&&it.filters[s.name])}));if(!sheets.length)throw new Error('No hay datos en este archivo.');
  const fl=it.filters&&Object.values(it.filters).some(isOn)?'_filtrado':'';
  return tableOut(b+fl,sheets,to);
}
async function tableOut(b,sheets,to){
  const many=sheets.length>1,nm=s=>b+(many?'_'+safe(s.name):'');
  if(to==='csv')return sheets.map(s=>csvOut(nm(s)+'.csv',toCsv(s.rows)));
  if(to==='xlsx')return[{name:b+'.xlsx',blob:await toXlsx(sheets)}];
  if(to==='md')return[textOut(b+'.md',sheets.map(s=>(many?'## '+s.name+'\n\n':'')+toMdTable(s.rows)).join('\n'),'text/markdown')];
  if(to==='txt')return[textOut(b+'.txt',sheets.map(s=>(many?s.name+'\n':'')+s.rows.map(r=>r.map(v=>v==null?'':v instanceof Date?csvCell(v):String(v)).join('\t')).join('\n')).join('\n\n')+'\n')];
  if(to==='json'){const o=many?Object.fromEntries(sheets.map(s=>[s.name,toObjects(s.rows)])):toObjects(sheets[0].rows);return[textOut(b+'.json',JSON.stringify(o),'application/json')]}
  if(to==='parquet'){const outs=[];for(const s of sheets)outs.push({name:nm(s)+'.parquet',blob:await toParquet(s.rows)});return outs}
}

/* ---- unir tablas en un solo archivo ---- */
let merge=false,addSrc=true,mergeView=null,allDoc=null;
try{merge=localStorage.getItem('reductor-unir')==='1';addSrc=localStorage.getItem('reductor-origen')!=='0'}catch(e){}
async function runMerge(list){
  const groups=new Map();
  for(const d of list){d.status='work';d.step='Leyendo para unir';drender();
    try{await loadSheets(d);if(!d.filters&&!d.notpl){const t=matchTpl(d);if(t)useTpl(d,t)}
      for(const sh of d.sheets){const rk=headers(sh.rows[0]||[]).join('|').toLowerCase(),useAll=mergeView&&isOn(mergeView.f)&&rk===mergeView.key;
        const rows=applyF(sh.rows,useAll?mergeView.f:(d.filters&&d.filters[sh.name]));if(!rows.length||!rows[0].length)continue;
        const key=headers(rows[0]).join('|').toLowerCase();let g=groups.get(key);
        if(!g){g={header:rows[0],body:[],docs:[],fmts:new Set(),tpls:new Set(),filt:false,sheet:d.sheets.length>1?sh.name:''};groups.set(key,g)}
        const label=d.file.name+(d.sheets.length>1?' · '+sh.name:'');
        for(let r=1;r<rows.length;r++)g.body.push(addSrc?[label,...rows[r]]:rows[r]);
        if(!g.docs.includes(d))g.docs.push(d);g.fmts.add(d.fmt||'');if(d.tpl)g.tpls.add(d.tpl);if(d.filters&&Object.values(d.filters).some(isOn))g.filt=true}
      d.step=''}
    catch(e){d.status='err';d.err=friendly(e);d.step='';drender()}}
  const gs=[...groups.values()],multi=gs.filter(g=>g.docs.length>1).length;let k=0;
  for(const g of gs){
    const fm=g.fmts.size===1&&[...g.fmts][0]&&CAN.sheet.includes([...g.fmts][0])?[...g.fmts][0]:target;
    const single=g.docs.length===1;
    const name=single?base(g.docs[0].file.name)+(g.sheet?'_'+safe(g.sheet):'')+(g.filt?'_filtrado':''):'consolidado'+(g.tpls.size===1?'_'+safe([...g.tpls][0]).replace(/\s+/g,'_'):'')+(multi>1?'_'+(++k):'');
    const rows=[addSrc&&!single?['Archivo',...g.header]:g.header,...(single&&addSrc?g.body.map(r=>r.slice(1)):g.body)];
    const d0=g.docs[0];d0.status='work';d0.step='Creando el archivo';drender();
    try{const outs=await tableOut(name,[{name:'Consolidado',rows}],fm);
      d0.outs=(d0.outs||[]).concat(outs);
      for(const d of g.docs){if(d.status==='err')continue;d.note=single?(gs.length>1?'Sus columnas son distintas a las de los demás: sale en un archivo aparte.':''):`Unido con ${g.docs.length-1} archivo${g.docs.length>2?'s':''} más en «${outs[0].name}»: ${(rows.length-1).toLocaleString('es-ES')} filas.`;
        if(d!==d0){d.status='merged';d.outs=null}else d.status='done'}}
    catch(e){d0.status='err';d0.err=friendly(e)}
    d0.step='';drender()}
  for(const d of list)if(d.status==='work'){d.status='pend';d.step=''}
}
async function openAll(){
  const tab=docs.filter(d=>TAB.includes(d.kind)&&d.status!=='err');if(tab.length<2){toast('Elige al menos dos tablas para verlas juntas.');return}
  const btn=$('dfvall');btn.disabled=true;btn.textContent='Juntando los datos…';
  try{const groups=new Map();
    for(const d of tab){try{await loadSheets(d)}catch(e){d.status='err';d.err=friendly(e);continue}
      for(const sh of d.sheets){if(!sh.rows.length)continue;const k=headers(sh.rows[0]).join('|').toLowerCase();let g=groups.get(k);if(!g){g={k,header:sh.rows[0],body:[],n:0};groups.set(k,g)}
        for(let r=1;r<sh.rows.length;r++)g.body.push(sh.rows[r]);g.n++}}
    const g=[...groups.values()].sort((a,b)=>b.n-a.n||b.body.length-a.body.length)[0];if(!g){toast('No hay datos para juntar.');return}
    allDoc={id:'all',isAll:true,kind:'sheet',status:'pend',file:{name:'Todas juntas ('+g.n+' tablas con las mismas columnas)'},sheets:[{name:'Todas',rows:[g.header,...g.body]}],key:g.k};
    if(mergeView&&mergeView.key===g.k)allDoc.filters={Todas:mergeView.f};
    await openFv(allDoc);
  }finally{btn.disabled=false;btn.textContent='Ver y filtrar todas juntas'}
}
function allClosed(d){mergeView={key:d.key,f:d.filters&&d.filters.Todas||{q:'',conds:[],cols:null}};for(const x of docs)if(TAB.includes(x.kind)){x.outs=null;x.note='';if(x.status!=='err')x.status='pend'}allSummary();drender()}
function allSummary(){const f=mergeView&&mergeView.f,on=isOn(f);$('dfvallst').textContent=on?'Filtro común: '+((f.conds||[]).filter(c=>mkTest(c,0)).length)+' condición(es)'+(f.cols?', '+f.cols.length+' columnas':'')+(f.q?', búsqueda «'+f.q+'»':'')+'. Se aplica a todas las tablas al unirlas.':'Sin filtro común: cada fichero usa su propio filtro o plantilla.';$('dfvallclr').hidden=!on}
function setMerge(v){merge=v;$('dmerge').checked=v;const fm=document.getElementById('fmerge');if(fm)fm.checked=v;$('dsrcw').hidden=!v;$('dallw').hidden=!v;try{localStorage.setItem('reductor-unir',v?'1':'0')}catch(e){}for(const d of docs)if(!dbusy&&TAB.includes(d.kind)&&!d.nofv){d.outs=null;d.status='pend';d.note=''}drender()}

/* ---- ver y filtrar tablas ---- */
const TAB=['sheet','parquet','json'];
async function loadSheets(d){if(!d.sheets)d.sheets=await sheetsOf(d);return d.sheets}
const OPS=[['in','es uno de'],['notin','no es ninguno de'],['has','contiene'],['nothas','no contiene'],['eq','es igual a'],['ne','no es igual a'],['gt','es mayor que'],['lt','es menor que'],['bt','está entre'],['empty','está vacía'],['full','no está vacía']];
const low=v=>v==null?'':(v instanceof Date?csvCell(v):String(v)).toLowerCase().trim();
const nrm=v=>low(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
function asNum(v){if(typeof v==='number')return v;if(v instanceof Date)return v.getTime();if(v==null)return NaN;const s=String(v).trim();
  let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);if(m)return Date.UTC(+m[3],m[2]-1,+m[1]);
  m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return Date.UTC(+m[1],m[2]-1,+m[3]);
  const t=s.replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.');return /^-?\d+(\.\d+)?$/.test(t)?+t:NaN}
function mkTest(c,i){
  const q=low(c.val),q2=low(c.val2),nq=asNum(q),nq2=asNum(q2),set=new Set((c.vals||[]).map(nrm));
  switch(c.op){
    case'in':return set.size?r=>set.has(nrm(r[i])):null;
    case'notin':return set.size?r=>!set.has(nrm(r[i])):null;
    case'has':return q?r=>low(r[i]).includes(q):null;
    case'nothas':return q?r=>!low(r[i]).includes(q):null;
    case'eq':return q?r=>{const a=asNum(r[i]);return!isNaN(a)&&!isNaN(nq)?a===nq:low(r[i])===q}:null;
    case'ne':return q?r=>{const a=asNum(r[i]);return!isNaN(a)&&!isNaN(nq)?a!==nq:low(r[i])!==q}:null;
    case'gt':return isNaN(nq)?null:r=>asNum(r[i])>nq;
    case'lt':return isNaN(nq)?null:r=>asNum(r[i])<nq;
    case'bt':if(isNaN(nq)&&isNaN(nq2))return null;return r=>{const a=asNum(r[i]);return!isNaN(a)&&(isNaN(nq)||a>=nq)&&(isNaN(nq2)||a<=nq2)};
    case'empty':return r=>low(r[i])==='';case'full':return r=>low(r[i])!=='';}
  return null;
}
/* f = {q, cols:[nombres]|null, conds:[{col:nombre,op,val,val2,vals}]} */
function applyF(rows,f){
  if(!f||!rows.length)return rows;const h=headers(rows[0]),ix=n=>h.indexOf(n);
  const cols=f.cols?f.cols.map(ix).filter(i=>i>=0):[...h.keys()],q=low(f.q);
  const tests=(f.conds||[]).map(c=>{const i=ix(c.col);return i<0?null:mkTest(c,i)}).filter(Boolean);
  const out=[cols.map(c=>rows[0][c])];
  for(let i=1;i<rows.length;i++){const r=rows[i];
    if(q&&!r.some(v=>low(v).includes(q)))continue;
    let ok=true;for(const t of tests)if(!t(r)){ok=false;break}if(!ok)continue;
    out.push(cols.map(c=>r[c]))}
  return out;
}
const isOn=f=>!!f&&(!!(f.q&&f.q.trim())||!!f.cols||(f.conds||[]).some(c=>mkTest(c,0)));
function distinct(rows,i,max){const s=new Map();for(let r=1;r<rows.length;r++){const v=rows[r][i];if(v==null||v==='')continue;const k=v instanceof Date?csvCell(v):String(v);s.set(k,(s.get(k)||0)+1);if(s.size>max)return null}return[...s.entries()].sort((a,b)=>b[1]-a[1])}

/* ---- plantillas ---- */
const TPLK='reductor-plantillas';
const tpls=()=>{try{return JSON.parse(localStorage.getItem(TPLK))||[]}catch(e){return[]}};
const saveTpls=l=>{try{localStorage.setItem(TPLK,JSON.stringify(l))}catch(e){toast('No se pudieron guardar las plantillas en este navegador.')}};
const fkey=n=>base(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\d+/g,' ').replace(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic|trim|t)\b/g,' ').replace(/[^a-z]+/g,' ').trim();
function matchTpl(d){
  if(!d.sheets||!d.sheets.length)return null;const h=headers(d.sheets[0].rows[0]||[]),hs=h.join('|').toLowerCase(),fk=fkey(d.file.name);
  let best=null,score=0;
  for(const t of tpls()){
    const need=[...(t.f.cols||[]),...(t.f.conds||[]).map(c=>c.col)];if(!need.every(n=>h.includes(n)))continue;
    const sc=(t.headers===hs?2:0)+(t.fkey&&t.fkey===fk?1:0);if(sc>score){score=sc;best=t}}
  return best;
}
function useTpl(d,t){d.tpl=t?t.name:null;d.filters={};if(t)d.filters[d.sheets[0].name]=JSON.parse(JSON.stringify(t.f));d.fmt=t&&t.fmt||null}

let fv=null;
const fvS=()=>fv.d.sheets[fv.sheet],H=()=>headers(fvS().rows[0]||[]);
async function openFv(d){
  d.step='Abriendo los datos';d.status='work';drender();
  try{await loadSheets(d)}catch(e){d.status='err';d.err=friendly(e);d.step='';drender();return}
  d.status=d.outs?'done':'pend';d.step='';
  if(!d.sheets.length){drender();toast('Este archivo no tiene datos.');return}
  if(!d.filters&&!d.notpl){const t=matchTpl(d);if(t)useTpl(d,t)}
  d.filters=d.filters||{};drender();fv={d,sheet:0};
  $('fvname').textContent=d.file.name+(d.tpl?' · plantilla «'+d.tpl+'»':'')+(d.partial?' · Archivo muy grande: ves las primeras '+d.partial.toLocaleString('es-ES')+' filas. Los filtros se aplicarán al archivo entero al convertir.':'');
  $('fvsheetw').hidden=d.sheets.length<2;$('fvsheet').innerHTML=d.sheets.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  $('fvtname').value=d.tpl||'';$('fvtfmt').value=d.fmt||'';
  loadSheetUi();$('fv').hidden=false;document.body.style.overflow='hidden';
}
function curF(){const k=fvS().name;return fv.d.filters[k]||(fv.d.filters[k]={q:'',conds:[],cols:null})}
function loadSheetUi(){const f=curF(),h=H();
  $('fvq').value=f.q||'';
  $('fvcols').innerHTML=h.map((n,i)=>`<label class="chip"><input type="checkbox" data-col="${esc(n)}" ${!f.cols||f.cols.includes(n)?'checked':''}> ${esc(n)}</label>`).join('');
  drawConds();fvUpdate()}
function drawConds(){const f=curF(),h=H(),rows=fvS().rows;
  $('fvconds').innerHTML=f.conds.map((c,k)=>{const i=h.indexOf(c.col),dv=i<0?null:distinct(rows,i,80);
    let val='';
    if(c.op==='in'||c.op==='notin')val=dv?`<div class="chips vals">${dv.map(([v,n])=>`<label class="chip"><input type="checkbox" data-v="${esc(v)}" ${(c.vals||[]).includes(v)?'checked':''}> ${esc(v)} <small>${n.toLocaleString('es-ES')}</small></label>`).join('')}</div>`:'<p class="note">Esta columna tiene muchos valores distintos: pega o carga abajo la lista de los que quieres.</p>';
    if(c.op==='in'||c.op==='notin'){const vs=c.vals||[],seen=new Set(i<0?[]:(dv||[]).map(([v])=>nrm(v)));
      val+=`<details class="lst" ${c.listOpen||(!dv&&true)?'open':''}><summary>Pegar o cargar una lista de valores</summary><textarea data-f="list" rows="4" placeholder="Un valor por línea (por ejemplo, un nombre en cada línea)">${esc(vs.join('\n'))}</textarea><div class="acts" style="margin-top:6px"><label class="btn ghost sm" style="display:inline-flex;align-items:center">Cargar lista desde un archivo<input type="file" data-f="listfile" class="vh" accept=".txt,.csv,.xlsx,.xls,.ods"></label></div><p class="note" style="margin:4px 0 0">${vs.length?vs.length.toLocaleString('es-ES')+' valor'+(vs.length>1?'es':'')+' en la lista'+(dv?' · '+vs.filter(v=>seen.has(nrm(v))).length.toLocaleString('es-ES')+' aparecen en estos datos':''):'Sirve también para columnas con muchos valores, como nombres o códigos.'}</p></details>`}
    else if(c.op==='bt')val=`<div class="two"><input data-f="val" value="${esc(c.val||'')}" placeholder="desde (p. ej. 01/10/2025)" aria-label="Desde"><input data-f="val2" value="${esc(c.val2||'')}" placeholder="hasta (p. ej. 31/12/2025)" aria-label="Hasta"></div>`;
    else if(c.op!=='empty'&&c.op!=='full')val=`<input data-f="val" value="${esc(c.val||'')}" placeholder="escribe el valor" aria-label="Valor">`;
    return`<div class="cond" data-k="${k}"><div class="crow"><select data-f="col" aria-label="Columna">${h.map(n=>`<option ${n===c.col?'selected':''}>${esc(n)}</option>`).join('')}</select>
    <select data-f="op" aria-label="Condición">${OPS.map(([v,t])=>`<option value="${v}" ${v===c.op?'selected':''}>${t}</option>`).join('')}</select>
    <button class="x" data-del="${k}" aria-label="Quitar condición" style="position:static">✕</button></div>${val}<p class="note cn" data-n="${k}"></p></div>`}).join('')||'<p class="note">Sin condiciones: se quedan todas las filas. Pulsa «＋ Añadir condición».</p>'}
function defOp(col){const i=H().indexOf(col);return i>=0&&distinct(fvS().rows,i,80)?'in':'has'}
let fvT=null;
function fvUpdate(){clearTimeout(fvT);fvT=setTimeout(()=>{
  const rows=fvS().rows,f=curF(),out=applyF(rows,f),total=rows.length-1,n=out.length-1,ncol=out[0]?out[0].length:0;
  $('fvcount').textContent=`Quedan ${n.toLocaleString('es-ES')} de ${total.toLocaleString('es-ES')} filas · ${ncol} de ${(rows[0]||[]).length} columnas`+(n>50?' · abajo se ven las 50 primeras':'');
  $('fvbadge').textContent=`${n.toLocaleString('es-ES')} filas`;
  f.conds.forEach((c,k)=>{const el=document.querySelector(`[data-n="${k}"]`);if(!el)return;const i=H().indexOf(c.col);el.textContent=i>=0&&mkTest(c,i)?'':'(Esta condición aún no filtra: completa el valor.)'});
  const cell=v=>esc(v==null?'':v instanceof Date?csvCell(v):String(v));
  $('fvtable').innerHTML=ncol?`<thead><tr>${out[0].map(v=>`<th>${cell(v)}</th>`).join('')}</tr></thead><tbody>${out.slice(1,51).map(r=>`<tr>${r.map(v=>`<td>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody>`:'<tbody><tr><td>Elige al menos una columna.</td></tr></tbody>';
},150)}
$('fvsheet').addEventListener('change',e=>{fv.sheet=+e.target.value;loadSheetUi()});
$('fvq').addEventListener('input',e=>{curF().q=e.target.value;fvUpdate()});
$('fvlist').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f||!fv)return;loadList(f,null).then(t=>{toast(t);drawConds();fvUpdate()}).catch(x=>toast(errText(x)))});
$('fvadd').addEventListener('click',()=>{const col=H()[0];curF().conds.push({col,op:defOp(col),val:'',val2:'',vals:[]});drawConds();fvUpdate();const last=$('fvconds').lastElementChild;if(last)last.scrollIntoView({block:'nearest'})});
const condOf=el=>{const box=el.closest('.cond');return box?curF().conds[+box.dataset.k]:null};
function onVal(e){const el=e.target,c=condOf(el);if(!c)return;
  if(el.dataset.f==='val'){c.val=el.value;fvUpdate()}else if(el.dataset.f==='val2'){c.val2=el.value;fvUpdate()}
  else if(el.dataset.v!=null){const box=el.closest('.vals'),all=new Set([...box.querySelectorAll('input')].map(x=>x.dataset.v));c.vals=(c.vals||[]).filter(v=>!all.has(v)).concat([...box.querySelectorAll('input:checked')].map(x=>x.dataset.v));const ta=el.closest('.cond').querySelector('textarea');if(ta)ta.value=c.vals.join('\n');fvUpdate()}
  else if(el.dataset.f==='list'&&e.type!=='change'){c.vals=parseList(el.value);fvUpdate()}}
function parseList(t){const out=[],seen=new Set();for(let l of String(t).split(/\r?\n/)){for(let v of (/[;\t]/.test(l)?l.split(/[;\t]/).slice(0,1):[l])){v=v.replace(/^"|"$/g,'').trim();const k=nrm(v);if(v&&!seen.has(k)){seen.add(k);out.push(v)}}}return out}
async function readGrid(file){
  if(/\.(xlsx|xls|ods)$/i.test(file.name)){const X=await getXlsx(),wb=X.read(new Uint8Array(await file.arrayBuffer()),{type:'array'});return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''})}
  const t=await readText(file);return parseCsv(t,sniff(t)).map(r=>r.map(v=>String(v??'')));
}
/* La primera fila del archivo indica la columna a filtrar (si coincide con el título de una columna de los datos) */
async function loadList(file,c){
  const rows=(await readGrid(file)).filter(r=>r.some(v=>String(v).trim()));if(!rows.length)throw Object.assign(new Error('empty'),{que:'El archivo de la lista está vacío.'});
  const h=H(),f=curF(),m=rows[0].map((v,j)=>({j,col:h.find(x=>nrm(x)===nrm(v))})).filter(x=>x.col),msgs=[];
  if(m.length){m.forEach((x,k)=>{const vals=parseList(rows.slice(1).map(r=>r[x.j]??'').join('\n'));
      let cc=k===0&&c?c:f.conds.find(q=>q.col===x.col&&(q.op==='in'||q.op==='notin'));if(!cc){cc={col:x.col,op:'in',val:'',val2:'',vals:[]};f.conds.push(cc)}
      cc.col=x.col;if(cc.op!=='notin')cc.op='in';cc.vals=vals;cc.listOpen=true;msgs.push('«'+x.col+'»: '+vals.length+' valor'+(vals.length!==1?'es':''))});
    return 'Filtro cargado. '+msgs.join(' · ')+'.'}
  if(!c)throw Object.assign(new Error('nohdr'),{que:'No encuentro la columna a filtrar.',hacer:'Pon en la primera fila del archivo el título de la columna tal y como aparece en tus datos (por ejemplo «'+(h[0]||'Paciente')+'») y debajo un valor por fila.'});
  c.vals=parseList(rows.map(r=>r[0]??'').join('\n'));c.listOpen=true;
  return c.vals.length+' valores cargados en «'+c.col+'». (La primera fila no coincide con ningún título de columna, así que también se ha usado como valor.)'}
$('fvconds').addEventListener('input',onVal);$('fvconds').addEventListener('keyup',onVal);
$('fvconds').addEventListener('change',e=>{const el=e.target,c=condOf(el);if(!c)return;
  if(el.dataset.f==='col'){c.col=el.value;c.op=defOp(c.col);c.val=c.val2='';c.vals=[];drawConds()}
  else if(el.dataset.f==='op'){c.op=el.value;drawConds()}
  else if(el.dataset.f==='list'){c.vals=parseList(el.value);c.listOpen=true;drawConds()}
  else if(el.dataset.f==='listfile'){const f=el.files&&el.files[0];if(f){loadList(f,c).then(t=>{toast(t);drawConds();fvUpdate()}).catch(x=>toast(errText(x)))}return}
  else onVal(e);fvUpdate()});
$('fvconds').addEventListener('toggle',e=>{const d=e.target;if(d.classList&&d.classList.contains('lst')){const c=condOf(d);if(c)c.listOpen=d.open}},true);
$('fvconds').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(b){curF().conds.splice(+b.dataset.del,1);drawConds();fvUpdate()}});
$('fvcols').addEventListener('change',()=>{const ch=[...$('fvcols').querySelectorAll('input')];const on=ch.filter(x=>x.checked).map(x=>x.dataset.col);curF().cols=on.length===ch.length?null:on;fvUpdate()});
$('fvall').addEventListener('click',()=>{curF().cols=null;$('fvcols').querySelectorAll('input').forEach(x=>x.checked=true);fvUpdate()});
$('fvnone').addEventListener('click',()=>{curF().cols=[];$('fvcols').querySelectorAll('input').forEach(x=>x.checked=false);fvUpdate()});
$('fvreset').addEventListener('click',()=>{fv.d.filters[fvS().name]={q:'',conds:[],cols:null};fv.d.tpl=null;fv.d.notpl=true;loadSheetUi()});
$('fvtfmt').addEventListener('change',e=>{fv.d.fmt=e.target.value||null});
$('fvtsave').addEventListener('click',()=>{
  const name=$('fvtname').value.trim();if(!name){toast('Escribe un nombre para la plantilla.');$('fvtname').focus();return}
  const f=JSON.parse(JSON.stringify(curF())),h=H();
  const l=tpls().filter(t=>t.name.toLowerCase()!==name.toLowerCase());
  l.push({name,f,fmt:$('fvtfmt').value||null,headers:h.join('|').toLowerCase(),fkey:fkey(fv.d.file.name),creada:new Date().toLocaleDateString('es-ES')});
  saveTpls(l);fv.d.tpl=name;fv.d.notpl=false;$('fvname').textContent=fv.d.file.name+' · plantilla «'+name+'»';drawTpls();toast('Plantilla «'+name+'» guardada. Se usará sola con los archivos que tengan las mismas columnas.')});
function closeFv(){$('fv').hidden=true;document.body.style.overflow='';const d=fv.d;fv=null;d.outs=null;d.err='';if(d.status!=='work')d.status='pend';if(d.isAll)allClosed(d);drender()}
$('fvok').addEventListener('click',closeFv);$('fvx').addEventListener('click',closeFv);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&fv)closeFv()});
function fsummary(d){if(!d.filters||!d.sheets)return d.tpl?'Plantilla «'+d.tpl+'»':'';const parts=[];for(const s of d.sheets){const f=d.filters[s.name];if(!isOn(f))continue;const out=applyF(s.rows,f);parts.push(((d.sheets.length>1)?s.name+': ':'')+(out.length-1).toLocaleString('es-ES')+' filas'+(d.partial?' en la vista previa':'')+', '+(out[0]||[]).length+' columnas')}
  return(d.tpl?'Plantilla «'+d.tpl+'»'+(d.fmt?' → '+d.fmt.toUpperCase():'')+' · ':'')+(parts.length?'Filtro: '+parts.join(' · '):'')}
/* lista de plantillas */
function drawTpls(){const l=tpls();$('tplcount').textContent=l.length?'('+l.length+')':'';
  $('tpllist').innerHTML=l.length?l.map((t,i)=>`<div class="tpl"><div><b>${esc(t.name)}</b><br><span class="note">${(t.f.conds||[]).length} condición(es) · ${t.f.cols?t.f.cols.length+' columnas':'todas las columnas'}${t.fmt?' · sale en '+t.fmt.toUpperCase():''}${t.creada?' · creada el '+esc(t.creada):''}</span></div><button class="btn ghost sm" data-tdel="${i}">Borrar</button></div>`).join(''):'<p class="note">Aún no tienes plantillas. Créalas desde «Ver y filtrar».</p>'}
$('tpllist').addEventListener('click',e=>{const b=e.target.closest('[data-tdel]');if(!b)return;const l=tpls(),t=l[+b.dataset.tdel];if(!t)return;
  if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='¿Seguro? Pulsa otra vez';setTimeout(()=>{b.dataset.sure='';b.textContent='Borrar'},4000);return}
  l.splice(+b.dataset.tdel,1);saveTpls(l);drawTpls();toast('Plantilla borrada.')});
$('tplexp').addEventListener('click',()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(tpls(),null,1)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='plantillas-reductor.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Plantillas guardadas en Descargas.')});
$('tplimp').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{const inc=JSON.parse(await f.text());if(!Array.isArray(inc))throw new Error('formato');const l=tpls().filter(t=>!inc.some(x=>x.name&&x.name.toLowerCase()===t.name.toLowerCase()));saveTpls(l.concat(inc.filter(x=>x&&x.name&&x.f)));drawTpls();toast(inc.length+' plantilla(s) importada(s).')}
  catch(x){toast('Ese archivo no es un archivo de plantillas del Reductor.')}});
drawTpls();

/* ---- lista ---- */
let docs=[],dseq=0,dbusy=false,target='md';
try{const t=localStorage.getItem('reductor-docfmt');if(CAN.sheet.concat('md').includes(t))target=t}catch(e){}
function setFmt(f){target=f;for(const b of $('dfmt').children)b.setAttribute('aria-pressed',b.dataset.f===f);$('dhint').textContent=HINT[f];try{localStorage.setItem('reductor-docfmt',f)}catch(e){}for(const d of docs)if(!dbusy&&!d.nofv){d.outs=null;d.err='';d.status='pend'}drender()}
$('dfmt').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!dbusy)setFmt(b.dataset.f)});
function dadd(files){for(const f of files){if(!f)continue;const kind=kindOf(f);
  if(kind==='doc'){toast('«'+f.name+'» es un Word antiguo (.doc). Guárdalo como .docx y vuelve a probar.');continue}
  if(!kind){toast('«'+f.name+'» no es un tipo de documento que sepa convertir.');continue}
  docs.push({id:++dseq,file:f,kind,status:'pend'})}drender()}
$('dpick').addEventListener('change',e=>{const fs=[...(e.target.files||[])];if(fs.length)dadd(fs);setTimeout(()=>{e.target.value=''},0)});
const dd=$('ddrop');['dragenter','dragover'].forEach(t=>dd.addEventListener(t,e=>{e.preventDefault();dd.classList.add('over')}));
['dragleave','drop'].forEach(t=>dd.addEventListener(t,e=>{e.preventDefault();dd.classList.remove('over')}));dd.addEventListener('drop',e=>dadd([...e.dataTransfer.files]));
const ICON={image:'OCR',pdf:'PDF',docx:'DOC',sheet:'XLS',parquet:'PQ',json:'{ }',html:'WEB',text:'TXT'};
function dcard(d){
  let meta=LABEL[d.kind]+' · '+fmt(d.file.size),acts='',bar='';const fs=TAB.includes(d.kind)?fsummary(d):'';if(fs)meta+=`<br><span style="color:var(--acc2)">${esc(fs)}</span>`;
  if(!CAN[d.kind].includes(target))meta+=`<br><span class="bad">No se puede pasar a ${target.toUpperCase()}. Elige ${CAN[d.kind].map(x=>x.toUpperCase()).join(', ')}.</span>`;
  if(d.status==='work'){meta+=' · '+(d.step?d.step+(d.pct?' '+Math.round(d.pct*100)+'%':'')+'…':'Convirtiendo…');bar=`<div class="bar"><i style="width:${d.pct?Math.round(d.pct*100):15}%"></i></div>`}
  if(d.note)meta+=`<br><span class="gain">${esc(d.note)}</span>`;
  if(d.status==='err')meta+=errHtml(d.err);
  if(d.outs){if(d.conf!=null)meta+=' · Calidad de lectura: '+d.conf+'%';meta+='<br>'+d.outs.map((o,i)=>!o.blob?`<span class="gain">${esc(o.name)}</span> · guardado en «${esc(o.saved)}»`:`<span class="gain">${esc(o.name)}</span> · ${fmt(o.blob.size)}${o.text!=null?' · ≈ '+tok(Math.ceil(o.text.length/4))+' tokens':''}`).join('<br>');
    acts='<div class="acts">'+d.outs.map((o,i)=>{if(!o.blob)return'';const n=d.outs.length>1?' '+(i+1):'';return`<button class="btn sm" data-dsh="${d.id}:${i}">Compartir${n}</button><button class="btn ghost sm" data-ddl="${d.id}:${i}">Descargar${n}</button>${o.text!=null?`<button class="btn ghost sm" data-dcp="${d.id}:${i}">Copiar${n}</button>`:''}`}).join('')+'</div>'}
  if(TAB.includes(d.kind)&&!dbusy&&!d.nofv)acts=`<div class="acts"><button class="btn ghost sm" data-dfv="${d.id}">Ver y filtrar</button></div>`+acts;
  return`<div class="card ${d.outs?'done':d.status==='err'?'err':''}"><div class="th"><b style="color:var(--acc);font-size:15px">${ICON[d.kind]}</b></div>
    <div><div class="nm">${esc((d.file._rel?d.file._rel+'/':'')+d.file.name)}</div><div class="meta">${meta}</div>${bar}${acts}</div>${dbusy?'':`<button class="x" data-ddel="${d.id}" aria-label="Quitar">✕</button>`}</div>`;
}
function drender(){
  $('dlist').innerHTML=docs.length?docs.map(dcard).join(''):'<div class="empty">Aún no has elegido ningún documento.</div>';
  {const tl=docs.filter(d=>TAB.includes(d.kind));$('clist').innerHTML=tl.length?tl.map(dcard).join(''):'<div class="empty">Aún no has elegido ninguna tabla.</div>';$('cgo').disabled=dbusy||!tl.some(d=>!d.outs&&d.status!=='err'&&d.status!=='merged');$('cgo').textContent=dbusy?'Creando…':'Crear archivos'}
  const pend=docs.filter(d=>!d.outs&&d.status!=='err'&&d.status!=='merged'&&CAN[d.kind].includes(target)).length;
  $('dgo').disabled=dbusy||!pend;$('dgo').textContent=dbusy?'Convirtiendo…':'Convertir';$('dclear').hidden=!docs.length||dbusy;
}
const pick=v=>{const[a,b]=v.split(':');const d=docs.find(x=>x.id==a);return d&&d.outs&&d.outs[+b]};
const onList=async e=>{
  const t=e.target.closest('button');if(!t)return;const ds=t.dataset;
  if(ds.ddel){docs=docs.filter(d=>d.id!=ds.ddel);drender();return}
  if(ds.dfv){const d=docs.find(x=>x.id==ds.dfv);if(d)openFv(d);return}
  const o=pick(ds.dsh||ds.ddl||ds.dcp||'');if(!o)return;
  if(ds.ddl){const u=URL.createObjectURL(o.blob),a=document.createElement('a');a.href=u;a.download=o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Guardado en la carpeta Descargas.')}
  if(ds.dcp){try{await navigator.clipboard.writeText(o.text);toast('Copiado. Pégalo en el chat de Claude.')}catch(x){toast('No se pudo copiar. Usa «Compartir» o «Descargar».')}}
  if(ds.dsh){const file=new File([o.blob],o.name,{type:/\.csv$/.test(o.name)?'text/csv':/\.xlsx$/.test(o.name)?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':o.text!=null?'text/plain':'application/octet-stream'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]})}catch(x){}}else toast('Este navegador no deja compartir este archivo. Usa «Descargar».')}
};$('dlist').addEventListener('click',onList);$('clist').addEventListener('click',onList);
$('dclear').addEventListener('click',()=>{docs=[];drender()});
async function runDocs(o){
  if(dbusy)return;const bs=bigSet();
  if(bs&&!(o&&o.big)){if(window.__folderRun){const dir=window.__bigDir?await window.__bigDir():null;return runDocs({big:true,dir})}bigAsk(bs);return}
  dbusy=true;drender();
  if(bs){$('bigbox').hidden=true;try{await runBig(bs.list,o.dir)}catch(e){toast(errText(e))}}
  if(merge){const tab=docs.filter(d=>TAB.includes(d.kind)&&d.status!=='err');if(tab.length>1&&tab.some(d=>!d.outs&&d.status!=='merged')){for(const d of tab){d.outs=null;d.note=''}await runMerge(tab)}}
  for(const d of docs){if(d.outs||d.status==='err'||d.status==='merged'||!CAN[d.kind].includes(target))continue;
    d.status='work';drender();
    try{if(TAB.includes(d.kind)&&!d.filters&&!d.notpl){d.step='Buscando plantilla';drender();await loadSheets(d);const t=matchTpl(d);if(t)useTpl(d,t);d.step=''}
      d.outs=await convert(d,d.fmt&&CAN[d.kind].includes(d.fmt)?d.fmt:target);d.status='done'}catch(e){d.status='err';d.err=friendly(e)}
    drender()}
  if(ocrW){try{await ocrW.terminate()}catch(e){}ocrW=null}
  dbusy=false;drender();
}
$('dgo').addEventListener('click',()=>runDocs());
window.__docs={add:dadd,run:runDocs,kind:f=>{const k=kindOf(f);return k==='doc'?null:k},target:()=>target,label:()=>({md:'Markdown',csv:'CSV',txt:'Texto',json:'JSON',parquet:'Parquet',xlsx:'Excel'})[target],
  outs:()=>docs.filter(d=>d.outs).flatMap(d=>d.outs.filter(o=>o.blob).map(o=>({name:o.name,blob:o.blob,rel:d.file._rel||''}))),savedN:()=>docs.reduce((s,d)=>s+(d.outs||[]).filter(o=>!o.blob).length,0),pending:()=>docs.filter(d=>!d.outs&&d.status!=='err'&&d.status!=='merged'&&CAN[d.kind].includes(target)).length};
$('dmerge').addEventListener('change',e=>setMerge(e.target.checked));
$('dfvall').addEventListener('click',openAll);
$('dfvallclr').addEventListener('click',()=>{mergeView=null;allSummary();for(const x of docs)if(TAB.includes(x.kind)){x.outs=null;x.note='';if(x.status!=='err')x.status='pend'}drender()});
allSummary();
$('dsrc').addEventListener('change',e=>{addSrc=e.target.checked;try{localStorage.setItem('reductor-origen',addSrc?'1':'0')}catch(x){}setMerge(merge)});
$('dsrc').checked=addSrc;window.__docs.setMerge=setMerge;
/*BIG_JS*/
/*CROSS_JS*/
/*VIEW_JS*/
setFmt(target);setMerge(merge);
}
</script>
