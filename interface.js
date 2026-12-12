/* FACCHINI · Gestão de Eficiência · E017
   Melhorias de usabilidade sem substituir a lógica de cálculo ou importação. */
(()=>{
  'use strict';
  const byId=(id)=>document.getElementById(id);
  const monthNames=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

  function installHistoryMonthPicker(){
    const source=byId('sectorHistoryMonth');
    if(!source||source.dataset.e017MonthReady==='true')return;
    source.dataset.e017MonthReady='true';
    source.classList.add('e017-month-source');
    source.tabIndex=-1;
    source.setAttribute('aria-hidden','true');
    const root=document.createElement('div');root.className='e017-month-picker';
    const button=document.createElement('button');button.type='button';button.className='e017-month-trigger';
    button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label','Selecionar mês e ano do histórico do setor');
    const label=document.createElement('span');
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
    icon.innerHTML='<rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 3v4M17 3v4M3 10h18" fill="none" stroke="currentColor" stroke-width="1.8"/>';
    button.append(label,icon);
    const menu=document.createElement('div');menu.className='e017-month-menu';
    menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Escolher mês do histórico');
    root.append(button,menu);source.after(root);
    let displayYear=Number((source.value||new Date().toISOString().slice(0,7)).slice(0,4));
    let open=false,closing=0;
    function updateLabel(){
      const match=/^(\d{4})-(\d{2})$/.exec(source.value);
      label.textContent=match?`${monthNames[Number(match[2])-1]} de ${match[1]}`:'Selecionar mês';
    }
    function close(){clearTimeout(closing);if(!open)return;open=false;menu.hidden=true;button.setAttribute('aria-expanded','false');root.classList.remove('is-open');}
    function draw(){
      menu.replaceChildren();
      const controls=document.createElement('div');controls.className='e017-month-controls';
      const prev=document.createElement('button');prev.type='button';prev.textContent='‹';prev.setAttribute('aria-label','Ano anterior');
      const year=document.createElement('strong');year.textContent=String(displayYear);
      const next=document.createElement('button');next.type='button';next.textContent='›';next.setAttribute('aria-label','Próximo ano');
      controls.append(prev,year,next);menu.appendChild(controls);
      prev.addEventListener('click',()=>{displayYear--;draw();});next.addEventListener('click',()=>{displayYear++;draw();});
      const options=document.createElement('div');options.className='e017-month-grid';
      monthNames.forEach((month,index)=>{
        const value=`${displayYear}-${String(index+1).padStart(2,'0')}`;
        const option=document.createElement('button');option.type='button';option.textContent=month;
        option.setAttribute('aria-label',`${month} de ${displayYear}`);option.setAttribute('aria-selected',String(value===source.value));
        option.addEventListener('click',()=>{
          source.value=value;source.dispatchEvent(new Event('change',{bubbles:true}));
          updateLabel();close();button.focus({preventScroll:true});
        });options.appendChild(option);
      });menu.appendChild(options);
    }
    function show(){clearTimeout(closing);if(open)return;displayYear=Number((source.value||new Date().toISOString().slice(0,7)).slice(0,4));open=true;draw();menu.hidden=false;root.classList.add('is-open');button.setAttribute('aria-expanded','true');}
    button.addEventListener('click',show);button.addEventListener('dblclick',show);
    root.addEventListener('pointerenter',()=>clearTimeout(closing));
    root.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&open){closing=setTimeout(()=>{if(!root.matches(':hover')&&!root.contains(document.activeElement))close();},200);}});
    root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget)&&!root.matches(':hover'))close();});
    document.addEventListener('pointerdown',event=>{if(!root.contains(event.target))close();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&open){close();button.focus({preventScroll:true});}});
    source.addEventListener('change',updateLabel);
    byId('operationalDetails')?.addEventListener('toggle',event=>{if(event.target.open)requestAnimationFrame(updateLabel);});
    updateLabel();
  }

  function installWorkforceOverlay(){
    const scene=window.FacchiniE010Pixel;
    if(!scene||typeof scene.update!=='function'||scene.__e017Wrapped)return;
    scene.__e017Wrapped=true;
    const update=scene.update.bind(scene);
    scene.update=(metrics)=>{
      update(metrics);
      const required=Math.max(0,Math.floor(Number(metrics?.requiredEmployees)||0));
      const present=Math.max(0,Math.floor(Number(metrics?.present)||0));
      const gap=Math.max(0,required-present),extra=Math.max(0,present-required);
      const vacancies=byId('e017PixelVacancies');
      if(vacancies){
        const status=gap?'missing':extra?'extra':'ok';
        const text=gap?`${gap} ${gap===1?'posto previsto sem colaborador':'postos previstos sem colaboradores'}`:extra?`${extra} ${extra===1?'colaborador excedente':'colaboradores excedentes'}`:'Capacidade de postos atendida';
        if(vacancies.textContent!==text)vacancies.textContent=text;
        if(vacancies.dataset.status!==status)vacancies.dataset.status=status;
      }

    };
    // Sync the first visible illustration before any changes to the factory or product.
    try{
      const factory=MOCK_DATA[state.operationalFactoryKey];
      const product=factory?.products?.[state.operationalProductKey];
      if(product && typeof calculateProductMetrics==='function')scene.update(calculateProductMetrics(window.FacchiniLoans?.effective(state.operationalFactoryKey,state.operationalProductKey,product)||product));
    }catch(error){console.warn('Não foi possível sincronizar a legenda de postos.',error);}
  }

  function improveLoginAccessibility(){
    const form=byId('e013LoginForm');const warn=byId('e017CapsLockWarning');
    const user=byId('e013LoginUser');const password=byId('e013LoginPassword');
    if(!form||!password)return;
    const syncCaps=event=>{
      if(!warn||!event.getModifierState)return;
      warn.hidden=!event.getModifierState('CapsLock');
    };
    password.addEventListener('keyup',syncCaps);password.addEventListener('keydown',syncCaps);
    password.addEventListener('blur',()=>{if(warn)warn.hidden=true;});
    user?.addEventListener('input',()=>{const error=byId('e013LoginError');if(error)error.hidden=true;});
    password.addEventListener('input',()=>{const error=byId('e013LoginError');if(error)error.hidden=true;});
    form.addEventListener('submit',()=>{if(warn)warn.hidden=true;});
  }

  function init(){
    installHistoryMonthPicker();installWorkforceOverlay();improveLoginAccessibility();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();


(function(){
  const onReady=(fn)=>{
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fn,{once:true});
    else fn();
  };
  function moveForecastMonthFilter(){
    const card=document.querySelector('#managementView .forecast-card__heading');
    const toolbar=card?.querySelector('.forecast-toolbar');
    const badges=toolbar?.querySelector('.forecast-badges');
    const filter=document.querySelector('#managementView .forecast-chart-wrap .forecast-month-filter');
    if(!card||!toolbar||!badges||!filter||filter.classList.contains('e018-forecast-month-filter')) return;
    filter.classList.add('e018-forecast-month-filter');
    toolbar.insertBefore(filter,badges);
  }
  function smoothNativePageScroll(){
    const table=document.getElementById('productionTableScroll');
    if(!table) return;
    table.style.overscrollBehaviorY='auto';
    table.style.touchAction='pan-x pan-y';
  }
  function pruneLoginCopy(){
    const screen=document.getElementById('e013LoginScreen');
    if(!screen) return;
    screen.querySelectorAll('.e017-login-profiles,.e017-login-footer').forEach(node=>node.remove());
  }
  onReady(()=>{
    moveForecastMonthFilter();
    smoothNativePageScroll();
    pruneLoginCopy();

  });
})();

