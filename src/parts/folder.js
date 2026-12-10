<script>
{
const $=id=>document.getElementById(id);
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),3600)}
const SKIP=/^(reducidas?|reducidos?|\..*)$/i;
let dirH=null,fname='';
const st=t=>{$('fst').textContent=t};
async function walk(dh,rel,out,depth){
  for await(const [n,h] of dh.entries()){
    if(h.kind==='directory'){if(depth<6&&!SKIP.test(n))await walk(h,rel?rel+'/'+n:n,out,depth+1)}
    else if(!n.startsWith('.')){try{const f=await h.getFile();f._rel=rel;out.push(f)}catch(e){}}
  }
}
function distribute(fs){
  const M=window.__media,D=window.__docs,media=[],docs=[];let img=0,vid=0,other=0;
  for(const f of fs){
    if(M.isMedia(f)){media.push(f);/^video|\.(mov|mp4|m4v|3gp|webm)$/i.test(f.type+' '+f.name)?vid++:img++}
    else if(D.kind(f))docs.push(f);else other++;
  }
  if(media.length)M.add(media);if(docs.length)D.add(docs);
  const parts=[];if(img)parts.push(img+' foto'+(img>1?'s':''));if(vid)parts.push(vid+' vídeo'+(vid>1?'s':''));if(docs.length)parts.push(docs.length+' documento'+(docs.length>1?'s':''));
  if(!parts.length){st('En «'+fname+'» no hay fotos, vídeos ni documentos que sepa procesar.');$('frun').hidden=true;return}
  st('Carpeta «'+fname+'»: '+parts.join(', ')+(other?' ('+other+' archivo'+(other>1?'s':'')+' de otro tipo se deja'+(other>1?'n':'')+' igual)':'')+'.'+(docs.length?' Los documentos pasarán a '+D.label()+' (puedes cambiarlo en la pestaña Documentos).':'')+(dirH?' El resultado se guardará en una carpeta «reducidas» dentro de ella.':''));
  $('frun').hidden=false;$('fsave').hidden=true;
}
$('fmerge').addEventListener('change',e=>window.__docs.setMerge(e.target.checked));
$('fpick').addEventListener('click',async()=>{
  if(window.showDirectoryPicker){
    try{dirH=await showDirectoryPicker({mode:'readwrite',id:'reductor'})}catch(e){if(e&&e.name==='AbortError')return;dirH=null;$('fdir').click();return}
    fname=dirH.name;st('Leyendo la carpeta «'+fname+'»…');const fs=[];
    try{await walk(dirH,'',fs,0)}catch(e){st('No pude leer la carpeta. '+errText(e));return}
    distribute(fs);
  }else $('fdir').click();
});
$('fdir').addEventListener('change',e=>{
  const fs=[];dirH=null;
  for(const f of e.target.files||[]){const p=(f.webkitRelativePath||f.name).split('/');fname=p.length>1?p[0]:'tu carpeta';
    const sub=p.slice(1,-1);if(sub.some(x=>SKIP.test(x))||f.name.startsWith('.'))continue;f._rel=sub.join('/');fs.push(f)}
  setTimeout(()=>{e.target.value=''},0);
  if(!fs.length){st('No llegó ningún archivo. Si tu móvil no deja elegir carpetas, usa «Elegir fotos y vídeos» y selecciona varios a la vez.');return}
  distribute(fs);
});
async function writeAll(list){
  if((await dirH.queryPermission({mode:'readwrite'}))!=='granted'&&(await dirH.requestPermission({mode:'readwrite'}))!=='granted')throw new Error('No me diste permiso para guardar en la carpeta.');
  const root=await dirH.getDirectoryHandle('reducidas',{create:true});let n=0;
  for(const o of list){let d=root;for(const p of (o.rel?o.rel.split('/'):[]))d=await d.getDirectoryHandle(p,{create:true});
    const fh=await d.getFileHandle(o.name,{create:true}),w=await fh.createWritable();await w.write(o.blob);await w.close();n++}
  return n;
}
let lastList=[];
$('frun').addEventListener('click',async()=>{
  const btn=$('frun');btn.disabled=true;btn.textContent='Procesando…';window.__folderRun=true;
  window.__bigDir=dirH?async()=>{if((await dirH.queryPermission({mode:'readwrite'}))!=='granted'&&(await dirH.requestPermission({mode:'readwrite'}))!=='granted')return null;return dirH.getDirectoryHandle('reducidas',{create:true})}:null;
  st('Procesando… Puedes ver el avance de cada archivo en las pestañas «Fotos y vídeos» y «Documentos».');
  try{
    const pm=window.__media.run();await pm;await window.__docs.run();
    lastList=[...window.__media.outs(),...window.__docs.outs()];
    const sv=window.__docs.savedN();if(!lastList.length&&sv){st('Listo: '+sv+' archivo'+(sv>1?'s':'')+' grande'+(sv>1?'s':'')+' guardado'+(sv>1?'s':'')+' directamente en «'+fname+'\\reducidas».');return}
    if(!lastList.length){st('No salió ningún archivo. Mira en cada pestaña qué ha fallado.');return}
    if(dirH){try{const n=await writeAll(lastList);st('Listo: '+n+' archivo'+(n>1?'s':'')+' guardado'+(n>1?'s':'')+' en «'+fname+'\\reducidas».');toast('Guardado en la carpeta «reducidas».');$('fsave').hidden=true;return}
      catch(e){st('No pude guardar en la carpeta. '+errText(e)+' También puedes usar «Descargar todo».')}}
    else st('Listo: '+lastList.length+' archivo'+(lastList.length>1?'s':'')+'. Pulsa «Descargar todo» para guardarlos en Descargas.');
    $('fsave').hidden=false;
  }finally{btn.disabled=false;btn.textContent='Procesar todo';window.__folderRun=false;window.__bigDir=null}
});
$('fsave').addEventListener('click',async()=>{
  for(const o of lastList){if(!o.blob)continue;const u=URL.createObjectURL(o.blob),a=document.createElement('a');a.href=u;a.download=(o.rel?o.rel.replace(/\//g,'_')+'_':'')+o.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000);await new Promise(r=>setTimeout(r,500))}
  toast('Descargados en la carpeta Descargas.');
});
}
</script>
