/* Modulos de apresentacao gerencial E080: fullscreen, mapa de calor e seletor de dia.
   Ordem de inicializacao e interfaces publicas preservadas. */


/* ===== analitico-fullscreen-e059.js ===== */
/* E059 | Painel analitico em fullscreen nativo, com fallback e estado reversivel. */
(()=>{
  'use strict';
  const panel=document.getElementById('e012AnalyticTable');
  const button=document.getElementById('e059FullscreenToggle');
  if(!panel||!button)return;
  let fallback=false,entered=false,scrollY=0,previousFocus=null,previousOverflow='',portalMarker=null,resizeFrame=0;
  const native=()=>document.fullscreenElement===panel;
  const active=()=>native()||fallback;
  const scroll=document.getElementById('productionTableScroll');
  function distributeRows(){
    resizeFrame=0;
    if(!active()||!scroll){panel.style.removeProperty('--e060-immersive-row-height');return;}
    const table=scroll.querySelector('.production-table'),rows=table?.querySelectorAll('tbody tr')||[];
    if(!rows.length){panel.style.removeProperty('--e060-immersive-row-height');return;}
    const head=table.tHead?.getBoundingClientRect().height||0;
    const available=Math.max(100,scroll.clientHeight-head-6);
    // E062: distribuir somente as quatro primeiras linhas no viewport. As
    // demais continuam no fluxo da tabela, acessíveis por rolagem interna.
    const visibleRows=Math.min(rows.length,4);
    const rowHeight=Math.max(112,Math.floor(available/visibleRows));
    panel.style.setProperty('--e060-immersive-row-height',`${rowHeight}px`);
  }
  function scheduleRows(){if(resizeFrame)cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(distributeRows);}
  if(scroll&&typeof ResizeObserver!=='undefined')new ResizeObserver(scheduleRows).observe(scroll);
  const tbody=scroll?.querySelector('.production-table tbody');
  if(tbody&&typeof MutationObserver!=='undefined')new MutationObserver(scheduleRows).observe(tbody,{childList:true});
  window.addEventListener('resize',scheduleRows,{passive:true});
  function update(){
    const isActive=active();
    button.setAttribute('aria-pressed',String(isActive));
    button.setAttribute('aria-label',isActive?'Sair da tela cheia do painel analítico':'Expandir painel analítico em tela cheia');
    button.title=isActive?'Sair da tela cheia (Esc)':'Expandir painel analítico';
    button.querySelector('span').textContent=isActive?'Sair da tela cheia':'Tela cheia';
    const path=button.querySelector('svg path');
    path.setAttribute('d',isActive?'M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5':'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3');
    panel.classList.toggle('e059-expanded',isActive);
    if(!isActive)panel.style.removeProperty('--e060-immersive-row-height');
    scheduleRows();
    window.dispatchEvent(new Event('resize'));
  }
  function restoreFocus(){
    if(!entered)return;
    entered=false;
    const target=previousFocus?.isConnected?previousFocus:button;
    requestAnimationFrame(()=>{window.scrollTo(0,scrollY);try{target.focus({preventScroll:true});}catch{}});
  }
  function fallbackOn(){
    if(fallback)return;
    fallback=true;
    previousOverflow=document.body.style.overflow;
    portalMarker=document.createComment('e059: posicao original do painel analitico');
    panel.parentNode?.insertBefore(portalMarker,panel);
    document.body.appendChild(panel);
    document.body.style.overflow='hidden';
    panel.classList.add('e059-fullscreen-fallback');
    update();
  }
  function fallbackOff(){
    if(!fallback)return;
    fallback=false;
    panel.classList.remove('e059-fullscreen-fallback');
    if(portalMarker?.parentNode)portalMarker.replaceWith(panel);
    portalMarker=null;
    document.body.style.overflow=previousOverflow;
    update();
    restoreFocus();
  }
  async function open(){
    if(active())return;
    previousFocus=document.activeElement;scrollY=window.scrollY;entered=true;
    if(typeof panel.requestFullscreen==='function'){
      try{
        await panel.requestFullscreen({navigationUI:'hide'});
        update();button.focus({preventScroll:true});return;
      }catch{/* Preferir fallback quando bloqueado ou indisponivel. */}
    }
    fallbackOn();button.focus({preventScroll:true});
  }
  async function close(){
    if(fallback){fallbackOff();return;}
    if(native()&&document.exitFullscreen){try{await document.exitFullscreen();}catch{}}
    update();restoreFocus();
  }
  button.addEventListener('click',()=>active()?close():open());
  document.addEventListener('fullscreenchange',()=>{
    update();
    if(!native())restoreFocus();
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!active())return;
    // O navegador pode consumir Esc no modo nativo; se o evento chega ao documento,
    // encerramos explicitamente tambem, cobrindo Chrome headless e WebViews.
    if(fallback){event.preventDefault();event.stopPropagation();}
    close();
  },true);
  document.addEventListener('click',event=>{
    if(active()&&event.target.closest('.view-switcher [data-view],#e013Logout'))close();
  },true);
  window.FacchiniE059Fullscreen={open,close,active};
})();


/* ===== analitico-heatmap-e059.js ===== */
/* E072 | Mapa de calor agregado exclusivamente de movimentacoes efetivadas.
 * Ausencia de eventos = sem historico; nao sintetizar nem inferir movimentos. */
