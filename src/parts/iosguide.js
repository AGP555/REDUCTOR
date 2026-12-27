window.kuboIOS=(function(){var ua=navigator.userAgent;return /iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>0)})();
window.kuboGuide=function(){
 var ua=navigator.userAgent,inApp=!/Safari\//.test(ua)||/FBAN|FBAV|Instagram|GSA\//.test(ua),other=/CriOS|EdgiOS|FxiOS/.test(ua);
 var I={share:'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
 dots:'<svg width="26" height="26" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="#0a84ff"/><circle cx="12" cy="12" r="2" fill="#0a84ff"/><circle cx="19" cy="12" r="2" fill="#0a84ff"/></svg>',
 add:'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1c1b1a" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>',
 sw:'<svg width="40" height="26" viewBox="0 0 40 24"><rect x="1" y="1" width="38" height="22" rx="11" fill="#34c759"/><circle cx="28" cy="12" r="9" fill="#fff"/></svg>',
 compass:'<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="#0a84ff"/></svg>'};
 var url=location.href.split('#')[0].split('?')[0];
 var st=[];
 if(inApp||!other)st.push([I.compass,'Asegúrate de estar en <b>Safari</b>','Si has abierto el enlace desde WhatsApp u otra app, toca primero la brújula de Safari o «Abrir en Safari» (si la pantalla de WhatsApp no tiene el botón «···» o Compartir, es que no estás en Safari). Si no aparece, copia la dirección y pégala en Safari: <b style="word-break:break-all">'+url+'</b>']);
 st.push([I.share,'Toca <b>Compartir</b>',other?'Es el cuadrado con la flecha hacia arriba, junto a la barra de direcciones.':'Es el cuadrado con la flecha hacia arriba. En los iPhone más nuevos, toca primero <span style="white-space:nowrap">'+I.dots.replace('width="26" height="26"','width="20" height="20" style="vertical-align:middle"')+' «···»</span> (abajo a la derecha) y luego «Compartir».']);
 st.push([I.add,'Toca <b>«Añadir a pantalla de inicio»</b>','Desliza la lista hacia abajo para encontrarlo. Si no está, toca «Ver más».']);
 st.push([I.sw,'Deja activado <b>«Abrir como app web»</b> y toca <b>«Añadir»</b>','Kubo aparecerá en tu pantalla de inicio con su icono. Ábrela desde ahí y escribe el código.']);
 var o=document.createElement('div');o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');
 o.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(20,20,20,.55);display:flex;align-items:flex-end;justify-content:center;font-family:"Plus Jakarta Sans",system-ui,-apple-system,sans-serif';
 o.innerHTML='<div style="background:#fff;color:#1c1b1a;width:100%;max-width:480px;max-height:92vh;overflow:auto;border-radius:24px 24px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.25)">'
  +'<div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><b style="font-size:21px;flex:1">Instalar Kubo en el iPhone</b><button type="button" data-x style="flex:none;width:44px;height:44px;min-height:0;padding:0;border-radius:50%;border:0;background:#f0ede7;color:#1c1b1a;font-size:18px;cursor:pointer" aria-label="Cerrar">✕</button></div>'
  +'<p style="margin:0 0 14px;color:#5f5a53;font-size:15px">Apple no deja instalar webs con un botón, pero se hace en unos segundos:</p>'
  +st.map(function(s,i){return '<div style="display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-top:1px solid #eee"><div style="flex:none;width:30px;height:30px;border-radius:50%;background:#ff6a2a;color:#fff;font-weight:800;display:grid;place-items:center">'+(i+1)+'</div><div style="flex:1;font-size:16px;line-height:1.45"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+s[0]+'<span>'+s[1]+'</span></div><div style="color:#5f5a53;font-size:14px;margin-top:4px">'+s[2]+'</div></div></div>'}).join('')
  +'<button type="button" data-c style="margin-top:12px;width:100%;min-height:48px;border-radius:14px;border:1px solid #e3ddd4;background:#fff;color:#1c1b1a;font:600 16px inherit;cursor:pointer">Copiar la dirección</button>'
  +'<button type="button" data-x style="margin-top:10px;width:100%;min-height:52px;border-radius:14px;border:0;background:#1c1b1a;color:#fff;font:700 17px inherit;cursor:pointer">Entendido</button></div>';
 o.addEventListener('click',function(e){var t=e.target.closest?e.target.closest('button'):null;if(e.target===o||(t&&t.hasAttribute('data-x')))o.remove();
  if(t&&t.hasAttribute('data-c')){var ok=function(){t.textContent='Dirección copiada'};try{navigator.clipboard.writeText(url).then(ok,function(){t.textContent=url})}catch(x){t.textContent=url}}});
 document.body.appendChild(o);
};
