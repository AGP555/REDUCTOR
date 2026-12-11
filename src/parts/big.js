/* ---- archivos muy grandes: leer por partes y escribir directamente en disco ---- */
const BIG=150*1048576,CH=8*1048576,PREV=20*1048576;
const isCsvF=f=>f instanceof Blob&&(/\.(csv|tsv)$/i.test(f.name)||f.type==='text/csv');
const PQBIG=10*1048576;
const isPq=d=>d.kind==='parquet'&&d.file instanceof Blob;
const isBig=d=>TAB.includes(d.kind)&&(isCsvF(d.file)&&d.file.size>BIG||isPq(d)&&d.file.size>PQBIG);
const pqv=v=>typeof v==='bigint'?Number(v):v instanceof Date?v:(v!=null&&typeof v==='object')?JSON.stringify(v,(k,x)=>typeof x==='bigint'?Number(x):x):v;
async function*pqChunks(f,onp,max){const PQ=await getPq();let buf=await f.arrayBuffer();const meta=PQ.parquetMetadata(buf),hdr=PQ.parquetSchema(meta).children.map(c=>c.element.name),n=Number(meta.num_rows)||1;
  let gs=0,first=true;
  for(const rg of meta.row_groups){const gn=Number(rg.num_rows),step=max?Math.min(max,gn):(gn<=1000000?gn:500000);
    for(let a=gs;a<gs+gn;a+=step){const b=Math.min(gs+gn,a+step);
      const rows=await new Promise((res,rej)=>{PQ.parquetRead({file:buf,metadata:meta,rowStart:a,rowEnd:b,compressors:PQ.compressors,onComplete:res}).catch(rej)});
      const out=rows.map(r=>r.map(pqv));if(first){out.unshift(hdr);first=false}
      yield{rows:out,typed:true};if(onp)onp(b/n);if(max&&b>=max){buf=null;return}}
    gs+=gn}
  if(first)yield{rows:[hdr],typed:true};buf=null}
const gb=b=>b>=1073741824?(b/1073741824).toFixed(1).replace('.',',')+' GB':Math.round(b/1048576).toLocaleString('es-ES')+' MB';
function safeCut(t){let i=t.lastIndexOf('\n');if(i<0)return 0;let q=0,j=-1;while((j=t.indexOf('"',j+1))>=0&&j<i)q++;
  while(q%2){const k=t.lastIndexOf('\n',i-1);if(k<0)return 0;let j2=k;while((j2=t.indexOf('"',j2+1))>=0&&j2<i)q--;i=k}return i+1}
async function encOf(f){const h=new Uint8Array(await f.slice(0,Math.min(f.size,1048576)).arrayBuffer());try{new TextDecoder('utf-8',{fatal:true}).decode(h,{stream:true});return'utf-8'}catch(e){return'windows-1252'}}
/* vista previa ligera de un CSV enorme (para Ver y filtrar y plantillas) */
async function bigPreview(f){const enc=await encOf(f);let t=new TextDecoder(enc).decode(await f.slice(0,PREV).arrayBuffer(),{stream:true});if(t.charCodeAt(0)===0xFEFF)t=t.slice(1);
  t=t.slice(0,safeCut(t));const d=/\.tsv$/i.test(f.name)?'\t':sniff(t);return{rows:typeCols(trimRows(parseCsv(t,d)),d),d}}
async function*csvChunks(f,onp){const enc=await encOf(f),dec=new TextDecoder(enc);let carry='',pos=0,first=true,d=null;
  while(pos<f.size){const end=Math.min(f.size,pos+CH);let t=carry+dec.decode(await f.slice(pos,end).arrayBuffer(),{stream:end<f.size});pos=end;
    if(first){if(t.charCodeAt(0)===0xFEFF)t=t.slice(1);d=/\.tsv$/i.test(f.name)?'\t':sniff(t);first=false}
    const cut=end<f.size?safeCut(t):t.length;carry=t.slice(cut);
    if(cut){const rows=parseCsv(t.slice(0,cut),d).filter(r=>r.length>1||r[0]!=='');yield{rows,d}}
    onp(pos/f.size)}
  if(carry){const rows=parseCsv(carry,d).filter(r=>r.length>1||r[0]!=='');if(rows.length)yield{rows,d}}}
async function mkSink(dir,name){
  if(dir){const fh=await dir.getFileHandle(name,{create:true}),w=await fh.createWritable();let q=[],n=0;const fl=async()=>{if(q.length){await w.write(q.join(''));q=[];n=0}};
    return{write:async s=>{q.push(s);n+=s.length;if(n>4e6)await fl()},writeBytes:async u=>{await fl();await w.write(u)},close:async()=>{await fl();await w.close();return null},where:dir.name+'/'+name}}
  let b=new Blob([]),q=[],n=0;
  return{write:async s=>{q.push(s);n+=s.length;if(n>16e6){b=new Blob([b,q.join('')]);q=[];n=0}},writeBytes:async u=>{b=new Blob([b,q.join(''),u]);q=[];n=0},
    close:async mime=>new Blob([b,q.join('')],{type:mime||'text/csv;charset=utf-8'}),where:''}}
