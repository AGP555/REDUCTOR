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
  $('tMedia').hidden=t!=='media';$('tDocs').hidden=t!=='docs';document.querySelector('.foot').hidden=t!=='media';
  document.body.style.paddingBottom=t==='media'?'':'40px';
  try{localStorage.setItem('reductor-tab',t)}catch(e){}
}
tabs.addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.t)});
try{const t=localStorage.getItem('reductor-tab');if(t==='docs')show('docs')}catch(e){}

/* ---- carga perezosa de librerías ---- */
const loaded={};
function script(src){return loaded[src]||(loaded[src]=new Promise((r,j)=>{const s=document.createElement('script');s.src=src;s.onload=r;s.onerror=()=>{delete loaded[src];j(new Error('No se pudo cargar una pieza de la app. Comprueba la conexión y prueba otra vez.'))};document.head.appendChild(s)}))}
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
const CAN={image:['md','txt','json'],pdf:['md','txt','csv','json'],docx:['md','txt','csv'],sheet:['csv','md','json','parquet','txt'],parquet:['csv','md','json','txt'],json:['csv','md','parquet','txt','json'],html:['md','txt','csv'],text:['md','txt']};
const HINT={md:'Markdown: ideal para PDF, Word y fotos con texto (tickets, apuntes, documentos). Las hojas de cálculo salen como tablas.',csv:'CSV: ideal para Excel y tablas. En PDF intenta reconstruir las tablas (funciona con tablas sencillas).',txt:'Texto: solo el contenido, sin formato.',json:'JSON: datos con el nombre de la columna en cada fila. En PDF, el texto de cada página.',parquet:'Parquet: para tablas grandes que se analizan con código. Solo para Excel, CSV y JSON.'};

