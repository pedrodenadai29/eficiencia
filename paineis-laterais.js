/* E048 | Mesmas curvas do Assistente: entrada 280 ms, saída 220 ms, sem fade do conteúdo. */
(()=>{
 'use strict';
 const selectors='#e045StaffDrawer,#e038RoutingDialog,#e046AccessDrawer,#e047StructureDrawer';
 const motions=new WeakMap();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const resolve=node=>typeof node==='string'?document.getElementById(node):node;
 function stop(node){const current=motions.get(node);if(current){motions.delete(node);current.panel.cancel();current.backdrop?.cancel();node.style.removeProperty('will-change');}}
 function animate(node,closing){
   stop(node);if(reduced.matches||typeof node.animate!=='function'){if(closing)node.close();return;}
   const duration=closing?220:280,easing=closing?'ease-in':'cubic-bezier(.2,.75,.2,1)';
   // Transform only: the form is laid out once, before animation begins.
   const panel=node.animate([{transform:closing?'translateX(0)':'translateX(100%)'},{transform:closing?'translateX(100%)':'translateX(0)'}],{duration,easing,fill:'both'});
   let backdrop;try{backdrop=node.animate([{opacity:closing?1:0},{opacity:closing?0:1}],{duration,easing,pseudoElement:'::backdrop',fill:'both'});}catch{/* Progressive backdrop is optional on older browsers. */}
   const current={panel,backdrop,closing};motions.set(node,current);node.style.willChange='transform';
   panel.finished.then(()=>{if(motions.get(node)!==current)return;motions.delete(node);if(closing&&node.open)node.close();panel.cancel();backdrop?.cancel();node.style.removeProperty('will-change');}).catch(()=>{});
 }
 function open(value){const node=resolve(value);if(!node)return;
   const wasClosing=motions.get(node)?.closing;
   if(node.open&&!wasClosing)return;
   stop(node);node.classList.remove('e047-closing');if(!node.open)node.showModal();
   animate(node,false);
 }
 function close(value){const node=resolve(value);if(!node?.open||motions.get(node)?.closing)return;animate(node,true);}
 function init(){document.querySelectorAll(selectors).forEach(dialog=>{
   dialog.addEventListener('cancel',event=>{event.preventDefault();close(dialog);});
   dialog.addEventListener('close',()=>{stop(dialog);dialog.style.removeProperty('will-change');});
 });}
 reduced.addEventListener('change',()=>{document.querySelectorAll(selectors).forEach(dialog=>{const current=motions.get(dialog);if(current){const closing=current.closing;stop(dialog);if(closing&&dialog.open)dialog.close();}});});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 // Preserve the public integration used by existing cadastro flows.
 window.FacchiniE047Drawers={open,close};
})();
