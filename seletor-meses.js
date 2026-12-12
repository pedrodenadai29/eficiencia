/* E089 - Seletor mensal: mesma lista do filtro de fábrica, abertura superior. */
(()=>{
  'use strict';
  function init(){
    const source=document.getElementById('forecastMonthSelect');
    const shell=source?.closest('.e044-month-control');
    const field=source?.closest('.e044-month-control__field');
    if(!source||!shell||!field||shell.dataset.e045Ready)return;
    const wrapper=document.createElement('div');wrapper.className=shell.className;
    shell.replaceWith(wrapper);while(shell.firstChild)wrapper.append(shell.firstChild);
    wrapper.dataset.e045Ready='true';
    source.tabIndex=-1;source.setAttribute('aria-hidden','true');
    const caption=wrapper.querySelector('.e044-month-control__title');caption.id='e045MonthCaption';
    const button=document.createElement('button');button.type='button';button.className='factory-picker__trigger e045-month-trigger';
    button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');button.setAttribute('aria-labelledby','e045MonthCaption e045MonthValue');
    button.innerHTML='<span id="e045MonthValue" class="e045-month-value"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    const menu=document.createElement('div');menu.id='e045MonthMenu';menu.className='factory-picker__menu e045-month-menu e089-month-popup';menu.hidden=true;menu.setAttribute('role','listbox');menu.setAttribute('aria-label','Meses disponíveis');button.setAttribute('aria-controls',menu.id);
    field.append(button);document.body.append(menu);
    const topLayer=typeof menu.showPopover==='function';if(topLayer)menu.setAttribute('popover','manual');
    let open=false;
    const options=()=>[...menu.querySelectorAll('[role=option]')];
    function title(){button.querySelector('span').textContent=source.selectedOptions[0]?.textContent.trim()||'Selecione um mês';button.disabled=!source.options.length;}
    function render(){
      title();menu.replaceChildren();
      for(const entry of source.options){
        if(!entry.value)continue;
        const item=document.createElement('button');item.type='button';item.className='factory-picker__option';item.tabIndex=-1;item.setAttribute('role','option');item.dataset.value=entry.value;item.setAttribute('aria-selected',String(source.value===entry.value));item.textContent=entry.textContent.trim();
        item.addEventListener('click',()=>{const value=item.dataset.value;close(true);if(source.value!==value){source.value=value;source.dispatchEvent(new Event('change',{bubbles:true}));}title();});menu.append(item);
      }
    }
    function close(focus=false){if(!open)return;open=false;if(topLayer&&menu.matches(':popover-open'))menu.hidePopover();menu.hidden=true;wrapper.classList.remove('is-open','opens-up');button.setAttribute('aria-expanded','false');if(focus)button.focus({preventScroll:true});}
    function position(){
      if(!open)return;
      const r=field.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.innerHeight,margin=8,gap=6;
      if(r.bottom<=0||r.top>=vh||r.width<=0){close();return;}
      const width=Math.min(r.width,vw-2*margin),left=Math.max(margin,Math.min(r.left,vw-width-margin));
      const above=Math.max(0,r.top-gap-margin);
      if(above<44){close();return;}
      // Measure the final menu, including border/padding, then place its edge 6px from the field.
      menu.style.width=width+'px';menu.style.left=left+'px';menu.style.maxHeight=Math.min(300,above)+'px';menu.style.top='0px';menu.style.bottom='auto';
      const height=menu.getBoundingClientRect().height;
      menu.style.top=Math.max(margin,r.top-gap-height)+'px';wrapper.classList.add('opens-up');
    }
    function focusAt(i){const items=options();if(items.length){const item=items[(i+items.length)%items.length];item.focus({preventScroll:true});item.scrollIntoView({block:'nearest',inline:'nearest'});}}
    function expand(keyboard=false){if(open||button.disabled)return;
      // Open upward even when invoked just below the fixed page header.
      if(field.getBoundingClientRect().top<180)button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      render();open=true;menu.hidden=false;wrapper.classList.add('is-open');button.setAttribute('aria-expanded','true');if(topLayer)menu.showPopover();position();if(!open)return;const selected=options().findIndex(o=>o.dataset.value===source.value);if(selected>=0){const item=options()[selected];menu.scrollTop=Math.max(0,item.offsetTop-menu.clientHeight/2+item.offsetHeight/2);}if(keyboard)focusAt(Math.max(0,selected));}
    button.addEventListener('click',()=>open?close():expand());
    button.addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();expand(true);}else if(e.key==='Escape'){e.preventDefault();close(true);}});
    menu.addEventListener('keydown',e=>{const items=options(),i=items.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();focusAt(i+(e.key==='ArrowDown'?1:-1));}else if(e.key==='Home'||e.key==='End'){e.preventDefault();focusAt(e.key==='Home'?0:items.length-1);}else if(e.key==='Escape'){e.preventDefault();close(true);}else if(e.key==='Tab'){close(true);}});
    document.addEventListener('pointerdown',e=>{if(open&&!wrapper.contains(e.target)&&!menu.contains(e.target))close();});
    document.addEventListener('keydown',e=>{if(open&&e.key==='Escape')close(true);});
    window.addEventListener('resize',position,{passive:true});window.addEventListener('scroll',e=>{if(open&&e.target!==menu&&!menu.contains(e.target instanceof Node?e.target:null))position();},{passive:true,capture:true});
    source.addEventListener('change',()=>{title();if(open){render();position();}});
    new MutationObserver(()=>{title();if(open){render();position();}}).observe(source,{childList:true,subtree:true,characterData:true});
    if(typeof ResizeObserver==='function')new ResizeObserver(position).observe(field);
    document.addEventListener('fullscreenchange',()=>close());document.addEventListener('facchini:view-change',()=>close());
    title();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