/* ---- utilidades de texto y tablas ---- */
const tidy=s=>s.replace(/\r\n?/g,'\n').replace(/[ \t ]+\n/g,'\n').replace(/[ \t]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim()+'\n';
const csvCell=v=>{if(v==null)return'';v=v instanceof Date?v.toISOString().slice(0,v.getUTCHours()||v.getUTCMinutes()?16:10):String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const toCsv=rows=>rows.map(r=>r.map(csvCell).join(',')).join('\n')+'\n';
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
  if(it.kind==='parquet'){const PQ=await getPq();const buf=await f.arrayBuffer();const objs=await PQ.parquetReadObjects({file:buf});const h=objs.length?Object.keys(objs[0]):[];
    return[{name:base(f.name),rows:[h,...objs.map(o=>h.map(k=>{const v=o[k];return typeof v==='bigint'?Number(v):v instanceof Date?v:(v!=null&&typeof v==='object')?JSON.stringify(v):v}))]}]}
  if(it.kind==='json'){let j=JSON.parse(await f.text());if(!Array.isArray(j)){const arr=Object.values(j).find(Array.isArray);if(arr)j=arr;else j=[j]}
    if(j.every(Array.isArray))return[{name:base(f.name),rows:j}];
    const h=[...new Set(j.flatMap(o=>o&&typeof o==='object'?Object.keys(o):['valor']))];
    return[{name:base(f.name),rows:[h,...j.map(o=>h.map(k=>{const v=o&&typeof o==='object'?o[k]:o;return v!=null&&typeof v==='object'?JSON.stringify(v):v??null}))]}]}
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
    if(to==='csv')return[textOut(b+'.csv',toCsv(pdfRows(pages)),'text/csv')]}
  if(k==='docx'||k==='html'){
    let html;if(k==='docx'){await script('lib/mammoth.js');html=(await mammoth.convertToHtml({arrayBuffer:await f.arrayBuffer()})).value}else html=await f.text();
    const dom=new DOMParser().parseFromString(html,'text/html');
    if(to==='csv'){const ts=[...dom.querySelectorAll('table')];if(!ts.length)throw new Error('Este documento no tiene tablas para pasar a CSV.');
      return ts.map((t,i)=>textOut(b+(ts.length>1?'_tabla'+(i+1):'')+'.csv',toCsv([...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()))),'text/csv'))}
    if(to==='txt'){let t;if(k==='docx')t=(await mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value;
      else{dom.querySelectorAll('script,style').forEach(e=>e.remove());dom.querySelectorAll('td,th').forEach(e=>e.append('\t'));dom.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr,br,section,article,header,footer,blockquote,pre').forEach(e=>e.append('\n'));t=dom.body.textContent||''}
      return[textOut(b+'.txt',tidy(t))]}
    const td=await getTd(),tabs=[];
    for(const t of [...dom.querySelectorAll('table')].reverse()){const rows=[...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()));const ph=dom.createElement('p');ph.textContent='TABLA'+tabs.length+'XQZ';tabs.push(toMdTable(trimRows(rows)).trim());t.replaceWith(ph)}
    let md=td.turndown(dom.body.innerHTML);tabs.forEach((m,i)=>{md=md.replace('TABLA'+i+'XQZ',m)});
    return[textOut(b+'.md',tidy(md),'text/markdown')]}
  if(k==='text'){const t=tidy(await f.text());return[textOut(b+(to==='md'?'.md':'.txt'),t,to==='md'?'text/markdown':'text/plain')]}
  // tablas
  const sheets=(await loadSheets(it)).map(s=>({name:s.name,rows:applyF(s.rows,it.filters&&it.filters[s.name])}));if(!sheets.length)throw new Error('No hay datos en este archivo.');
  const fl=it.filters&&Object.values(it.filters).some(isOn)?'_filtrado':'';
  const many=sheets.length>1,b0=b,nm=s=>b0+(many?'_'+safe(s.name):'')+fl;b=b0+fl;
  if(to==='csv')return sheets.map(s=>textOut(nm(s)+'.csv',toCsv(s.rows),'text/csv'));
  if(to==='md')return[textOut(b+'.md',sheets.map(s=>(many?'## '+s.name+'\n\n':'')+toMdTable(s.rows)).join('\n'),'text/markdown')];
  if(to==='txt')return[textOut(b+'.txt',sheets.map(s=>(many?s.name+'\n':'')+s.rows.map(r=>r.map(v=>v==null?'':v instanceof Date?csvCell(v):String(v)).join('\t')).join('\n')).join('\n\n')+'\n')];
  if(to==='json'){const o=many?Object.fromEntries(sheets.map(s=>[s.name,toObjects(s.rows)])):toObjects(sheets[0].rows);return[textOut(b+'.json',JSON.stringify(o),'application/json')]}
  if(to==='parquet'){const outs=[];for(const s of sheets)outs.push({name:nm(s)+'.parquet',blob:await toParquet(s.rows)});return outs}
}

/* ---- ver y filtrar tablas ---- */
const TAB=['sheet','parquet','json'];
async function loadSheets(d){if(!d.sheets)d.sheets=await sheetsOf(d);return d.sheets}
const OPS=[['has','contiene'],['nothas','no contiene'],['eq','es igual a'],['ne','no es igual a'],['gt','es mayor que'],['lt','es menor que'],['empty','está vacía'],['full','no está vacía']];
const low=v=>v==null?'':(v instanceof Date?csvCell(v):String(v)).toLowerCase();
function asNum(v){if(typeof v==='number')return v;if(v instanceof Date)return v.getTime();if(v==null)return NaN;const s=String(v).trim();
  let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);if(m)return Date.UTC(+m[3],m[2]-1,+m[1]);
  m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return Date.UTC(+m[1],m[2]-1,+m[3]);
  const t=s.replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.');return /^-?\d+(\.\d+)?$/.test(t)?+t:NaN}
function test(row,c){const v=row[c.col],s=low(v),q=String(c.val||'').toLowerCase().trim();
  switch(c.op){case'has':return!q||s.includes(q);case'nothas':return!q||!s.includes(q);
    case'eq':{const a=asNum(v),b=asNum(q);return!q||(!isNaN(a)&&!isNaN(b)?a===b:s.trim()===q)}
    case'ne':{const a=asNum(v),b=asNum(q);return!q||(!isNaN(a)&&!isNaN(b)?a!==b:s.trim()!==q)}
    case'gt':{const a=asNum(v),b=asNum(q);return!q||(!isNaN(a)&&!isNaN(b)&&a>b)}
    case'lt':{const a=asNum(v),b=asNum(q);return!q||(!isNaN(a)&&!isNaN(b)&&a<b)}
    case'empty':return s.trim()==='';case'full':return s.trim()!==''}return true}
