/* E036 | Solicitação, liberação e retorno com efetivo derivado e confirmação rastreável. */
(()=>{
  'use strict';
  const KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.emprestimos.v1'),$=id=>document.getElementById(id),esc=x=>escapeMarkup(x);
  const date=()=>window.FacchiniManualProduction.today(),shift=()=>state.operationalShiftMode==='custom'?'night':'day';
  const master=()=>window.FacchiniProcessMaster,auth=()=>window.FacchiniE013Auth;
  const globalAccess=()=>['admin','processes'].includes(auth()?.role?.());
  const loanSector=()=>auth()?.role?.()==='factory'?auth()?.sectorKey?.():state.operationalProductKey;
  const canActFor=(factory,sector)=>globalAccess()||auth()?.role?.()==='factory'&&auth()?.factoryKey?.()===factory&&!!auth()?.sectorKey?.()&&auth()?.sectorKey?.()===sector;
  const visibleRecord=r=>globalAccess()||auth()?.role?.()==='factory'&&r.factory===auth()?.factoryKey?.()&&!!auth()?.sectorKey?.()&&[r.from,r.to].includes(auth().sectorKey());
  let loanMetrics=null;
  const metricKey=(day,mode,key)=>JSON.stringify([day,mode,key]);
  let records=[],signature='',busy=false,rolloverTimer=0,dailyScope='',historyFilter={from:'',to:''},historyExpanded=false,draft={mode:'request',partner:'',count:1,ids:[]};
  const HISTORY_RECORD_LIMIT=60;
  let panelExpanded={inbox:false,create:false,requests:false};
  const disclosureState=new Map();
  function disclosureAttr(key,defaultOpen=true){
    const open=disclosureState.has(key)?disclosureState.get(key):defaultOpen;
    return open?'open':'';
  }
  function captureLoanUiState(host){
    host.querySelectorAll('[data-loan-panel]').forEach(panel=>{
      panelExpanded[panel.dataset.loanPanel]=panel.dataset.expanded!=='false';
    });
    host.querySelectorAll('details[data-loan-disclosure-key]').forEach(node=>{
      disclosureState.set(node.dataset.loanDisclosureKey,node.open);
    });
    const history=host.querySelector('#e086LoanHistoryDetails');
    if(history)historyExpanded=history.open;
  }
  function panelExpandedAttr(name){return panelExpanded[name]===false?'false':'true';}
  function chevronIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';}
  function panelContent(name,content){
    const closed=panelExpanded[name]===false;
    return `<div id="e086LoanPanel_${name}" class="e086-loan-panel__content" ${closed?'inert aria-hidden="true"':''}><div class="e086-loan-panel__clip"><div class="e086-loan-panel__body">${content}</div></div></div>`;
  }
  function panelToggle(name,title,icon){
    const expanded=panelExpanded[name]!==false;
    return `<button type="button" class="e086-loan-panel-toggle" data-loan-panel-toggle="${name}" aria-expanded="${expanded}" aria-controls="e086LoanPanel_${name}" aria-label="${expanded?'Recolher':'Expandir'} ${title}"><span class="e086-loan-panel-toggle__label">${loanIcon(icon)}${title}</span><span class="e086-loan-panel-toggle__chevron" aria-hidden="true">${chevronIcon()}</span></button>`;
  }
  try{records=window.FacchiniRuntime.unpackRows(JSON.parse(localStorage.getItem(KEY)||'[]'));if(!Array.isArray(records))records=[];}catch{records=[];}
  function active(r,d=date(),s=shift()){return r.status==='approved'&&r.date===d&&r.shift===s;}
  function quantity(r){return r.allocationMode==='headcount'?Number(r.count)||0:(r.employeeIds||[]).length;}
  function allowed(factory){return auth()?.canManage?.()||auth()?.role?.()==='factory'&&auth().factoryKey()===factory;}
  function base(factory,key){const p=MOCK_DATA[factory]?.products?.[key];if(!p)return null;const route=master()?.snapshot().routings?.[JSON.stringify([factory,key])];return {...p,standardManMinutesPerUnit:route?.minutes??p.standardManMinutesPerUnit};}
  function effective(factory,key,p,day=date(),mode=shift()){
    const standard=master()?.snapshot().routings?.[JSON.stringify([factory,key])]?.minutes??p.standardManMinutesPerUnit;
    const balance=loanMetrics&&auth()?.role?.()==='factory'?(loanMetrics.balances[metricKey(day||date(),mode,key)]||0):records.filter(r=>r.factory===factory&&active(r,day||date(),mode)).reduce((n,r)=>n+(r.to===key?quantity(r):0)-(r.from===key?quantity(r):0),0);
    let present=Number(p.presentEmployees||0);
    if(mode==='night'){const staff=(master()?.snapshot().employees||[]).filter(e=>belongs(e,factory,key)&&e.status==='active'&&e.shift==='night'&&e.presenceDate===(day||date()));if(staff.length&&staff.every(e=>typeof e.present==='boolean'))present=staff.filter(e=>e.present).length;}
    return {...p,standardManMinutesPerUnit:standard,presentEmployees:Math.max(0,present+balance),e030BasePresent:present,e030LoanBalance:balance};
  }
  function requiredSkill(factory,key){const p=MOCK_DATA[factory]?.products?.[key],s=master()?.sector(factory,p?.e030SectorCode||key);return s?.requiredSkill||master()?.inferSkill(p?.sector)||'geral';}
  function belongs(e,f,key){const p=MOCK_DATA[f]?.products?.[key];return e.factory===f&&(e.line===key||e.line===p?.e030SectorCode||master()?.lineFor(f,e.line)===key);}
  function sourceStaff(factory,from){return (master()?.snapshot().employees||[]).filter(e=>belongs(e,factory,from)&&e.shift===shift());}
  function headcountAvailable(factory,from,to){
    return shift()==='day'&&requiredSkill(factory,to)==='geral'&&!sourceStaff(factory,from).length&&
      !(loanMetrics&&auth()?.role?.()==='factory'?loanMetrics.individualOrigins.includes(metricKey(date(),shift(),from)):records.some(r=>r.factory===factory&&r.from===from&&active(r)&&r.allocationMode!=='headcount'));
  }
  function eligible(factory,from,to){
    if(loanMetrics&&auth()?.role?.()==='factory'?loanMetrics.headcountOrigins.includes(metricKey(date(),shift(),from)):records.some(r=>r.factory===factory&&r.from===from&&active(r)&&r.allocationMode==='headcount'))return [];
    const reserved=new Set(loanMetrics&&auth()?.role?.()==='factory'?(loanMetrics.reserved[JSON.stringify([date(),shift()])]||[]):records.filter(r=>r.factory===factory&&active(r)).flatMap(r=>r.employeeIds));
    const skill=requiredSkill(factory,to);
    return sourceStaff(factory,from).filter(e=>e.status==='active'&&e.presenceDate===date()&&e.present===true&&(e.skills||[]).includes(skill)&&['qualified','multi','reference'].includes(e.qualification)&&!reserved.has(e.id));
  }
  function nodes(factory){
    return Object.entries(MOCK_DATA[factory]?.products||{}).map(([key,p])=>{
      const value=effective(factory,key,base(factory,key)),m=calculateProductMetrics(value);
      const night=shift()==='night',staff=(master()?.snapshot().employees||[]).filter(e=>belongs(e,factory,key)&&e.status==='active'&&e.shift==='night'&&e.presenceDate===date());
      const sharedSector=p.e030SectorCode&&Object.values(MOCK_DATA[factory].products).filter(x=>x.e030SectorCode===p.e030SectorCode).length>1;
      const valid=(!night||staff.length>0&&staff.every(e=>typeof e.present==='boolean'))&&!sharedSector;
      const reason=sharedSector?'Consolidar carga dos produtos que compartilham o setor':'Quadro do turno não confirmado';
      if(night&&valid){const delta=value.e030LoanBalance||0;m.present=staff.filter(e=>e.present).length+delta;Object.assign(m,calculateProductMetrics({...value,presentEmployees:m.present}));}
      return {key,label:p.sector||p.label,product:p,m,valid,reason,skill:requiredSkill(factory,key)};
    });
  }
  function candidatePairs(factory){const rows=nodes(factory),donors=rows.filter(n=>n.valid&&n.m.employeesToLend>0);return rows.filter(n=>n.valid&&n.m.employeesToRequest>0).map(receiver=>({receiver,donors:donors.filter(d=>d.key!==receiver.key&&String(d.product.shiftStart||'07:00')===String(receiver.product.shiftStart||'07:00')&&Number(d.product.shiftMinutes||468)===Number(receiver.product.shiftMinutes||468)).map(d=>({...d,eligible:eligible(factory,d.key,receiver.key)}))}));}
  function factoryRecords(f){return records.filter(r=>r.factory===f&&r.date===date()&&r.shift===shift());}
  function refresh(){signature='';if(document.getElementById('e029TransferDialog')?.open)render(state.operationalFactoryKey,true);try{renderManagementDashboard();renderOperationalDashboard();}catch{} }
  function refreshIfDailyScopeChanged(){
    const nextScope=`${date()}|${shift()}`;
    if(nextScope===dailyScope)return;
    dailyScope=nextScope;
    refresh();
  }
  function scheduleDailyRollover(){
    if(rolloverTimer)clearTimeout(rolloverTimer);
    const now=new Date();
    const next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,2,0);
    rolloverTimer=setTimeout(()=>{refreshIfDailyScopeChanged();scheduleDailyRollover();},Math.max(1000,next.getTime()-now.getTime()));
  }
  function replaceFromShared(rows,metrics=null){records=rows;loanMetrics=metrics;signature='';}
  function label(factory,key){return MOCK_DATA[factory]?.products?.[key]?.sector||MOCK_DATA[factory]?.products?.[key]?.label||key;}
  function validateRelease(factory,from,to,count,payload,previous=null){
    const mode=previous?.status==='offered'?(previous.allocationMode||'individual'):(payload.allocationMode||'individual');
    if(!['individual','headcount'].includes(mode))throw Error('Modo de liberação inválido.');
    if(mode==='headcount'){
      if(!headcountAvailable(factory,from,to))throw Error('Este apoio exige seleção de colaboradores com presença e habilitação confirmadas.');
      const confirmed=previous?.status==='offered'?previous.releaseConfirmed===true:payload.releaseConfirmed===true;
      if(!confirmed)throw Error('Confirme a presença e a aptidão da equipe antes de liberar a quantidade.');
      return {allocationMode:mode,employeeIds:[],releaseConfirmed:true,confirmedBy:previous?.confirmedBy||payload.actor.trim(),confirmedAt:previous?.confirmedAt||new Date().toISOString()};
    }
    const input=previous?.status==='offered'?previous.employeeIds:(payload.employeeIds||[]);
    if(!Array.isArray(input))throw Error('Selecione os colaboradores para liberação.');
    const ids=[...new Set(input)],candidates=eligible(factory,from,to);
    if(input.length!==ids.length||ids.length!==count||ids.some(id=>typeof id!=='string'||!candidates.some(e=>e.id===id)))throw Error('Selecione exatamente a quantidade solicitada de colaboradores presentes e habilitados.');
    return {allocationMode:mode,employeeIds:ids};
  }
  function validateLocal(action,payload){
    const factory=['request','offer'].includes(action)?payload.factory:records.find(r=>r.id===payload.id)?.factory;
    if(!canActFor(factory,loanSector()))throw Error('A decisão exige acesso ao setor responsável.');
    if(!allowed(factory))throw Error('Acesso não autorizado para esta fábrica.');
    if(!payload.actor?.trim())throw Error('Informe o nome do responsável.');
    if(['request','offer'].includes(action)){
      const rows=nodes(factory),to=rows.find(n=>n.key===payload.to),from=rows.find(n=>n.key===payload.from),donor=action==='offer';
      if(loanSector()!==(donor?payload.from:payload.to))throw Error('Realize a ação a partir do seu setor.');
      if(!to||!from||to===from||!to.valid||!from.valid)throw Error('Selecione setores com planejamento válido.');
      if(String(to.product.shiftStart||'07:00')!==String(from.product.shiftStart||'07:00')||Number(to.product.shiftMinutes||468)!==Number(from.product.shiftMinutes||468))throw Error('Horários dos setores incompatíveis.');
      if(!Number.isInteger(payload.count)||payload.count<1||payload.count>to.m.employeesToRequest||payload.count>from.m.employeesToLend)throw Error('Quantidade excede a necessidade ou disponibilidade atual.');
      if(factoryRecords(factory).some(r=>['pending','offered'].includes(r.status)&&r.from===payload.from&&r.to===payload.to))throw Error('Já existe um pedido em aberto entre estes setores.');
      const release=donor?validateRelease(factory,payload.from,payload.to,payload.count,payload):{employeeIds:[]};
      return {id:crypto.randomUUID(),factory,from:payload.from,to:payload.to,count:payload.count,date:date(),shift:shift(),status:donor?'offered':'pending',...release,requestedBy:payload.actor.trim(),requestedUser:auth()?.current?.()?.user,initiator:donor?'donor':'receiver',createdAt:new Date().toISOString()};
    }
    const r=records.find(r=>r.id===payload.id);if(!r||r.date!==date()||r.shift!==shift())throw Error('Pedido de outro dia ou turno.');
    const valid=r.status==='pending'&&['approve','reject','cancel'].includes(action)||r.status==='offered'&&['accept','reject','cancel'].includes(action)||r.status==='approved'&&action==='return';if(!valid)throw Error('A situação do pedido mudou. Atualize o painel.');
    const decision=r.status==='offered'?r.to:r.from,sender=r.status==='offered'?r.from:r.to;
    if(['approve','accept','reject'].includes(action)&&loanSector()!==decision)throw Error('Selecione o setor responsável por esta decisão.');
    if(action==='cancel'&&loanSector()!==sender)throw Error('Somente o setor que criou o pedido pode cancelar.');
    if(action==='return'&&![r.from,r.to].includes(loanSector()))throw Error('Selecione um dos setores envolvidos.');
    let release={};
    if(['approve','accept'].includes(action)){
      release=validateRelease(r.factory,r.from,r.to,r.count,payload,r);const rows=nodes(r.factory);
      if(!rows.find(n=>n.key===r.from)?.valid||!rows.find(n=>n.key===r.to)?.valid)throw Error('Revise o planejamento dos setores antes de liberar.');
      const a=base(r.factory,r.from),b=base(r.factory,r.to);
      if(String(a?.shiftStart||'07:00')!==String(b?.shiftStart||'07:00')||Number(a?.shiftMinutes||468)!==Number(b?.shiftMinutes||468))throw Error('Horários dos setores incompatíveis.');
      if(r.count>rows.find(n=>n.key===r.from)?.m.employeesToLend||r.count>rows.find(n=>n.key===r.to)?.m.employeesToRequest)throw Error('A capacidade mudou. Revise o pedido.');
    }
    return {...r,...release,status:{approve:'approved',accept:'approved',reject:'rejected',cancel:'cancelled',return:'returned'}[action],validatedBy:payload.actor.trim(),validatedUser:auth()?.current?.()?.user,updatedAt:new Date().toISOString()};
  }
  async function mutate(action,payload){
    const factory=['request','offer'].includes(action)?payload.factory:records.find(r=>r.id===payload.id)?.factory;
    if(!canActFor(factory,loanSector()))throw Error('A decisão exige acesso ao setor responsável.');
    if(window.FacchiniShared?.available()){
      if(!window.FacchiniShared.authenticated())throw Error('Entre no servidor para registrar esta ação.');
      return window.FacchiniShared.loan(action,{...payload,date:date(),shift:shift(),actorSector:loanSector()});
    }
    const write=()=>{try{records=window.FacchiniRuntime.unpackRows(JSON.parse(localStorage.getItem(KEY)||'[]'));}catch{records=[];}const row=validateLocal(action,payload),next=['request','offer'].includes(action)?[row,...records]:records.map(r=>r.id===row.id?row:r);localStorage.setItem(KEY,JSON.stringify(window.FacchiniRuntime.packRows(next)));records=next;refresh();return row;};
    return navigator.locks? navigator.locks.request(KEY,write):write();
  }
  function updateNotices(factory,waiting,mine){
    // A fila por fábrica permanece íntegra. O sinal no botão reflete somente
    // decisões que cabem ao setor atualmente selecionado (cedente/receptor).
    const relevant=waiting.filter(r=>(r.status==='offered'?r.to:r.from)===mine);
    const count=relevant.length, badge=$('e029TransferQuickCount'),button=$('e029OpenTransfer');
    if(badge){badge.textContent=count?String(count):'';badge.hidden=count===0;badge.title=count?`${count} ${count===1?'solicitação pendente':'solicitações pendentes'} de decisão neste setor`:'';}
    if(button){
      button.classList.toggle('has-pending-loans',count>0);
      button.setAttribute('aria-label',count?`Empréstimos entre setores: ${count} ${count===1?'solicitação requer':'solicitações requerem'} decisão deste setor`:'Empréstimos entre setores');
      button.title=count?`${count} ${count===1?'solicitação aguarda':'solicitações aguardam'} análise deste setor`:'Consultar e gerenciar empréstimos entre setores';
    }
    const notice=$('e036LoanNotice');
    if(notice){notice.hidden=true;notice.replaceChildren();}
  }
  function loanIcon(name){
    const paths={request:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',offer:'<path d="M12 16V4m-4 4 4-4 4 4M4 17v4h16v-4"/>',inbox:'<path d="M4 4h16v16H4zM4 14h5l2 3h2l2-3h5"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-15a3 3 0 0 1 0 6m4 9v-3a6 6 0 0 0-3-5"/>',flow:'<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>'};
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.flow}</svg>`;
  }
  function employeeChoices(candidates,attribute,selected=[]){
    return candidates.map(e=>`<label><input type="checkbox" ${attribute} value="${esc(e.id)}" ${selected.includes(e.id)?'checked':''} /><span>${esc(e.name)}<small>${esc(e.code)} · ${esc((e.skills||[]).join(' / '))}</small></span><span class="e086-loan-employee-ready">Apto</span></label>`).join('');
  }
  function releaseControls(factory,from,to,count,candidates,offer=false,showDiagnosis=true,actions=''){
    if(headcountAvailable(factory,from,to))return `<fieldset class="e086-loan-confirmation"><legend>Liberação por quantidade</legend><label><input type="checkbox" data-headcount-confirmation /><span>Confirmo ${count} ${count===1?'pessoa presente e apta':'pessoas presentes e aptas'} para atuar em <b>${esc(label(factory,to))}</b>, com disponibilidade para sair de <b>${esc(label(factory,from))}</b>.</span></label><p>Atividade geral · turno diurno · equipe sem cadastro nominal.</p></fieldset>${actions}`;
    const staff=sourceStaff(factory,from),present=staff.filter(e=>e.status==='active'&&e.presenceDate===date()&&e.present===true);
    const pending=Math.max(0,count-candidates.length);
    const diagnosis=showDiagnosis&&pending?`<div class="e086-loan-blocker"><strong>${pending} ${pending===1?'liberação depende':'liberações dependem'} de validação</strong><div class="e086-loan-blocker__content"><p>${staff.length} ${staff.length===1?'cadastro no cedente':'cadastros no cedente'} · ${present.length} com presença confirmada hoje · ${candidates.length} ${candidates.length===1?'pessoa apta':'pessoas aptas'} para este destino.</p><p>${shift()==='night'?'O turno noturno exige presença nominal confirmada. ':''}${requiredSkill(factory,to)!=='geral'?`Destino exige habilitação em ${esc(requiredSkill(factory,to))}. `:''}Solicite à Engenharia de Processos a revisão de presença, turno e habilitação.</p></div>${actions}</div>`:'';
    const employeeList=employeeChoices(candidates,offer?'data-offer-employee':'data-loan-employee',offer?draft.ids:[])||'<p class="e086-loan-no-people">Nenhum colaborador apto disponível para seleção.</p>';
    return `<fieldset class="e086-loan-employees-panel"><legend><span>Selecione ${count} ${count===1?'colaborador':'colaboradores'}</span><small data-loan-selection-count>0 de ${count} selecionados</small></legend><div class="e086-loan-employees">${employeeList}</div></fieldset>${diagnosis}${diagnosis?'':actions}`;
  }
  function renderDraftFlowStep({number,title,classes,field}){
    return `<div class="e086-loan-flow-draft-card ${classes}"><small><span>${number}</span> ${title}</small><div class="e086-loan-flow-draft-card__field">${field}</div></div>`;
  }
  function renderReviewButtons(factory,rows,mine){
    const sectors=new Set();
    rows.forEach(r=>{
      if(!['pending','offered'].includes(r.status))return;
      const decision=r.status==='offered'?r.to:r.from;
      if(canActFor(factory,decision))sectors.add(decision);
    });
    return [...sectors].map(key=>`<button class="e086-loan-button e086-loan-button--review" type="button" data-loan-review-sector="${esc(key)}" title="Selecionar o setor responsável e abrir seus pedidos recebidos">Analisar com ${esc(label(factory,key))}</button>`).join('');
  }
  function render(factory=state.operationalFactoryKey,force=false){
    const host=$('e029TransferBody');if(!host)return;
    captureLoanUiState(host);
    const ns=nodes(factory),rr=factoryRecords(factory).filter(visibleRecord),mine=loanSector(),current=ns.find(n=>n.key===mine);
    const waiting=rr.filter(r=>['pending','offered'].includes(r.status));
    updateNotices(factory,waiting,mine);
    const counter=$('e029TransferCounter');if(counter)counter.textContent=(MOCK_DATA[factory]?.label||factory)+' · '+(shift()==='night'?'Noturno':'Diurno');
    const sync=$('e030SyncStatus');if(sync){sync.textContent=window.FacchiniShared?.authenticated()&&document.body.dataset.sharedStatus==='offline'?'Conexão indisponível':'';sync.hidden=!sync.textContent;}
    if(!$('e029TransferDialog').open&&!force)return;
    if(!force&&host.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
    const sig=JSON.stringify([factory,mine,shift(),draft,rr,ns.map(n=>[n.key,n.m.present,n.m.employeesToRequest,n.m.employeesToLend]),master()?.snapshot().updatedAt]);if(signature===sig&&!force)return;signature=sig;
    host.dataset.loanFlow=draft.mode;
    const donor=draft.mode==='offer',partners=ns.filter(n=>n.key!==mine&&n.valid&&(donor?n.m.employeesToRequest>0:n.m.employeesToLend>0)&&String(n.product.shiftStart||'07:00')===String(current?.product.shiftStart||'07:00')&&Number(n.product.shiftMinutes||468)===Number(current?.product.shiftMinutes||468));
    if(!partners.some(n=>n.key===draft.partner))draft.partner=partners[0]?.key||'';
    const partner=partners.find(n=>n.key===draft.partner),from=donor?mine:draft.partner,to=donor?draft.partner:mine;
    const limit=current?.valid&&partner?Math.max(0,Math.min(donor?current.m.employeesToLend:current.m.employeesToRequest,donor?partner.m.employeesToRequest:partner.m.employeesToLend)):0;
    draft.count=Math.min(Math.max(1,draft.count||1),Math.max(1,limit));
    const candidates=donor&&partner?eligible(factory,from,to):[];
    const actor=(()=>{try{return sessionStorage.getItem(window.FacchiniRuntime.storageKey('facchini.responsavel'))||'';}catch{return '';}})();
    const selectOptions=ns.filter(n=>globalAccess()||n.key===mine).map(n=>`<option value="${esc(n.key)}" ${n.key===mine?'selected':''}>${esc(n.label)}</option>`).join('');
    const partnerOptions=partners.map(n=>`<option value="${esc(n.key)}" ${n.key===draft.partner?'selected':''}>${esc(n.label)} · ${donor?n.m.employeesToRequest+' em falta':n.m.employeesToLend+' para ceder'}</option>`).join('');
    const incoming=rr.filter(r=>['pending','offered'].includes(r.status)&&(r.status==='offered'?r.to:r.from)===mine);
    const blocked=limit<1||!canActFor(factory,mine);
    const pendingCount=rr.filter(r=>['pending','offered'].includes(r.status)).length;
    const hint=!current?.valid?current?.reason||'Planejamento não informado':donor?(current.m.employeesToLend<1?'Seu setor não tem excedente calculado para ceder.':!partners.length?'Nenhum setor com necessidade em horário compatível.':`Até ${limit} ${limit===1?'pessoa pode ser disponibilizada':'pessoas podem ser disponibilizadas'} para este destino.`):(current.m.employeesToRequest<1?'Seu setor está sem necessidade de reforço calculada.':!partners.length?'Nenhum cedente com excedente em horário compatível.':`Necessidade de ${current.m.employeesToRequest} · cedente com ${partner?.m.employeesToLend||0} excedentes calculados.`);
    const trackingRows=rr.filter(r=>!incoming.includes(r));
    const reviewButtons=renderReviewButtons(factory,trackingRows,mine);
    const originField=donor
      ?`<input value="${esc(current?.label||'')}" readonly aria-label="Setor cedente" />`
      :`<select id="e031LoanPartner" required ${!partners.length?'disabled':''} aria-label="Setor cedente">${partnerOptions||'<option value="">Sem setor disponível</option>'}</select>`;
    const destinationField=donor
      ?`<select id="e031LoanPartner" required ${!partners.length?'disabled':''} aria-label="Setor receptor">${partnerOptions||'<option value="">Sem setor disponível</option>'}</select>`
      :`<input value="${esc(current?.label||'')}" readonly aria-label="Setor receptor" />`;
    const flowDraft=`<div class="e086-loan-route e086-loan-flow-row e086-loan-flow-row--draft">
      ${renderDraftFlowStep({number:1,title:'ORIGEM · SETOR CEDENTE',classes:'e086-loan-flow-node e086-loan-flow-node--origin',field:`<div class="e086-loan-flow-field">${originField}</div>`})}
      ${renderDraftFlowStep({number:2,title:'TRANSFERÊNCIA',classes:'e086-loan-flow-transfer',field:`<div class="e086-loan-flow-field e086-loan-flow-field--transfer"><label class="visually-hidden" for="e031LoanQuantity">Quantidade de pessoas</label><div class="e086-loan-flow-qty"><input id="e031LoanQuantity" type="number" min="1" max="${Math.max(1,limit)}" value="${draft.count}" required aria-label="Quantidade de pessoas a transferir" /><span>${draft.count===1?'pessoa':'pessoas'}</span></div></div>`})}
      ${renderDraftFlowStep({number:3,title:'DESTINO · SETOR RECEPTOR',classes:'e086-loan-flow-node e086-loan-flow-node--destination',field:`<div class="e086-loan-flow-field">${destinationField}</div>`})}
    </div>`;
    host.innerHTML=`<div class="e086-loan-overview"><div class="e086-loan-context"><label>Setor em análise<select id="e031LoanSector" ${auth()?.role?.()==='factory'&&auth()?.sectorKey?.()?'disabled':''}>${selectOptions}</select></label><label>Responsável pela ação<input id="e030LoanActor" maxlength="100" placeholder="Nome do responsável" value="${esc(actor)}" autocomplete="name" /></label></div>
      <div class="e086-loan-summary"><div><span>Necessidade do setor</span><i class="e086-loan-summary-icon">${loanIcon('request')}</i><strong>${current?.m.employeesToRequest||0}<small>${current?.m.employeesToRequest===1?'pessoa':'pessoas'}</small></strong></div><div><span>Excedente calculado</span><i class="e086-loan-summary-icon">${loanIcon('people')}</i><strong>${current?.m.employeesToLend||0}<small>${current?.m.employeesToLend===1?'pessoa':'pessoas'}</small></strong></div><div data-incoming="${incoming.length>0}"><span>Pedidos recebidos</span><i class="e086-loan-summary-icon">${loanIcon('inbox')}</i><strong>${incoming.length}<small>aguardando decisão</small></strong></div></div></div>
      ${incoming.length?`<section class="e086-loan-inbox e086-loan-panel" data-loan-panel="inbox" data-expanded="${panelExpandedAttr('inbox')}"><div class="e086-loan-section-heading">${panelToggle('inbox','Recebidos pelo seu setor','inbox')}<span>${incoming.length} ${incoming.length===1?'decisão pendente':'decisões pendentes'}</span></div>${panelContent('inbox',renderRequests(factory,incoming,mine))}</section>`:''}
      <section class="e086-loan-create e086-loan-panel" data-loan-panel="create" data-expanded="${panelExpandedAttr('create')}"><div class="e086-loan-create-head">${panelToggle('create','Nova movimentação','flow')}<div class="e086-loan-modes" aria-label="Ação de empréstimo"><button type="button" data-loan-mode="request" aria-pressed="${!donor}">${loanIcon('request')}Solicitar apoio</button><button type="button" data-loan-mode="offer" aria-pressed="${donor}">${loanIcon('offer')}Disponibilizar equipe</button></div></div>
        ${panelContent('create',`<form id="e031LoanForm" class="e086-loan-form" data-release-limit="${limit}">${flowDraft}
        ${donor&&partner&&limit>0?releaseControls(factory,from,to,draft.count,candidates,true,incoming.length===0):''}
        <div class="e086-loan-submit"><span>${esc(!canActFor(factory,mine)?'Sem permissão de ação neste setor.':hint)}</span><button class="e086-loan-button e086-loan-button--primary" type="submit" ${blocked||donor?'disabled':''}>${donor?'Disponibilizar para aceite':'Enviar solicitação'}</button></div></form><p id="e030LoanFeedback" role="status" class="e086-loan-feedback"></p>`)}</section>
      <section class="e086-loan-requests e086-loan-panel" data-loan-panel="requests" data-expanded="${panelExpandedAttr('requests')}"><div class="e086-loan-section-heading">${panelToggle('requests','Acompanhamento das movimentações','flow')}<div class="e086-loan-section-heading__actions"><span>${pendingCount} ${pendingCount===1?'pendente':'pendentes'} · ${rr.filter(r=>r.status==='approved').length} em andamento</span>${reviewButtons}</div></div>${panelContent('requests',renderRequests(factory,trackingRows,mine))}</section>
      ${renderHistory(factory,mine)}`;
    const historyDisclosure=host.querySelector('#e086LoanHistoryDetails');
    if(historyDisclosure){historyDisclosure.open=historyExpanded;historyDisclosure.addEventListener('toggle',()=>{historyExpanded=historyDisclosure.open;disclosureState.set('history:root',historyDisclosure.open);});}
    syncSelection();
  }
  function statusLabel(status){
    const names={pending:'Aguardando liberação',offered:'Aguardando aceite',approved:'Em andamento',rejected:'Recusado',returned:'Devolvido',cancelled:'Cancelado'};
    return names[status]||esc(status);
  }
  function formatHistoryLabel(record){
    const [year,month,day]=String(record?.date||'').split('-');
    const base=year&&month&&day?`${day}/${month}/${year}`:String(record?.date||'Sem data');
    return `${base} · ${record?.shift==='night'?'Turno noturno':'Turno diurno'}`;
  }
  function fmtLoanCount(value){return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(Number(value)||0);}
  function renderEmployeeIdentity(r,employees){
    const ids=Array.isArray(r.employeeIds)?[...new Set(r.employeeIds.filter(Boolean))]:[];
    if(ids.length){
      const names=ids.map(id=>{const employee=employees.find(e=>String(e.id)===String(id));return employee?.name?`${employee.name}${employee.code?` (${employee.code})`:''}`:String(id);});
      const labelText=`${names.length===1?'Colaborador transferido':'Colaboradores transferidos'}: ${names.join(' · ')}`;
      return `<div class="e086-loan-people-line" title="${esc(labelText)}"><span class="e086-loan-people-line__label">${names.length===1?'Colaborador transferido':'Colaboradores transferidos'}</span><span class="e086-loan-people-line__names">${esc(names.join(' · '))}</span></div>`;
    }
    if(r.allocationMode==='headcount')return `<div class="e086-loan-people-line e086-loan-people-line--muted"><span class="e086-loan-people-line__label">Identificação</span><span class="e086-loan-people-line__names">Equipe confirmada por quantidade, sem identificação nominal.</span></div>`;
    if(r.status==='pending')return `<div class="e086-loan-people-line e086-loan-people-line--muted"><span class="e086-loan-people-line__label">Identificação</span><span class="e086-loan-people-line__names">Aguardando seleção nominal pelo setor cedente.</span></div>`;
    return `<div class="e086-loan-people-line e086-loan-people-line--muted"><span class="e086-loan-people-line__label">Identificação</span><span class="e086-loan-people-line__names">Nome não disponível no registro desta movimentação.</span></div>`;
  }
  function renderLoanRow(factory,r,mine,{history=false}={}){
    const actorAllowed=!history&&canActFor(factory,mine);
    const approve=!history&&actorAllowed&&r.status==='pending'&&mine===r.from;
    const accept=!history&&actorAllowed&&r.status==='offered'&&mine===r.to;
    const sender=r.status==='offered'?r.from:r.to;
    const decision=r.status==='offered'?r.to:r.from;
    const candidates=approve?eligible(factory,r.from,r.to):[];
    const employees=master()?.snapshot().employees||[];
    const waiting=['pending','offered'].includes(r.status);
    const stage=r.status==='approved'?3:r.status==='offered'?2:1;
    const stepArrow='<svg class="e101-step-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
    const progress=['pending','offered','approved'].includes(r.status)?`<div class="e086-loan-progress"><ol class="e086-loan-steps" aria-label="Etapas da movimentação"><li data-complete="${stage>=1}" data-current="${stage===1}"><span>${r.initiator==='donor'?'Disponibilizado':'Solicitado'}</span>${stepArrow}</li><li data-complete="${stage>=2}" data-current="${stage===2}"><span>${r.initiator==='donor'?'Aceite do receptor':'Liberação do cedente'}</span>${stepArrow}</li><li data-complete="${stage>=3}" data-current="${stage===3}"><span>Em operação</span></li></ol></div>`:'';
    const historyMeta=history?`<div class="e086-loan-actions"><p class="e086-loan-next">Registro de ${esc(formatHistoryLabel(r))} · estado ao fechamento: <b>${statusLabel(r.status)}</b>.</p></div>`:'';
    const displayedStatus=history?`Histórico · ${statusLabel(r.status)}`:statusLabel(r.status);
    const peopleLine=renderEmployeeIdentity(r,employees);
    return `<article class="e086-loan-row" data-loan-id="${esc(r.id)}" data-status="${r.status}" data-incoming="${approve||accept}" data-history="${history}">
      <div class="e086-loan-row__summary"><div class="e086-loan-flow-row">
        <div class="e086-loan-flow-node e086-loan-flow-node--origin"><small><span>1</span> ORIGEM · SETOR CEDENTE</small><strong>${esc(label(factory,r.from))}</strong></div>
        <div class="e086-loan-flow-transfer"><small><span>2</span> TRANSFERÊNCIA</small><strong>${fmtLoanCount(r.count)} ${r.count===1?'pessoa':'pessoas'}</strong></div>
        <div class="e086-loan-flow-node e086-loan-flow-node--destination"><small><span>3</span> DESTINO · SETOR RECEPTOR</small><strong>${esc(label(factory,r.to))}</strong></div>
        <div class="e086-loan-flow-status" data-status="${r.status}"><span class="e086-loan-pill" data-status="${r.status}">${displayedStatus}</span><small>Solicitado por ${esc(r.requestedBy)}${r.validatedBy?' · validado por '+esc(r.validatedBy):''}</small></div>
      </div>${peopleLine}</div>
      <div class="e086-loan-row__content">${progress}
      ${approve?`<div class="e086-loan-validation"><h4>Validar e liberar apoio</h4>${releaseControls(factory,r.from,r.to,r.count,candidates,false,true,`<div class="e086-loan-actions e101-release-actions"><button data-loan-action="reject" class="e086-loan-button" type="button">Recusar pedido</button><button data-loan-action="approve" class="e086-loan-button e086-loan-button--primary" type="button" disabled>Liberar ${r.count} ${r.count===1?'pessoa':'pessoas'}</button></div>`)}</div>`:''}
      ${accept?`<div class="e086-loan-actions"><button class="e086-loan-button" data-loan-action="reject" type="button">Recusar apoio</button><button class="e086-loan-button e086-loan-button--primary" data-loan-action="accept" type="button">Aceitar apoio</button></div>`:''}
      ${waiting&&actorAllowed&&mine===sender?`<div class="e086-loan-actions"><p class="e086-loan-next">Aguardando decisão de <b>${esc(label(factory,decision))}</b>.</p><button class="e086-loan-button" data-loan-action="cancel" type="button">Cancelar pedido</button></div>`:''}
      ${r.status==='approved'&&!history?`<div class="e086-loan-actions"><p class="e086-loan-next">${r.allocationMode==='headcount'?'Equipe liberada por quantidade':'Colaboradores identificados acima'} · ${r.count} ${r.count===1?'pessoa em apoio':'pessoas em apoio'}.</p>${actorAllowed&&[r.from,r.to].includes(mine)?'<button class="e086-loan-button" data-loan-action="return" type="button">Registrar devolução</button>':''}</div>`:''}
      ${historyMeta}</div></article>`;
  }
  function renderRequests(factory,rows,mine){
    const activeRows=rows.filter(r=>['pending','offered','approved'].includes(r.status)).sort((a,b)=>([b.from,b.to].includes(mine)?1:0)-([a.from,a.to].includes(mine)?1:0));
    const finished=rows.filter(r=>!['pending','offered','approved'].includes(r.status));
    return (activeRows.map(r=>renderLoanRow(factory,r,mine)).join('')||'<div class="e086-loan-empty">Nenhuma outra movimentação em aberto neste turno.</div>')+(finished.length?`<div class="e086-loan-finished"><h4>Encerrados hoje <span>${finished.length}</span></h4>${finished.map(r=>renderLoanRow(factory,r,mine)).join('')}</div>`:'');
  }
  function selectHistoryRows(source,factory,activeDate,activeShift,filter={},limit=HISTORY_RECORD_LIMIT){
    const allRows=source.filter(r=>r.factory===factory&&(r.date!==activeDate||r.shift!==activeShift)).sort((a,b)=>`${b.date||''}${b.createdAt||''}`.localeCompare(`${a.date||''}${a.createdAt||''}`));
    const filteredRows=allRows.filter(r=>{
      const recordDate=String(r.date||'');
      if(filter.from&&(!recordDate||recordDate<filter.from))return false;
      if(filter.to&&(!recordDate||recordDate>filter.to))return false;
      return true;
    });
    return {allRows,filteredRows,visibleRows:filteredRows.slice(0,limit)};
  }
  function renderHistory(factory,mine){
    const {allRows,filteredRows,visibleRows}=selectHistoryRows(records.filter(visibleRecord),factory,date(),shift(),historyFilter,HISTORY_RECORD_LIMIT);
    if(!allRows.length)return '';
    const groups=new Map();
    visibleRows.forEach(record=>{
      const key=`${record.date||'sem-data'}|${record.shift||'day'}`;
      if(!groups.has(key))groups.set(key,{key,label:formatHistoryLabel(record),rows:[]});
      groups.get(key).rows.push(record);
    });
    const groupMarkup=[...groups.values()].map(group=>{const groupKey=`history-group:${group.key}`;return `<details class="e086-loan-history-day" data-loan-disclosure-key="${esc(groupKey)}" ${disclosureAttr(groupKey,false)}><summary><span>${esc(group.label)}</span><small>${group.rows.length} ${group.rows.length===1?'movimentação':'movimentações'}</small></summary><div class="e086-loan-history-day__records">${group.rows.map(row=>renderLoanRow(factory,row,mine,{history:true})).join('')}</div></details>`;}).join('');
    const displayNote=filteredRows.length>HISTORY_RECORD_LIMIT
      ? `Exibindo os ${HISTORY_RECORD_LIMIT} registros mais recentes de ${filteredRows.length} encontrados no período. Ajuste as datas para consultar outros intervalos.`
      : `Exibindo ${visibleRows.length} ${visibleRows.length===1?'registro':'registros'} de ${filteredRows.length} encontrados no período.`;
    return `<details id="e086LoanHistoryDetails" class="e086-loan-requests e086-loan-history e086-loan-history-shell" data-loan-disclosure-key="history:root" ${historyExpanded?'open':''}>
      <summary class="e086-loan-history-shell__summary"><span class="e086-loan-history-shell__toggle" aria-hidden="true">${chevronIcon()}</span><span class="e086-loan-history-shell__summary-title">${loanIcon('inbox')}Histórico diário</span><span class="e086-loan-history-shell__summary-count">${allRows.length} ${allRows.length===1?'registro':'registros'} armazenados</span></summary>
      <div class="e086-loan-history-shell__content">
        <div class="e086-loan-history-filter" role="group" aria-label="Filtrar histórico por data"><label>Data inicial<input id="e086HistoryFrom" type="date" value="${esc(historyFilter.from)}" /></label><label>Data final<input id="e086HistoryTo" type="date" value="${esc(historyFilter.to)}" /></label><div class="e086-loan-history-filter__actions"><button type="button" class="e086-loan-button e086-loan-button--primary" data-apply-history-filter>Filtrar</button><button type="button" class="e086-loan-button" data-clear-history-filter>Limpar</button></div></div>
        <p id="e086HistoryFilterFeedback" class="e086-loan-history-feedback" role="status" aria-live="polite"></p>
        <div id="e086LoanHistoryScroll" class="e086-loan-history-scroll">${groupMarkup||'<div class="e086-loan-empty">Nenhuma movimentação encontrada no intervalo selecionado.</div>'}</div>
        <small class="e086-loan-history-note">${displayNote}</small>
      </div>
    </details>`;
  }
  function syncSelection(){
    const host=$('e029TransferBody');if(!host)return;
    for(const scope of host.querySelectorAll('.e086-loan-row,#e031LoanForm')){
      const isForm=scope.id==='e031LoanForm';if(isForm&&draft.mode!=='offer')continue;
      const row=isForm?null:records.find(r=>r.id===scope.dataset.loanId);
      const count=isForm?Number($('e031LoanQuantity')?.value):row?.count;
      const button=isForm?scope.querySelector('[type=submit]'):scope.querySelector('[data-loan-action=approve]');if(!button)continue;
      const check=scope.querySelector('[data-headcount-confirmation]');
      const choices=[...scope.querySelectorAll('[data-loan-employee],[data-offer-employee]')],selected=choices.filter(n=>n.checked).length;
      const summary=scope.querySelector('[data-loan-selection-count]');if(summary)summary.textContent=`${selected} de ${count} selecionados`;
      const limit=isForm?Number(scope.dataset.releaseLimit):Infinity;
      button.disabled=busy||!canActFor(state.operationalFactoryKey,loanSector())||!Number.isInteger(count)||count<1||count>limit||(check?!check.checked:selected!==count);
    }
  }
  function releasePayload(scope){return {employeeIds:[...scope.querySelectorAll('[data-loan-employee]:checked,[data-offer-employee]:checked')].map(n=>n.value),allocationMode:scope.querySelector('[data-headcount-confirmation]')?'headcount':'individual',releaseConfirmed:scope.querySelector('[data-headcount-confirmation]')?.checked===true};}
  function chooseSector(key){
    if(auth()?.role?.()==='factory')return;
    if(!MOCK_DATA[state.operationalFactoryKey]?.products[key])return;
    state.operationalProductKey=key;renderOperationalSelectors(false);renderOperationalDashboard();
    draft={mode:nodes(state.operationalFactoryKey).find(n=>n.key===key)?.m.employeesToLend>0?'offer':'request',partner:'',count:1,ids:[]};signature='';
  }
  function open(){signature='';historyExpanded=false;panelExpanded={inbox:false,create:false,requests:false};disclosureState.clear();const host=$('e029TransferBody');if(host)host.replaceChildren();draft.partner='';draft.ids=[];draft.mode=nodes(state.operationalFactoryKey).find(n=>n.key===loanSector())?.m.employeesToLend>0?'offer':'request';$('e029TransferDialog').showModal();render(state.operationalFactoryKey,true);}
  function reviewSector(event){const b=event.target.closest('[data-loan-review-sector]');if(!b||busy)return false;chooseSector(b.dataset.loanReviewSector);if(!$('e029TransferDialog').open)open();else{const inbox=$('e029TransferBody')?.querySelector('[data-loan-panel="inbox"]');if(inbox)inbox.dataset.expanded='true';panelExpanded.inbox=true;render(state.operationalFactoryKey,true);}$('e029TransferBody').scrollTop=0;return true;}
  function init(){
    const host=$('e029TransferBody');$('e030TransferDone').addEventListener('click',()=>$('e029TransferDialog').close());
    $('e036LoanNotice')?.addEventListener('click',reviewSector);
    host.addEventListener('input',e=>{if(e.target.id==='e030LoanActor')sessionStorage.setItem(window.FacchiniRuntime.storageKey('facchini.responsavel'),e.target.value.trim());if(e.target.id==='e031LoanQuantity'){draft.count=Number(e.target.value);const unit=e.target.parentElement?.querySelector('span');if(unit)unit.textContent=draft.count===1?'pessoa':'pessoas';syncSelection();}});
    host.addEventListener('change',e=>{
      if(e.target.id==='e031LoanSector'){chooseSector(e.target.value);render(state.operationalFactoryKey,true);}
      if(e.target.id==='e031LoanPartner'){draft.partner=e.target.value;draft.ids=[];render(state.operationalFactoryKey,true);}
      if(e.target.id==='e031LoanQuantity'){draft.count=Number(e.target.value);render(state.operationalFactoryKey,true);}
      if(e.target.matches('[data-offer-employee]'))draft.ids=[...host.querySelectorAll('[data-offer-employee]:checked')].map(n=>n.value);
      if(e.target.matches('[data-offer-employee],[data-loan-employee],[data-headcount-confirmation]'))syncSelection();
    });
    host.addEventListener('click',async e=>{
      if(reviewSector(e))return;
      const panelButton=e.target.closest('[data-loan-panel-toggle]');
      if(panelButton){
        const panel=panelButton.closest('[data-loan-panel]');
        if(!panel)return;
        const expanded=panel.dataset.expanded!=='false';
        const next=!expanded;
        const content=panel.querySelector('.e086-loan-panel__content');
        if(!next&&content?.contains(document.activeElement))panelButton.focus();
        panel.dataset.expanded=String(next);
        panelExpanded[panel.dataset.loanPanel]=next;
        if(content){content.inert=!next;if(next)content.removeAttribute('aria-hidden');else content.setAttribute('aria-hidden','true');}
        panelButton.setAttribute('aria-expanded',String(next));
        panelButton.setAttribute('aria-label',`${next?'Recolher':'Expandir'} ${panelButton.querySelector('.e086-loan-panel-toggle__label')?.textContent?.trim()||'bloco'}`);
        return;
      }
      const applyHistory=e.target.closest('[data-apply-history-filter]');
      if(applyHistory){
        const from=$('e086HistoryFrom')?.value||'',to=$('e086HistoryTo')?.value||'';
        const feedback=$('e086HistoryFilterFeedback');
        if(from&&to&&from>to){if(feedback)feedback.textContent='A data inicial deve ser anterior ou igual à data final.';return;}
        historyFilter={from,to};signature='';render(state.operationalFactoryKey,true);return;
      }
      const clearHistory=e.target.closest('[data-clear-history-filter]');
      if(clearHistory){historyFilter={from:'',to:''};signature='';render(state.operationalFactoryKey,true);return;}
      const mode=e.target.closest('[data-loan-mode]');if(mode){const createPanel=mode.closest('[data-loan-panel]');if(createPanel)createPanel.dataset.expanded='true';panelExpanded.create=true;draft={mode:mode.dataset.loanMode,partner:'',count:1,ids:[]};render(state.operationalFactoryKey,true);return;}
      const b=e.target.closest('[data-loan-action]');if(!b||busy)return;
      const row=b.closest('[data-loan-id]');await perform(b.dataset.loanAction,{id:row.dataset.loanId,...releasePayload(row)},b);
    });
    host.addEventListener('submit',async e=>{if(e.target.id!=='e031LoanForm')return;e.preventDefault();if(busy)return;const donor=draft.mode==='offer';await perform(draft.mode,{factory:state.operationalFactoryKey,from:donor?loanSector():draft.partner,to:donor?draft.partner:loanSector(),count:Number($('e031LoanQuantity').value),...releasePayload(e.target)},e.target.querySelector('[type=submit]'));});
    window.addEventListener('storage',e=>{if(e.key===KEY&&!window.FacchiniShared?.authenticated()){try{records=window.FacchiniRuntime.unpackRows(JSON.parse(e.newValue||'[]'));refresh();}catch{}}});
    $('e029TransferDialog').addEventListener('close',()=>{signature='';});
    dailyScope=`${date()}|${shift()}`;
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshIfDailyScopeChanged();scheduleDailyRollover();}});
    scheduleDailyRollover();
    document.addEventListener('facchini:sync-error',()=>{const node=$('e030SyncStatus');if(node){node.hidden=false;node.textContent='Conexão indisponível';}});
  }
  async function perform(action,payload,button){
    busy=true;button.disabled=true;const actor=$('e030LoanActor')?.value.trim()||'';
    try{await mutate(action,{...payload,actor});if(actor)sessionStorage.setItem(window.FacchiniRuntime.storageKey('facchini.responsavel'),actor);draft.ids=[];signature='';busy=false;render(state.operationalFactoryKey,true);showToast(action==='offer'?'Equipe disponibilizada para aceite do receptor.':action==='approve'?'Apoio liberado. Efetivo atualizado nos dois setores.':action==='return'?'Devolução registrada.':'Pedido atualizado.');}
    catch(e){const node=$('e030LoanFeedback');if(node){node.textContent=e.message;node.dataset.status='error';node.scrollIntoView({block:'nearest'});}button.disabled=false;}finally{busy=false;syncSelection();}
  }
  window.FacchiniLoans={render,refresh,effective,eligible,nodes,candidatePairs,mutate,open,replaceFromShared,records:()=>structuredClone(records.filter(visibleRecord)),requiredSkill,headcountAvailable,quantity};
  document.addEventListener('DOMContentLoaded',init,{once:true});
})();
