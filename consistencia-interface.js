/* E093 | Consistência tipográfica operacional, baseada no mecanismo aprovado na E085. */
(()=>{
 'use strict';
 function init(){
  document.querySelectorAll('dialog button[aria-label],#chatbotCloseButton').forEach(b=>{
   if(!/^fechar/i.test(b.getAttribute('aria-label')||''))return;
   b.classList.add('e039-modal-close');
   b.innerHTML='<svg class="e039-close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  });
  const ids=['operationalEfficiencyValue','operationalProducedUnits','operationalGoal','operationalActionNumber'];
  let fitFrame=0;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)return;

  function measuredFit(node,availableWidth,availableHeight){
   if(!node||availableWidth<=0||availableHeight<=0)return Infinity;
   const style=getComputedStyle(node);
   const desired=parseFloat(style.fontSize);
   if(!Number.isFinite(desired)||desired<=0)return Infinity;
   const lineHeight=parseFloat(style.lineHeight);
   const lineRatio=Number.isFinite(lineHeight)&&lineHeight>0?lineHeight/desired:1;
   ctx.font=`${style.fontStyle} ${style.fontWeight} ${desired}px ${style.fontFamily}`;
   const measured=ctx.measureText((node.textContent||'').trim()).width;
   if(!Number.isFinite(measured)||measured<=0)return desired;
   return Math.min(desired,availableHeight/Math.max(1,lineRatio),desired*availableWidth/measured);
  }

  /* Produzido e Meta compartilham uma única medida: o menor espaço útil dos dois campos. */
  function fitProductionPair(){
   const produced=document.getElementById('operationalProducedUnits');
   const goal=document.getElementById('operationalGoal');
   if(!produced||!goal)return;
   produced.style.removeProperty('font-size');
   goal.style.removeProperty('font-size');
   const pair=produced.closest('.production-pair');
   const producedGroup=produced.closest('.e027-produced-group')||produced.parentElement?.parentElement;
   const goalGroup=goal.parentElement;
   if(!pair||!producedGroup||!goalGroup)return;

   const pairRect=pair.getBoundingClientRect();
   const producedLabel=producedGroup.querySelector(':scope > span');
   const goalLabel=goalGroup.querySelector(':scope > span');
   const labelHeight=Math.max(producedLabel?.getBoundingClientRect().height||0,goalLabel?.getBoundingClientRect().height||0);
   const availableHeight=Math.max(0,pairRect.height-labelHeight-12);

   const producedInline=produced.closest('.e027-produced-inline')||produced.parentElement;
   const producedButtons=[...(producedInline?.querySelectorAll('.e027-produced-action')||[])];
   const buttonWidth=producedButtons.reduce((sum,button)=>sum+button.getBoundingClientRect().width,0);
   const inlineStyle=producedInline?getComputedStyle(producedInline):null;
   const inlineGap=inlineStyle?parseFloat(inlineStyle.columnGap||inlineStyle.gap)||0:0;
   const producedWidth=Math.max(0,producedGroup.getBoundingClientRect().width-buttonWidth-inlineGap*Math.max(0,producedButtons.length)-10);
   const goalWidth=Math.max(0,goalGroup.getBoundingClientRect().width-8);
   const commonWidth=Math.min(producedWidth,goalWidth);
   const commonSize=Math.floor(Math.min(
    measuredFit(produced,commonWidth,availableHeight),
    measuredFit(goal,commonWidth,availableHeight)
   ));
   if(Number.isFinite(commonSize)&&commonSize>0){
    const applied=Math.max(24,commonSize);
    produced.style.setProperty('font-size',`${applied}px`,'important');
    goal.style.setProperty('font-size',`${applied}px`,'important');
   }
  }

  /* Os demais indicadores mantêm o ajuste individual da E085. */
  function fitSingle(id){
   const node=document.getElementById(id);
   if(!node||!node.getBoundingClientRect().width)return;
   node.style.removeProperty('font-size');
   const card=node.closest('article');
   const style=getComputedStyle(node);
   const main=card?.querySelector('.operational-card__main');
   let height,width;
   if(id==='operationalActionNumber'){
    const box=node.parentElement;
    const unit=document.getElementById('operationalActionUnit');
    height=box.clientHeight-(unit?.getBoundingClientRect().height||24)-8;
    width=box.clientWidth-16;
   }else{
    const pair=node.closest('.metric-card__main,.operational-card__main');
    const pairRect=pair?.getBoundingClientRect();
    height=pairRect?.height||0;
    width=node.getBoundingClientRect().width-8;
   }
   const fitted=Math.floor(measuredFit(node,width,height));
   if(Number.isFinite(fitted)&&fitted>0)node.style.setProperty('font-size',Math.max(24,fitted)+'px','important');
  }

  function fitNumbers(){
   fitFrame=0;
   if(!matchMedia('(min-width:1200px) and (min-height:700px)').matches){
    ids.forEach(id=>document.getElementById(id)?.style.removeProperty('font-size'));
    return;
   }
   fitProductionPair();
   fitSingle('operationalEfficiencyValue');
   fitSingle('operationalActionNumber');
  }
  function scheduleFit(){if(!fitFrame)fitFrame=requestAnimationFrame(fitNumbers);}
  const cards=document.querySelectorAll('#operationalEfficiencyCard,#operationalProductionCard,#operationalActionPanel');
  if(typeof ResizeObserver!=='undefined'){
   const sizes=new ResizeObserver(scheduleFit);
   cards.forEach(card=>sizes.observe(card));
  }
  const values=new MutationObserver(scheduleFit);
  ids.forEach(id=>{
   const node=document.getElementById(id);
   if(node)values.observe(node,{childList:true,characterData:true,subtree:true});
  });
  window.addEventListener('resize',scheduleFit,{passive:true});
  window.addEventListener('orientationchange',scheduleFit,{passive:true});
  document.addEventListener('facchini:view-change',scheduleFit);
  document.addEventListener('facchini:operational-metrics-updated',scheduleFit);
  scheduleFit();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