function applyF(rows,f){
  if(!f||!rows.length)return rows;const w=rows[0].length;
  const cols=f.cols?f.cols.filter(c=>c<w):[...Array(w).keys()],q=(f.q||'').toLowerCase().trim(),conds=(f.conds||[]).filter(c=>c.col<w);
  const out=[cols.map(c=>rows[0][c])];
  for(let i=1;i<rows.length;i++){const r=rows[i];
    if(q&&!r.some(v=>low(v).includes(q)))continue;
    if(conds.length&&!conds.every(c=>test(r,c)))continue;
    out.push(cols.map(c=>r[c]))}
  return out;
}
const isOn=f=>f&&((f.q&&f.q.trim())||(f.conds&&f.conds.some(c=>c.val||c.op==='empty'||c.op==='full'))||(f.cols&&f.cols.length));
let fv=null; // {d, sheet, f}
const fvS=()=>fv.d.sheets[fv.sheet];
async function openFv(d){
  d.step='Abriendo los datos';d.status='work';drender();
  try{await loadSheets(d)}catch(e){d.status='err';d.err=friendly(e);d.step='';drender();return}
  d.status=d.outs?'done':'pend';d.step='';drender();
  if(!d.sheets.length){toast('Este archivo no tiene datos.');return}
  d.filters=d.filters||{};fv={d,sheet:0};
  $('fvname').textContent=d.file.name;
  $('fvsheetw').hidden=d.sheets.length<2;$('fvsheet').innerHTML=d.sheets.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  loadSheetUi();$('fv').hidden=false;document.body.style.overflow='hidden';
}
function curF(){const k=fvS().name;return fv.d.filters[k]||(fv.d.filters[k]={q:'',conds:[],cols:null})}
function loadSheetUi(){const f=curF(),h=headers(fvS().rows[0]||[]);
  $('fvq').value=f.q||'';
  $('fvcols').innerHTML=h.map((n,i)=>`<label class="chip"><input type="checkbox" data-col="${i}" ${!f.cols||f.cols.includes(i)?'checked':''}> ${esc(n)}</label>`).join('');
  drawConds();fvUpdate()}
function drawConds(){const f=curF(),h=headers(fvS().rows[0]||[]),rows=fvS().rows;
  $('fvconds').innerHTML=f.conds.map((c,k)=>{const dl='dl'+k,vals=[...new Set(rows.slice(1,20001).map(r=>r[c.col]).filter(v=>v!=null&&v!=='').map(v=>v instanceof Date?csvCell(v):String(v)))].slice(0,200);
    return`<div class="cond" data-k="${k}"><select data-f="col" aria-label="Columna">${h.map((n,i)=>`<option value="${i}" ${i===c.col?'selected':''}>${esc(n)}</option>`).join('')}</select>
    <select data-f="op" aria-label="Condición">${OPS.map(([v,t])=>`<option value="${v}" ${v===c.op?'selected':''}>${t}</option>`).join('')}</select>
    <input data-f="val" list="${dl}" value="${esc(c.val||'')}" placeholder="valor" aria-label="Valor" ${c.op==='empty'||c.op==='full'?'hidden':''}><datalist id="${dl}">${vals.map(v=>`<option value="${esc(v)}">`).join('')}</datalist>
    <button class="x" data-del="${k}" aria-label="Quitar condición" style="position:static">✕</button></div>`}).join('')||'<p class="note">Sin condiciones: se quedan todas las filas.</p>'}
