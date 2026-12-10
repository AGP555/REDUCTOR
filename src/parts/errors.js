<script>
{
const R=[
 [/rangeerror|invalid array length|allocation failed|out of memory|maximum call stack|invalid string length/,'El archivo es demasiado grande para la memoria de este dispositivo.','Prueba en el ordenador o divide el archivo en partes más pequeñas.'],
 [/notreadable|could not be read|requested file could not|file or directory could not be found/,'No se pudo leer el archivo.','Puede que se haya movido o borrado, o que esté en la nube (OneDrive, Google Drive) sin descargar. Ábrelo una vez en el dispositivo y vuelve a elegirlo.'],
 [/passwordexception|password|encrypted|cifrado/,'El archivo está protegido con contraseña.','Ábrelo, guárdalo sin contraseña y vuelve a probar.'],
 [/invalidpdf|invalid pdf|pdf header|xref|bad xref/,'El PDF está dañado o no es un PDF de verdad.','Ábrelo y guárdalo de nuevo como PDF, y vuelve a probar.'],
 [/syntaxerror|unexpected token|unexpected end of json|json\.parse/,'El archivo tiene un error de formato y no se puede leer.','Comprueba que esté completo. Si lo creó otro programa, expórtalo otra vez.'],
 [/end of central directory|zip|corrupted|unsupported file|cfb|bad compressed|invalid signature/,'El archivo está dañado o no es del tipo que indica su nombre.','Ábrelo en su programa (Word, Excel…), guárdalo de nuevo y vuelve a probar.'],
 [/parquet|magic number/,'El archivo Parquet está dañado o es de un tipo que no sé leer.','Expórtalo de nuevo desde el programa que lo creó.'],
 [/failed to fetch|networkerror|importscripts|load failed|no se pudo cargar una pieza|chunkload/,'Falta conexión a internet para cargar una parte de la app.','Conéctate a internet y prueba otra vez. Solo hace falta la primera vez.'],
 [/quotaexceeded|no space|disk full/,'No queda espacio en el dispositivo.','Libera espacio y vuelve a probar.'],
 [/notallowederror|securityerror|permission denied|not allowed/,'El navegador no ha dado permiso para hacer esto.','Vuelve a intentarlo y pulsa «Permitir» cuando te lo pregunte.'],
 [/aborterror|aborted/,'Se ha cancelado.',''],
 [/notsupported|not supported|cannot be decoded|encodingerror|decode/,'Este archivo está en un formato que el navegador no sabe abrir.','Guárdalo en otro formato (por ejemplo JPG para fotos o MP4 para vídeos) y vuelve a elegirlo.'],
];
window.friendly=e=>{
  if(e&&e.que)return{que:e.que,hacer:e.hacer||'',tec:''};
  const m=String((e&&e.message)||e||'').trim(),n=(e&&e.name)||'',k=(n+' '+m).toLowerCase();
  if(/[áéíóúñ¿«]/i.test(m)&&!/error:/i.test(m))return{que:m,hacer:'',tec:''};
  for(const [re,que,hacer] of R)if(re.test(k))return{que,hacer,tec:(n&&n!=='Error'?n+': ':'')+m};
  return{que:'Algo ha fallado al procesar este archivo.',hacer:'Prueba otra vez. Si se repite, abre «Detalle técnico» y mándame lo que pone.',tec:(n&&n!=='Error'?n+': ':'')+(m||'sin detalle')};
};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.errHtml=o=>{if(!o)return'';if(typeof o==='string')o={que:o,hacer:'',tec:''};
  return`<div class="errbox"><b>${esc(o.que)}</b>${o.hacer?'<br>'+esc(o.hacer):''}${o.tec?`<details class="tec"><summary>Detalle técnico</summary><code>${esc(o.tec)}</code></details>`:''}</div>`};
window.errText=e=>{const o=friendly(e);return o.que+(o.hacer?' '+o.hacer:'')};
}
</script>