const NUMRE=/^-?(\d{1,3}(\.\d{3})+(,\d+)?|\d+([.,]\d+)?)$/;
function pqTypeOf(vals,typed,name){const nn=vals.filter(v=>v!=null&&v!=='');if(!nn.length)return'STRING';if(nn.every(v=>typeof v==='number'))return'DOUBLE';if(nn.every(v=>typeof v==='boolean'))return'BOOLEAN';
  if(typed||KEYW.test(name||''))return'STRING';
  if(nn.every(v=>typeof v==='number'||typeof v==='string'&&NUMRE.test(v.trim())&&!/^-?0\d/.test(v.trim())))return'NUM';return'STRING'}
function pqConv(v,t){if(v==null||v==='')return null;
  if(t==='DOUBLE'||t==='NUM'){if(typeof v==='number')return v;const x=asNum(v);return isNaN(x)?null:x}
  if(t==='BOOLEAN')return typeof v==='boolean'?v:null;
  return v instanceof Date?csvCell(v):typeof v==='object'?JSON.stringify(v):String(v)}
async function mkPqWriter(sink){const PQ=await getPq();let pw=null,w=null,types=null,names=null;
  const init=(hdr,rows,typed)=>{names=headers(hdr);types=names.map((nm,i)=>pqTypeOf(rows.slice(0,5000).map(r=>r[i]),typed,nm));
    const schema=PQ.schemaFromColumnData({columnData:names.map((name,i)=>({name,data:[],type:types[i]==='NUM'?'DOUBLE':types[i]}))});
    w=new PQ.ByteWriter(1<<20);w.flush=()=>{if(w.index>4e6){const u=new Uint8Array(w.buffer,0,w.index).slice();w.index=0;return sink.writeBytes(u)}};
    pw=new PQ.ParquetWriter({writer:w,schema})};
  let H=null;
  return{async write(hdr,rows,typed){H=hdr;if(!rows.length)return;if(!pw)init(hdr,rows,typed);
      await pw.write({columnData:names.map((name,i)=>({name,data:rows.map(r=>pqConv(r[i],types[i]))})),rowGroupSize:rows.length})},
    async close(){if(!pw)init(H||[],[]);pw.finish();await sink.writeBytes(new Uint8Array(w.buffer,0,w.index).slice());return sink.close('application/vnd.apache.parquet')}}}