let fvT=null;
function fvUpdate(){clearTimeout(fvT);fvT=setTimeout(()=>{
  const rows=fvS().rows,f=curF(),out=applyF(rows,f),total=rows.length-1,n=out.length-1,ncol=out[0]?out[0].length:0;
  $('fvcount').textContent=`${n.toLocaleString('es-ES')} de ${total.toLocaleString('es-ES')} filas · ${ncol} de ${(rows[0]||[]).length} columnas`+(n>50?' · se ven las 50 primeras':'');
  const cell=v=>esc(v==null?'':v instanceof Date?csvCell(v):String(v));
  $('fvtable').innerHTML=ncol?`<thead><tr>${out[0].map(v=>`<th>${cell(v)}</th>`).join('')}</tr></thead><tbody>${out.slice(1,51).map(r=>`<tr>${r.map(v=>`<td>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody>`:'<tbody><tr><td>Elige al menos una columna.</td></tr></tbody>';
},200)}
$('fvsheet').addEventListener('change',e=>{fv.sheet=+e.target.value;loadSheetUi()});
$('fvq').addEventListener('input',e=>{curF().q=e.target.value;fvUpdate()});
$('fvadd').addEventListener('click',()=>{curF().conds.push({col:0,op:'has',val:''});drawConds();fvUpdate()});
$('fvconds').addEventListener('input',e=>{const el=e.target,box=el.closest('.cond');if(!box)return;const c=curF().conds[+box.dataset.k];
  if(el.dataset.f==='val'){c.val=el.value;fvUpdate()}});
$('fvconds').addEventListener('change',e=>{const el=e.target,box=el.closest('.cond');if(!box)return;const c=curF().conds[+box.dataset.k];
  if(el.dataset.f==='col'){c.col=+el.value;c.val='';drawConds()}if(el.dataset.f==='op'){c.op=el.value;drawConds()}fvUpdate()});
$('fvconds').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(b){curF().conds.splice(+b.dataset.del,1);drawConds();fvUpdate()}});
$('fvcols').addEventListener('change',()=>{const ch=[...$('fvcols').querySelectorAll('input')];const on=ch.filter(x=>x.checked).map(x=>+x.dataset.col);curF().cols=on.length===ch.length?null:on;fvUpdate()});
$('fvall').addEventListener('click',()=>{curF().cols=null;$('fvcols').querySelectorAll('input').forEach(x=>x.checked=true);fvUpdate()});
$('fvnone').addEventListener('click',()=>{curF().cols=[];$('fvcols').querySelectorAll('input').forEach(x=>x.checked=false);fvUpdate()});
$('fvreset').addEventListener('click',()=>{fv.d.filters[fvS().name]={q:'',conds:[],cols:null};loadSheetUi()});
function closeFv(){$('fv').hidden=true;document.body.style.overflow='';const d=fv.d;fv=null;d.outs=null;d.err='';if(d.status!=='work')d.status='pend';drender()}
$('fvok').addEventListener('click',closeFv);$('fvx').addEventListener('click',closeFv);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&fv)closeFv()});
function fsummary(d){if(!d.filters)return'';const parts=[];for(const s of d.sheets||[]){const f=d.filters[s.name];if(!isOn(f))continue;const out=applyF(s.rows,f);parts.push(((d.sheets.length>1)?s.name+': ':'')+(out.length-1).toLocaleString('es-ES')+' filas, '+(out[0]||[]).length+' columnas')}return parts.length?'Filtro aplicado · '+parts.join(' · '):''}