(()=>{
  'use strict';
  const root=document.getElementById('e059Heatmap');
  if(!root)return;
  const $=id=>document.getElementById(id);
  const locale='pt-BR';
  const dayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const today=dayKey();
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n||0).toLocaleString(locale,{maximumFractionDigits:0});
  const capital=s=>s?`${s[0].toLocaleUpperCase(locale)}${s.slice(1)}`:s;
  const monthName=key=>capital(new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1)));
  const shortMonth=key=>capital(new Intl.DateTimeFormat(locale,{month:'short'}).format(new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1))).replace('.','');
  const periodName=key=>key.length===7?monthName(key):String(key);
  const inPeriod=(date,period)=>date.startsWith(period);
  const dateLabel=key=>new Intl.DateTimeFormat(locale,{day:'2-digit',month:'long',year:'numeric'}).format(new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,Number(key.slice(8,10)))).replace(/de (\p{Ll}+)/u,(_,m)=>`de ${capital(m)}`);
  const months=Array.from({length:12},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;});
  const defaults={source:'history',factory:'',year:Number(months[0].slice(0,4)),month:months[0],day:'',annual:false,unit:'people',direction:'out'};
  let settings={...defaults},selected=null,revision=0,rendering=false,tableRows=[];
  // E064: filtros pontuais locais nunca alteram os filtros globais da aba Gerencial.
  let periodOverride=null;
  const auth=()=>window.FacchiniE013Auth;
  const masters=()=>window.FacchiniProcessMaster?.snapshot?.()||{};
  const availableFactories=()=>{
    if(auth()?.role?.()==='factory'&&!auth()?.canView?.('management'))return [];
    if(!['processes','admin'].includes(auth()?.role?.()))return Object.keys(typeof MOCK_DATA==='object'?MOCK_DATA:{}).sort();
    return Object.keys(typeof MOCK_DATA==='object'?MOCK_DATA:{}).sort((a,b)=>a.localeCompare(b,locale,{numeric:true}));
  };
  const factoryLabel=f=>MOCK_DATA?.[f]?.label||f;
  function directory(f){
    const map=new Map();
    const products=MOCK_DATA?.[f]?.products||{};
    for(const [key,p] of Object.entries(products)){
      const code=String(p.e030SectorCode||key);
      if(!map.has(code))map.set(code,{code,name:String(p.sector||p.label||code),factory:f});
    }
    for(const s of masters().sectors||[]){
      if(s.factory!==f)continue;
      const code=String(s.code||s.lineKey||'');
      if(!code)continue;
      if(map.has(code))continue;
      // Uma linha ja representada por produto nao deve aparecer duplicada.
      if(s.lineKey&&map.has(s.lineKey))continue;
      map.set(code,{code,name:String(s.name||code),factory:f});
    }
    return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,locale,{numeric:true}));
  }
  const normalizeProduct=(f,key)=>String(MOCK_DATA?.[f]?.products?.[key]?.e030SectorCode||key);
  function actualRecords(){return window.FacchiniLoans?.records?.()||[];}
  function normalize(raw,factories){
    const allowed=new Set(factories),seen=new Set();const valid=[];
    for(const r of raw||[]){
      if(!r||!['approved','returned'].includes(r.status)||typeof r.id!=='string'||seen.has(r.id))continue;
      if(!allowed.has(r.factory)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||''))continue;
      const dt=new Date(`${r.date}T12:00:00`);
      if(!Number.isFinite(dt.getTime())||dt.getFullYear()!==Number(r.date.slice(0,4))||dt.getMonth()+1!==Number(r.date.slice(5,7))||dt.getDate()!==Number(r.date.slice(8,10)))continue;
      if(r.date>today&&!r.simulation)continue;
      const count=Number(r.count);
      if(!Number.isInteger(count)||count<=0||count>999)continue;
      if(typeof r.from!=='string'||typeof r.to!=='string'||r.from===r.to)continue;
      const from=normalizeProduct(r.factory,r.from),to=normalizeProduct(r.factory,r.to);
      seen.add(r.id);
      valid.push({id:r.id,date:r.date,factory:r.factory,from,to,count,status:r.status,synthetic:!!r.synthetic});
    }
    return valid;
  }
  function operationalRows(factories){return normalize(actualRecords(),factories).filter(r=>!r.synthetic);}
  function originFor(factories){return operationalRows(factories).length?'real':'empty';}
  function sourceRows(factories){return operationalRows(factories);}
  function aggregate(rows,month,factories){
    const keys=new Set(factories);const cells=new Map(),donors=new Map(),receivers=new Map(),donorEvents=new Map(),receiverEvents=new Map(),dayCount=new Map(),dayEvents=new Map();
    let people=0,events=0;const listed=[];
    for(const r of rows){
      if(!keys.has(r.factory)||!inPeriod(r.date,month))continue;
      people+=r.count;events++;listed.push(r);
      for(const [direction,sector] of [['out',r.from],['in',r.to]]){
        const k=`${r.factory}|${sector}|${r.date}|${direction}`;
        const prev=cells.get(k)||{people:0,events:0};
        cells.set(k,{people:prev.people+r.count,events:prev.events+1});
        const globalKey=`${r.factory}|${sector}`;
        const target=direction==='out'?donors:receivers;
        target.set(globalKey,(target.get(globalKey)||0)+r.count);
        const eventTarget=direction==='out'?donorEvents:receiverEvents;
        eventTarget.set(globalKey,(eventTarget.get(globalKey)||0)+1);
      }
      dayCount.set(r.date,(dayCount.get(r.date)||0)+r.count);
      dayEvents.set(r.date,(dayEvents.get(r.date)||0)+1);
    }
    return {cells,donors,receivers,donorEvents,receiverEvents,dayCount,dayEvents,people,events,rows:listed};
  }
  /* E067: Consolidado de todos os anos, sem somar anos distintos na mesma
   * coluna mensal. Cada célula representa a participação/evento em um ano. */
  function yearlyCells(aggregated){
    const values=new Map();
    for(const [key,cell] of aggregated.cells){
      const parts=key.split('|'); const date=parts[parts.length-2];
      const target=parts.slice(0,-2).join('|')+'|'+date.slice(0,4)+'|'+parts[parts.length-1];
      const previous=values.get(target)||{people:0,events:0};
      values.set(target,{people:previous.people+cell.people,events:previous.events+cell.events});
    }
    return values;
  }
  function monthlyCells(aggregated){
    const values=new Map();
    for(const [key,cell] of aggregated.cells){
      const parts=key.split('|');const date=parts[parts.length-2];
      const monthKey=parts.slice(0,-2).join('|')+'|'+date.slice(0,7)+'|'+parts[parts.length-1];
      const prev=values.get(monthKey)||{people:0,events:0};
      values.set(monthKey,{people:prev.people+cell.people,events:prev.events+cell.events});
    }
    return values;
  }
  function commonScale(rows,period,factories,unit,resolution='day'){
    const a=aggregate(rows,period,factories);
    const cells=resolution==='year'?yearlyCells(a):resolution==='month'?monthlyCells(a):a.cells;
    const values=[...cells.values()].map(c=>c[unit]).filter(v=>v>0).sort((a,b)=>a-b);
    return values.length?Math.max(1,values[Math.min(values.length-1,Math.ceil(values.length*.95)-1)]):1;
  }
  function level(value,cap){return !value?0:Math.min(6,Math.max(1,Math.ceil(value/cap*6)));}
  function pickTop(map,all){return [...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]||null;}
  function labelFor(compound,folders){
    if(!compound)return 'Sem registros';
    const idx=compound.lastIndexOf('|'),factory=compound.slice(0,idx),sector=compound.slice(idx+1);
    const found=(folders.get(factory)||[]).find(s=>s.code===sector);
    return `${found?.name||sector} · ${factoryLabel(factory)}`;
  }
  function yearsFor(source){
    const factories=availableFactories();
    const yearValues=operationalRows(factories).map(r=>Number(r.date.slice(0,4)));
    return [...new Set([new Date().getFullYear(),...yearValues])].filter(Number.isInteger).sort((a,b)=>b-a);
  }
  // E064: filtros globais são prioritários; um ajuste pontual aplica-se
  // apenas ao mapa de calor e é descartado na próxima mudança global.
  const globalNode=id=>$(id);
  function readGlobal(){
    const factories=availableFactories();
    const selectedFactory=globalNode('managementFactorySelect')?.value||factories[0]||'';
    const factory=(selectedFactory==='all'||factories.includes(selectedFactory))?selectedFactory:factories[0]||'';
    const monthValue=globalNode('managementMonthInput')?.value;
    const month=/^\d{4}-(0[1-9]|1[0-2])$/.test(monthValue||'')?monthValue:today.slice(0,7);
    const dayValue=globalNode('managementDaySelect')?.value;
    const candidate=typeof dayValue==='string'&&/^\d{1,2}$/.test(dayValue)?`${month}-${dayValue.padStart(2,'0')}`:'';
    const day=candidate&&Number(candidate.slice(8))<=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()?candidate:'';
    return {factory,year:Number(month.slice(0,4)),month,day,annual:false};
  }
  function fillOptions(id,items,value){
    const control=$(id);if(!control)return;
    const markup=items.map(([key,label])=>`<option value="${escape(key)}">${escape(label)}</option>`).join('');
    if(control.innerHTML!==markup)control.innerHTML=markup;
    control.value=String(value);
  }
  function updatePeriodControls(){
    const globally=readGlobal(),overridden=periodOverride!==null;
    const everyYear=settings.year==='all';
    const selectedMonth=settings.annual?'all':settings.month.slice(5,7);
    const years=[...new Set([globally.year,...yearsFor(settings.source)])].filter(Number.isInteger).sort((a,b)=>b-a);
    fillOptions('e064Year',[['all','Todos os anos'],...years.map(y=>[String(y),String(y)])],String(settings.year));
    const monthYear=everyYear?globally.year:Number(settings.year);
    const allMonths=[['all','Todos os meses'],...Array.from({length:12},(_,i)=>[
      String(i+1).padStart(2,'0'),capital(new Intl.DateTimeFormat(locale,{month:'long'}).format(new Date(monthYear,i,1)))
    ])];
    fillOptions('e064Month',allMonths,everyYear?'all':selectedMonth);
    $('e064Month').disabled=everyYear;
    const days=selectedMonth==='all'||everyYear?0:new Date(monthYear,Number(selectedMonth),0).getDate();
    fillOptions('e064Day',[['','Todos os dias'],...Array.from({length:days},(_,i)=>[
      String(i+1).padStart(2,'0'),String(i+1).padStart(2,'0')
    ])],everyYear?'':settings.day?settings.day.slice(8,10):'');
    $('e064Day').disabled=everyYear||settings.annual;
    $('e064ClearFilters').disabled=!overridden;
    const status=$('e064FilterStatus');
    status.textContent=overridden?'Filtro pontual ativo':'Seguindo período global';
    status.dataset.override=String(overridden);
  }
  const scaleExplanation='Cores mais escuras indicam maior volume de colaboradores movimentados. Use os números da legenda para comparar setores; entre anos, confira a legenda de cada ano.';
  function heatmapContextLabel(){
    return settings.factory==='all'?'Todas as fábricas':factoryLabel(settings.factory)||'Sem fábrica cadastrada';
  }
  function heatmapPeriodLabel(){
    return settings.year==='all'?'Todos os anos disponíveis':settings.annual?`Consolidado anual de ${settings.year}`:settings.day?dateLabel(settings.day):monthName(settings.month);
  }
  function heatmapScaleLabel(){
    return settings.year==='all'?'setor/ano':settings.month==='all'?'setor/mês':'setor/dia';
  }
  function populateHeatHelpDialog(){
    const target=$('e059HeatHelpContent');if(!target)return;
    const unitLabel=settings.unit==='events'?'Movimentações (eventos)':'Colaboradores (pessoas)';
    const flowLabel=settings.direction==='out'?'Cedidos':'Recebidos';
    const drillLabel=settings.year==='all'?'Ao clicar em um ano, a matriz aprofunda a leitura para os meses correspondentes.':settings.month==='all'?'Ao clicar em um mês, a matriz aprofunda a leitura para os dias correspondentes.':'No recorte mensal, a matriz já apresenta o detalhamento diário do período.';
    target.innerHTML=`<p><strong>Leitura executiva.</strong> O mapa de calor resume a intensidade das movimentações entre setores, preservando o mesmo contexto de fábrica, período, unidade e sentido do fluxo selecionados no painel.</p><div class="method-live"><strong>${escape(heatmapContextLabel())} · ${escape(heatmapPeriodLabel())}</strong><p><strong>Fluxo exibido:</strong> ${escape(flowLabel)}.</p><p><strong>Unidade exibida:</strong> ${escape(unitLabel)}.</p><p><strong>Escala visual atual:</strong> intensidade por ${escape(heatmapScaleLabel())}.</p></div><div class="e059-help-dialog__grid"><section><h3>1. Filtros e contexto</h3><p>O bloco superior consolida os filtros locais de <strong>ano</strong>, <strong>mês</strong> e <strong>dia</strong>, além da métrica exibida e do sentido da movimentação. Esses ajustes refinam apenas o mapa de calor, sem alterar a lógica gerencial principal.</p></section><section><h3>2. Unidade e fluxo</h3><p><strong>Colaboradores (pessoas)</strong> somam as pessoas envolvidas nas transferências efetivadas; uma mesma pessoa pode participar de mais de um evento. <strong>Movimentações (eventos)</strong> conta cada empréstimo efetivado uma única vez. <strong>Cedidos</strong> mostram a origem do empréstimo; <strong>Recebidos</strong> mostram o destino do mesmo evento.</p></section><section><h3>3. Intensidade e interpretação</h3><p>Quanto mais intensa a faixa da célula, maior o volume observado naquele cruzamento entre setor e ${escape(settings.year==='all'?'ano':settings.month==='all'?'mês':'dia')}. ${escape(scaleExplanation)} A escala é relativa ao período e à unidade; volume elevado não significa necessariamente criticidade.</p></section><section><h3>4. Navegação analítica</h3><p>${escape(drillLabel)} O total da linha consolida o volume do setor no período analisado.</p></section></div>`;
  }
  function initHeatHelpDialog(){
    const button=$('e059HeatHelpButton'),dialog=$('e059HeatHelpDialog'),close=$('e059HeatHelpClose');
    if(!button||!dialog||dialog.dataset.bound)return;
    dialog.dataset.bound='true';
    button.addEventListener('click',()=>{populateHeatHelpDialog();dialog.showModal();});
    close?.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{targetScrollReset();button.focus({preventScroll:true});});
    function targetScrollReset(){$('e059HeatHelpContent').scrollTop=0;}
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  }

  function updateGlobalContext(){
    updatePeriodControls();
    if($('e059HeatHelpDialog')?.open)populateHeatHelpDialog();
  }
  function syncGlobal({resetAnnual=false,forceRender=false}={}){
    const base=readGlobal();
    const next={...base};
    if(periodOverride){
      next.year=periodOverride.year;
      next.annual=next.year==='all'||periodOverride.month==='all';
      next.month=next.annual?'all':`${next.year}-${periodOverride.month}`;
      next.day=next.annual?'':periodOverride.day?`${next.month}-${periodOverride.day}`:'';
    }
    const changed=forceRender||Object.keys(next).some(key=>settings[key]!==next[key]);
    Object.assign(settings,next);
    if(changed){selected=null;render();$('e059MatrixScroll').scrollLeft=0;}
    else updateGlobalContext();
  }
  function setLocalPeriod({year,month,day}){
    if(year==='all'){
      periodOverride={year:'all',month:'all',day:''};
      syncGlobal({forceRender:true});
      return;
    }
    const numericYear=Number(year);
    const selectedYear=Number.isInteger(numericYear)&&numericYear>=1900&&numericYear<=2200?numericYear:readGlobal().year;
    const monthValue=month==='all'?'all':/^\d{2}$/.test(month||'')&&Number(month)>=1&&Number(month)<=12?month:readGlobal().month.slice(5,7);
    const days=monthValue==='all'?0:new Date(selectedYear,Number(monthValue),0).getDate();
    const numericDay=Number(day||0);
    const selectedDay=monthValue!=='all'&&day!==''&&Number.isInteger(numericDay)&&numericDay>=1&&numericDay<=days?String(numericDay).padStart(2,'0'):'';
    periodOverride={year:selectedYear,month:monthValue,day:selectedDay};
    syncGlobal({forceRender:true});
  }
  function clearLocalPeriod(){
    periodOverride=null;
    syncGlobal({resetAnnual:true,forceRender:true});
  }
  const kpiIcons={
    blue:'<path d="M4 7h15m-5-4 5 4-5 4M20 17H5m5-4-5 4 5 4"/>',
    teal:'<path d="M20 7H5m5-4-5 4 5 4M4 17h15m-5-4 5 4-5 4"/>',
    purple:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M8 3v6m8-6v6M3 12h18"/>',
    amber:'<path d="M12 3 3 9l9 5 9-5-9-6ZM3 15l9 6 9-6M3 12l9 6 9-6"/>',
    rose:'<path d="M12 3 3 9l9 5 9-5-9-6ZM3 15l9 6 9-6M3 12l9 6 9-6"/>',
    navy:'<path d="M3 20h18M6 17V9m6 8V4m6 13v-5"/>'
  };
  function kpiMarkup(title,value,sub,accent){
    const ico=kpiIcons[accent]||kpiIcons.navy;
    return `<article class="e059-kpi e063-kpi" data-accent="${accent}" data-long="${String(value).length>14}"><div class="e060-kpi-head"><span class="e060-kpi-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ico}</svg></span><span class="e060-kpi-label">${escape(title)}</span></div><strong title="${escape(String(value))}">${escape(String(value))}</strong><small title="${escape(sub)}">${escape(sub)}</small></article>`;
  }
  function renderKPIs(data,folders){
    if(root.dataset.origin==='real'&&!data.events){
      $('e059Kpis').innerHTML=['Colaboradores cedidos','Colaboradores recebidos','Movimentações','Principal cedente','Principal receptor','Pico diário'].map((s,i)=>kpiMarkup(s,'—','Histórico indisponível',['blue','teal','purple','amber','rose','navy'][i])).join('');
      return;
    }
    const isEvents=settings.unit==='events';
    const donors=pickTop(isEvents?data.donorEvents:data.donors),receivers=pickTop(isEvents?data.receiverEvents:data.receivers);
    const byDate=isEvents?data.dayEvents:data.dayCount;
    const peaks=settings.month==='all'?new Map():byDate;
    if(settings.month==='all')for(const [date,value] of byDate){const key=date.slice(0,7);peaks.set(key,(peaks.get(key)||0)+value);}
    const busy=[...peaks].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
    const unitLabel=(value,direction='out')=>isEvents?movementCountLabel(value):collaboratorFlowLabel(value,direction);
    $('e059Kpis').innerHTML=[
      kpiMarkup('Principal cedente',donors?labelFor(donors[0],folders).split(' · ')[0]:'—',donors?unitLabel(donors[1],'out'):'Nenhum registro','amber'),
      kpiMarkup('Principal receptor',receivers?labelFor(receivers[0],folders).split(' · ')[0]:'—',receivers?unitLabel(receivers[1],'in'):'Nenhum registro','rose'),
      kpiMarkup('Movimentações',fmt(data.events),'Eventos únicos registrados','purple'),
      kpiMarkup('Colaboradores cedidos',fmt(data.people),'Movimentações efetivadas','blue'),
      kpiMarkup('Colaboradores recebidos',fmt(data.people),'Mesmo fluxo, no destino','teal'),
      kpiMarkup(settings.month==='all'?'Pico mensal':'Pico diário',busy?(settings.month==='all'?monthName(busy[0]):busy[0].slice(8,10)+'/'+busy[0].slice(5,7)):'—',busy?(isEvents?movementCountLabel(busy[1]):`${fmt(busy[1])} ${busy[1]===1?'colaborador':'colaboradores'}`):'Nenhum registro','navy')
    ].join('');
  }
  function renderRanking(data,folders){
    const events=settings.unit==='events';
    const groups=[
      {title:events?'Mais movimentações cedidas':'Maior volume de colaboradores cedidos',items:events?data.donorEvents:data.donors,color:'blue',direction:'out'},
      {title:events?'Mais movimentações recebidas':'Maior volume de colaboradores recebidos',items:events?data.receiverEvents:data.receivers,color:'teal',direction:'in'}
    ];
    $('e059Ranking').innerHTML=groups.map(group=>{
      const items=[...group.items].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5);
      const max=Math.max(1,...items.map(item=>item?.[1]||0));
      const rows=Array.from({length:5},(_,i)=>{
        const item=items[i];
        if(!item){
          return `<div class="e059-ranking-row e059-ranking-row--empty"><span class="e059-ranking-row__index">${i+1}</span><div class="e059-ranking-row__body"><div class="e059-ranking-row__line"><span title="Sem registros suficientes para compor o top 5">Sem registro</span><strong>—</strong></div><div class="e059-ranking-bar"><span style="width:0%"></span></div><small class="e059-ranking-days">Sem movimentações no período</small></div></div>`;
        }
        const [key,n]=item;
        const days=[...data.cells].filter(([k,v])=>k.startsWith(key+'|')&&k.endsWith('|'+group.direction)&&v.events>0).length;
        return `<div class="e059-ranking-row"><span class="e059-ranking-row__index">${i+1}</span><div class="e059-ranking-row__body"><div class="e059-ranking-row__line"><span title="${escape(labelFor(key,folders))}">${escape(labelFor(key,folders))}</span><strong>${fmt(n)}</strong></div><div class="e059-ranking-bar"><span style="width:${Math.round(n/max*100)}%"></span></div><small class="e059-ranking-days">${fmt(days)} ${days===1?'dia com movimentação':'dias com movimentação'}</small></div></div>`;
      }).join('');
      return `<div class="e059-ranking-group" data-accent="${group.color}"><h5>${group.title}</h5>${rows}</div>`;
    }).join('');
  }
  function renderLegend(cap,unit){
    const noun=unit==='events'?'movimentações':'colaboradores';
    const temporal=settings.year==='all'?'ano':settings.month==='all'?'mês':'dia';
    const stops=Array.from({length:6},(_,i)=>Math.max(1,Math.ceil((i+1)*cap/6)));
    $('e059Legend').innerHTML=`<div class="e059-legend-scale"><span class="e059-legend-title">Intensidade: ${noun} por setor/${temporal}</span><span class="e059-legend-zero"><i data-level="0"></i>0</span>${stops.map((v,i)=>`<span class="e059-legend-entry"><i data-level="${i+1}"></i>${i===5?'≥':''}${fmt(v)}</span>`).join('')}</div><small class="e059-legend-copy">${escape(scaleExplanation)}</small>`;
  }
  function collaboratorFlowLabel(value,direction){
    const count=Number(value)||0;
    const noun=count===1?'colaborador':'colaboradores';
    const participle=count===1?(direction==='out'?'cedido':'recebido'):(direction==='out'?'cedidos':'recebidos');
    return `${fmt(count)} ${noun} ${participle}`;
  }
  function movementCountLabel(value){
    const count=Number(value)||0;
    return `${fmt(count)} ${count===1?'movimentação':'movimentações'}`;
  }

  function renderMatrix(data,folders,cap,selFactories){
    const {year,month,direction,unit}=settings;
    const allYears=year==='all',singleDay=!allYears&&month!=='all'&&!!settings.day;
    const source=root.dataset.origin;
    const annual=!allYears&&month==='all';
    const columns=allYears?yearsFor(settings.source).map(y=>({
      key:String(y),label:String(y),subtitle:'Ano',future:false,unavailable:false
    })):annual?Array.from({length:12},(_,i)=>{
      const key=`${year}-${String(i+1).padStart(2,'0')}`;
      const supported=true;
      const future=key>today.slice(0,7)&&Number(key.slice(0,4))!==window.FacchiniAnnualSimulation?.year;
      return {key,label:shortMonth(key),subtitle:String(key.slice(5,7)),future,unavailable:!supported};
    }):Array.from({length:singleDay?1:new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()},(_,i)=>{
      const d=singleDay?Number(settings.day.slice(8)):i+1,date=`${month}-${String(d).padStart(2,'0')}`,weekday=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,d).getDay();
      return {key:date,label:String(d).padStart(2,'0'),subtitle:['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][weekday],future:date>today&&Number(date.slice(0,4))!==window.FacchiniAnnualSimulation?.year,weekend:weekday===0||weekday===6,unavailable:false};
    });
    const hasRows=data.events>0;
    const target=$('e059Matrix');
    const colCount=columns.length+2;
    tableRows=[];
    if(!hasRows){
      target.innerHTML=`<div class="e059-no-data"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 9h10M7 13h10M7 17h6"/></svg><strong>Nenhum histórico disponível no período</strong><p>Não há movimentações efetivadas registradas neste período. A ausência de dados não comprova movimento zero.</p></div>`;
      return;
    }
    const values=allYears?yearlyCells(data):annual?monthlyCells(data):data.cells;
    const dailyMaximum=singleDay?Math.max(1,...[...values].filter(([key])=>key.endsWith('|'+direction)&&selFactories.some(f=>key.startsWith(f+'|'))).map(([,v])=>Number(v[unit])||0)):1;
    const observedMonths=new Set(data.rows.map(r=>r.date.slice(0,7)));
    const observedYears=new Set(data.rows.map(r=>r.date.slice(0,4)));
    const heads=columns.map(c=>`<th scope="col" title="${escape(allYears?'Ano '+c.key:annual?monthName(c.key):dateLabel(c.key))}" data-weekend="${!!c.weekend}" data-future="${c.future}"><span>${escape(c.label)}</span>${allYears||!annual?`<small>${escape(c.subtitle)}</small>`:''}</th>`).join('');
    const body=selFactories.map(f=>{
      const sectors=folders.get(f)||[];
      const markup=sectors.map(s=>{
        let total=0;
        const cells=columns.map(c=>{
          const key=`${f}|${s.code}|${c.key}|${direction}`;
          const missing=c.future||c.unavailable||(allYears?!observedYears.has(c.key):source==='real'&&!observedMonths.has(c.key.slice(0,7)));
          const value=values.get(key)||{people:0,events:0};
          if(!missing)total+=value[unit];
          const n=value[unit],lv=level(n,cap);
          if(!missing)tableRows.push({date:c.key,factory:f,code:s.code,name:s.name,direction,people:value.people,events:value.events,key});
          const canDrill=allYears||annual;
          const title=`${direction==='out'?'Cedidos':'Recebidos'}: ${s.name}, ${factoryLabel(f)}, ${allYears?'Ano '+c.key:annual?monthName(c.key):dateLabel(c.key)}: ${collaboratorFlowLabel(value.people,direction)} e ${movementCountLabel(value.events)}${allYears?'. Ative para consultar os meses.':annual?'. Ative para consultar os dias.':''}`;
          const valueMarkup=`<span class="e059-cell__value">${n?fmt(n):singleDay?'0':''}</span>`;
          const cellMarkup=canDrill
            ? `<button type="button" class="e059-cell${singleDay?' e063-single-day-bar':''}" data-key="${escape(key)}" data-level="${lv}" data-drill="true" ${singleDay?`style="--e063-bar-fill:${n?Math.max(4,Math.round(n/dailyMaximum*100)):0}%"`:''} aria-label="${escape(title)}" aria-pressed="false" tabindex="-1">${valueMarkup}</button>`
            : `<div class="e059-cell e059-cell--static${singleDay?' e063-single-day-bar':''}" data-key="${escape(key)}" data-level="${lv}" data-drill="false" ${singleDay?`style="--e063-bar-fill:${n?Math.max(4,Math.round(n/dailyMaximum*100)):0}%"`:''} aria-label="${escape(title)}" title="${escape(title)}">${valueMarkup}</div>`;
          return `<td data-future="${c.future}">${missing?`<span class="e059-future-cell" aria-label="${c.future?'Período ainda não ocorrido':'Sem registros disponíveis para confirmar o período'}">–</span>`:cellMarkup}</td>`;
        }).join('');
        return `<tr><th scope="row" title="${escape(s.name+' ('+s.code+')')}"><div class="e059-sector-name">${escape(s.name)}</div><small>${escape(s.code)}</small></th>${cells}<td class="e059-row-total"><strong>${fmt(total)}</strong></td></tr>`;
      }).join('');
      return `<tr class="e059-factory-row"><th scope="rowgroup" colspan="${colCount}">${escape(factoryLabel(f))}<span>${sectors.length} setores</span></th></tr>${markup}`;
    }).join('');
    target.innerHTML=`<table class="e059-matrix" data-period="${allYears?'all-years':annual?'annual':singleDay?'single':'monthly'}" aria-label="Mapa de calor de ${direction==='out'?'colaboradores cedidos':'colaboradores recebidos'} em ${escape(allYears?'todos os anos':annual?String(year):monthName(month))}"><thead><tr><th scope="col" class="e059-sector-head">SETOR / ${allYears?'ANO':annual?'MÊS':'DIA'}</th>${heads}<th scope="col" class="e059-total-head">Total</th></tr></thead><tbody>${body}</tbody></table>`;
    if(allYears)target.querySelector('.e059-matrix').style.setProperty('--e084-year-count',String(columns.length));
    const first=target.querySelector('.e059-cell[data-drill="true"]');if(first)first.tabIndex=0;
    if(selected){const btn=[...target.querySelectorAll('.e059-cell')].find(x=>x.dataset.key===selected.key);if(btn){btn.setAttribute('aria-pressed','true');}else selected=null;}

  }
  function currentRows(source,factories){
    const period=settings.year==='all'?'':settings.month==='all'?String(settings.year):(settings.day||settings.month);
    return sourceRows(factories).filter(r=>inPeriod(r.date,period));
  }
  function renderWithoutFactories(){
    // Nao esconder a visualizacao quando a base foi saneada. Nenhum valor e
    // fabricado: todos os indicadores mostram indisponibilidade ate o cadastro.
    root.hidden=false;
    root.dataset.direction=settings.direction;
    root.dataset.origin='empty';
    settings.factory='';
    updateGlobalContext();
    $('e059MatrixTitle').textContent='Movimentações aguardando cadastro';
    $('e059MatrixSubtitle').textContent='Cadastre uma fábrica e seus setores para consultar as movimentações efetivadas.';
    $('e060MatrixHint').textContent=window.FacchiniRuntime.simulated
      ? 'Nenhum histórico de simulação disponível'
      : 'Nenhum histórico disponível';
    $('e059LoanOut').setAttribute('aria-pressed',String(settings.direction==='out'));
    $('e059LoanIn').setAttribute('aria-pressed',String(settings.direction==='in'));
    $('e059Unit').value=settings.unit;
    $('e059Kpis').innerHTML=['Principal cedente','Principal receptor','Movimentações','Colaboradores cedidos','Colaboradores recebidos','Pico diário']
      .map((title,i)=>kpiMarkup(title,'—','Aguardando dados reais',['amber','rose','purple','blue','teal','navy'][i])).join('');
    $('e059Matrix').innerHTML='<div class="e073-empty-state e080-heatmap-empty" role="status"><span class="e073-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M3 10h18M3 16h18"/></svg></span><strong>Nenhuma fábrica cadastrada</strong><p>Cadastre fábricas e setores para visualizar as movimentações efetivadas.</p></div>';
    $('e059Legend').replaceChildren();
    renderRanking({donors:new Map(),receivers:new Map(),donorEvents:new Map(),receiverEvents:new Map(),cells:new Map()},new Map());


    const provenance=$('e067SourceStatus');if(provenance){provenance.textContent='';provenance.hidden=true;}
    tableRows=[];
  }
  function render(){
    if(rendering)return;rendering=true;
    hideTooltip();
    try{
      const factories=availableFactories();if(!factories.length){renderWithoutFactories();return;}
      root.dataset.direction=settings.direction;
      root.hidden=false;
      if(!settings.factory||!(settings.factory==='all'||factories.includes(settings.factory)))settings.factory=factories[0];
      const selectedFactories=settings.factory==='all'?factories:[settings.factory];
      const folders=new Map(factories.map(f=>[f,directory(f)]));
      const origin=originFor(factories);
      root.dataset.origin=origin;
      const rows=currentRows(settings.source,factories);
      const allYears=settings.year==='all';
      const period=allYears?'':settings.month==='all'?String(settings.year):settings.month;
      const data=aggregate(rows,period,selectedFactories);
      const cap=commonScale(rows,period,factories,settings.unit,allYears?'year':settings.month==='all'?'month':'day');
      $('e059MatrixTitle').textContent=`${settings.direction==='out'?'Cedidos':'Recebidos'} por setor e ${allYears?'ano':settings.month==='all'?'mês':settings.day?'dia':'dia do mês'}`;
      $('e059MatrixSubtitle').textContent=`${allYears?'Todos os anos disponíveis':settings.month==='all'?'Janeiro a Dezembro de '+settings.year:settings.day?dateLabel(settings.day):monthName(settings.month)} · ${settings.factory==='all'?'Todas as fábricas':factoryLabel(settings.factory)} · ${settings.unit==='events'?'número de movimentações':'colaboradores movimentados'}`;
      const matrixHintText=allYears?'Selecione um ano para consultar seus meses':settings.month==='all'?'Selecione um mês para consultar os dias':settings.day?'Dia selecionado · Filtro pontual ou gerencial':'';
      $('e060MatrixHint').textContent=matrixHintText;
      $('e060MatrixHint').hidden=!matrixHintText;
      $('e059LoanOut').setAttribute('aria-pressed',String(settings.direction==='out'));
      $('e059LoanIn').setAttribute('aria-pressed',String(settings.direction==='in'));
      $('e059Unit').value=settings.unit;
      updateGlobalContext();
      renderKPIs(data,folders);
      renderMatrix(data,folders,cap,selectedFactories);
      renderLegend(cap,settings.unit);
        renderRanking(data,folders);
      // Não exibir um rótulo repetitivo no rodapé. A procedência continua
      // explícita junto ao título para não atribuir séries sintéticas à operação.
      const provenance=$('e067SourceStatus');
      if(provenance){
        provenance.textContent='';
        provenance.title='';
        provenance.hidden=true;
      }
    }catch(e){console.error('Mapa de calor E059:',e);$('e059Matrix').innerHTML='<p class="e059-no-data">Não foi possível montar a visualização. Revise os registros e atualize a página.</p>';}
    finally{rendering=false;}
  }
  function selectCell(button){
    if(!button)return;
    const record=tableRows.find(r=>r.key===button.dataset.key);if(!record)return;
    selected=record;
    for(const item of root.querySelectorAll('.e059-cell[aria-pressed="true"]'))item.setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');
  }
  // E063: cartao de contexto rico em vez do tooltip nativo do navegador.
  const tip=document.createElement('div');tip.id='e063CellTooltip';tip.className='e063-cell-tooltip';tip.setAttribute('role','tooltip');tip.hidden=true;
  tip.innerHTML='<span class="e063-cell-tooltip__overline"></span><strong></strong><span class="e063-cell-tooltip__context"></span><div class="e063-cell-tooltip__metrics"><span></span><span></span></div><small class="e086-cell-drill"></small>';
  document.body.appendChild(tip);
  let tooltipButton=null;
  function hideTooltip(){tip.hidden=true;tooltipButton=null;}
  function placeTooltip(button){
    if(tip.hidden||!button)return;
    const anchor=button.getBoundingClientRect(),box=tip.getBoundingClientRect(),margin=14;
    const x=Math.max(margin,Math.min(window.innerWidth-box.width-margin,anchor.left+anchor.width/2-box.width/2));
    const showAbove=anchor.bottom+box.height+margin>window.innerHeight&&anchor.top>box.height+margin;
    const y=showAbove?anchor.top-box.height-9:Math.min(window.innerHeight-box.height-margin,anchor.bottom+9);
    tip.style.left=`${Math.round(x)}px`;tip.style.top=`${Math.max(margin,Math.round(y))}px`;
  }
  function showTooltip(button){
    const data=tableRows.find(r=>r.key===button?.dataset.key);if(!data){hideTooltip();return;}
    tooltipButton=button;
    const directionLabel=data.direction==='out'?'CEDIDO':'RECEBIDO';
    tip.querySelector('.e063-cell-tooltip__overline').textContent=`FLUXO ${directionLabel}`;
    tip.querySelector('strong').textContent=data.name;
    tip.querySelector('.e063-cell-tooltip__context').textContent=`${factoryLabel(data.factory)} · ${data.date.length===4?'Ano de '+data.date:data.date.length===7?monthName(data.date):dateLabel(data.date)}`;
    tip.querySelector('.e063-cell-tooltip__metrics span:first-child').textContent=collaboratorFlowLabel(data.people,data.direction);
    tip.querySelector('.e063-cell-tooltip__metrics span:last-child').textContent=movementCountLabel(data.events);
    const drill=tip.querySelector('.e086-cell-drill');
    drill.textContent=data.date.length===4?'Clique para consultar os meses':data.date.length===7?'Clique para consultar os dias':'';
    drill.hidden=!drill.textContent;
    tip.dataset.direction=data.direction;tip.hidden=false;placeTooltip(button);
  }
  $('e059Matrix').addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const b=e.target.closest('.e059-cell');if(b&&b!==tooltipButton)showTooltip(b);});
  $('e059Matrix').addEventListener('pointerout',e=>{const b=e.target.closest('.e059-cell');if(b&&b!==e.relatedTarget?.closest?.('.e059-cell'))hideTooltip();});
  $('e059Matrix').addEventListener('focusin',e=>{const b=e.target.closest('.e059-cell');if(b&&b.matches(':focus-visible'))showTooltip(b);});
  $('e059Matrix').addEventListener('focusout',e=>{if(e.target.closest('.e059-cell'))hideTooltip();});
  $('e059MatrixScroll').addEventListener('scroll',hideTooltip,{passive:true});
  window.addEventListener('scroll',()=>{if(tooltipButton?.isConnected&&!tip.hidden)placeTooltip(tooltipButton);else hideTooltip();},{passive:true});
  window.addEventListener('resize',hideTooltip,{passive:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTooltip();});
  // The complete ranking determines the height, not the number of matrix rows.
  const side=root.querySelector('.e059-heatmap__side');
  const sizeMatrix=()=>{const h=side.getBoundingClientRect().height;if(h>0)root.style.setProperty('--e086-matrix-height',`${h}px`);};
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(sizeMatrix).observe(side);
  function reset(){
    settings.unit='people';settings.direction='out';selected=null;
    clearLocalPeriod();
  }
  function init(){
    syncGlobal({resetAnnual:true,forceRender:true});
    for(const id of ['managementFactorySelect','managementMonthInput','managementDaySelect']){
      globalNode(id)?.addEventListener('change',()=>queueMicrotask(()=>clearLocalPeriod()));
    }
    // Cadastros que atualizam as opcoes de fabrica sem alterar o campo ativo
    // tambem precisam reexibir o mapa ao sair do estado vazio.
    const factoryFilter=globalNode('managementFactorySelect');
    if(factoryFilter&&typeof MutationObserver!=='undefined'){
      new MutationObserver(()=>queueMicrotask(()=>syncGlobal({forceRender:true})))
        .observe(factoryFilter,{childList:true});
    }
    $('e064Year').addEventListener('change',()=>setLocalPeriod({year:$('e064Year').value,month:$('e064Month').value,day:$('e064Day').value}));
    $('e064Month').addEventListener('change',()=>setLocalPeriod({year:$('e064Year').value,month:$('e064Month').value,day:''}));
    $('e064Day').addEventListener('change',()=>setLocalPeriod({year:$('e064Year').value,month:$('e064Month').value,day:$('e064Day').value}));
    $('e064ClearFilters').addEventListener('click',clearLocalPeriod);
    window.addEventListener('load',()=>{if(periodOverride===null)syncGlobal({resetAnnual:true});},{once:true});
    $('e059Unit').addEventListener('change',e=>{settings.unit=e.target.value;selected=null;render();});
    $('e059LoanOut').addEventListener('click',()=>{settings.direction='out';selected=null;render();});
    $('e059LoanIn').addEventListener('click',()=>{settings.direction='in';selected=null;render();});
    $('e059Matrix').addEventListener('click',e=>{
      const b=e.target.closest('.e059-cell');if(!b||b.dataset.drill!=='true')return;
      const cell=tableRows.find(r=>r.key===b.dataset.key);if(!cell)return;
      selectCell(b);
      if(cell.date.length===4)setLocalPeriod({year:cell.date,month:'all',day:''});
      else if(cell.date.length===7)setLocalPeriod({year:Number(cell.date.slice(0,4)),month:cell.date.slice(5,7),day:''});
      else return;
      $('e059MatrixScroll').scrollTo(0,0);$('e059MatrixScroll').focus({preventScroll:true});
    });
    $('e059Matrix').addEventListener('focusin',e=>{const b=e.target.closest('.e059-cell');if(b)selectCell(b);});
    $('e059Matrix').addEventListener('keydown',e=>{
      const cur=e.target.closest('.e059-cell');if(!cur)return;
      const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'];if(!keys.includes(e.key))return;
      e.preventDefault();
      const rows=[...root.querySelectorAll('.e059-matrix tbody tr')].filter(row=>row.querySelector('.e059-cell'));
      const row=cur.closest('tr'),rowIdx=rows.indexOf(row);
      if(rowIdx<0)return;
      const within=[...row.querySelectorAll('.e059-cell')];const col=within.indexOf(cur);
      let next=null;
      if(e.key==='ArrowLeft')next=within[Math.max(0,col-1)];
      else if(e.key==='ArrowRight')next=within[Math.min(within.length-1,col+1)];
      else if(e.key==='Home')next=within[0];
      else if(e.key==='End')next=within[within.length-1];
      else{
        const offset=e.key==='ArrowUp'?-1:1;
        const other=rows[Math.max(0,Math.min(rows.length-1,rowIdx+offset))];
        const others=[...other.querySelectorAll('.e059-cell')];
        next=others[Math.min(col,others.length-1)];
      }
      if(next){cur.tabIndex=-1;next.tabIndex=0;next.focus({preventScroll:false});}
    });
    document.addEventListener('facchini:shared',()=>{selected=null;queueMicrotask(()=>syncGlobal({forceRender:true}));});
    document.addEventListener('click',e=>{if(e.target.closest('[data-view="management"]'))requestAnimationFrame(render);});
    initHeatHelpDialog();
  }
  window.FacchiniE059Heatmap={normalize,aggregate,monthlyCells,yearlyCells,commonScale,level,directory,render,reset,syncGlobal,clearLocalPeriod,setLocalPeriod,settings:()=>({...settings}),periodOverride:()=>periodOverride?{...periodOverride}:null};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();


