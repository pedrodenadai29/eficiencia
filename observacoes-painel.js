/* E041 | Observações de leitura rápida: hover de mouse ou foco de teclado, sem clique nem rolagem. */
(()=>{ 'use strict';
  const table=document.getElementById('productionTableScroll'); if(!table)return;
  const tip=document.createElement('div');tip.id='e041ObservationTooltip';tip.className='e041-tooltip-portal';
  tip.setAttribute('role','tooltip');tip.hidden=true;document.body.appendChild(tip);
  let active=null;
  const panel=document.getElementById('e012AnalyticTable');
  function syncPortal(){
    const inPanel=document.fullscreenElement===panel||panel?.classList.contains('e059-fullscreen-fallback');
    const dest=inPanel?panel:document.body;
    if(tip.parentElement!==dest)dest.appendChild(tip);
  }
  function hide(){if(active)active.removeAttribute('aria-expanded');active=null;tip.hidden=true;tip.replaceChildren();}
  function show(target){if(!target||!table.contains(target))return;
    syncPortal();
    const source=target.querySelector('.e041-observation-source');if(!source)return;
    if(active!==target){hide();active=target;target.setAttribute('aria-expanded','true');tip.append(...[...source.childNodes].map(n=>n.cloneNode(true)));}
    tip.hidden=false;
    const r=target.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,pad=12;
    tip.style.left=Math.max(pad,Math.min(innerWidth-pad-w,r.left+r.width/2-w/2))+'px';
    // Prioriza a abertura abaixo do aviso, sem sobrepor o chip de efetivo.
    // Quando o mouse se aproxima da base da janela, reduz a altura do tooltip.
    const top=r.bottom+10;
    tip.style.top=top+'px';
    tip.style.maxHeight=Math.max(34,innerHeight-top-pad)+'px';
    tip.style.overflowY='auto';
  }
  table.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'){const t=e.target.closest('.e041-observation');if(t)show(t);}});
  table.addEventListener('pointerout',e=>{if(active&&active.contains(e.target)&&!active.contains(e.relatedTarget))hide();});
  table.addEventListener('focusin',e=>{const t=e.target.closest('.e041-observation');if(t)show(t);});
  table.addEventListener('focusout',e=>{if(active&&active.contains(e.target)&&!active.contains(e.relatedTarget))hide();});
  table.addEventListener('scroll',hide,{passive:true});window.addEventListener('scroll',hide,{passive:true});window.addEventListener('resize',hide,{passive:true});
  document.addEventListener('fullscreenchange',()=>{hide();syncPortal();});
  new MutationObserver(()=>{syncPortal();}).observe(panel,{attributes:true,attributeFilter:['class']});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  window.FacchiniE041Tooltips={hide};
})();