/* ---- lista ---- */
let docs=[],dseq=0,dbusy=false,target='md';
try{const t=localStorage.getItem('reductor-docfmt');if(CAN.sheet.concat('md').includes(t))target=t}catch(e){}
function setFmt(f){target=f;for(const b of $('dfmt').children)b.setAttribute('aria-pressed',b.dataset.f===f);$('dhint').textContent=HINT[f];try{localStorage.setItem('reductor-docfmt',f)}catch(e){}for(const d of docs)if(!dbusy){d.outs=null;d.err='';d.status='pend'}drender()}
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
  if(d.status==='err')meta+=errHtml(d.err);
  if(d.outs){if(d.conf!=null)meta+=' · Calidad de lectura: '+d.conf+'%';meta+='<br>'+d.outs.map((o,i)=>`<span class="gain">${esc(o.name)}</span> · ${fmt(o.blob.size)}${o.text!=null?' · ≈ '+tok(Math.ceil(o.text.length/4))+' tokens':''}`).join('<br>');
    acts='<div class="acts">'+d.outs.map((o,i)=>{const n=d.outs.length>1?' '+(i+1):'';return`<button class="btn sm" data-dsh="${d.id}:${i}">Compartir${n}</button><button class="btn ghost sm" data-ddl="${d.id}:${i}">Descargar${n}</button>${o.text!=null?`<button class="btn ghost sm" data-dcp="${d.id}:${i}">Copiar${n}</button>`:''}`}).join('')+'</div>'}
  if(TAB.includes(d.kind)&&!dbusy)acts=`<div class="acts"><button class="btn ghost sm" data-dfv="${d.id}">Ver y filtrar</button></div>`+acts;
  return`<div class="card ${d.outs?'done':d.status==='err'?'err':''}"><div class="th"><b style="color:var(--acc);font-size:15px">${ICON[d.kind]}</b></div>
    <div><div class="nm">${esc((d.file._rel?d.file._rel+'/':'')+d.file.name)}</div><div class="meta">${meta}</div>${bar}${acts}</div>${dbusy?'':`<button class="x" data-ddel="${d.id}" aria-label="Quitar">✕</button>`}</div>`;
}
function drender(){
  $('dlist').innerHTML=docs.length?docs.map(dcard).join(''):'<div class="empty">Aún no has elegido ningún documento.</div>';
  const pend=docs.filter(d=>!d.outs&&d.status!=='err'&&CAN[d.kind].includes(target)).length;
  $('dgo').disabled=dbusy||!pend;$('dgo').textContent=dbusy?'Convirtiendo…':'Convertir';$('dclear').hidden=!docs.length||dbusy;
}
const pick=v=>{const[a,b]=v.split(':');const d=docs.find(x=>x.id==a);return d&&d.outs&&d.outs[+b]};
$('dlist').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;const ds=t.dataset;
  if(ds.ddel){docs=docs.filter(d=>d.id!=ds.ddel);drender();return}
  if(ds.dfv){const d=docs.find(x=>x.id==ds.dfv);if(d)openFv(d);return}
  const o=pick(ds.dsh||ds.ddl||ds.dcp||'');if(!o)return;
  if(ds.ddl){const u=URL.createObjectURL(o.blob),a=document.createElement('a');a.href=u;a.download=o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Guardado en la carpeta Descargas.')}
  if(ds.dcp){try{await navigator.clipboard.writeText(o.text);toast('Copiado. Pégalo en el chat de Claude.')}catch(x){toast('No se pudo copiar. Usa «Compartir» o «Descargar».')}}
  if(ds.dsh){const file=new File([o.blob],o.name,{type:/\.csv$/.test(o.name)?'text/csv':o.text!=null?'text/plain':'application/octet-stream'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]})}catch(x){}}else toast('Este navegador no deja compartir este archivo. Usa «Descargar».')}
});
$('dclear').addEventListener('click',()=>{docs=[];drender()});
async function runDocs(){
  if(dbusy)return;dbusy=true;drender();
  for(const d of docs){if(d.outs||d.status==='err'||!CAN[d.kind].includes(target))continue;
    d.status='work';drender();
    try{d.outs=await convert(d,target);d.status='done'}catch(e){d.status='err';d.err=friendly(e)}
    drender()}
  if(ocrW){try{await ocrW.terminate()}catch(e){}ocrW=null}
  dbusy=false;drender();
}
$('dgo').addEventListener('click',()=>runDocs());
window.__docs={add:dadd,run:runDocs,kind:f=>{const k=kindOf(f);return k==='doc'?null:k},target:()=>target,label:()=>({md:'Markdown',csv:'CSV',txt:'Texto',json:'JSON',parquet:'Parquet'})[target],
  outs:()=>docs.filter(d=>d.outs).flatMap(d=>d.outs.map(o=>({name:o.name,blob:o.blob,rel:d.file._rel||''}))),pending:()=>docs.filter(d=>!d.outs&&d.status!=='err'&&CAN[d.kind].includes(target)).length};
setFmt(target);
}
</script>