/* ===== dia-dropdown-e066.js ===== */
/* E066 - Selecao pontual de dia com no maximo dez opcoes visiveis e rolagem interna.
 * Preserva o select nativo como fonte do valor e dispara seus eventos de change.
 */
(()=>{
  'use strict';
  const init=()=>{
    const select=document.getElementById('e064Day');
    if(!select||select.dataset.e066Ready)return;
    select.dataset.e066Ready='1';
    const menu=document.createElement('div');
    menu.id='e066DayOptions';menu.className='e066-day-options';menu.role='listbox';
    menu.setAttribute('aria-label','Dias disponíveis (até dez opções visíveis)');
    menu.hidden=true;document.body.appendChild(menu);
    select.setAttribute('aria-haspopup','listbox');select.setAttribute('aria-controls',menu.id);
    let open=false;
    function opts(){return [...menu.querySelectorAll('[role="option"]')];}
    function render(){
      menu.replaceChildren();
      [...select.options].forEach(option=>{
        const row=document.createElement('button');row.type='button';row.role='option';
        row.className='e066-day-option';row.dataset.value=option.value;
        row.textContent=option.textContent.trim();
        row.setAttribute('aria-selected',String(option.value===select.value));
        row.tabIndex=-1;
        row.addEventListener('click',()=>{
          if(option.value!==select.value){select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));}
          close(true);
        });
        menu.appendChild(row);
      });
    }
    function position(){
      if(!open)return;
      const r=select.getBoundingClientRect();
      const width=Math.max(140,Math.min(220,Math.max(r.width,150),innerWidth-24));
      const availableBelow=innerHeight-r.bottom-12,availableAbove=r.top-12;
      const above=availableBelow<190&&availableAbove>availableBelow;
      const available=Math.max(80,Math.min(360,above?availableAbove:availableBelow));
      menu.style.width=width+'px';
      menu.style.maxHeight=available+'px';
      menu.style.left=Math.max(12,Math.min(innerWidth-width-12,r.left))+'px';
      menu.style.top=(above?Math.max(8,r.top-available-5):Math.min(innerHeight-available-8,r.bottom+5))+'px';
    }
    function close(focus=false){
      if(!open)return;open=false;menu.hidden=true;select.setAttribute('aria-expanded','false');
      if(focus)select.focus({preventScroll:true});
    }
    function focusIndex(i){const a=opts();if(a.length)a[(i+a.length)%a.length].focus({preventScroll:true});}
    function expand(focus=false){
      if(select.disabled)return;
      if(open){close();return;}
      render();open=true;menu.hidden=false;
      select.setAttribute('aria-expanded','true');position();
      const active=opts().find(x=>x.dataset.value===select.value);
      active?.scrollIntoView({block:'nearest'});
      if(focus)focusIndex(Math.max(0,opts().indexOf(active)));
    }
    // Mousedown preventDefault stops the OS-native select list from opening.
    select.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&e.pointerType!=='touch'&&e.pointerType!=='pen')return;e.preventDefault();select.focus({preventScroll:true});expand();});
    select.addEventListener('click',e=>e.preventDefault());
    select.addEventListener('keydown',e=>{
      if(['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();if(!open)expand(true);else focusIndex(e.key==='ArrowUp'?-1:1);}
      else if(e.key==='Escape')close();
    });
    menu.addEventListener('keydown',e=>{
      const a=opts(),idx=a.indexOf(document.activeElement);
      if(e.key==='ArrowDown'){e.preventDefault();focusIndex(idx+1);}
      else if(e.key==='ArrowUp'){e.preventDefault();focusIndex(idx-1);}
      else if(e.key==='Home'){e.preventDefault();focusIndex(0);}
      else if(e.key==='End'){e.preventDefault();focusIndex(a.length-1);}
      else if(e.key==='Escape'){e.preventDefault();close(true);}
      else if(e.key==='Tab')close();
    });
    document.addEventListener('pointerdown',e=>{if(open&&!menu.contains(e.target)&&e.target!==select)close();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
    document.addEventListener('facchini:view-change',()=>close());
    window.addEventListener('resize',position,{passive:true});
    window.addEventListener('scroll',()=>{if(open)position();},{passive:true,capture:true});
    new MutationObserver(()=>{if(open){render();position();}}).observe(select,{childList:true});
    // Programmatic updates (including disabling on annual view) dismiss the menu.
    select.addEventListener('change',()=>{if(open)close();});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
