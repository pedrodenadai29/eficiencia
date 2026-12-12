"use strict";
/* E004 - leitura de dados e explicabilidade, sem alterar as chaves de persistência. */
(() => {
  function explainDecision() {
    const target = document.getElementById("decisionHelpLive");
    if (!target || typeof calculateManagementSummary !== "function") return;
    const factoryKey = state.activeView === "operational" ? state.operationalFactoryKey : state.managementFactoryKey;
    const summary = calculateManagementSummary(factoryKey);
    const selectedKey = state.activeView === "operational" ? state.operationalProductKey : null;
    const valid = summary.details.filter(row=>row.metrics.planningValid);
    const sample = valid.find(row => row.productKey === selectedKey)
      || [...valid].sort((a,b)=>a.metrics.realEfficiency-b.metrics.realEfficiency)[0];
    target.replaceChildren();
    if (!sample) {
      target.textContent = "Nenhum produto com meta diária e tempo de roteiro válidos para demonstrar os cálculos.";
      return;
    }
    const m=sample.metrics, p=sample.product;
    const plans=buildDecisionPlans(factoryKey), plan=plans.get(sample.productKey);
    const fmt=(n,d=1)=>formatDecimal(n,d);
    const display=[
      `${getCurrentFactory(factoryKey).label} — ${p.label}`,
      `Meta diária: ${fmt(m.goal,0)} unidades. Tempo padrão: ${fmt(m.standardMinutes,0)} minutos-homem por unidade. Pessoas presentes: ${fmt(m.present,0)}.`,
      `Carga calculada: ${fmt(m.goal,0)} × ${fmt(m.standardMinutes,0)} = ${fmt(m.totalWorkloadMinutes,0)} minutos-homem.`,
      `Tempo líquido: ${fmt(m.shiftMinutes,0)} min/turno. Capacidade por pessoa: ${fmt(m.shiftMinutes,0)} × 0,85 = ${fmt(m.productiveMinutesPerEmployeeAtTarget,2)} min-h. Necessidade exata: ${fmt(m.totalWorkloadMinutes,0)} ÷ ${fmt(m.productiveMinutesPerEmployeeAtTarget,2)} = ${fmt(m.requiredEmployeesExact,2)} pessoas; quadro ideal arredondado: ${fmt(m.requiredEmployees,0)}.`,
      `Índice de capacidade: 85% × (${fmt(m.present,0)} ÷ ${fmt(m.requiredEmployeesExact,2)}) = ${fmt(m.realEfficiency)}%.`,
      `Plano de triagem: ${fmt(plan?.borrowed || 0,0)} possíveis empréstimos; ${plan?.overtimeMinutes === null ? "horas extras não calculáveis sem equipe disponível" : `${fmt(plan?.overtimeMinutes || 0,1)} minutos adicionais por pessoa`}; ${plan?.hiringReview ? "necessária avaliação estrutural" : "sem sinalização estrutural pelo critério atual"}.`
    ];
    for (let index=0; index<display.length; index++) {
      const el=document.createElement(index===0 ? "strong" : "p");
      el.textContent=display[index];
      target.appendChild(el);
    }
  }
  function explainForecast() {
    const target=document.getElementById("forecastMethodLive");
    if (!target || typeof buildForecastAnalytics !== "function") return;
    const summary=calculateManagementSummary(state.managementFactoryKey);
    const a=buildForecastAnalytics(summary);
    const rows=[
      `${getCurrentFactory(state.managementFactoryKey).label} — ${formatMonthYear(a.selectedMonth)}`,
      `Registros diários construídos no cenário: ${a.actualValues.length}. Janela atual de suavização: ${a.windowSize} dias. Média móvel: ${formatDecimal(a.latestWeeklyAverage)}%.`,
      `Inclinação da regressão: ${formatDecimal(a.regression.slope,3)} pontos percentuais por dia. Desvio dos resíduos: ${formatDecimal(a.regression.residualStd,3)} pontos percentuais.`,
      `Projeção para o primeiro dia futuro: ${formatDecimal(a.forecastValues[0])}%. Faixa visual: de ${formatDecimal(a.lowerValues[0])}% a ${formatDecimal(a.upperValues[0])}%.`,
      `Indicador heurístico de consistência: ${a.confidenceScore}%. Não expressa chance de acerto, risco estatístico quantificado ou previsão de resultado industrial.`,
      `Técnica escolhida: média móvel com janela de até sete dias e regressão linear por mínimos quadrados. O método é simples e interpretável, mas precisa de histórico real e validação para uso preditivo efetivo.`
    ];
    target.replaceChildren();
    rows.forEach((row,i)=> {
      const el=document.createElement(i===0?"strong":"p");
      el.textContent=row;target.appendChild(el);
    });
  }
  function initE004() {
    const methodButton=document.getElementById("forecastMethodButton");
    const methodDialog=document.getElementById("forecastMethodDialog");
    methodButton?.addEventListener("click", () => {
      explainForecast();
      methodDialog?.showModal();
    });
    document.getElementById("forecastMethodClose")?.addEventListener("click", ()=> methodDialog?.close());
    methodDialog?.addEventListener("click", event => {
      if(event.target===methodDialog) methodDialog.close();
    });
    document.querySelectorAll("[data-decision-help]").forEach(trigger => {
      trigger.addEventListener("click", explainDecision);
    });
    document.getElementById("decisionHelpDialog")?.addEventListener("focusin", explainDecision, { once:true });
    document.getElementById("operationalDetails")?.addEventListener("toggle", event => {
      if (!event.target.open) return;
      // The original canvas was rendered when its details element was hidden.
      requestAnimationFrame(() => {
        const canvas=document.getElementById("operationalTelemetryChart");
        if (canvas) delete canvas.dataset.renderSignature;
        const values=operationalTelemetryRuntime.seriesByKey.get(getOperationalTelemetryKey()) || [];
        if (values.length) renderOperationalTelemetryCanvas(values);
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",initE004,{once:true});
  else initE004();
})();


"use strict";
/* E005 - controles locais, dialogo de estabilidade e acessibilidade.
   Nao altera calculos, estado, chaves ou integracoes existentes. */
(() => {
  let recognition = null;
  let listening = false;
  const byId = (id) => document.getElementById(id);
  const byIdInput = () => byId("chatbotInput");
  let starting = false;
  function showListening(active) {
    const node = byId("chatbotVoiceStatus");
    if (node) node.hidden = !active;
    const input = byIdInput();
    if (input) {
      if (input.dataset.voiceDefaultPlaceholder === undefined) {
        input.dataset.voiceDefaultPlaceholder = input.getAttribute("placeholder") || "";
      }
      input.placeholder = active ? "" : input.dataset.voiceDefaultPlaceholder;
      if (active) input.focus({preventScroll:true});
    }
  }
  function setMicState(active) {
    listening = active;
    const button = byId("chatbotMicrophoneButton");
    if (!button) return;
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "Parar ditado" : "Usar microfone para ditar pergunta");
    button.title = active ? "Parar reconhecimento de voz" : "Ditar pergunta pelo microfone";
  }
  function clearListeningState() {
    starting = false;
    listening = false;
    setMicState(false);
    showListening(false);
    recognition = null;
  }
  function stopMicrophone() {
    const current = recognition;
    recognition = null;
    clearListeningState();
    try { current?.stop(); } catch (_error) { /* Already closed. */ }
  }
  document.addEventListener("facchini:assistant-visibility", event => {
    if (!event.detail.open) stopMicrophone();
  });
  function initVoice() {
    const mic = byId("chatbotMicrophoneButton");
    if (!mic) return;
    mic.addEventListener("click", () => {
      if (listening || starting) { stopMicrophone(); return; }
      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) { clearListeningState(); return; }
      let current;
      try { current = new Ctor(); } catch (_error) { clearListeningState(); return; }
      recognition = current;
      starting = true;
      current.lang = "pt-BR";
      current.continuous = false;
      current.interimResults = true;
      current.maxAlternatives = 1;
      const initial = (byIdInput()?.value || "").trim();
      current.onstart = () => {
        if (recognition !== current) return;
        starting = false;
        setMicState(true);
        showListening(true);
      };
      current.onresult = event => {
        if (recognition !== current) return;
        const segments = [];
        for (let i=0; i<event.results.length; i++) {
          segments.push(event.results[i][0].transcript);
        }
        const input = byIdInput();
        if (input) {
          input.value = [initial, segments.join(" ").trim()].filter(Boolean).join(" ").slice(0,400);
          input.dispatchEvent(new Event("input", {bubbles:true}));
        }
      };
      current.onerror = () => {
        if (recognition === current) clearListeningState();
      };
      current.onend = () => {
        if (recognition === current) clearListeningState();
      };
      try {
        // Browser permission is requested automatically by the gesture if needed.
        current.start();
      } catch (_error) {
        if (recognition === current) clearListeningState();
      }
    });
    byId("chatbotCloseButton")?.addEventListener("click",stopMicrophone);
    byId("chatbotBackdrop")?.addEventListener("click",stopMicrophone);
  }
  function initClear() {
    byId("chatbotInputClearButton")?.addEventListener("click",()=>{
      stopMicrophone();
      const input=byId("chatbotInput"); if (input) { input.value=""; input.focus(); }
    });
    byId("chatbotHistoryClearButton")?.addEventListener("click",()=>{
      stopMicrophone();
      const messages=byId("chatbotMessages");
      if (!messages) return;
      messages.replaceChildren();
      ensureAssistantGreeting();
      const input=byId("chatbotInput"); if (input) { input.value=""; input.focus(); }
    });
  }
  function initOperationalDialog() {
    const dialog=byId("operationalDetails");
    const button=byId("openOperationalDetailsButton");
    const closeButton=byId("closeOperationalDetailsButton");
    if (!(dialog instanceof HTMLDialogElement) || !button) return;
    button.addEventListener("click",()=>{
      if (dialog.open) return;
      dialog.showModal();
      closeButton?.focus();
      // A tela era inicialmente oculta: reprocessar o canvas com largura real.
      requestAnimationFrame(()=>{
        const canvas=byId("operationalTelemetryChart");
        if (canvas) delete canvas.dataset.renderSignature;
        if (typeof operationalTelemetryRuntime !== "undefined" &&
            typeof getOperationalTelemetryKey === "function" &&
            typeof renderOperationalTelemetryCanvas === "function") {
          const samples=operationalTelemetryRuntime.seriesByKey.get(getOperationalTelemetryKey()) || [];
          if (samples.length) renderOperationalTelemetryCanvas(samples);
        }
      });
    });
    closeButton?.addEventListener("click",()=>dialog.close());
    dialog.addEventListener("click",(event)=>{if(event.target===dialog) dialog.close();});
    dialog.addEventListener("close",()=>button.focus());
  }
  function init() {
    initClear();initVoice();initOperationalDialog();
  }
  if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();

/* E007 - informativos rapidos: hover para mouse, clique para toque, foco para teclado.
   Mantemos <details> nativo e nunca dependemos de timers permanentes. */
(() => {
  function initReferenceHelp() {
    const nodes = [...document.querySelectorAll('[data-reference-parameters]')];
    const hoverCapable = window.matchMedia('(hover: hover) and (pointer: fine)');
    const canHover = () => hoverCapable.matches && navigator.maxTouchPoints === 0;
    let keyboardFocus = false;
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') keyboardFocus = true;
    });
    document.addEventListener('pointerdown', () => { keyboardFocus = false; }, true);
    const closeOthers = (current) => nodes.forEach((item) => {
      if (item !== current && item.open) item.open = false;
    });
    nodes.forEach((node) => {
      let closeTimer = 0;
      let lastInputWasTouch = false;
      node.addEventListener('pointerdown', (event) => { lastInputWasTouch = event.pointerType === 'touch'; });
      const cancelClose = () => { if (closeTimer) window.clearTimeout(closeTimer); closeTimer = 0; };
      const closeSoon = () => {
        cancelClose();
        if (!node.matches(':hover') && !(keyboardFocus && node.contains(document.activeElement))) node.open = false;
      };
      node.addEventListener('mouseenter', () => {
        if (!canHover()) return;
        cancelClose(); closeOthers(node); node.open = true;
      });
      node.addEventListener('mouseleave', () => {
        if (hoverCapable.matches) closeSoon();
      });
      node.addEventListener('focusin', () => {
        if (!keyboardFocus) return;
        cancelClose(); closeOthers(node); node.open = true;
      });
      node.addEventListener('focusout', (event) => {
        if (!node.contains(event.relatedTarget) && !node.matches(':hover')) closeSoon();
      });
      node.addEventListener('toggle', () => { if (node.open) closeOthers(node); });
      node.addEventListener('click', (event) => {
        // Navegadores desktop abrem no hover; clique continua disponivel,
        // mas nao deve fechar o painel sob o cursor de quem consulta.
        if (canHover() && !lastInputWasTouch && event.target.closest('summary')) {
          event.preventDefault();
          node.open = true;
        }
      });
    });
    document.addEventListener('pointerdown', (event) => {
      nodes.forEach((node) => { if (node.open && !node.contains(event.target)) node.open = false; });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') nodes.forEach((node) => { node.open = false; });
    });
    document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
      nodes.forEach((node) => { node.open = false; });
    }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initReferenceHelp, { once: true });
  else initReferenceHelp();
})();

/* E008 | Reveal administrative password without changing authentication. */
(() => {
  const init = () => {
    const button = document.getElementById('toggleAccessPassword');
    const input = document.getElementById('editAccessPassword');
    if (!button || !input) return;
    button.addEventListener('click', () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(visible));
      button.setAttribute('aria-label', visible ? 'Ocultar senha' : 'Mostrar senha');
      input.focus({preventScroll:true});
    });
    document.getElementById('editAccessCloseButton')?.addEventListener('click', () => {
      input.type='password'; button.setAttribute('aria-pressed','false');
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
/* E009 - accessible descending comboboxes with a continuous pointer corridor. */
(() => {
  function initE009Pickers() {
    const instances = [];
    function closeOthers(except) { instances.forEach((instance) => { if (instance !== except) instance.close(); }); }
    const config = [
      ['managementFactorySelect','Selecionar fábrica gerencial'],
      ['managementDaySelect','Selecionar dia da análise'],
      ['operationalFactorySelect','Selecionar fábrica operacional'],
      ['operationalLineSelect','Selecionar linha ou produto'],
      ['operationalShiftModeSelect','Selecionar turno de trabalho']
    ];
    config.forEach(([id, description]) => {
      const source = document.getElementById(id);
      if (!source || source.dataset.e009PickerReady) return;
      source.dataset.e009PickerReady = 'true';
      source.classList.add('factory-source-select');
      source.tabIndex = -1;
      source.setAttribute('aria-hidden','true');
      const wrapper = document.createElement('div');
      wrapper.className = 'factory-picker e009-picker';
      wrapper.dataset.pickerId = id;
      const trigger = document.createElement('button');
      trigger.className = 'factory-picker__trigger';
      trigger.type = 'button';
      trigger.setAttribute('aria-haspopup','listbox');
      trigger.setAttribute('aria-expanded','false');
      trigger.setAttribute('aria-label',description);
      const caption = document.createElement('span');
      caption.className = 'factory-picker__caption';
      const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
      arrow.setAttribute('viewBox','0 0 24 24'); arrow.setAttribute('aria-hidden','true');
      arrow.innerHTML = '<path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>';
      trigger.append(caption,arrow);
      const menu = document.createElement('div');
      menu.className = 'factory-picker__menu'; menu.id = id+'-options';
      menu.setAttribute('role','listbox'); menu.setAttribute('aria-label',description);
      menu.hidden = true; trigger.setAttribute('aria-controls',menu.id);
      wrapper.append(trigger,menu); source.after(wrapper);
      let open = false, closingTimer = 0, entries = [];
      const cancelClose = () => { if (closingTimer) window.clearTimeout(closingTimer); closingTimer=0; };
      function close(focus=false) {
        cancelClose();
        if (!open) return;
        open=false; menu.hidden=true; wrapper.classList.remove('is-open');
        trigger.setAttribute('aria-expanded','false');
        if (focus) trigger.focus({preventScroll:true});
      }
      const instance = {close}; instances.push(instance);
      function focusOption(index) {
        const options = [...menu.querySelectorAll('[role="option"]')];
        if (!options.length) return;
        options[((index % options.length)+options.length)%options.length].focus({preventScroll:true});
      }
      function render() {
        trigger.disabled=source.disabled;
        entries = [...source.options].map((option)=>({value:option.value,label:option.textContent.trim()}));
        caption.textContent = entries.find((o)=>o.value === source.value)?.label || entries[0]?.label || 'Selecione';
        menu.replaceChildren();
        entries.forEach((entry,index) => {
          const option = document.createElement('button');
          option.type='button'; option.tabIndex=-1;
          option.className='factory-picker__option'; option.setAttribute('role','option');
          option.setAttribute('aria-selected',String(entry.value===source.value));
          option.textContent=entry.label;
          option.addEventListener('click',(event) => {
            event.preventDefault();
            if (source.value !== entry.value) {
              source.value=entry.value;
              source.dispatchEvent(new Event('change',{bubbles:true}));
            } else if(id === 'operationalShiftModeSelect' && entry.value !== 'day') {
              source.dispatchEvent(new Event('reopen-shift',{bubbles:true}));
            }
            render();close(true);
          });
          option.addEventListener('keydown',(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();focusOption(index+(event.key==='ArrowDown'?1:-1));
            } else if (event.key==='Home') {event.preventDefault();focusOption(0);}
            else if(event.key==='End') {event.preventDefault();focusOption(entries.length-1);}
            else if(event.key==='Escape') {event.preventDefault();close(true);}
            else if(event.key==='Tab') close();
          });
          menu.appendChild(option);
        });
      }
      function expand(focus=false,offset=0) {
        if(source.disabled)return;
        cancelClose(); closeOthers(instance); render();
        open=true;wrapper.classList.add('is-open');menu.hidden=false;
        trigger.setAttribute('aria-expanded','true');
        const visible = Math.max(120,window.innerHeight-trigger.getBoundingClientRect().bottom-24);
        menu.style.maxHeight = Math.min(255,visible)+'px';
        if (focus) focusOption(Math.max(0,entries.findIndex((item)=>item.value===source.value))+offset);
      }
      trigger.addEventListener('click',()=>open?close():expand());
      trigger.addEventListener('keydown',(event)=>{
        if(event.key==='ArrowDown'||event.key==='ArrowUp') {
          event.preventDefault();expand(true,event.key==='ArrowDown'?1:-1);
        } else if(event.key==='Escape'&&open) {event.preventDefault();close();}
        else if(event.key==='Home'&&open) {event.preventDefault();focusOption(0);}
        else if(event.key==='End'&&open) {event.preventDefault();focusOption(entries.length-1);}
      });
      wrapper.addEventListener('pointerenter',cancelClose);
      wrapper.addEventListener('pointerleave',(event) => {
        if(event.pointerType!=='mouse' || !open) return;
        cancelClose();
        closingTimer=window.setTimeout(()=>{
          if(!wrapper.matches(':hover')) close();
        },225);
      });
      wrapper.addEventListener('focusout',(event)=>{
        if(!wrapper.contains(event.relatedTarget) && !wrapper.matches(':hover')) close();
      });
      source.addEventListener('change',render);
      new MutationObserver(render).observe(source,{childList:true,subtree:true,characterData:true});
      render();
    });
    document.addEventListener('pointerdown',(event) => {
      if (!event.target.closest('.e009-picker')) closeOthers(null);
    });
    document.addEventListener('keydown',(event) => {
      if (event.key==='Escape') closeOthers(null);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initE009Pickers,{once:true});
  else initE009Pickers();
})();
/* E009 | Visualizacao proporcional do quadro, sem identidade ou localizacao individual. */
function renderWorkforceVisualization(metrics, factoryKey, productKey) {
  const surface = document.getElementById('workforceVisual');
  const people = document.getElementById('workforcePeople');
  const caption = document.getElementById('workforceVisualCount');
  const legend = document.getElementById('workforceLegend');
  if (!surface || !people || !caption || !legend) return;
  const required = Math.max(0,Math.floor(Number(metrics.requiredEmployees)||0));
  const present = Math.max(0,Math.floor(Number(metrics.present)||0));
  const staffed = Math.min(present,required);
  const missing = Math.max(0,required-present);
  const extra = Math.max(0,present-required);
  const signature = `${factoryKey}:${productKey}:${required}:${present}`;
  if (surface.dataset.signature === signature) return;
  surface.dataset.signature = signature;
  const diagram = [];
  const addGroup = (type,total,cap) => {
    for (let i=0; i<Math.min(total,cap); i+=1) diagram.push(type);
  };
  addGroup('present',staffed,24);
  addGroup('extra',extra,Math.max(0,24-diagram.length));
  addGroup('missing',missing,12);
  const overflow = Math.max(0,staffed+extra+missing-diagram.length);
  const avatar = '<svg viewBox="0 0 28 38" aria-hidden="true"><path class="worker-icon__helmet" d="M5 12c0-4.2 3.5-7.7 9-7.7s9 3.5 9 7.7H5Z"/><path class="worker-icon__helmet-rim" d="M3.5 13h21"/><circle class="worker-icon__head" cx="14" cy="18" r="4.5"/><path class="worker-icon__body" d="M6.5 36v-7c0-4.8 3.2-6.7 7.5-6.7s7.5 1.9 7.5 6.7v7Z"/><path class="worker-icon__arm" d="M7.5 26.5 3.6 31.8l2.2 2.1 5-4.5"/><path class="worker-icon__arm worker-icon__arm--right" d="m20.5 26.5 3.9 5.3-2.2 2.1-5-4.5"/></svg>';
  const fragment = document.createDocumentFragment();
  diagram.forEach((type,index) => {
    const figure = document.createElement('span');
    figure.className = `worker-icon worker-icon--${type}`;
    figure.title = type==='missing'?'Posto de capacidade faltante':type==='extra'?'Colaborador acima do necessario':'Colaborador presente';
    figure.style.setProperty('--worker-delay',`${-(index%7)*.23}s`);
    figure.innerHTML = avatar;
    fragment.appendChild(figure);
  });
  if(overflow){const rest=document.createElement('strong');rest.className='workforce-people__overflow';rest.textContent=`+${overflow}`;rest.title='Posicoes adicionais representadas pelos totais numericos';fragment.appendChild(rest);}
  people.replaceChildren(fragment);
  caption.textContent = `${present} de ${required} necessários`;
  surface.setAttribute('aria-label',`${present} presentes, ${required} necessarios: ${missing} faltantes e ${extra} excedentes. Figuras conceituais; nao representam a atividade individual.`);
  const entries=[
    ['present',`${staffed} dentro da necessidade`],
    ['missing',`${missing} ${missing===1?'vaga faltante':'vagas faltantes'}`],
    ['extra',`${extra} ${extra===1?'excedente':'excedentes'}`]
  ];
  legend.replaceChildren();
  entries.forEach(([kind,text]) => {
    const item=document.createElement('span');item.className='workforce-legend__item';
    const dot=document.createElement('i');dot.className=`workforce-legend__dot workforce-legend__dot--${kind}`;
    item.append(dot,document.createTextNode(text));legend.appendChild(item);
  });
}

/* E009 | Historial real local por fabrica e linha; sem series retroativas fabricadas. */
(() => {
  const HISTORY_KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.historico-setorial.v1');
  const SVG_NS='http://www.w3.org/2000/svg';
  const $ = (id)=>document.getElementById(id);
  const localDate=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const formatValue=(value)=>`${Number(value).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})}%`;
  let records=[];
  function read() {
    try {
      const data=window.FacchiniRuntime.unpackRows(JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]'));
      if(Array.isArray(data))records=data.filter(item=>item && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(item.date)) && Number.isFinite(Number(item.efficiency)) && Number(item.efficiency)>=0 && Number(item.efficiency)<=120 && MOCK_DATA[item.factoryKey]?.products?.[item.productKey]);
    } catch(error){records=[];console.warn('Historico local indisponivel',error);}
  }
  function save() {
    try {localStorage.setItem(HISTORY_KEY,JSON.stringify(window.FacchiniRuntime.packRows(records)));return true;}
    catch(error){console.warn('Nao foi possivel salvar historico',error);return false;}
  }
  function getSelection() {return {factoryKey:state.operationalFactoryKey,productKey:state.operationalProductKey,month:$('sectorHistoryMonth')?.value || localDate().slice(0,7)};}
  function filtered() {
    const {factoryKey,productKey,month}=getSelection();
    return records.filter(item=>item.factoryKey===factoryKey && item.productKey===productKey && item.date.startsWith(month)).sort((a,b)=>a.date.localeCompare(b.date));
  }
  function svgElement(name,attributes,text) {
    const node=document.createElementNS(SVG_NS,name);
    Object.entries(attributes||{}).forEach(([key,value])=>node.setAttribute(key,String(value)));
    if(text!==undefined)node.textContent=String(text);
    return node;
  }
  function chart(series, month) {
    const svg=$('sectorHistorySvg'),empty=$('sectorHistoryEmpty');if(!svg)return;
    svg.replaceChildren();
    const [year,number]=month.split('-').map(Number);
    const days=new Date(year,number,0).getDate();
    const compact=svg.parentElement && svg.parentElement.clientWidth<450;
    const left=compact?49:54,right=compact?422:706,top=compact?22:30,bottom=compact?190:337;
    svg.setAttribute('viewBox',compact?'0 0 440 230':'0 0 740 390');
    svg.setAttribute('preserveAspectRatio',compact?'none':'xMidYMid meet');
    const y=(value)=>bottom-((Number(value)/120)*(bottom-top));
    const x=(day)=>left+((day-1)/Math.max(1,days-1))*(right-left);
    [0,30,60,85,100,120].forEach(value=>{
      const yy=y(value);
      svg.appendChild(svgElement('line',{x1:left,y1:yy,x2:right,y2:yy,class:value===85?'history-reference-line':'history-gridline'}));
      svg.appendChild(svgElement('text',{x:left-9,y:yy+4,'text-anchor':'end',class:'history-axis-label'},`${value}%`));
    });
    [1,Math.ceil(days/4),Math.ceil(days/2),Math.ceil(days*3/4),days].forEach(day=>{
      svg.appendChild(svgElement('text',{x:x(day),y:compact?219:371,'text-anchor':'middle',class:'history-axis-label'},String(day).padStart(2,'0')));
    });
    svg.appendChild(svgElement('text',{x:right-4,y:y(85)-6,'text-anchor':'end',class:'history-reference-caption'},'Eficiência teórica 85%'));
    if(series.length) {
      const points=series.map(item=>({item,x:x(Number(item.date.slice(8))),y:y(item.efficiency)}));
      if(points.length>1) svg.appendChild(svgElement('polyline',{points:points.map(p=>`${p.x},${p.y}`).join(' '),class:'history-polyline'}));
      points.forEach(p=>{
        const circle=svgElement('circle',{cx:p.x,cy:p.y,r:5,class:p.item.efficiency>=85?'history-point history-point--ok':'history-point history-point--low'});
        circle.appendChild(svgElement('title',{},`${p.item.date} — ${formatValue(p.item.efficiency)} (${p.item.source==='importacao'?'importação de Excel':p.item.source==='manual'?'registro anterior':'registro consolidado'})`));
        svg.appendChild(circle);
      });
    }
    if(empty)empty.hidden=series.length>0;
    svg.setAttribute('aria-label',series.length?`Histórico de ${series.length} registros locais em ${month}; eficiência teórica de 85 por cento`:`Sem registros para ${month}; linha de eficiência teórica em 85 por cento`);
  }
  function paint() {
    const target=$('sectorHistoryPanel');if(!target)return;
    const {factoryKey,productKey,month}=getSelection();
    const factory=MOCK_DATA[factoryKey],product=factory?.products?.[productKey];
    const selection=filtered();
    $('sectorHistoryTitle').textContent=`Evolução diária — ${product?.label||'linha'}`;
    $('sectorHistoryContext').textContent=`${factory?.label||''} · ${product?.sector||''} · histórico por dia consolidado`;
    $('sectorHistoryCount').textContent=String(selection.length);
    $('sectorHistoryAverage').textContent=selection.length?formatValue(selection.reduce((a,b)=>a+Number(b.efficiency),0)/selection.length):'—';
    $('sectorHistoryLast').textContent=selection.length?formatValue(selection[selection.length-1].efficiency):'—';
    $('sectorHistoryBelow').textContent=String(selection.filter(item=>Number(item.efficiency)<85).length);
    chart(selection,month);
  }
  function initSectorHistory() {
    if(!$('sectorHistoryMonth'))return;
    read();$('sectorHistoryMonth').value=localDate().slice(0,7);
    $('sectorHistoryMonth').addEventListener('change',paint);
    const dialog=$('operationalDetails');
    dialog?.addEventListener('toggle',()=>{
      if(!dialog.open)return;
      read();
      const factory=window.FacchiniE010?.active()?window.FacchiniE010.latestForOperational(state.operationalFactoryKey,state.operationalProductKey):null;
      if(factory?.importDate) $('sectorHistoryMonth').value=factory.importDate.slice(0,7);
      paint();
    });
    window.FacchiniE009History={paint,read,records:()=>records.slice()};
  }
  window.refreshSectorHistoryIfOpen=function refreshSectorHistoryIfOpen(){if($('operationalDetails')?.open){read();paint();}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initSectorHistory,{once:true});
  else initSectorHistory();
})();

/* E009 | Contextual drill-down from the *current* selected factory and sector. */
(() => {
  const $ = (id)=>document.getElementById(id);
  const number=(value,decimals=1)=>Number(value).toLocaleString('pt-BR',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
  const integer=(value)=>number(value,0);
  const percent=(value)=>`${number(value)}%`;
  const item=(label,value,extra='')=>({label,value:String(value),extra});
  let lastTrigger=null;
  function getOperationalContext() {
    const factory=MOCK_DATA[state.operationalFactoryKey];
    const product=factory?.products[state.operationalProductKey];
    if(!product)return null;
    const snapshot=typeof getMatchingHcmSnapshot==='function'?getMatchingHcmSnapshot(state.operationalFactoryKey,state.operationalProductKey):null;
    const effective=snapshot?{...product,presentEmployees:Number(snapshot.presentEmployees)||0,registeredEmployees:Number(snapshot.registeredEmployees)||0}:product;
    const metrics=calculateProductMetrics(effective);
    const plan=buildDecisionPlans(state.operationalFactoryKey,{productKey:state.operationalProductKey,metrics}).get(state.operationalProductKey);
    return {factory,product,metrics,plan,liveEfficiency:$('operationalEfficiencyValue')?.textContent||'—',key:state.operationalProductKey};
  }
  function mgmtItem(row,mode='efficiency') {
    const m=row.metrics;
    if(mode==='production')return item(row.product.label,`${integer(row.product.goal)} unidades planejadas no dia`,`${row.product.sector} · ${row.product.producedUnits==null?'Produção realizada não informada':integer(row.product.producedUnits)+' unidades realizadas'}`);
    if(mode==='absenteeism')return item(row.product.label,percent(m.absenteeism),`${m.absences} faltas · ${m.present} presentes · ${m.registered} registrados`);
    if(mode==='balance')return item(row.product.label,`${m.present} presentes / ${m.requiredEmployees} necessários`,`${m.employeesToRequest} faltantes para a meta · ${m.employeesToLend} excedentes inteiros`);
    if(mode==='goal')return item(row.product.label,`${integer(m.goal)} unidades/dia`,`${m.present} presentes · ${m.requiredEmployees} necessários · ${percent(m.realEfficiency)} de índice de capacidade`);
    return item(row.product.label,percent(m.realEfficiency),`${row.product.sector} · ${m.requiredEmployees} necessários · ${m.present} presentes`);
  }
  function details(key,productKey=null) {
    const isOp=key.startsWith('op-');
    const factoryKey=isOp?state.operationalFactoryKey:state.managementFactoryKey;
    const factory=MOCK_DATA[factoryKey];
    if(!factory){
      const titles={efficiency:'Eficiência média por produto',production:'Produção diária e acompanhamento',absenteeism:'Absenteísmo por setor',attention:'Setores em atenção',balance:'Balanço de efetivo',alerts:'Alertas da fábrica selecionada',management:'Prioridades gerenciais',grid:'Painel analítico por produto',forecast:'Projeção de eficiência',product:'Detalhamento por produto'};
      return {title:titles[key]||'Detalhamento dos indicadores',subtitle:'Nenhuma fábrica cadastrada ou selecionada',sections:[{title:'Aguardando dados operacionais',items:[]}],note:'Cadastre uma fábrica e os respectivos produtos para visualizar os detalhes.'};
    }
    const summary=calculateManagementSummary(factoryKey);
    const rows=summary.details;
    const plans=buildDecisionPlans(factoryKey);
    const make=(title,mode,selectedRows=rows)=>({title,items:selectedRows.map(row=>mgmtItem(row,mode))});
    const base={title:'Indicadores de produção',subtitle:`${factory.label} · ${state.managementDateKey || ''}`,sections:[],note:''};
    switch(key){
      case 'efficiency':base.title='Eficiência média por produto';base.sections=[make('Eficiência por produto e comparação de capacidade','efficiency')];break;
      case 'production':{
        const selected=state.managementDateKey || window.FacchiniE010?.today() || '';
        base.title='Produção diária e acompanhamento do mês';
        base.sections=[{title:`Planejamento de ${selected}`,items:[item('Meta diária da fábrica',`${integer(summary.totalDailyPlanned)} unidades`),item('Produção registrada no dia',summary.totalDailyProduced==null?'Não informada':`${integer(summary.totalDailyProduced)} unidades`)]},make('Linhas do dia selecionado','production')];
        if(window.FacchiniE010?.active()){
          const month=window.FacchiniE010.monthDetails(factoryKey,selected.slice(0,7));
          base.sections.push({title:`Produção mensal cadastrada · ${selected.slice(0,7)}`,items:[item('Soma de metas nas datas importadas',`${integer(month.planned)} unidades`),item('Produção registrada no mês',`${integer(month.produced)} unidades`)]});
          base.sections.push({title:'Planejamento mensal individual por linha',items:month.products.map(row=>item(`${row.name} · ${row.code}`,`${integer(row.planned)} planejadas`,`${integer(row.produced)} realizadas · diferença de ${integer(row.produced-row.planned)} unidades`))});
          base.sections.push({title:'Últimos dias importados — realizado / planejado',items:month.days.slice(-12).reverse().flatMap(day=>day.items.map(r=>item(`${day.date} · ${r.name}`,`${integer(r.produced)} / ${integer(r.planned)}`,`Realizado / meta do dia · ${r.code}`)))});
        }else{
          base.sections.push({title:'Consolidado mensal disponível',items:[item('Produção mensal cadastrada',`${integer(summary.totalMonthlyProduction)} unidades`,'Acumulado disponível na base atual.') ]});
          base.sections.push({title:'Produção mensal cadastrada por produto',items:rows.map(row=>item(`${row.product.label} · ${row.product.sector}`,`${integer(row.product.monthProduction)} unidades acumuladas`,'Sem série diária nesta fonte; a programação por data estará disponível após a importação Excel.'))});
        }
        break;
      }
      case 'absenteeism':base.title='Absenteísmo por setor';base.sections=[make('Absenteísmo e ausências por linha','absenteeism')];break;
      case 'attention':base.title='Setores abaixo do ponto de equilíbrio';base.sections=[{title:`${summary.attentionLines} setores em atenção`,items:rows.filter(row=>row.metrics.realEfficiency<85).map(row=>mgmtItem(row,'efficiency'))}];break;
      case 'balance':base.title='Balanço e oportunidades de realocação';base.sections=[{title:'Totalizadores',items:[item('Solicitações potenciais',integer(summary.totalToRequest)),item('Cessões potenciais',integer(summary.totalToLend))]},make('Necessidade por linha','balance')];break;
      case 'alerts':base.title='Alertas da fábrica selecionada';base.sections=[{title:'Ordem de criticidade',items:buildManagementAlerts(summary).map(alert=>item(alert.title,alert.meta,alert.description))}];break;
      case 'management':{
        const all=[...plans.values()],needy=all.filter(p=>p.needed>0);
        base.title='Prioridades e decisões de capacidade';base.sections=[{title:'Triagem de capacidade',items:[item('Setores com déficit',integer(needy.length)),item('Pessoas para empréstimo potencial',integer(needy.reduce((acc,p)=>acc+p.borrowed,0))),item('Setores com estudo estrutural',integer(needy.filter(p=>p.hiringReview).length))]}, {title:'Recomendações por linha',items:rows.map(row=>{const plan=plans.get(row.productKey);return item(row.product.label,plan?.recommendation||'Sem recomendação',`${row.metrics.present} presentes · ${row.metrics.requiredEmployees} necessários`);})}];break;
      }
      case 'grid':{
        base.title='Painel analítico por produto';
        const monthKey=(state.managementDateKey||window.FacchiniE010?.today?.()||'').slice(0,7);
        const defaultDays=countWeekdaysInMonth(new Date(`${monthKey}-01T12:00:00`));
        base.sections=[{title:'Meta, produção e capacidade por produto',items:rows.map(row=>{
          const days=window.FacchiniE026Planning?.getDays(factoryKey,row.productKey,monthKey)??row.product.availableDaysOverride??defaultDays;
          return item(row.product.label,`${integer(row.product.goal)} un./dia · ${integer(row.product.monthProduction)} un. realizadas no mês`,`${row.product.sector} · ${days} dias disponíveis → projeção de meta ${integer(row.product.goal*days)} un./mês · ${percent(row.metrics.realEfficiency)} de índice de capacidade · ${row.metrics.present}/${row.metrics.requiredEmployees} presentes/necessários`);
        })},{title:'Interpretação da projeção mensal',items:[item('Projeção de meta', 'Meta diária × dias disponíveis','É um volume planejado, não demanda mensal cadastrada nem produção efetivamente realizada. Alterar dias NÃO modifica a meta diária nem o índice de capacidade.')]}];break;
      }
      case 'forecast':{
        const a=buildForecastAnalytics(summary);
        base.title='Projeção de eficiência — metodologia e valores';base.sections=[{title:'Resumo do cenário',items:[item('Média móvel recente',percent(a.latestWeeklyAverage)),item('Inclinação estimada',`${number(a.regression.slope,3)} pontos percentuais por dia`),item('Consistência heurística',`${integer(a.confidenceScore)}%`),item('Projeção para o próximo dia',percent(a.forecastValues[0]??a.current))]}];break;
      }
      case 'product':{
        const row=rows.find(row=>row.productKey===productKey);if(!row)break;
        const m=row.metrics,plan=plans.get(productKey);
        base.title=`${row.product.label} — detalhamento da linha`;
        base.subtitle=`${factory.label} · ${row.product.sector}`;
        base.sections=[{title:'Produção e capacidade',items:[item('Meta diária',`${m.goal} unidades`),item('Tempo padrão',`${integer(m.standardMinutes)} minutos-homem por unidade`),item('Carga diária',`${integer(m.totalWorkloadMinutes)} minutos-homem`),item('Índice de capacidade calculado',percent(m.realEfficiency)),item('Efetivo',`${m.present} presentes / ${m.requiredEmployees} necessários`),item('Absenteísmo',percent(m.absenteeism))]},{title:'Plano de capacidade',items:[item('Ação sugerida',plan?.recommendation||'Avaliar'),item('Possíveis empréstimos',integer(plan?.borrowed||0)),item('Horas extras',plan?.overtimeMinutes==null?'Não calculável':`${number(plan.overtimeMinutes)} minutos por pessoa`)]}];break;
      }
      case 'op-efficiency':case 'op-production':case 'op-action':case 'op-staff':case 'op-priority':{
        const o=getOperationalContext();if(!o)break;
        const {product,metrics:m,plan}=o;
        base.subtitle=`${o.factory.label} · ${product.sector}`;
        if(key==='op-efficiency'){
          base.title='Eficiência do turno — realizado e capacidade';
          const measured=Number(String($('operationalProducedUnits')?.textContent||'0').replace(/\./g,'').replace(',','.'))||0;
          const progress=Number(String($('operationalShiftProgressText')?.textContent||'0').replace('%','').replace(',','.'))||0;
          base.sections=[
            {title:'Leitura atual do turno',items:[item('Eficiência calculada do turno',o.liveEfficiency,'Unidades informadas × minutos-homem padrão ÷ (presentes × minutos líquidos decorridos).'),item('Produção informada',`${integer(measured)} unidades`),item('Tempo do turno transcorrido',`${number(progress,0)}%`),item('Efetivo presente',`${integer(m.present)} colaboradores`)]},
            {title:'Referências para planejamento',items:[item('Eficiência-alvo', '85%'),item('Meta do dia',`${integer(m.goal)} unidades`),item('Carga de trabalho planejada',`${integer(m.totalWorkloadMinutes)} minutos-homem`),item('Necessidade estimada',`${number(m.requiredEmployeesExact,2)} pessoas (${integer(m.requiredEmployees)} arredondadas)`)]}
          ];
        } else if(key==='op-production'){
          const made=Number(String($('operationalProducedUnits')?.textContent||'0').replace(/\./g,'').replace(',','.'))||0;
          const target=Math.max(0,m.goal);
          const expected=Number(String($('operationalExpectedUnits')?.textContent||'0').replace(/\./g,'').replace(',','.'))||0;
          base.title='Produção do turno — realização e ritmo';base.sections=[
            {title:'Cumprimento da meta',items:[
              item('Meta concluída',target?percent(100*made/target):'Sem meta diária'),
              item('Unidades ainda necessárias',`${integer(Math.max(0,target-made))} unidades`),
              item('Diferença para o esperado agora',`${number(made-expected,1)} unidades`),
              item('Situação do ritmo',$('operationalPaceBadge')?.textContent||'—')
            ]},
            {title:'Parâmetros do planejamento',items:[
              item('Tempo padrão por unidade',`${integer(m.standardMinutes)} minutos-homem`),
              item('Carga total da meta',`${integer(m.totalWorkloadMinutes)} minutos-homem`),
              item('Tempo líquido de referência',`${integer(m.shiftMinutes)} minutos`)
            ]}
          ];
        }else if(key==='op-staff'){
          base.title='Dimensionamento do efetivo';base.sections=[
            {title:'Necessidade e presença',items:[item('Efetivo necessário para a meta',`${integer(m.requiredEmployees)} pessoas` ,`Cálculo exato: ${number(m.requiredEmployeesExact,2)}, arredondado para cima`),item('Presentes / registrados',`${integer(m.present)} / ${integer(m.registered)} colaboradores`),item('Absenteísmo',percent(m.absenteeism),`${m.absences} ausências sobre ${m.registered} registrados`)]},
            {title:'Saldo de capacidade',items:[item('Deficiência de colaboradores',`${integer(Math.max(0,m.requiredEmployees-m.present))} pessoas`),item('Excedentes frente à meta',`${integer(Math.max(0,m.employeesToLend))} pessoas`, 'Cessão somente após conferir habilidades e disponibilidade')]}];
        }else if(key==='op-action'){
          base.title='Plano de ação e realocação do setor';
          const entries=getCurrentProducts(state.operationalFactoryKey).map(([key,entry])=>({key,entry,m:calculateProductMetrics(entry)}));
          const donorRows=entries.filter(row=>row.key!==state.operationalProductKey&&row.m.employeesToLend>0);
          const receivingRows=entries.filter(row=>row.key!==state.operationalProductKey&&row.m.employeesToRequest>0);
          const deficit=Math.max(0,m.requiredEmployees-m.present);
          const excess=Math.max(0,m.present-m.requiredEmployees);
          base.sections=[
            {title:'Decisão prioritária',items:[
              item('Situação',$('operationalActionTitle')?.textContent||'—',$('operationalActionDescription')?.textContent||''),
              item('Necessidade atual',deficit?`${integer(deficit)} colaboradores a solicitar`:excess?`${integer(excess)} colaboradores com possível cessão`:'Sem necessidade adicional calculada'),
              item('Realocação prevista na triagem',`${integer(plan?.borrowed||0)} colaboradores`,'Empréstimo sujeito à validação de habilidades, disponibilidade e aprovação das lideranças'),
              item('Saldo após realocação',`${integer(plan?.remainingPeople||0)} colaboradores de déficit não cobertos`)
            ]},
            {title:deficit?'Setores com potencial de cessão na fábrica':excess?'Setores com necessidade de reforço':'Capacidade das demais linhas',items:
              (deficit?donorRows:excess?receivingRows:entries.filter(row=>row.key!==state.operationalProductKey)).map(row=>item(
                `${row.entry.label} · ${row.entry.sector}`,
                deficit?`${integer(row.m.employeesToLend)} com potencial de cessão`:excess?`${integer(row.m.employeesToRequest)} necessários`:`${integer(row.m.present)} presentes / ${integer(row.m.requiredEmployees)} necessários`,
                'Disponibilidade potencial: confirmar capacidade do setor doador antes de transferir'
              ))},
            {title:'Contingência após empréstimo',items:[
              item('Hora extra residual',plan?.overtimeMinutes==null?'Sem efetivo para dimensionar':`${number(plan.overtimeMinutes)} minutos por colaborador`,'Depende de aprovação e regras trabalhistas'),
              item('Análise estrutural',plan?.hiringReview?'Necessária para avaliação da demanda':'Não sinalizada nesta triagem', 'A avaliação estrutural não equivale à autorização automática de contratação')
            ]}
          ];
        }else {
          base.title='Situação prioritária do setor';base.sections=[{title:'Acompanhamento imediato',items:[item('Estado',$('operationalPriorityLabel')?.textContent||'—'),item('Orientação',$('operationalPriorityText')?.textContent||'—'),item('Índice de capacidade do quadro',percent(m.realEfficiency)),item('Absenteísmo',percent(m.absenteeism)),item('Equipe presente',integer(m.present))]}];
        }
        break;
      }
      default:break;
    }
    if(!base.sections.length)base.sections=[{title:'Dados disponíveis',items:[item('Situação','Sem detalhamento adicional')]}];
    return base;
  }
  function paint(data) {
    $('indicatorDrilldownTitle').textContent=data.title;
    $('indicatorDrilldownSubtitle').textContent=data.subtitle;
    const content=$('indicatorDrilldownContent');content.replaceChildren();
    data.sections.forEach(section => {
      const block=document.createElement('section');block.className='indicator-drilldown__section';
      const h=document.createElement('h3');h.textContent=section.title;block.appendChild(h);
      if(!section.items.length){const p=document.createElement('p');p.className='indicator-drilldown__empty e073-empty-state';p.textContent='Sem dados cadastrados para esta consulta. Cadastre uma fábrica e seus produtos para iniciar a análise.';block.appendChild(p);}
      section.items.forEach(entry=>{
        const row=document.createElement('div');row.className='indicator-drilldown__row';
        const main=document.createElement('div');const label=document.createElement('strong');label.textContent=entry.label;main.appendChild(label);
        if(entry.extra){const extra=document.createElement('p');extra.textContent=entry.extra;main.appendChild(extra);}
        const value=document.createElement('span');value.textContent=entry.value;row.append(main,value);block.appendChild(row);
      });content.appendChild(block);
    });
    if(data.note){const note=document.createElement('p');note.className='indicator-drilldown__notice';note.textContent=data.note;content.appendChild(note);}
  }
  // Chrome can scroll the document when a dialog enters the top layer and
  // auto-focus selects a control. Keep the originating page position intact;
  // the dialog itself remains scrollable for long detail lists.
  let pageScrollAtOpen = null;
  function keepPagePosition(position) {
    if(position===null || position===undefined)return;
    const scroller=document.scrollingElement||document.documentElement;
    if(!scroller || Math.abs(scroller.scrollTop-position)<1)return;
    const html=document.documentElement,old=html.style.scrollBehavior;
    html.style.scrollBehavior='auto';
    scroller.scrollTop=position;
    html.style.scrollBehavior=old;
  }
  function open(key,trigger,productKey=null) {
    const dialog=$('indicatorDrilldown');if(!dialog)return;
    const scroller=document.scrollingElement||document.documentElement;
    if(!dialog.open)pageScrollAtOpen=scroller?.scrollTop??0;
    lastTrigger=trigger||document.activeElement;
    paint(details(key,productKey));
    if(!dialog.open)dialog.showModal();
    $('indicatorDrilldownClose')?.focus({preventScroll:true});
    keepPagePosition(pageScrollAtOpen);
    requestAnimationFrame(()=>{if(dialog.open)keepPagePosition(pageScrollAtOpen);});
  }
  function init() {
    const cards={
      '#averageEfficiencyCard':'efficiency',
      '#monthlyProductionCard':'production',
      '#absenteeismCard':'absenteeism',
      '#attentionLinesCard':'attention',
      '#workforceBalanceCard':'balance',
      '.decision-card':'management',
      '#operationalEfficiencyCard':'op-efficiency',
      '#operationalProductionCard':'op-production',
      '#operationalActionPanel':'op-action',
      '#operationalStaffingCard':'op-staff',
    };
    Object.entries(cards).forEach(([selector,key])=>{
      const card=document.querySelector(selector);if(!card)return;
      card.dataset.drilldownKey=key;card.classList.add('is-drillable');
      card.tabIndex=0;
      if (!card.querySelector('button,input,select,textarea,a')) card.setAttribute('role','button');
      card.setAttribute('aria-haspopup','dialog');
      card.setAttribute('aria-label',`Abrir detalhes: ${card.querySelector('h2, .section-kicker, strong')?.textContent?.trim() || key}`);
      card.addEventListener('click',event=>{
        if(event.target.closest('button,input,select,textarea,a,summary,details,[contenteditable="true"]'))return;
        open(key,card);
      });
      card.addEventListener('keydown',event=>{
        if(event.target!==card)return;
        if(event.key==='Enter'||event.key===' '){event.preventDefault();open(key,card);}
      });
    });
    // O botão gerencial é mantido ao lado de Critério; previsão dispensa detalhamento.
    document.getElementById('e010GridDetails')?.addEventListener('click',event=>open('grid',event.currentTarget));
    const table=$('productionTableBody');
    table?.addEventListener('click',event=>{
      const identity=event.target.closest('.product-identity');
      if(identity){const key=identity.closest('tr[data-product-row]')?.dataset.productRow;if(key)open('product',identity,key);}
    });
    table?.addEventListener('keydown',event=>{
      if((event.key==='Enter'||event.key===' ')&&event.target.matches('.product-identity')){
        event.preventDefault();const key=event.target.closest('tr[data-product-row]')?.dataset.productRow;
        if(key)open('product',event.target,key);
      }
    });
    const dialog=$('indicatorDrilldown');
    function close(){if(dialog?.open)dialog.close();}
    $('indicatorDrilldownClose')?.addEventListener('click',close);
    $('indicatorDrilldownDone')?.addEventListener('click',close);
    dialog?.addEventListener('click',event=>{if(event.target===dialog)close();});
    // Scroll on the modal's non-scrollable heading/footer should advance its
    // content, not the page underneath. No document/body scroll modification.
    dialog?.addEventListener('wheel',event=>{
      if(!dialog.open||event.defaultPrevented)return;
      const content=$('indicatorDrilldownContent');
      if(!content||content.contains(event.target))return;
      if(Math.abs(event.deltaY)<Math.abs(event.deltaX))return;
      event.preventDefault();
      content.scrollTop+=event.deltaY;
    },{passive:false});
    dialog?.addEventListener('close',()=>{
      try{lastTrigger?.focus?.({preventScroll:true});}catch(_e){}
      keepPagePosition(pageScrollAtOpen);
      pageScrollAtOpen=null;
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
/* E010: importação transacional de produção diária e seleção de data, sem biblioteca remota. */
window.FacchiniE010 = (() => {
  'use strict';
  const KEY = window.FacchiniRuntime.storageKey('facchini.eficiencia.importacao-diaria.v1');
  const HEADERS = ['DATA','FABRICA_CODIGO','FABRICA_NOME','PRODUTO_CODIGO','PRODUTO_NOME','SETOR','META_DIARIA','PRODUZIDO_DIA','TEMPO_PADRAO_MIN_HOMEM','PRESENTES','REGISTRADOS','MINUTOS_LIQUIDOS','EFICIENCIA_MEDIDA_PCT','FONTE'];
  const REQUIRED = HEADERS.slice(0,12);
  const MAX_ROWS=6000;
  const baseFactories=JSON.parse(JSON.stringify(MOCK_DATA));
  let rows=[],stage=null, initialized=false;
  const $=(id)=>document.getElementById(id);
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const active=()=>rows.length>0;
  const dateKey=()=>state.managementDateKey||today();
  const toNum=(v)=>{const s=String(v??'').trim().replace(/\u00a0/g,'');if(!s)return NaN;const n=Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s);return Number.isFinite(n)?n:NaN;};
  const valDate=(v)=>{
    let s=String(v??'').trim();
    if(/^\d{1,5}(?:\.\d+)?$/.test(s)){const serial=Number(s);if(serial>30000&&serial<90000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(serial)*86400000);s=d.toISOString().slice(0,10);}}
    const brazil=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);if(brazil)s=`${brazil[3]}-${brazil[2]}-${brazil[1]}`;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
    const [y,m,d]=s.split('-').map(Number),dt=new Date(Date.UTC(y,m-1,d));
    return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?s:null;
  };
  async function xlsxParse(file) {
    if(!('DecompressionStream' in window))throw Error('Este navegador não suporta a leitura do modelo Excel. Atualize para uma versão recente do navegador.');
    const buffer=await file.arrayBuffer(),bytes=new Uint8Array(buffer),view=new DataView(buffer),decoder=new TextDecoder('utf-8');
    const u16=(i)=>view.getUint16(i,true),u32=(i)=>view.getUint32(i,true);
    let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-66000);i--){if(u32(i)===0x06054b50){end=i;break;}}
    if(end<0)throw Error('Arquivo XLSX inválido: diretório ZIP ausente.');
    const entries=new Map();let at=u32(end+16), count=u16(end+10);
    if(count>2000)throw Error('Arquivo contém quantidade inesperada de componentes.');
    for(let i=0;i<count;i++){
      if(at+46>bytes.length||u32(at)!==0x02014b50)throw Error('Estrutura XLSX inválida.');
      const method=u16(at+10),compressed=u32(at+20),uncompressed=u32(at+24),nameSize=u16(at+28),extra=u16(at+30),comment=u16(at+32),local=u32(at+42);
      const name=decoder.decode(bytes.subarray(at+46,at+46+nameSize));
      if(uncompressed>25*1024*1024)throw Error('Planilha descompactada acima do limite seguro.');
      entries.set(name,{method,compressed,uncompressed,local});at+=46+nameSize+extra+comment;
    }
    async function read(name){
      const info=entries.get(name);if(!info)return null;
      const p=info.local;if(u32(p)!==0x04034b50)throw Error('Arquivo compactado inválido.');
      const start=p+30+u16(p+26)+u16(p+28),part=bytes.slice(start,start+info.compressed);
      if(start+info.compressed>bytes.length)throw Error('Arquivo XLSX truncado.');
      if(info.method===0)return decoder.decode(part);
      if(info.method!==8)throw Error('Método de compressão XLSX não suportado.');
      const stream=new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return decoder.decode(await new Response(stream).arrayBuffer());
    }
    const sheetXml=await read('xl/worksheets/sheet1.xml');if(!sheetXml)throw Error('A primeira aba DADOS está ausente no Excel.');
    const sharedXml=await read('xl/sharedStrings.xml');
    const parseXml=(xml)=>{const d=new DOMParser().parseFromString(xml,'application/xml');if(d.querySelector('parsererror'))throw Error('XML interno do Excel inválido.');return d;};
    const xmlText=(node)=>[...node.getElementsByTagName('t')].map(t=>t.textContent).join('');
    const shared=sharedXml?[...parseXml(sharedXml).getElementsByTagName('si')].map(xmlText):[];
    const stylesXml=await read('xl/styles.xml');
    const styles=stylesXml?parseXml(stylesXml):null;
    const numberFormats=new Map(styles?[...styles.getElementsByTagName('numFmt')].map(n=>[n.getAttribute('numFmtId'),n.getAttribute('formatCode')]):[]);
    const formats=styles?[...(styles.getElementsByTagName('cellXfs')[0]?.children||[])].map(n=>numberFormats.get(n.getAttribute('numFmtId'))||''):[];
    const doc=parseXml(sheetXml),table=[];
    for(const xmlRow of doc.getElementsByTagName('row')){
      const cells=[];
      for(const c of xmlRow.getElementsByTagName('c')){
        const r=c.getAttribute('r')||'',letters=/^[A-Z]+/.exec(r)?.[0];if(!letters)continue;
        let col=0;for(const char of letters)col=col*26+char.charCodeAt(0)-64;col--;
        const v=c.getElementsByTagName('v')[0]?.textContent??'';
        const t=c.getAttribute('t');
        let value=t==='s'?shared[Number(v)]??'':t==='inlineStr'?xmlText(c):v;
        const codeFormat=formats[Number(c.getAttribute('s')||0)]||'';
        if(!['s','inlineStr'].includes(t)&&/^0{2,}$/.test(codeFormat)&&/^\d+$/.test(v))value=v.padStart(codeFormat.length,'0');
        cells[col]=value;
      }
      if(cells.some(cell=>String(cell??'').trim()))table.push(cells);
      if(table.length>MAX_ROWS+2)throw Error(`O limite para esta primeira carga é ${MAX_ROWS} linhas.`);
    }
    return table;
  }
  function normalize(table){
    if(!table.length)throw Error('A planilha não contém cabeçalho.');
    const header=table[0].map(v=>String(v??'').trim().replace(/^\uFEFF/,'').toUpperCase());
    const missing=REQUIRED.filter(name=>!header.includes(name));
    if(missing.length)throw Error(`Colunas obrigatórias ausentes: ${missing.join(', ')}.`);
    if(new Set(header).size!==header.length)throw Error('O cabeçalho tem nomes de colunas repetidos.');
    if(table.length<2)throw Error('A planilha não contém linhas de produção.');
    if(table.length>MAX_ROWS+1)throw Error(`Limite de ${MAX_ROWS} linhas por importação.`);
    const parsed=[], errors=[], warnings=[],keys=new Map(),names=new Map();
    for(let i=1;i<table.length;i++){
      const source=Object.fromEntries(header.map((name,j)=>[name,String(table[i][j]??'').trim()]));
      const line=i+1,fail=(message)=>errors.push(`Linha ${line}: ${message}`);
      const date=valDate(source.DATA),factoryKey=source.FABRICA_CODIGO,productKey=source.PRODUTO_CODIGO;
      if(!date){fail('DATA inválida. Use AAAA-MM-DD.');continue;}
      if(!factoryKey||!productKey||!source.FABRICA_NOME||!source.PRODUTO_NOME||!source.SETOR){fail('Código, descrição da fábrica, produto e setor são obrigatórios.');continue;}
      const numbers={};let invalid=false;
      for(const [key,min,integer,max] of [['META_DIARIA',0,true,1e7],['PRODUZIDO_DIA',0,true,1e7],['TEMPO_PADRAO_MIN_HOMEM',0.0001,false,1e7],['PRESENTES',0,true,99999],['REGISTRADOS',0,true,99999],['MINUTOS_LIQUIDOS',1,true,1440]]){
        const value=toNum(source[key]);if(!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value))){fail(`${key}: número inválido ou fora do intervalo.`);invalid=true;}
        numbers[key]=value;
      }
      if(invalid)continue;
      const measured=source.EFICIENCIA_MEDIDA_PCT?toNum(source.EFICIENCIA_MEDIDA_PCT):null;
      if(measured!==null&&(!Number.isFinite(measured)||measured<0||measured>120)){fail('EFICIENCIA_MEDIDA_PCT deve estar entre zero e 120.');continue;}
      const identity=`${date}\u0001${factoryKey}\u0001${productKey}`;
      // Repetições internas exatamente iguais são ignoradas; divergências requerem revisão.
      if(keys.has(identity)) {
        const prior=keys.get(identity);
        if(JSON.stringify(prior)!==JSON.stringify(source)){fail('dados divergentes para a mesma data, fábrica e produto.');}
        else warnings.push(`Linha ${line}: registro idêntico repetido e ignorado.`);
        continue;
      }
      keys.set(identity,source);
      const factoryName=names.get(factoryKey);if(factoryName&&factoryName!==source.FABRICA_NOME){fail(`FABRICA_NOME inconsistente para código ${factoryKey}.`);continue;}names.set(factoryKey,source.FABRICA_NOME);
      if(numbers.PRESENTES>numbers.REGISTRADOS)warnings.push(`Linha ${line}: presentes acima de registrados; conferir empréstimos.`);
      if(numbers.PRODUZIDO_DIA>numbers.META_DIARIA)warnings.push(`Linha ${line}: realizado acima da meta diária.`);
      parsed.push({date,factoryKey,factoryName:source.FABRICA_NOME,productKey,productName:source.PRODUTO_NOME,sector:source.SETOR,goal:numbers.META_DIARIA,produced:numbers.PRODUZIDO_DIA,standard:numbers.TEMPO_PADRAO_MIN_HOMEM,present:numbers.PRESENTES,registered:numbers.REGISTRADOS,shiftMinutes:numbers.MINUTOS_LIQUIDOS,measured,source:source.FONTE||''});
      if(errors.length>=25)break;
    }
    if(errors.length)throw Error(`${errors.slice(0,8).join(' ')}${errors.length>8?' Outras inconsistências precisam de correção.':''}`);
    if(!parsed.length)throw Error('Nenhuma linha válida encontrada.');
    parsed.sort((a,b)=>a.date.localeCompare(b.date)||a.factoryKey.localeCompare(b.factoryKey)||a.productKey.localeCompare(b.productKey));
    return {rows:parsed,warnings};
  }
  function productOf(r,month,date){
    const group=rows.filter(z=>z.factoryKey===r.factoryKey&&z.productKey===r.productKey);
    const monthly=group.filter(z=>z.date.slice(0,7)===month&&z.date<=date);
    const annual=group.filter(z=>z.date.slice(0,4)===date.slice(0,4)&&z.date<=date);
    return {label:r.productName,sector:r.sector,standardManMinutesPerUnit:r.standard,goal:r.goal,
      monthProduction:monthly.reduce((sum,z)=>sum+z.produced,0),yearProduction:annual.reduce((sum,z)=>sum+z.produced,0),
      productiveDaysYTD:annual.filter(z=>z.produced>0).length,presentEmployees:r.present,registeredEmployees:r.registered,
      shiftStart:'07:00',shiftMinutes:r.shiftMinutes,availableDaysOverride:null,producedUnits:r.produced,measuredEfficiency:r.measured,importDate:r.date};
  }
  function factoryEntries(){const seen=new Map();for(const r of rows)if(!seen.has(r.factoryKey))seen.set(r.factoryKey,{label:r.factoryName});return [...seen];}
  function productsForDate(factory,date=dateKey()){
    const chosen=rows.filter(r=>r.factoryKey===factory&&r.date===date),month=date.slice(0,7);
    return chosen.map(r=>[r.productKey,productOf(r,month,date)]);
  }
  function latestRecord(factory,product){return [...rows].reverse().find(r=>r.date<=today()&&r.factoryKey===factory&&r.productKey===product)||[...rows].reverse().find(r=>r.factoryKey===factory&&r.productKey===product)||null;}
  function hasProductionToday(factory,product){return rows.some(r=>r.date===today()&&r.factoryKey===factory&&r.productKey===product);}
  function productionToday(factory,product){
    const row=rows.find(r=>r.date===today()&&r.factoryKey===factory&&r.productKey===product);
    return row ? row.produced : 0;
  }
  function setProductionToday(factory,product,value){
    if(!active())throw Error('A base de importação não está ativa.');
    const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw Error('Produção manual inválida.');
    let row=rows.find(r=>r.date===today()&&r.factoryKey===factory&&r.productKey===product);
    let created=false;
    if(!row){
      const last=latestRecord(factory,product);
      if(!last)throw Error('Produto não existe na base importada.');
      row={...last,date:today(),produced:0,measured:null,source:'MANUAL'};
      rows.push(row);created=true;
      rows.sort((a,b)=>a.date.localeCompare(b.date)||a.factoryKey.localeCompare(b.factoryKey)||a.productKey.localeCompare(b.productKey));
    }
    const previous=row.produced,prevMeasured=row.measured,prevSource=row.source;
    row.produced=n;row.measured=null;row.source='MANUAL';
    try{save();hydrate();}catch(error){
      if(created)rows=rows.filter(r=>r!==row);
      else{row.produced=previous;row.measured=prevMeasured;row.source=prevSource;}
      throw Error('Falha ao persistir produção importada.');
    }
  }
  function monthDetails(factory,month){
    const selected=rows.filter(r=>r.factoryKey===factory&&r.date.slice(0,7)===month);
    const days=new Map(),products=new Map();let planned=0,produced=0;
    for(const r of selected){
      if(!days.has(r.date))days.set(r.date,{date:r.date,planned:0,produced:0,items:[]});
      const day=days.get(r.date);day.planned+=r.goal;day.produced+=r.produced;day.items.push({name:r.productName,code:r.productKey,planned:r.goal,produced:r.produced});
      if(!products.has(r.productKey))products.set(r.productKey,{name:r.productName,code:r.productKey,planned:0,produced:0});
      const p=products.get(r.productKey);p.planned+=r.goal;p.produced+=r.produced;
      planned+=r.goal;produced+=r.produced;
    }
    return {days:[...days.values()],products:[...products.values()],planned,produced};
  }
  function efficiencySeries(factory,month){
    const key=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,'0')}`;
    const daily=new Map();
    for(const row of rows){
      if(row.factoryKey!==factory||row.date.slice(0,7)!==key||row.measured===null)continue;
      if(!daily.has(row.date))daily.set(row.date,[]);daily.get(row.date).push(row.measured);
    }
    return [...daily].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date:new Date(`${date}T12:00:00`),value:values.reduce((a,b)=>a+b,0)/values.length}));
  }
  function hydrate(){
    if(!active())return;
    for(const key of Object.keys(MOCK_DATA))delete MOCK_DATA[key];
    for(const [key,factory] of factoryEntries())MOCK_DATA[key]={label:factory.label,products:{}};
    const latest=new Map();for(const row of rows){const k=JSON.stringify([row.factoryKey,row.productKey]);if(!latest.has(k)||row.date<=today())latest.set(k,row);}for(const row of latest.values()){const p=MOCK_DATA[row.factoryKey].products;p[row.productKey]=productOf(row,row.date.slice(0,7),row.date);}window.FacchiniProcessMaster?.applyCatalog?.();
    const first=rows[0];
    if(!MOCK_DATA[state.managementFactoryKey])state.managementFactoryKey=first.factoryKey;
    if(!MOCK_DATA[state.operationalFactoryKey])state.operationalFactoryKey=first.factoryKey;
    const prods=Object.keys(MOCK_DATA[state.operationalFactoryKey].products);
    if(!prods.includes(state.operationalProductKey))state.operationalProductKey=prods[0];
  }
  function restore(){
    state.managementDateKey=today();
    try{
      const saved=JSON.parse(localStorage.getItem(KEY)||'null');
      const restored=window.FacchiniRuntime.unpackRows(saved?.rows);
      const restoreLimit=window.FacchiniRuntime.simulated?Math.max(MAX_ROWS,60000):MAX_ROWS;
      if(restored.length&&restored.length<=restoreLimit){rows=restored;hydrate();state.managementDateKey=rows.some(r=>r.date===today())?today():rows.filter(r=>r.date<=today()).at(-1)?.date||rows[0].date;state.forecastMonthKey=state.managementDateKey.slice(0,7);}
    }catch(e){console.warn('Não foi possível recuperar a última importação.',e);}
  }
  function save(){localStorage.setItem(KEY,JSON.stringify({version:1,rows:window.FacchiniRuntime.packRows(rows),updatedAt:new Date().toISOString()}));}
  function updateCurrentProduct(factory,product,field,value){
    const r=rows.find(r=>r.date===dateKey()&&r.factoryKey===factory&&r.productKey===product);if(!r)return;
    const mapping={goal:'goal',presentEmployees:'present',registeredEmployees:'registered'};
    if(mapping[field])r[mapping[field]]=value;
    else return;
    save();hydrate();
    window.FacchiniShared?.publishCatalog?.();
  }
  function latestForOperational(factory,product){const r=latestRecord(factory,product);return r?productOf(r,r.date.slice(0,7),r.date):null;}
  function updateForecastMonths(){
    if(!active())return;
    const select=$('forecastMonthSelect');const months=[...new Set(rows.map(r=>r.date.slice(0,7)))].sort().reverse();
    const previous=state.forecastMonthKey||months[0];select.replaceChildren();
    for(const key of months){const opt=document.createElement('option');opt.value=key;opt.textContent=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(new Date(`${key}-01T12:00:00`));select.appendChild(opt);}
    state.forecastMonthKey=months.includes(previous)?previous:months[0];select.value=state.forecastMonthKey;
  }
  function refreshDays(month,selectedDay){
    const daySelect=$('managementDaySelect');if(!daySelect)return;
    const [year,m]=month.split('-').map(Number),total=new Date(year,m,0).getDate();
    daySelect.replaceChildren();
    for(let d=1;d<=total;d++){const op=document.createElement('option');op.value=String(d).padStart(2,'0');op.textContent=String(d).padStart(2,'0');daySelect.appendChild(op);}
    daySelect.value=selectedDay&&Number(selectedDay)<=total?selectedDay:String(total).padStart(2,'0');
    state.managementDateKey=`${month}-${daySelect.value}`;
  }
  function refreshView(){
    populateManagementFactorySelect();renderOperationalSelectors(true);
    const d=state.managementDateKey||today();$('managementMonthInput').value=d.slice(0,7);refreshDays(d.slice(0,7),d.slice(8));
    window.FacchiniE011Month?.refresh?.();updateForecastMonths();renderManagementDashboard();renderOperationalDashboard();
  }
  function setMessage(message,tone='neutral'){const node=$('e010ImportMessages');node.textContent=message;node.dataset.tone=tone;node.hidden=!message;}
  function resetPreview(){stage=null;$('e010ImportConfirm').disabled=true;$('e010ImportCount').textContent='Aguardando arquivo';$('e010ImportPreview').replaceChildren();$('e010ImportPreview').hidden=true;}
  function resetImportSelection(){loadRevision++;resetPreview();$('e010ImportFile').value='';$('e010ImportFilename').textContent='Nenhum arquivo selecionado';setMessage('');}
  function preview(data){
    const seen=new Set(data.rows.map(r=>r.factoryKey));const months=new Set(data.rows.map(r=>r.date.slice(0,7)));
    $('e010ImportCount').textContent=`${data.rows.length} linhas · ${seen.size} fábricas · ${months.size} meses`;
    const shell=$('e010ImportPreview');shell.hidden=false;shell.replaceChildren();
    const table=document.createElement('table'),thead=document.createElement('thead'),tbody=document.createElement('tbody');
    const tr=document.createElement('tr');for(const h of ['Data','Fábrica','Produto','Meta','Produzido','Presentes','Registrados']){const th=document.createElement('th');th.textContent=h;tr.appendChild(th);}thead.appendChild(tr);
    for(const r of data.rows.slice(0,8)){const line=document.createElement('tr');for(const v of [r.date,r.factoryName,r.productName,r.goal,r.produced,r.present,r.registered]){const td=document.createElement('td');td.textContent=String(v);line.appendChild(td);}tbody.appendChild(line);}
    table.append(thead,tbody);shell.append(table);
    if(data.rows.length>8){const p=document.createElement('p');p.textContent=`Exibindo oito das ${data.rows.length} linhas.`;shell.appendChild(p);}
  }
  let loadRevision=0;
  async function loadFile(file){
    const revision=++loadRevision;resetPreview();if(!file)return;
    $('e010ImportFilename').textContent=file.name;
    if(file.size>12*1024*1024){setMessage('Arquivo acima de 12 MB. Reduza o arquivo antes de importar.','error');return;}
    setMessage('Lendo e validando o arquivo...');
    try{
      if(!/\.(csv|xlsx)$/i.test(file.name))throw Error('Selecione um arquivo CSV (UTF-8) ou Excel (.xlsx).');
      const values=/\.csv$/i.test(file.name)
        ?window.FacchiniCentralImport.parseCsv(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
        :await xlsxParse(file);
      if(values.length>1){const width=values[0].length;for(let i=1;i<values.length;i++)if(values[i].length!==width)throw Error(`Linha ${i+1}: quantidade de colunas diferente do cabeçalho. Confira o separador e campos entre aspas.`);}
      if(revision!==loadRevision)return;
      stage=normalize(values);preview(stage);
      const diff=importDiff(stage.rows);
      $('e010ImportCount').textContent=`${diff.added} novos · ${diff.updated} atualizados · ${diff.identical} mantidos · ${diff.removed} excluídos`;
      setMessage(`Sincronização da base completa: ${diff.added} inclusões, ${diff.updated} alterações e ${diff.removed} exclusões. ${stage.warnings.slice(0,2).join(' ')}`.trim(),diff.removed||stage.warnings.length?'warning':'success');
      $('e010ImportConfirm').disabled=!diff.added&&!diff.updated&&!diff.removed;
    }catch(error){if(revision===loadRevision){const details=error?.name==='TypeError'&&/encoded|decode/i.test(String(error.message))?'CSV inválido: salve em UTF-8.':error.message;setMessage(details||'Não foi possível processar o arquivo.','error');}}
  }
  function syncManualHistory(){
    const historyKey=window.FacchiniRuntime.storageKey('facchini.eficiencia.historico-setorial.v1');let history=[];
    // A planilha confirmada e a única origem: o histórico excluído dela não deve permanecer.
    for(const r of rows){if(r.measured!==null && r.date<today()){history.push({factoryKey:r.factoryKey,productKey:r.productKey,date:r.date,efficiency:r.measured,source:'importacao',updatedAt:new Date().toISOString()});}}
    try{localStorage.setItem(historyKey,JSON.stringify(window.FacchiniRuntime.packRows(history)));}catch(e){console.warn('Histórico setorial excede espaço local.',e);}
  }
  function rowKey(r){return [r.date,r.factoryKey,r.productKey].join('\u0001');}
  function importDiff(incoming){
    const previous=new Map(rows.map(r=>[rowKey(r),r]));
    const next=new Map(incoming.map(r=>[rowKey(r),r]));
    let added=0,updated=0,identical=0,removed=0;
    for(const [key,row] of next){const old=previous.get(key);if(!old)added++;else if(JSON.stringify(old)===JSON.stringify(row))identical++;else updated++;}
    for(const key of previous.keys())if(!next.has(key))removed++;
    return {added,updated,identical,removed};
  }
  function confirm(){
    if(!stage?.rows.length)return;
    const diff=importDiff(stage.rows);
    if(!diff.added&&!diff.updated&&!diff.removed){setMessage('Os dados já correspondem integralmente à planilha selecionada.','success');return;}
    if(diff.removed&&!window.confirm(`A sincronização excluirá ${diff.removed} registro(s) ausente(s) do arquivo. Confirmar substituição pela base completa?`))return;
    const old=rows,previousFactory=state.managementFactoryKey;
    const next=stage.rows.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.factoryKey.localeCompare(b.factoryKey)||a.productKey.localeCompare(b.productKey));
    try{rows=next;save();}
    catch(error){rows=old;setMessage('Não foi possível salvar a planilha. Nenhum registro foi modificado.','error');return;}
    try{window.FacchiniManualProduction?.resetImportedShiftSplit?.();}catch(e){console.warn("Não foi possível atualizar a divisão local dos turnos.",e);}
    syncManualHistory();hydrate();
    const last=next[next.length-1];state.managementDateKey=last.date;state.forecastMonthKey=last.date.slice(0,7);
    refreshView();$('e010ImportDialog').close();resetPreview();
    window.FacchiniE013Auth?.refreshFactoryAccess?.();
    window.FacchiniShared?.publishCatalog?.();
    showToast(`Planilha sincronizada: ${diff.added} novos, ${diff.updated} atualizados, ${diff.removed} excluídos.`);
  }
  function restoreBase(){
    if(!confirmWindow('Deseja voltar aos parâmetros anteriores à importação? O histórico importado será desativado.'))return;
    localStorage.removeItem(KEY);rows=[];
    const historyKey=window.FacchiniRuntime.storageKey('facchini.eficiencia.historico-setorial.v1');
    try{const saved=window.FacchiniRuntime.unpackRows(JSON.parse(localStorage.getItem(historyKey)||'[]'));localStorage.setItem(historyKey,JSON.stringify(window.FacchiniRuntime.packRows(saved.filter(record=>record.source!=='importacao'))));}catch(_error){}
    for(const k of Object.keys(MOCK_DATA))delete MOCK_DATA[k];Object.assign(MOCK_DATA,JSON.parse(JSON.stringify(baseFactories)));
    applyStoredOverrides();state.managementFactoryKey=Object.keys(MOCK_DATA)[0];state.operationalFactoryKey=state.managementFactoryKey;state.operationalProductKey=Object.keys(MOCK_DATA[state.operationalFactoryKey].products)[0];state.managementDateKey=today();state.forecastMonthKey=getMonthKey();populateForecastMonthSelect();
    refreshView();$('e010ImportDialog').close();showToast('Parâmetros anteriores à importação restaurados.');
  }
  const confirmWindow=(message)=>window.confirm(message);
  function initControls(){
    if(initialized)return;initialized=true;
    const d=state.managementDateKey||today();$('managementMonthInput').value=d.slice(0,7);refreshDays(d.slice(0,7),d.slice(8));
    $('managementMonthInput').addEventListener('change',event=>{if(!/^\d{4}-\d{2}$/.test(event.target.value))return;refreshDays(event.target.value,'01');renderManagementDashboard();});
    $('managementDaySelect').addEventListener('change',event=>{state.managementDateKey=`${$('managementMonthInput').value}-${event.target.value}`;renderManagementDashboard();});
    $('e010OpenImport').addEventListener('click',()=>{window.FacchiniCentralImport?.showHome();const dialog=$('e010ImportDialog');dialog.showModal();dialog.focus({preventScroll:true});});
    const close=()=>$('e010ImportDialog').close();
    $('e010ImportClose').addEventListener('click',close);$('e010ImportCancel').addEventListener('click',()=>window.FacchiniCentralImport?.showHome(true));
    $('e010ImportDialog').addEventListener('click',e=>{if(e.target===$('e010ImportDialog'))close();});
    $('e010ImportFile').addEventListener('change',event=>loadFile(event.target.files[0]));
    $('e010ImportConfirm').addEventListener('click',confirm);
    $('e010ImportRestore')?.addEventListener('click',restoreBase);
    if(active()){updateForecastMonths();syncManualHistory();}
    let lastDay=today();
    window.setInterval(()=>{const now=today();if(now!==lastDay){lastDay=now;if(active()){syncManualHistory();window.FacchiniE009History?.read?.();window.refreshSectorHistoryIfOpen?.();}}},60000);
  }
  return {acceptSharedRows:(incoming)=>{rows=structuredClone(incoming||[]);},exportRows:()=>structuredClone(rows),parseXlsx:xlsxParse,KEY,HEADERS,restore,active,today,dateKey,factoryEntries,productsForDate,monthDetails,efficiencySeries,latestForOperational,hasProductionToday,productionToday,setProductionToday,updateCurrentProduct,initControls,refreshView,loadFile,normalize,resetImportSelection};
})();
/* E010 | Cena fabril em pixel art: desenho procedural e quantitativos reais calculados. */
window.FacchiniE010Pixel = (()=>{
  'use strict';
  const canvas=document.getElementById('pixelFactoryCanvas'); // Pode ser null até DOMContentLoaded.
  let metrics={requiredEmployees:0,present:0,registered:0},lastKey='',lastFrame=0,frameId=0,clock=0,prepared=false;
  const prefersReduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
  function rect(ctx,x,y,w,h,color){ctx.fillStyle=c(color);ctx.fillRect(Math.floor(x),Math.floor(y),Math.max(0,Math.ceil(w)),Math.max(0,Math.ceil(h)));}
  function text(ctx,string,x,y,color='#e1f0fa',size=9){ctx.fillStyle=c(color);ctx.font=`bold ${size}px monospace`;ctx.fillText(String(string),Math.floor(x),Math.floor(y));}
  const darkPalette={wall:'#1c3548',wallLight:'#24465a',beam:'#47677c',edge:'#7898a3',window:'#3f92aa',window2:'#64c9d5',floor:'#152331',floor2:'#334858',metal:'#647e8b',steel:'#aec4cb',dark:'#102531',helmet:'#ffd66f',shirt:'#20d2a4',red:'#ff5564',blue:'#55afff',spark:'#fff4c6',orange:'#ffb759'};
  const lightPalette={...darkPalette,wall:'#e6eaf0',wallLight:'#d4dce6',beam:'#8194a7',edge:'#677c91',window:'#9bbdd0',window2:'#d5e5ef',floor:'#b1bdca',floor2:'#859bb0',metal:'#677f92',steel:'#a5b9c7',dark:'#c2ceda',helmet:'#e6a64e',shirt:'#17856a',red:'#e3000f',blue:'#3878c6',spark:'#ffffff',orange:'#ffae39'};
  const palette={...darkPalette};
  let dark=true;
  const lightTones={
    '#112b38':'#98aabb','#8b3949':'#f1b5b7','#c9a28a':'#d6a587','#13283c':'#253649','#8deaff':'#a7e9f7','#476472':'#647b92','#b4c6cb':'#a9bbc7','#d7dde3':'#e8eaf0',
    '#253d4c':'#d3dce7','#246a86':'#91b5cb','#3289a1':'#b9d9e7','#205d78':'#8eb7d0','#143547':'#7b99b1','#6ccad7':'#d8edf2','#60b2c4':'#a1cad8',
    '#0d2331':'#99aabd','#668596':'#8f9eae','#345367':'#9caebe','#8da5ac':'#ced6dd','#627d8d':'#b0bfcc','#899ba9':'#a4b1bd','#bac5ca':'#d3dde4','#6d7e89':'#9aabba',
    '#edc45f':'#ebb65c','#e8ac4a':'#dea047','#bdc3c7':'#b0bec8','#233e50':'#b8c7d3','#527381':'#8faabc','#7ad0e1':'#e0f1f5','#ffbf62':'#ffd07f','#93e1bd':'#99dcb8','#304f60':'#8098aa',
    '#162b3a':'#c2cbd6','#183746':'#acb9c7','#9eb8be':'#eef2f5','#557482':'#8ca3b4','#7798a5':'#9babbc','#304c5d':'#90a5b9','#c0914e':'#c69557','#233c4c':'#b4c3d0','#476a7a':'#6e8498','#b4cbd0':'#cddbe5','#789ba8':'#b6c3cc',
    '#728e9b':'#9aaaba','#a52b40':'#d94c5a','#1c699b':'#5a8dd3','#12745e':'#198560','#112d3e':'#dae4ec','#552b3e':'#f0d6d9','#1e4764':'#cdddeb','#235543':'#c8e7d7','#152e40':'#d9e4ec','#6fc9e2':'#58a7cb','#e5f4fb':'#294458','#ff9d75':'#fd8e76','#ff5b68':'#e3000f','#78cfb4':'#1b9870','#758c95':'#8fa4b3',
    '#fff4ee':'#24394e','#e1f0fa':'#33485c','#b5f9ff':'#c7f5fd'
  };
  function c(value){return dark?value:(lightTones[value]||value);}

  function worker(ctx,x,y,type,phase,animate){
    const working=type!=='missing',color=type==='extra'?palette.blue:type==='missing'?palette.red:palette.shirt;
    rect(ctx,x-1,y+33,23,2,'#112b38');
    if(type==='missing'){
      // Área do posto com borda tracejada e marca de ausência.
      for(let i=0;i<5;i++){rect(ctx,x+i*5,y-3,3,2,color);rect(ctx,x+i*5,y+34,3,2,color);}
      for(let i=0;i<7;i++){rect(ctx,x,y+i*5,2,3,color);rect(ctx,x+24,y+i*5,2,3,color);}
      rect(ctx,x+10,y+9,5,12,'#8b3949');rect(ctx,x+7,y+23,12,3,'#8b3949');
      text(ctx,'!',x+10,y+20,palette.spark,11);return;
    }
    // Perfil pixelado do soldador, com viseira, avental e braço com maçarico.
    rect(ctx,x+8,y+2,11,6,palette.helmet);rect(ctx,x+6,y+7,15,3,palette.helmet);
    rect(ctx,x+10,y+10,8,8,'#c9a28a');rect(ctx,x+9,y+11,11,5,'#13283c');
    rect(ctx,x+13,y+12,5,2,'#8deaff');rect(ctx,x+7,y+19,15,11,color);
    rect(ctx,x+9,y+30,5,6,'#476472');rect(ctx,x+17,y+30,4,6,'#476472');
    rect(ctx,x+7,y+22,4,8,color);
    const armOffset=animate?(Math.sin(phase)*2|0):0;
    rect(ctx,x+20,y+21+armOffset,6,4,color);
    rect(ctx,x+23,y+23+armOffset,8,3,'#b4c6cb');
    rect(ctx,x+29,y+22+armOffset,3,7,'#d7dde3');
    if(animate&&(Math.floor(phase*5)%6)!==0){
      const sx=x+30,sy=y+29+armOffset;
      rect(ctx,sx-1,sy,3,3,palette.spark);
      rect(ctx,sx+4,sy-2,3,2,palette.orange);
      if(Math.sin(phase*2)>0){rect(ctx,sx+7,sy+3,2,2,'#b5f9ff');rect(ctx,sx-4,sy+5,2,2,palette.orange);}
    }
  }
  function draw(t,prepare=false){
    if(!prepare&&(document.hidden||document.body.classList.contains('chatbot-open')||state.activeView!=='operational'))return;
    const cvs=document.getElementById('pixelFactoryCanvas');if(!cvs)return;
    // A largura logica acompanha a largura real do canvas: sem compressao de 520px em mobile.
    const cssWidth=Math.max(180,Math.round(cvs.clientWidth||cvs.parentElement?.clientWidth||840));
    const cssHeight=Math.max(88,Math.round(cvs.clientHeight||cvs.parentElement?.clientHeight||116));
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const pixelWidth=Math.round(cssWidth*dpr),pixelHeight=Math.round(cssHeight*dpr);
    if(cvs.width!==pixelWidth)cvs.width=pixelWidth;
    if(cvs.height!==pixelHeight)cvs.height=pixelHeight;
    const W=cssWidth,H=cssHeight;
    const ctx=cvs.getContext('2d',{alpha:false});if(!ctx)return;
    prepared=true;
    ctx.imageSmoothingEnabled=false;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    dark=document.documentElement.getAttribute('data-theme')==='dark';Object.assign(palette,dark?darkPalette:lightPalette);
    // t e um timestamp em ms; clock NUNCA pode receber a fase em segundos.
    // A conversao anterior destruiu a evolucao temporal da solda e das faíscas.
    const animated=!prefersReduced(),phase=animated?t*.001:0;
    // Fundo industrial sem fotografias externas: tijolo, janelas, iluminação e passarelas.
    rect(ctx,0,0,W,H,palette.wall);
    for(let x=14;x<W-15;x+=98){
      rect(ctx,x,11,76,32,'#253d4c');rect(ctx,x+3,14,70,25,'#246a86');
      rect(ctx,x+4,15,68,11,'#3289a1');rect(ctx,x+4,27,68,10,'#205d78');
      rect(ctx,x+34,14,3,25,'#143547');rect(ctx,x+4,25,68,2,'#143547');
      rect(ctx,x+10,17,21,2,'#6ccad7');rect(ctx,x+41,29,14,2,'#60b2c4');
    }
    rect(ctx,0,0,W,6,'#0d2331');rect(ctx,0,45,W,4,'#668596');
    for(let x=7;x<W;x+=142){
      rect(ctx,x,6,6,88,'#345367');rect(ctx,x+4,8,2,84,'#8da5ac');
      rect(ctx,x+6,45,45,2,'#627d8d');
    }
    // Estrutura da ponte rolante e talha central.
    const crane=Math.floor(W*.52);
    rect(ctx,Math.max(0,crane-125),49,250,5,'#899ba9');
    rect(ctx,crane-38,51,78,5,'#bac5ca');
    rect(ctx,crane-4,54,5,15,'#6d7e89');
    rect(ctx,crane-13,68,24,8,'#edc45f');rect(ctx,crane-3,76,4,7,'#e8ac4a');
    rect(ctx,crane-6,82,10,3,'#bdc3c7');
    // Máquinas de solda, dutos e consoles técnicos no fundo.
    for(let x=76;x<W-55;x+=165){
      rect(ctx,x,58,33,23,'#233e50');rect(ctx,x+3,61,27,17,'#527381');
      rect(ctx,x+7,63,12,5,'#7ad0e1');rect(ctx,x+7,72,5,3,'#ffbf62');
      rect(ctx,x+21,72,4,3,'#93e1bd');rect(ctx,x+15,80,3,10,'#304f60');
    }
    // Faixa de segurança, piso técnico e transportador do chassi.
    rect(ctx,0,94,W,22,'#162b3a');
    rect(ctx,15,88,W-30,6,'#183746');rect(ctx,24,90,W-48,4,'#9eb8be');
    rect(ctx,15,97,W-30,4,'#557482');
    for(let x=24;x<W-30;x+=14){rect(ctx,x,102,8,3,'#7798a5');rect(ctx,x+4,105,3,3,'#304c5d');}
    for(let x=18;x<W-16;x+=52){
      const drift=animated?Math.floor(t/170)%17:0;
      rect(ctx,x+drift,109,26,3,'#c0914e');rect(ctx,x+31,109,12,3,'#233c4c');
    }
    // Material soldado: longarina cinza de aço e juntas marcadas.
    rect(ctx,30,84,W-60,6,'#476a7a');rect(ctx,41,85,W-82,3,'#b4cbd0');
    for(let x=60;x<W-40;x+=48){rect(ctx,x,82,4,8,'#789ba8');}
    const required=Math.max(0,Math.floor(Number(metrics.requiredEmployees)||0));
    const present=Math.max(0,Math.floor(Number(metrics.present)||0));
    const occupied=Math.min(required,present),missing=Math.max(0,required-present),extra=Math.max(0,present-required);
    const total=occupied+missing+extra,maxDraw=Math.min(13,Math.max(1,Math.floor((W-42)/50)));
    const count=Math.min(maxDraw,total),missingVisible=missing?Math.min(count,Math.max(1,Math.round(count*missing/Math.max(1,total)))):0;
    const extraVisible=extra?Math.min(count-missingVisible,Math.max(1,Math.round(count*extra/Math.max(1,total)))):0;
    const activeVisible=Math.max(0,count-missingVisible-extraVisible);
    const figures=[...Array(activeVisible).fill('active'),...Array(missingVisible).fill('missing'),...Array(extraVisible).fill('extra')];
    const span=count?Math.min(94,(W-48)/count):56;
    const start=Math.max(13,Math.floor((W-(count-1)*span-34)/2));
    figures.forEach((kind,i)=>{
      const x=start+i*span,y=54;
      rect(ctx,x-3,54,37,2,kind==='missing'?palette.red:kind==='extra'?palette.blue:'#728e9b');
      ctx.save();ctx.translate(x,y);const workerScale=Math.min(1.3,Math.max(1.06,(span-4)/34));ctx.scale(workerScale,workerScale);worker(ctx,0,-4,kind,phase*2+i*.7,animated);ctx.restore();
    });
    // E023: Removidos os banners pixelados redundantes. A legenda HTML
    // e017PixelVacancies segue exibindo a capacidade real com texto nitido.
    // Sinalizador de atenção: ritmo tranquilo, sem estroboscopia.
    const lamp=missing&&animated&&Math.sin(phase*2)>0?'#ff9d75':missing?'#ff5b68':'#78cfb4';
    rect(ctx,W-20,38,7,7,lamp);rect(ctx,W-22,45,11,2,'#758c95');
    const summary=document.getElementById('pixelFactorySummary');if(summary){
      const content=`${present} presentes para ${required} necessários`+(missing?` · déficit de ${missing}`:extra?` · excedente de ${extra}`:' · quadro equilibrado');
      if(summary.textContent!==content)summary.textContent=content;
      const surface=$('workforceVisual');if(surface&&surface.getAttribute('aria-label')!==summary.textContent)surface.setAttribute('aria-label',summary.textContent);
    }
  }
  const $=(id)=>document.getElementById(id);
  function tick(t){
    frameId=0;if(!canRender())return;
    if(!lastFrame)lastFrame=t;
    if(t-lastFrame>66){clock=t;draw(clock);lastFrame=t;}
    frameId=requestAnimationFrame(tick);
  }
  function canRender(){return !document.hidden&&!document.body.classList.contains('chatbot-open')&&!document.getElementById('e029TransferDialog')?.open&&state.activeView==='operational'&&window.FacchiniE013Auth?.role?.();}
  function ensureLoop(){if(!canRender()){cancelAnimationFrame(frameId);frameId=0;lastFrame=0;return;}if(prefersReduced()){if(!prepared)draw(0);}else if(!frameId)frameId=requestAnimationFrame(tick);}
  function update(next){
    const newKey=`${next.requiredEmployees}:${next.present}:${next.registered}`;
    if(newKey!==lastKey){lastKey=newKey;metrics={...next};draw(clock,true);}
    ensureLoop();
  }
  document.addEventListener('visibilitychange',ensureLoop);
  document.addEventListener('facchini:view-change',ensureLoop);
  // A animacao dos soldadores pausa enquanto o modal de emprestimos esta aberto.
  const transferDialog=document.getElementById('e029TransferDialog');
  if(transferDialog)new MutationObserver(ensureLoop).observe(transferDialog,{attributes:true,attributeFilter:['open']});
  document.addEventListener('facchini:assistant-visibility',event=>{if(event.detail.open){cancelAnimationFrame(frameId);frameId=0;lastFrame=0;}else if(event.detail.complete)ensureLoop();});
  new MutationObserver(()=>draw(clock,true)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  window.addEventListener('resize',()=>draw(clock,true));
  try{new ResizeObserver(()=>draw(clock,true)).observe(document.getElementById('workforceVisual')||document.body);}catch(_e){}
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{if(frameId){cancelAnimationFrame(frameId);frameId=0;}draw(0);ensureLoop();});
  return{update,draw};
})();

/* E011 | Month selection with accessible year navigation, no native off-screen popup. */
(()=>{
  const init=()=>{
    const source=document.getElementById('managementMonthInput');if(!source||source.dataset.e011Ready)return;
    source.dataset.e011Ready='true';
    const wrapper=document.createElement('div');wrapper.className='e011-month-picker';
    const trigger=document.createElement('button');trigger.type='button';trigger.className='factory-picker__trigger e011-month-trigger';
    trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','Escolher mês e ano da análise');
    const label=document.createElement('span'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.innerHTML='<rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 3v4M17 3v4M3 10h18" fill="none" stroke="currentColor" stroke-width="1.8"/>';
    trigger.append(label,svg);const menu=document.createElement('div');menu.className='e011-month-menu';menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Selecionar mês e ano');
    wrapper.append(trigger,menu);source.insertAdjacentElement('afterend',wrapper);
    source.classList.add('e011-month-source');source.tabIndex=-1;source.setAttribute('aria-hidden','true');
    let currentYear=Number((source.value||new Date().toISOString().slice(0,7)).slice(0,4));let timeout=0,open=false;
    const names=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    const display=()=>{if(/^\d{4}-\d{2}$/.test(source.value)){const [y,m]=source.value.split('-').map(Number);label.textContent=`${names[m-1]} de ${y}`;}else label.textContent='Selecionar mês';};
    const close=()=>{clearTimeout(timeout);if(!open)return;open=false;menu.hidden=true;wrapper.classList.remove('is-open');trigger.setAttribute('aria-expanded','false');};
    const menuRender=()=>{
      menu.replaceChildren();const heading=document.createElement('div');heading.className='e011-month-years';
      const previous=document.createElement('button');previous.type='button';previous.textContent='‹';previous.setAttribute('aria-label','Ano anterior');
      const next=document.createElement('button');next.type='button';next.textContent='›';next.setAttribute('aria-label','Próximo ano');
      const year=document.createElement('strong');year.textContent=String(currentYear);
      heading.append(previous,year,next);menu.appendChild(heading);
      previous.onclick=()=>{currentYear--;menuRender();};next.onclick=()=>{currentYear++;menuRender();};
      const options=document.createElement('div');options.className='e011-month-grid';
      names.forEach((name,index)=>{
        const button=document.createElement('button');button.type='button';button.textContent=name;
        const key=`${currentYear}-${String(index+1).padStart(2,'0')}`;button.setAttribute('aria-label',`${name} de ${currentYear}`);
        if(source.value===key){button.classList.add('is-selected');button.setAttribute('aria-current','date');}
        button.onclick=()=>{source.value=key;source.dispatchEvent(new Event('change',{bubbles:true}));display();close();trigger.focus({preventScroll:true});};
        options.appendChild(button);
      });menu.appendChild(options);
    };
    const expand=()=>{clearTimeout(timeout);if(!open){open=true;currentYear=Number((source.value||'2026').slice(0,4));menuRender();menu.hidden=false;wrapper.classList.add('is-open');trigger.setAttribute('aria-expanded','true');}};
    trigger.addEventListener('click',expand);trigger.addEventListener('dblclick',expand);
    wrapper.addEventListener('pointerenter',()=>clearTimeout(timeout));
    wrapper.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&open){timeout=window.setTimeout(()=>{if(!wrapper.matches(':hover'))close();},175);}});
    wrapper.addEventListener('focusout',e=>{if(!wrapper.contains(e.relatedTarget)&&!wrapper.matches(':hover'))close();});
    source.addEventListener('change',display);document.addEventListener('pointerdown',e=>{if(!wrapper.contains(e.target))close();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.stopPropagation();close();trigger.focus({preventScroll:true});}});
    display();window.FacchiniE011Month={refresh:display,close};
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
