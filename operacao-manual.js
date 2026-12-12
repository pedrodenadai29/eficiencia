"use strict";
/** E026: apontamentos manuais locais, isolados de cenários hipotéticos e integrações futuras.
 * Identidade do registro: dia local + fábrica + produto + turno. O histórico é local
 * por navegador; não substitui apontamento corporativo com autenticação/auditoria. */
window.FacchiniManualProduction = (() => {
  const KEY = window.FacchiniRuntime.storageKey('facchini.eficiencia.producao-manual.v1');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const $ = id => document.getElementById(id);
  function restore() {
    try { const x=JSON.parse(localStorage.getItem(KEY)||'null'); return x && x.version===1 && x.entries && typeof x.entries==='object' && Array.isArray(x.history) ? x : {version:1,entries:{},history:[]}; }
    catch { return {version:1,entries:{},history:[]}; }
  }
  let store=restore(),ready=false;
  // E079: remove somente apontamentos locais legados sem cadastro operacional.
  // Nao altera historicos compartilhados/SQLite e preserva backup para recuperacao.
  const CLEAN_KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.historico-local-e079-reconciliado.v1');
  const BACKUP_KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.historico-local-anterior-e079.v1');
  function reconcileEmptyLocalHistory(){
    try {
      if(localStorage.getItem(CLEAN_KEY))return false;
      if(!window.FacchiniRuntime.simulated)return false;
      if(Object.values(MOCK_DATA||{}).some(factory=>Object.keys(factory?.products||{}).length>0))return false;
      if(Object.keys(store.entries).length || store.history.length){
        localStorage.setItem(BACKUP_KEY,JSON.stringify(store));
        const clean={version:1,entries:{},history:[]};
        localStorage.setItem(KEY,JSON.stringify(clean));
        store=clean;
      }
      localStorage.setItem(CLEAN_KEY,new Date().toISOString());
      return true;
    }catch(error){console.warn('Nao foi possivel reconciliar o historico local; os dados existentes foram preservados.',error);return false;}
  }
  document.addEventListener('facchini:view-change',reconcileEmptyLocalHistory);
  const shiftKey=mode=>mode==='custom'||mode==='night'?'night':'day';
  const id = (factory,product,date=today(),shift=state.operationalShiftMode) => JSON.stringify([date,String(factory),String(product),shiftKey(shift)]);
  const nightCount=(factory,product)=>Math.max(0,Number(store.entries[id(factory,product,today(),'night')]?.quantity)||0);
  function readImported(factory,product) {return window.FacchiniE010?.productionToday?.(factory,product);}
  function hasValidProductionContext(factory,product) {
    // A valid selector must point to a currently registered product of a registered factory.
    // Do not derive a usable key from empty selection or persisted orphaned production entries.
    return Boolean(factory && product &&
      Object.prototype.hasOwnProperty.call(MOCK_DATA, factory) &&
      Object.prototype.hasOwnProperty.call(MOCK_DATA[factory]?.products || {}, product));
  }
  function syncProductionControls() {
    const auth=window.FacchiniE013Auth;const allowed=hasValidProductionContext(state.operationalFactoryKey,state.operationalProductKey)&&!!auth?.role?.()&&(auth.role()!=='factory'||auth.factoryKey()===state.operationalFactoryKey&&auth.sectorKey()===state.operationalProductKey);
    for(const key of ['e027AddProduction','e027RemoveProduction']) {
      const button=$(key); if(!button)continue;
      button.disabled=!allowed;
      button.setAttribute('aria-disabled',String(!allowed));
      button.title=allowed?(key==='e027AddProduction'?'Adicionar unidades ao apontamento':'Retirar unidades do apontamento'):
        'Aponte produção somente no setor vinculado ao seu acesso, com roteiro cadastrado.';
    }
    return allowed;
  }
  function get(factory,product) {
    if(window.FacchiniShared?.authenticated())return window.FacchiniShared.production(factory,product,today(),state.operationalShiftMode)?.quantity||0;
    if(window.FacchiniE010?.active()) {const total=Math.max(0,Number(readImported(factory,product))||0);const night=Math.min(total,nightCount(factory,product));return shiftKey(state.operationalShiftMode)==='night'?night:total-night;}
    return Math.max(0,Math.trunc(Number(store.entries[id(factory,product)]?.quantity)||0));
  }
  function getForDate(factory,product,date) {
    if(window.FacchiniShared?.authenticated()){const all=window.FacchiniShared.state().production||{};let any=false,total=0;for(const [key,value] of Object.entries(all)){const [d,f,p]=JSON.parse(key);if(d===date&&f===factory&&p===product){any=true;total+=value.quantity;}}return any?total:null;}
    if(window.FacchiniE010?.active())return null;
    let any=false,total=0;
    for(const [key,value] of Object.entries(store.entries)){
      try{const [d,f,pk]=JSON.parse(key);if(d===date&&f===String(factory)&&pk===String(product)){
        any=true;total+=Math.max(0,Number(value.quantity)||0);
      }}catch(_e){}
    }
    return any?total:null;
  }
  function hasRecord(factory,product) {
    if(window.FacchiniShared?.authenticated())return !!window.FacchiniShared.production(factory,product,today(),state.operationalShiftMode);
    if(window.FacchiniE010?.active())return shiftKey(state.operationalShiftMode)==='night'?Object.hasOwn(store.entries,id(factory,product)):!!window.FacchiniE010.hasProductionToday?.(factory,product);
    return Object.hasOwn(store.entries,id(factory,product));
  }
  function monthTotal(factory,product,month) {
    if(window.FacchiniShared?.authenticated()){if(window.FacchiniE010?.active())return null;const rows=Object.entries(window.FacchiniShared.state().production||{}).filter(([key])=>{const [d,f,p]=JSON.parse(key);return d.startsWith(month)&&f===factory&&p===product;});return rows.length?rows.reduce((n,[,v])=>n+v.quantity,0):null;}
    if(window.FacchiniE010?.active())return null;
    const matched=Object.entries(store.entries).filter(([key,value])=>{
      try{const [date,f,p]=JSON.parse(key);return date.startsWith(month)&&f===String(factory)&&p===String(product) && value && Number.isFinite(value.quantity);}catch{return false;}
    });
    return matched.length ? matched.reduce((sum,[,value])=>sum+Number(value.quantity),0) : null;
  }
  function history(factory,product) {return store.history.filter(row=>row.factory===factory&&row.product===product).slice(0,7);}
  async function commit(factory,product,mode,quantity) {
    if(!hasValidProductionContext(factory,product))throw Error('Não há fábrica e produto cadastrados para apontar produção.');
    const auth=window.FacchiniE013Auth;
    if(!auth?.role?.())throw Error('Entre no sistema para apontar produção.');
    if(auth.role()==='factory'&&(auth.factoryKey()!==factory||auth.sectorKey()!==product))throw Error('Seu acesso está restrito à fábrica e ao setor vinculados.');
    if(window.FacchiniShared?.available()){if(!window.FacchiniShared.authenticated())throw Error('Entre no servidor para apontar produção.');return window.FacchiniShared.postProduction({factory,product,mode,quantity,shift:state.operationalShiftMode});}
    if(!['add','remove'].includes(mode) || !Number.isSafeInteger(quantity) || quantity<1 || quantity>1e6)throw Error('Informe uma quantidade inteira positiva de até 1.000.000.');
    const old=get(factory,product),next=old+(mode==='add'?quantity:-quantity);
    if(next<0)throw Error(`Não é possível retirar ${quantity} unidade(s). Total registrado: ${old}.`);
    const key=id(factory,product),date=today();
    const updated=JSON.parse(JSON.stringify(store));
    updated.entries[key]={quantity:next,changedAt:new Date().toISOString()};
    updated.history.unshift({date,factory,product,shift:state.operationalShiftMode,mode,quantity,total:next,at:new Date().toISOString(),source:window.FacchiniE010?.active()?'excel+manual':'manual'});
    updated.history=updated.history.slice(0,350);
    // Primeiro persistimos o registro de alteração; só depois atualizamos a base Excel.
    try{localStorage.setItem(KEY,JSON.stringify(updated));}catch{throw Error('Sem espaço para salvar o apontamento neste navegador. Nenhum dado foi alterado.');}
    if(window.FacchiniE010?.active()) {
      try{window.FacchiniE010.setProductionToday(factory,product,Math.max(0,Number(readImported(factory,product))||0)+(next-old));}catch(error){
        try{localStorage.setItem(KEY,JSON.stringify(store));}catch(_){}
        throw error;
      }
    }
    store=updated;
    return next;
  }
  function resetImportedShiftSplit(){const next=structuredClone(store);for(const k of Object.keys(next.entries)){try{const [d,,,shift]=JSON.parse(k);if(d===today()&&shift==='night')delete next.entries[k];}catch{}}localStorage.setItem(KEY,JSON.stringify(next));store=next;}
  function shiftLabel(mode) {
    if(mode==='day')return 'Turno diurno';
    if(mode==='day_custom')return 'Turno diurno (horário ajustado)';
    if(mode==='custom'||mode==='night')return 'Turno noturno';
    return 'Turno não identificado';
  }
  function formatDate(date){
    const match=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match?`${match[3]}/${match[2]}/${match[1]}`:'Data não informada';
  }
  function contextParts(){
    const factory=MOCK_DATA?.[state.operationalFactoryKey];
    const imported=window.FacchiniE010?.active?.() ? window.FacchiniE010.latestForOperational?.(state.operationalFactoryKey,state.operationalProductKey) : null;
    const product=imported||factory?.products?.[state.operationalProductKey];
    return [['Fábrica',factory?.label||state.operationalFactoryKey],['Produto / linha',product?.label||state.operationalProductKey],['Data',formatDate(today())],['Turno',shiftLabel(state.operationalShiftMode)]];
  }
  function renderContext(elementId){
    const host=$(elementId);if(!host)return;host.replaceChildren();
    for(const [label,value] of contextParts()){
      const item=document.createElement('span');item.className='e028-context-item';
      const k=document.createElement('small');k.textContent=label;
      const v=document.createElement('strong');v.textContent=value||'Não informado';
      item.append(k,v);host.append(item);
    }
  }
  function todayHistory(factory,product,date=today()) {
    const history=window.FacchiniShared?.authenticated()?window.FacchiniShared.state().productionHistory||[]:store.history;
    return history.filter(h=>h.date===date&&String(h.factory)===String(factory)&&String(h.product)===String(product));
  }
  function updateDialog() {
    const factory=state.operationalFactoryKey,product=state.operationalProductKey;
    const contextValid=syncProductionControls();
    const current=contextValid?get(factory,product):0;
    if($('e026ProductionCurrent'))$('e026ProductionCurrent').textContent=current.toLocaleString('pt-BR');
    renderContext('e026ProductionContext');
    const raw=$('e026ProductionQuantity')?.value||'',quantity=Number(raw);
    const mode=$('e027ProductionMode')?.value||'add';
    const valid=/^\d+$/.test(raw)&&Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=1000000;
    const next=current+(mode==='add'?quantity:-quantity),allowed=contextValid&&valid&&next>=0;
    const preview=$('e027ProductionPreview');
    if(preview){
      preview.hidden=allowed;
      preview.textContent=allowed?'':(!contextValid?'Cadastre uma fábrica e um produto antes de registrar unidades.':valid&&next<0?
        `A retirada excede o saldo de ${current.toLocaleString('pt-BR')} unidades.`:
        'Informe uma quantidade inteira positiva para confirmar.');
      preview.classList.toggle('e027-production-preview--invalid',!allowed);
    }
    const title=$('e026ProductionTitle');if(title)title.textContent=mode==='add'?'Confirmar inclusão de produção':'Confirmar retirada de produção';
    const submit=$('e026ProductionConfirm');if(submit){submit.textContent=mode==='add'?'Confirmar inclusão':'Confirmar retirada';submit.disabled=!allowed;}
    const symbol=$('e028ActionSymbol');if(symbol){symbol.textContent=mode==='add'?'+':'−';symbol.classList.toggle('e028-dialog-symbol--remove',mode==='remove');}
    const movement=$('e028MovementValue');if(movement){movement.textContent=`${mode==='add'?'+':'−'}${valid?quantity.toLocaleString('pt-BR'):'—'} un.`;movement.classList.toggle('e028-negative',mode==='remove');}
    const result=$('e028ResultTotal');if(result){result.textContent=valid?next.toLocaleString('pt-BR'):'—';result.classList.toggle('e028-negative',next<0);}
  }
  function renderDayHistory(){
    const f=state.operationalFactoryKey,p=state.operationalProductKey;
    renderContext('e027HistoryContext');
    if($('e027HistoryTotal'))$('e027HistoryTotal').textContent=get(f,p).toLocaleString('pt-BR');
    const records=todayHistory(f,p);if($('e028HistoryCount'))$('e028HistoryCount').textContent=String(records.length);
    const list=$('e027HistoryRows');if(!list)return;list.replaceChildren();
    if(!records.length){const empty=document.createElement('li');empty.className='e027-history-empty';empty.textContent='Não há apontamentos manuais registrados para este produto no dia selecionado neste turno.';list.appendChild(empty);return;}
    for(const h of records){
      const li=document.createElement('li');li.className='e027-history-item e028-history-item';
      const date=new Date(h.at),valid=Number.isFinite(date.getTime());
      const time=document.createElement('time');time.className='e028-history-time';time.dateTime=h.at;time.textContent=valid?date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Horário indisponível';
      const detail=document.createElement('div');detail.className='e028-history-detail';
      const movementLabel=document.createElement('span');movementLabel.className='e028-history-kind';movementLabel.textContent=h.mode==='add'?'Inclusão de produção':'Retirada de produção';
      const shift=document.createElement('small');shift.textContent=shiftLabel(h.shift);
      detail.append(movementLabel,shift);
      const figures=document.createElement('div');figures.className='e028-history-figures';
      const amount=document.createElement('strong');amount.className=h.mode==='add'?'e027-history-plus':'e027-history-minus';amount.textContent=`${h.mode==='add'?'+':'−'}${Number(h.quantity).toLocaleString('pt-BR')} un.`;
      const balance=document.createElement('span');balance.textContent=`Saldo: ${Number(h.total).toLocaleString('pt-BR')} un.`;
      figures.append(amount,balance);li.append(time,detail,figures);list.append(li);
    }
  }
  function init() {
    if(ready)return;
    const dialog=$('e026ProductionDialog'),form=$('e026ProductionForm');
    const add=$('e027AddProduction'),remove=$('e027RemoveProduction');
    const historyButton=$('e027OpenDayHistory'),historyDialog=$('e027HistoryDialog');
    if(!dialog||!form||!add||!remove||!historyButton||!historyDialog)return;
    ready=true;
    const close=()=>{if(dialog.open)dialog.close();};
    function openAction(mode){
      if(!syncProductionControls())return;
      form.reset();$('e027ProductionMode').value=mode;$('e026ProductionQuantity').value='1';
      $('e026ProductionError').hidden=true;updateDialog();
      if(!dialog.open)dialog.showModal();$('e026ProductionQuantity').focus({preventScroll:true});
    }
    add.addEventListener('click',event=>{event.stopPropagation();openAction('add');});
    remove.addEventListener('click',event=>{event.stopPropagation();openAction('remove');});
    $('e026ProductionQuantity').addEventListener('input',updateDialog);
    $('e026ProductionClose').addEventListener('click',close);
    $('e026ProductionCancel').addEventListener('click',close);
    dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
    historyButton.addEventListener('click',event=>{event.stopPropagation();renderDayHistory();if(!historyDialog.open)historyDialog.showModal();});
    const closeHistory=()=>{if(historyDialog.open)historyDialog.close();};
    $('e027HistoryClose').addEventListener('click',closeHistory);
    $('e027HistoryDismiss').addEventListener('click',closeHistory);
    historyDialog.addEventListener('click',event=>{if(event.target===historyDialog)closeHistory();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();const error=$('e026ProductionError'),raw=$('e026ProductionQuantity').value,amount=Number(raw);
      try{
        if(!/^\d+$/.test(raw)||!Number.isSafeInteger(amount))throw Error('Informe uma quantidade inteira válida.');
        const mode=$('e027ProductionMode').value;
        const submit=$('e026ProductionConfirm');submit.disabled=true;
        await commit(state.operationalFactoryKey,state.operationalProductKey,mode,amount);submit.disabled=false;
        error.hidden=true;renderOperationalDashboard();renderManagementDashboard();close();
        if(typeof showToast==='function')showToast('Apontamento confirmado. Indicadores e histórico atualizados.');
      }catch(ex){error.textContent=ex.message||'Não foi possível salvar o apontamento.';error.hidden=false;updateDialog();}
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  return {get,getForDate,hasRecord,monthTotal,commit,today,init,history,todayHistory,shiftLabel,resetImportedShiftSplit,hasValidProductionContext,syncProductionControls,refreshHistory:()=>{if($('e027HistoryDialog')?.open)renderDayHistory();},reconcileEmptyLocalHistory};
})();

/** Dias disponíveis por fábrica/produto/mês: persistência independente da carga diária. */
window.FacchiniE026Planning = (()=>{
  const KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.dias-mensais.v1');
  const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{return {};}};
  const code=(f,p,m)=>JSON.stringify([m||new Date().toISOString().slice(0,7),f,p]);
  const getDays=(f,p,m)=>{const n=read()[code(f,p,m)];return Number.isInteger(n)&&n>=0&&n<=31?n:null;};
  const setDays=(f,p,m,n)=>{if(!Number.isInteger(n)||n<0||n>31)throw Error('Dias devem estar entre 0 e 31.');const v=read();v[code(f,p,m)]=n;localStorage.setItem(KEY,JSON.stringify(v));};
  return {getDays,setDays};
})();
