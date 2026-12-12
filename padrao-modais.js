/* E046 - decorador de semantica e foco para modais. Nao altera os dados. */
(()=>{
 'use strict';
 function init(){
   // Cada janela preserva seu proprio fechamento e logica existente.
   const access=document.getElementById('e046AccessDrawer');
   if(access){
     access.addEventListener('close',()=>{
       const button=document.getElementById('e046AccessAdd');
       if(button&&document.activeElement===document.body&&button.offsetParent)button.focus({preventScroll:true});
     });
   }
   for(const modal of document.querySelectorAll('dialog.e046-unified-modal')){
     modal.addEventListener('close',()=>modal.scrollTop=0);
   }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