const decFix=r=>r.map(v=>typeof v==='string'&&/^-?\d+\.\d+$/.test(v)?v.replace('.',','):v);
async function runBig(list,dir){
  const groups=new Map();let k=0;
  const fin=async g=>{const blob=g.pq?await g.pq.close():await g.sink.close();const name=g.name+'.'+g.ext;const o=blob?{name,blob}:{name,saved:g.sink.where};
    g.d0.outs=[o];g.d0.status='done';const n=g.rows.toLocaleString('es-ES');
    for(const d of g.docs){if(d.status==='err')continue;d.note=(g.docs.length>1?`Unido con ${g.docs.length-1} archivo${g.docs.length>2?'s':''} más en «${name}»: `:'Procesado por partes: ')+n+' filas.'+(o.saved?' Guardado en «'+o.saved+'».':'');if(d!==g.d0){d.status='merged';d.outs=null}}};
  for(const d of list){d.status='work';d.step='Preparando';d.pct=0;d.outs=null;d.note='';drender();
    try{await loadSheets(d);if(!d.filters&&!d.notpl){const t=matchTpl(d);if(t)useTpl(d,t)}
      const sname=d.sheets[0]&&d.sheets[0].name,rk0=d.sheets[0]?headers(d.sheets[0].rows[0]||[]).join('|').toLowerCase():'';
      const src=isPq(d)?[{name:sname,it:pqChunks(d.file,p=>{d.pct=p;dpaint()})}]:isCsvF(d.file)?[{name:sname,it:csvChunks(d.file,p=>{d.pct=p;dpaint()})}]:d.sheets.map(s=>({name:s.name,it:(async function*(){yield{rows:s.rows,d:';',typed:true}})()}));
      for(const s of src){let hdr=null,g=null,f=null;const label=d.file.name+(d.sheets.length>1?' · '+s.name:'');
        for await(const ch of s.it){let rows=ch.rows;if(!hdr){hdr=rows[0];rows=rows.slice(1);
            const rk=headers(hdr).join('|').toLowerCase(),useAll=mergeView&&isOn(mergeView.f)&&rk===mergeView.key;f=useAll?mergeView.f:(d.filters&&(d.filters[s.name]||(s.name===sname?d.filters[sname]:null)));}
          d.step='Leyendo por partes';
          const out=applyF([hdr,...rows],f);
          if(!g){const key=merge?headers(out[0]).join('|').toLowerCase():'d'+d.id+'|'+s.name;g=groups.get(key);
            if(!g){const many=merge;g={docs:[],d0:d,rows:0,src:many&&addSrc,name:'',hdr:out[0]};
              g.name=many?'consolidado'+(d.tpl?'_'+safe(d.tpl).replace(/\s+/g,'_'):''):base(d.file.name)+(d.sheets.length>1?'_'+safe(s.name):'')+(f&&isOn(f)?'_filtrado':'');
              if(many&&[...groups.values()].some(x=>x.name===g.name))g.name+='_'+(++k);
              g.ext=(d.fmt&&CAN.sheet.includes(d.fmt)?d.fmt:target)==='parquet'?'parquet':'csv';g.ohdr=g.src?['Archivo',...out[0]]:out[0];
              g.sink=await mkSink(dir,g.name+'.'+g.ext);if(g.ext==='parquet'){g.pq=await mkPqWriter(g.sink);await g.pq.write(g.ohdr,[])}else await g.sink.write('﻿'+toCsv([g.ohdr]));groups.set(key,g)}
            if(!g.docs.includes(d))g.docs.push(d)}
          const body=out.slice(1);if(body.length){const fx=ch.typed||ch.d===';'?body:body.map(decFix),rr=g.src?fx.map(r=>[label,...r]):fx;if(g.pq)await g.pq.write(g.ohdr,rr,!!ch.typed);else await g.sink.write(toCsv(rr));g.rows+=body.length}
          dpaint()}}
      d.step='';d.pct=0;
      if(!merge)for(const g of groups.values())if(g.d0===d&&!g.done){g.done=true;await fin(g)}}
    catch(e){d.status='err';d.err=friendly(e);d.step='';d.pct=0}
    drender()}
  if(merge)for(const g of groups.values())await fin(g);
  for(const d of list)if(d.status==='work'){d.status='pend';d.step=''}
}
function bigSet(){const tab=docs.filter(d=>TAB.includes(d.kind)&&d.status!=='err'&&!d.outs&&d.status!=='merged');const bigs=tab.filter(isBig);
  if(!bigs.length)return null;const list=merge?tab:bigs;return{list,tot:list.reduce((s,d)=>s+(d.file.size||0),0),pq:list.some(isPq)}}
function bigAsk(b){const fs=!!window.showDirectoryPicker,mob=matchMedia('(pointer:coarse)').matches;
  $('bigtx').innerHTML=`Vas a procesar <b>${gb(b.tot)}</b> de tablas${b.pq?' (en Parquet comprimido, que ocupan mucho más al abrirlos)':''}. Uso el <b>modo para archivos grandes</b>: se leen por partes, se aplican los filtros y plantillas, y el resultado se va guardando en un archivo <b>${target==='parquet'?'Parquet':'CSV'}</b> sin cargarlo todo en memoria. Tarda más o menos 1 minuto por cada GB. No cierres la página mientras tanto.`+
    (fs?` Al pulsar el botón, elige la carpeta donde quieres guardar el resultado.`:`<br><b>Ojo:</b> este navegador no deja guardar directamente en una carpeta, así que el resultado se junta al final y con tanto volumen puede quedarse sin memoria. Mejor hazlo en el ordenador con Chrome o Edge.`)+
    (mob?`<br><b>Estás en el móvil:</b> para archivos de este tamaño es mucho mejor el ordenador.`:'')+`<br><span class="note">Con este volumen el resultado sale en Parquet si lo has elegido (ocupa mucho menos) y si no en CSV: Excel no admite más de 1.048.576 filas, y Markdown o JSON necesitarían tenerlo todo en memoria.</span>`;
  $('bigok').textContent=fs?'Elegir carpeta y empezar':'Empezar';$('bigbox').hidden=false;$('bigbox').scrollIntoView({behavior:'smooth',block:'center'})}
$('bigno').addEventListener('click',()=>{$('bigbox').hidden=true});
$('bigok').addEventListener('click',async()=>{let dir=null;
  if(window.showDirectoryPicker){try{dir=await showDirectoryPicker({mode:'readwrite',id:'reductor-grandes'})}catch(e){if(e&&e.name==='AbortError')return;dir=null}}
  $('bigbox').hidden=true;runDocs({big:true,dir})});
