/* E031 | Cadastros: esquema v1 compatível; importação validada e alterações rastreáveis. */
(()=>{
  'use strict';
  const KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.mestres-processos.v1'), $=id=>document.getElementById(id);
  const norm=s=>String(s??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const routeId=(f,p)=>JSON.stringify([String(f),String(p)]),now=()=>new Date().toISOString();
  const today=()=>window.FacchiniManualProduction.today();
  const empty=()=>({version:1,routings:{},employees:[],factories:[],deletedFactories:[],deletedRoutings:[],sectors:[],roles:[],users:[{user:'gerencial',role:'admin',factoryKey:null,sectorKey:null,enabled:true},{user:'processos',role:'processes',factoryKey:null,sectorKey:null,enabled:true}]});
  let cache=empty(),initialized=false,stage=null,loadRevision=0,renderedKey='',editingRouting='',pendingDeletion=null;
  const labels={factories:'Fábricas',sectors:'Setores',roles:'Cargos',employees:'Colaboradores',routings:'Tempos de roteiro'};
  const routingEmptyIcon='<svg class="e074-routing-empty-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h6"/></svg>';
  const emptyState=(title,detail,icon='▤')=>`<div class="e073-empty-state" role="status"><span class="e073-empty-icon" aria-hidden="true">${icon}</span><strong>${escape(title)}</strong><p>${escape(detail)}</p></div>`;
  const schemas={
    factories:['FABRICA_CODIGO','FABRICA_NOME','USUARIO_OPERACIONAL'],
    sectors:['FABRICA_CODIGO','SETOR_CODIGO','SETOR_NOME','HABILIDADE_EXIGIDA','LINHA_CODIGO'],
    roles:['CARGO_CODIGO','CARGO_NOME'],
    employees:['MATRICULA','NOME','FABRICA_CODIGO','SETOR_CODIGO','CARGO_CODIGO','TURNO','SITUACAO','HABILIDADES','QUALIFICACAO','PRESENTE_HOJE'],
    routings:['FABRICA_CODIGO','PRODUTO_CODIGO','PRODUTO_NOME','SETOR_CODIGO','TEMPO_MIN_HOMEM','META_DIARIA','PRESENTES','REGISTRADOS']
  };
  const requiredImportColumns={
    factories:['FABRICA_CODIGO','FABRICA_NOME'],
    sectors:['FABRICA_CODIGO','SETOR_CODIGO','SETOR_NOME'],
    roles:['CARGO_CODIGO','CARGO_NOME'],
    employees:['MATRICULA','NOME','FABRICA_CODIGO','SETOR_CODIGO','TURNO'],
    routings:['FABRICA_CODIGO','PRODUTO_CODIGO','TEMPO_MIN_HOMEM']
  };
  // Examples and guidance are aligned to validateImport; required columns are shared.
  const importGuidance={
    FABRICA_CODIGO:['P1','Código da fábrica existente ou nova; manter formato e zeros à esquerda.'],
    FABRICA_NOME:['Unidade 1','Nome descritivo da unidade industrial.'],
    USUARIO_OPERACIONAL:['fabrica1','Opcional. Se informado, use fabrica1, fabrica2, etc.'],
    SETOR_CODIGO:['MONT01','Código do setor. Precisa ser único dentro da fábrica.'],
    SETOR_NOME:['Montagem','Descrição do setor vinculado à fábrica informada.'],
    HABILIDADE_EXIGIDA:['montagem','Opcional: geral, pintura, solda ou montagem.'],
    LINHA_CODIGO:['LIN01','Opcional: código da linha/produto vinculada ao setor.'],
    CARGO_CODIGO:['CARGO01','Código único do cargo.'],
    CARGO_NOME:['Operador','Descrição do cargo.'],
    MATRICULA:['000123','Identificador do colaborador; manter como texto, com zeros à esquerda.'],
    NOME:['Colaborador exemplo','Nome do colaborador.'],
    TURNO:['Diurno','Diurno ou Noturno.'],
    SITUACAO:['Ativo','Opcional: Ativo ou Inativo; padrão Ativo.'],
    HABILIDADES:['montagem|solda','Opcional: lista separada por | (geral, pintura, solda, montagem).'],
    QUALIFICACAO:['habilitado','Opcional: habilitado, multifuncional, referencia ou treinamento.'],
    PRESENTE_HOJE:['Sim','Opcional: Sim, Não ou vazio (sem informação de presença).'],
    PRODUTO_CODIGO:['0356202501','Código do produto; manter como texto, com zeros à esquerda.'],
    PRODUTO_NOME:['Produto exemplo','Obrigatório ao importar um produto ainda não cadastrado.'],
    TEMPO_MIN_HOMEM:['278,5','Minutos-homem por unidade; maior que 0 e até 100.000.'],
    META_DIARIA:['10','Opcional: meta inteira entre 0 e 999 unidades.'],
    PRESENTES:['7','Opcional: inteiro de 0 a 999; não pode exceder Registrados.'],
    REGISTRADOS:['8','Opcional: inteiro de 0 a 999 pessoas.']
  };
  function renderImportSchema(kind){
    const target=$('e030ImportSchema'),fields=schemas[kind]||[];
    if(!target)return;
    const summary=$('e078MasterSchemaSummary');
    if(summary)summary.textContent=`Consultar as ${fields.length} colunas e como preenchê-las`;
    const scroll=document.createElement('div');scroll.className='e010-import-guide__scroll';
    const table=document.createElement('table'),thead=document.createElement('thead'),headRow=document.createElement('tr');
    for(const label of ['Coluna','Exemplo','O que informar']){const th=document.createElement('th');th.textContent=label;headRow.append(th);}
    thead.append(headRow);table.append(thead);
    const tbody=document.createElement('tbody');
    for(const field of fields){
      const [example,description]=importGuidance[field]||['—','Conforme o modelo do cadastro.'];
      const row=document.createElement('tr');const name=document.createElement('th');name.scope='row';
      const code=document.createElement('code');code.textContent=field;name.append(code);
      const exampleCell=document.createElement('td');exampleCell.textContent=example;
      const descriptionCell=document.createElement('td');
      descriptionCell.textContent=description+(requiredImportColumns[kind]?.includes(field)?' (Obrigatória)':'');
      row.append(name,exampleCell,descriptionCell);tbody.append(row);
    }
    table.append(tbody);scroll.append(table);
    const notice=document.createElement('p');notice.className='e078-schema-note';
    notice.textContent=kind==='employees'
      ? 'Importe fábricas, setores e cargos antes dos colaboradores. Códigos e matrículas são textos; habilitações e vínculos devem existir.'
      :kind==='routings'
      ? 'A fábrica precisa existir. PRODUTO_NOME é necessário para produto novo. Os campos de equipe e meta são opcionais; não criam produção realizada.'
      :'Campos indicados como obrigatórios devem estar preenchidos. Os demais respeitam as regras exibidas acima; registros não listados no arquivo são preservados.';
    target.replaceChildren(scroll,notice);
  }
  const structureFilterConfig={
    factories:{label:'Buscar fábrica',placeholder:'Código, nome ou usuário operacional',fields:[['all','Todos os campos'],['code','Código'],['name','Nome'],['login','Usuário operacional']]},
    sectors:{label:'Buscar setor',placeholder:'Código, nome, fábrica, habilidade ou linha',fields:[['all','Todos os campos'],['code','Código'],['name','Nome do setor'],['factory','Fábrica'],['skill','Habilidade'],['line','Linha / vínculo']]},
    roles:{label:'Buscar cargo',placeholder:'Código ou nome do cargo',fields:[['all','Todos os campos'],['code','Código'],['name','Cargo']]}
  };
  const permitted=()=>window.FacchiniE013Auth?.role?.()==='processes';
  const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
  const escape=x=>escapeMarkup(x);
  function normalizeStore(v){return v&&v.version===1&&Array.isArray(v.employees)&&v.routings&&typeof v.routings==='object'?{...empty(),...v}:empty();}
  function read(){
    let stored=null;
    try{stored=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}
    // E072: a base nova não cria exemplos. Limpa somente registros legados
    // inequivocamente marcados como exemplos, preservando cadastros reais.
    cache=normalizeStore(stored);
    const clean=structuredClone(cache);
    for(const kind of ['employees','sectors','roles'])clean[kind]=clean[kind].filter(row=>row.example!==true && !(kind==='employees' && String(row.id||'').startsWith('e050-demo-')));
    if(!clean.users.some(row=>row.user==='gerencial'&&row.role==='admin')){
      clean.users=clean.users.map(row=>row.user==='admin'&&row.role==='admin'?{...row,user:'gerencial'}:row);
    }
    for(const [id,row] of Object.entries(clean.routings))if(row.example===true)delete clean.routings[id];
    clean.users=clean.users.filter(row=>row.example!==true&&
      !(row.user==='fabrica'&&row.role==='factory'&&row.factoryKey==='P1'&&row.sectorKey==='FURGAO_ALUMINIO'&&!row.passwordHash));
    if(JSON.stringify(clean)!==JSON.stringify(cache)){
      try{
        if(!localStorage.getItem(KEY+'.backup-antes-e072'))localStorage.setItem(KEY+'.backup-antes-e072',JSON.stringify(cache));
        localStorage.setItem(KEY,JSON.stringify(clean));
      }catch(error){console.warn('Não foi possível salvar o saneamento local; os registros reais continuam preservados.',error);}
      cache=clean;
    }
    applyCatalog();
  }
  function replaceFromShared(master){cache=normalizeStore(structuredClone(master));applyCatalog();}
  async function save(next){
    if(!permitted())throw Error('Seu perfil não permite alterar cadastros.');
    const active=window.FacchiniLoans?.records().filter(r=>r.status==='approved'&&r.date===today())||[];
    for(const id of active.flatMap(r=>r.employeeIds)){
      const old=cache.employees.find(e=>e.id===id),value=next.employees.find(e=>e.id===id);
      const protectedFields=['factory','line','shift','status','qualification','present','presenceDate','skills'];
      if(!value||old&&protectedFields.some(k=>JSON.stringify(old[k])!==JSON.stringify(value[k])))throw Error('Registre a devolução antes de alterar a disponibilidade de um colaborador emprestado.');
    }
    next={...next,updatedAt:now()};
    if(window.FacchiniShared?.authenticated())await window.FacchiniShared.saveMaster(next);
    else{localStorage.setItem(KEY,JSON.stringify(next));cache=next;applyCatalog();window.FacchiniE013Auth?.refreshAccountAccess?.();window.FacchiniLoans?.refresh?.();}
  }
  function factories(){const removed=new Set(cache.deletedFactories||[]),map=new Map(Object.entries(MOCK_DATA).filter(([code])=>!removed.has(code)).map(([code,f])=>[code,{code,name:typeof formatFactoryLabel==='function'?formatFactoryLabel(f.label):f.label}]));for(const f of cache.factories)if(!removed.has(f.code))map.set(f.code,{...f,name:typeof formatFactoryLabel==='function'?formatFactoryLabel(f.name):f.name});return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}));}
  function sectors(factory){
    const map=new Map(Object.entries(MOCK_DATA[factory]?.products||{}).map(([code,p])=>[code,{code,name:p.sector||p.label,factory,lineKey:code,requiredSkill:inferSkill(p.sector)}]));
    for(const s of cache.sectors.filter(s=>s.factory===factory)){if(s.lineKey&&s.lineKey!==s.code)map.delete(s.lineKey);map.set(s.code,s);}
    return [...map.values()];
  }
  function sector(factory,code){return sectors(factory).find(s=>s.code===code||s.lineKey===code);}
  function inferSkill(label){const v=norm(label);return v.includes('pint')?'pintura':v.includes('sold')?'solda':v.includes('mont')?'montagem':'geral';}
  function lineFor(factory,code){return sector(factory,code)?.lineKey||code;}
  function roleName(code){return cache.roles.find(r=>r.code===code)?.name||code||'Não informado';}
  function applyCatalog(){
    for(const code of cache.deletedFactories||[])if(Object.prototype.hasOwnProperty.call(MOCK_DATA,code))delete MOCK_DATA[code];
    for(const factory of Object.values(MOCK_DATA))for(const product of Object.values(factory.products||{}))if(product.e030ReferenceMinutes!==undefined)product.standardManMinutesPerUnit=product.e030ReferenceMinutes;
    for(const f of cache.factories){if((cache.deletedFactories||[]).includes(f.code))continue;if(!MOCK_DATA[f.code])MOCK_DATA[f.code]={label:f.name,products:{}};else MOCK_DATA[f.code].label=f.name;}
    for(const [id,r] of Object.entries(cache.routings)){
      let f,p;try{[f,p]=JSON.parse(id);}catch{continue;}
      if(!MOCK_DATA[f])continue;
      const found=MOCK_DATA[f].products[p];
      if(!found){MOCK_DATA[f].products[p]={label:r.label||p,sector:sector(f,r.sector)?.name||r.sector||p,goal:r.goal||0,presentEmployees:r.present||0,registeredEmployees:r.registered||0,monthProduction:0,yearProduction:0,productiveDaysYTD:0,shiftStart:'07:00',shiftMinutes:468,standardManMinutesPerUnit:r.minutes,e030ReferenceMinutes:r.minutes};}
      const product=MOCK_DATA[f].products[p];
      if(product.e030ReferenceMinutes===undefined)product.e030ReferenceMinutes=product.standardManMinutesPerUnit;
      product.standardManMinutesPerUnit=r.minutes;
      if(r.sector){product.e030SectorCode=r.sector;product.sector=sector(f,r.sector)?.name||r.sector;}
      // Só propagar os campos gerais quando o editor completo E057 os modificou.
      // Isto preserva metas e efetivos já controlados por outros fluxos nos roteiros antigos.
      if(r.e057MetaEdited===true){
        if(typeof r.label==='string')product.label=r.label;
        for(const [field,target] of [['goal','goal'],['present','presentEmployees'],['registered','registeredEmployees']]){
          if(Number.isSafeInteger(r[field])&&r[field]>=0)product[target]=r[field];
        }
      }
    }
    for(const id of cache.deletedRoutings||[]){
      try{const [f,product]=JSON.parse(id);if(MOCK_DATA[f]?.products)delete MOCK_DATA[f].products[product];}catch{}
    }
  }
  function select(id,rows,placeholder){const n=$(id);if(!n)return;const value=n.value;n.replaceChildren();if(placeholder){const o=new Option(placeholder,'');n.add(o);}for(const [code,name] of rows)n.add(new Option(name,code));if([...n.options].some(o=>o.value===value))n.value=value;}
  const factoryOpts=()=>factories().map(f=>[f.code,f.name]);
  function fillStaffLines(value){select('e028StaffLine',sectors($('e028StaffFactory').value).map(s=>[s.code,s.name]));if(value)$('e028StaffLine').value=sector($('e028StaffFactory').value,value)?.code||value;}
  function filterSectors(){const f=$('e028StaffFilterFactory').value;const rows=!f?[]:sectors(f).map(s=>[s.code,s.name]);select('e029StaffFilterSector',[['','Todos os setores'],...rows]);}
  function refreshStructureFilters(){
    const kind=$('e030StructureKind').value,config=structureFilterConfig[kind];
    if(!config)return;
    select('e047StructureFilterField',config.fields);
    $('e047StructureSearchLabel').firstChild.textContent=config.label;
    $('e047StructureSearch').placeholder=config.placeholder;
  }
  function refreshSelects(){
    select('e028RoutingFactory',[['all','Todas as fábricas'],...factoryOpts()]);
    for(const id of ['e028StaffFactory','e030StructureFactory'])select(id,factoryOpts());
    select('e028StaffFilterFactory',[['','Todas as fábricas'],...factoryOpts()]);
    select('e030StaffRole',cache.roles.map(r=>[r.code,r.name]),'Não informado');fillStaffLines();filterSectors();refreshStructureFilters();
  }
  // Confirmacoes breves sao unificadas como aviso inferior central; erros continuam junto aos campos.
  function message(id,text,status='ok'){
    const node=$(id);
    if(node){node.textContent=status==='error'?text:'';node.dataset.status=status;}
    if(text&&status!=='error'&&typeof showToast==='function')showToast(text);
  }
  function renderRoutings(){
    const f=$('e028RoutingFactory').value||'all',q=norm($('e028RoutingSearch').value);
    const factoriesToShow=f==='all'?factories().map(x=>x.code):[f];
    const rows=factoriesToShow.flatMap(factory=>Object.entries(MOCK_DATA[factory]?.products||{})
      .filter(([key,p])=>!q||norm([key,p.label,p.sector,MOCK_DATA[factory]?.label||factory,p.goal,p.presentEmployees,p.registeredEmployees].join(' ')).includes(q))
      .map(([key,p])=>({factory,key,product:p})));
    $('e028RoutingRows').innerHTML=rows.map(({factory,key,product:p})=>{
      const id=routeId(factory,key),r=cache.routings[id],minutes=r?.minutes??p.standardManMinutesPerUnit;
      const goal=Number(r?.e057MetaEdited?r.goal:p.goal??r?.goal??0),present=Number(r?.e057MetaEdited?r.present:p.presentEmployees??r?.present??0),registered=Number(r?.e057MetaEdited?r.registered:p.registeredEmployees??r?.registered??0);
      const formatted=Number(minutes).toLocaleString('pt-BR',{maximumFractionDigits:2,minimumFractionDigits:0});
      return `<tr data-product="${escape(key)}" data-factory="${escape(factory)}" class="e057-routing-table-row">
        <td class="e050-product-identity"><strong>${escape(p.label)}</strong><small>${escape(key)}</small></td>
        <td><strong>${escape(p.sector)}</strong><small>${escape(p.e030SectorCode||key)}</small></td>
        <td><strong>${escape(MOCK_DATA[factory]?.label||factory)}</strong><small>${escape(factory)}</small></td>
        <td><strong>${escape(String(goal))}</strong><small>unidades / dia</small></td>
        <td><strong>${escape(String(present))}</strong><small>${escape(String(registered))} registrados</small></td>
        <td class="e050-routing-value"><div class="e050-routing-display"><strong>${escape(formatted)}</strong><span>min-h / un.</span></div></td>
        <td class="e028-table-actions"><div class="e050-row-buttons"><button type="button" class="e050-row-button e050-edit" data-action="edit" aria-haspopup="dialog" aria-controls="e038RoutingDialog" aria-label="Editar roteiro de ${escape(p.label)}">Editar</button><button type="button" class="e050-row-button e050-delete" data-action="delete" aria-label="Excluir tempo de ${escape(p.label)}">Excluir</button></div></td></tr>`;
    }).join('')||`<tr><td colspan="7" class="e028-table-empty">${emptyState('Nenhum tempo de roteiro cadastrado','Cadastre ou importe fábricas, setores e tempos de roteiro para preencher esta lista.',routingEmptyIcon)}</td></tr>`;
    requestAnimationFrame(sizeRoutingViewport);
  }
  function sizeRoutingViewport(){
    const panel=$('e028RoutingPanel'),shell=panel?.querySelector('.e028-table-shell');
    if(!shell||panel.hidden)return;
    const header=shell.querySelector('thead').getBoundingClientRect().height;
    const rows=[...$('e028RoutingRows').rows].slice(0,5);
    const height=rows.reduce((sum,row)=>sum+row.getBoundingClientRect().height,0);
    const border=parseFloat(getComputedStyle(shell).borderTopWidth)+parseFloat(getComputedStyle(shell).borderBottomWidth);
    const horizontal=Math.max(0,shell.offsetHeight-shell.clientHeight-border);
    if(header&&height)shell.style.setProperty('--routing-viewport-height',Math.ceil(header+height+border+horizontal)+'px');
  }

  function renderStaff({expandList=false}={}){
    const rawFactory=$('e028StaffFilterFactory').value,rawSector=$('e029StaffFilterSector').value;
    const f=rawFactory||'all',s=rawSector||'all',q=norm($('e028StaffSearch').value);
    const all=cache.employees.filter(e=>f==='all'||e.factory===f),rows=all.filter(e=>(s==='all'||e.line===s||sector(e.factory,e.line)?.code===s)&&(!q||norm(e.name+' '+e.code+' '+roleName(e.roleCode)).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    $('e028StaffRows').innerHTML=rows.map(e=>`<tr data-staff-id="${escape(e.id)}"><td><strong>${escape(e.name)}</strong><small>${escape(e.code)}</small></td><td>${escape(typeof formatFactoryLabel==='function'?formatFactoryLabel(MOCK_DATA[e.factory]?.label||e.factory):MOCK_DATA[e.factory]?.label||e.factory)}<small>${escape(sector(e.factory,e.line)?.name||e.line)}</small></td><td>${escape(roleName(e.roleCode))}</td><td>${e.shift==='night'?'Noturno':'Diurno'}</td><td>${escape((e.skills||[]).join(' · ')||'Não informadas')}</td><td><span class="e028-status-pill ${e.status==='active'?'e028-status-pill--filled':''}">${e.status==='active'?'Ativo':'Inativo'}</span><small>${e.presenceDate===today()?(e.present===true?'Presente hoje':e.present===false?'Ausente hoje':'Presença não informada'):'Presença não informada'}</small></td><td class="e028-table-actions"><button data-action="edit" type="button">Editar</button><button data-action="delete" type="button">Excluir</button></td></tr>`).join('')||`<tr><td colspan="7" class="e028-table-empty">${emptyState('Nenhum colaborador cadastrado','Cadastre ou importe colaboradores e vincule cada pessoa a uma fábrica e um setor.')}</td></tr>`;
    $('e029StaffOverviewCount').textContent=`${all.filter(e=>e.status==='active').length} ativos · ${all.length} cadastrados`;
    const staffListCount=$('e054StaffListCount');if(staffListCount)staffListCount.textContent=`${rows.length} ${rows.length===1?'colaborador':'colaboradores'}`;
    const mapDetails=$('e029StaffOverview');
    const forceOpen=f!=='all'||s!=='all'||!!q;
    const mapWasOpen=!!mapDetails?.open;
    // E045: árvore por fábrica > setor; limita visualização de pessoas e preserva filtro da tabela.
    const openBefore=new Set([...$('e029StaffSummary').querySelectorAll('details[open]')].map(x=>x.dataset.treeKey));
    const listed=factories();
    $('e029StaffSummary').innerHTML=listed.map(factory=>{
      const staff=cache.employees.filter(e=>e.factory===factory.code);
      const active=staff.filter(e=>e.status==='active').length;
      const groups=new Map();
      for(const member of staff){const sectorCode=sector(member.factory,member.line)?.code||member.line;
        if(!groups.has(sectorCode))groups.set(sectorCode,[]);
        groups.get(sectorCode).push(member);
      }
      const factoryKey='f:'+factory.code;
      const sectorMarkup=[...groups].sort((a,b)=>String(sector(factory.code,a[0])?.name||a[0]).localeCompare(String(sector(factory.code,b[0])?.name||b[0]),'pt-BR')).map(([code,employees])=>{
        const key='s:'+factory.code+':'+code;
        const activePeople=employees.filter(e=>e.status==='active').length;
        const day=employees.filter(e=>e.status==='active'&&e.shift!=='night').length;
        const night=employees.filter(e=>e.status==='active'&&e.shift==='night').length;
        const preview=employees.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).slice(0,6);
        return `<details class="e045-tree-sector" data-tree-key="${escape(key)}" data-selected="${f===factory.code&&s===code}" ${((s!=='all'&&f===factory.code&&String(code)===String(s))||openBefore.has(key))?'open':''}>
          <summary><span class="e045-tree-branch" aria-hidden="true">└</span><strong>${escape(sector(factory.code,code)?.name||code)}</strong><small>${activePeople} ativos · ${employees.length} cadastrados</small><span class="e045-tree-chevron" aria-hidden="true">⌄</span></summary>
          <div class="e045-tree-sector-content"><div class="e045-tree-shifts"><span>Diurno: <strong>${day}</strong></span><span>Noturno: <strong>${night}</strong></span></div>
            <ul class="e045-tree-people">${preview.map(person=>`<li><span>${escape(person.name)}</span><small>${escape(person.code)} · ${person.status==='active'?'Ativo':'Inativo'}</small></li>`).join('')}</ul>
            ${employees.length>6?`<p class="e045-tree-more">Mais ${employees.length-6} cadastrados. Use o filtro para visualizar a lista completa.</p>`:''}
            
          </div>
        </details>`;
      }).join('');
      return `<details class="e045-tree-factory" data-tree-key="${escape(factoryKey)}" data-selected="${f===factory.code}" ${(forceOpen&&f!=='all'&&factory.code===f)||openBefore.has(factoryKey)?'open':''}>
        <summary><span class="e045-tree-factory-icon" aria-hidden="true">▦</span><strong>${escape(factory.name)}</strong><span class="e045-tree-count">${active} ativos / ${staff.length} cadastrados</span><span class="e045-tree-chevron" aria-hidden="true">⌄</span></summary>
        <div class="e045-tree-sector-list">${sectorMarkup||'<p class="e045-tree-empty">Nenhum colaborador vinculado a esta fábrica.</p>'}</div>
      </details>`;
    }).join('')||emptyState('Nenhum colaborador para mapear','Cadastre ou importe fábricas, setores e colaboradores para visualizar a distribuição por setor.');
    if(mapDetails)mapDetails.open=forceOpen||mapWasOpen;
    if(expandList)$('e054StaffList').open=true;

  }
  // A selecao na propria arvore controla a listagem, sem botoes intermediarios.
  function selectStaffFromTree(factoryCode,sectorCode=''){
    const factory=$('e028StaffFilterFactory');
    factory.value=factoryCode;
    filterSectors();
    $('e029StaffFilterSector').value=sectorCode;
    $('e028StaffSearch').value='';
    renderStaff({expandList:true});
  }
  function clearStaffFilters(){
    $('e028StaffFilterFactory').value='';
    filterSectors();
    $('e029StaffFilterSector').value='';
    $('e028StaffSearch').value='';
    // Restaurar o estado inicial inclui recolher os tres agrupamentos.
    $('e029StaffOverview').open=false;
    $('e054StaffList').open=false;
    $('e031Organization').open=false;
    $('e029StaffSummary').querySelectorAll('details[open]').forEach(detail=>{detail.open=false;});
    renderStaff();
  }
  function resetForm(){ $('e028StaffForm').reset();$('e028StaffEditingId').value='';$('e028StaffFormTitle').textContent='Cadastrar colaborador';fillStaffLines();$('e044AddStaff')?.setAttribute('aria-expanded',String($('e045StaffDrawer').open));}
  function openStaffDrawer(editing=false){
    const drawer=$('e045StaffDrawer');
    $('e045StaffDrawerTitle').textContent=editing?'Editar colaborador':'Adicionar colaborador';
    window.FacchiniE047Drawers?.open(drawer) || (!drawer.open && drawer.showModal());
    $('e044AddStaff')?.setAttribute('aria-expanded','true');
    window.requestAnimationFrame(()=>$('e028StaffCode')?.focus({preventScroll:true}));
  }
  function closeStaffDrawer(){const drawer=$('e045StaffDrawer');window.FacchiniE047Drawers?.close(drawer);$('e044AddStaff')?.setAttribute('aria-expanded','false');}
  function editStaff(id){
    const e=cache.employees.find(e=>e.id===id);if(!e)return;
    $('e028StaffEditingId').value=e.id;for(const [field,key] of [['Code','code'],['Name','name'],['Factory','factory'],['Shift','shift'],['Status','status']])$('e028Staff'+field).value=e[key];
    fillStaffLines(e.line);$('e029StaffQualification').value=e.qualification||'unspecified';$('e030StaffRole').value=e.roleCode||'';
    $('e030StaffPresence').value=e.presenceDate===today()?(e.present===true?'yes':e.present===false?'no':''):'';
    document.querySelectorAll('[name="skill"]').forEach(n=>n.checked=(e.skills||[]).includes(n.value));$('e028StaffFormTitle').textContent='Editar colaborador';openStaffDrawer(true);
  }
  async function submitStaff(event){
    event.preventDefault();const next=structuredClone(cache),id=$('e028StaffEditingId').value;
    const e={id:id||uid(),code:$('e028StaffCode').value.trim(),name:$('e028StaffName').value.trim(),factory:$('e028StaffFactory').value,line:$('e028StaffLine').value,roleCode:$('e030StaffRole').value,shift:$('e028StaffShift').value,status:$('e028StaffStatus').value,qualification:$('e029StaffQualification').value,skills:[...document.querySelectorAll('[name="skill"]:checked')].map(n=>n.value),present:$('e030StaffPresence').value===''?null:$('e030StaffPresence').value==='yes',presenceDate:today(),updatedAt:now()};
    try{if(!e.code||!e.name||!sector(e.factory,e.line))throw Error('Preencha os campos e escolha um setor válido.');if(next.employees.some(p=>p.id!==id&&p.factory===e.factory&&norm(p.code)===norm(e.code)))throw Error('Matrícula já cadastrada nesta fábrica.');const at=next.employees.findIndex(p=>p.id===id);if(at<0)next.employees.push(e);else next.employees[at]=e;await save(next);render();closeStaffDrawer();resetForm();message('e028StaffFeedback','Colaborador salvo.');}catch(e){message('e028StaffFeedback',e.message,'error');}
  }
  function structureVisibility(){
    const kind=$('e030StructureKind').value;
    $('e030StructureLoginLabel').hidden=true;
    $('e030StructureFactoryLabel').hidden=kind!=='sectors';
    $('e030StructureSkillLabel').hidden=kind!=='sectors';
    $('e046StructureCreate').textContent=kind==='factories'?'Salvar fábrica':kind==='sectors'?'Salvar setor':'Salvar cargo';
    $('e047OpenStructure').textContent=kind==='factories'?'Adicionar fábrica':kind==='sectors'?'Adicionar setor':'Adicionar cargo';
    $('e047StructureKindView').value=kind;
    $('e030StructureCode').value='';$('e030StructureName').value='';$('e047StructureEditing').value='';
    refreshStructureFilters();
    renderStructure();
  }
  function structureFilterData(kind,row){
    return {
      code:String(row.code||''),
      name:String(row.name||''),
      login:String(row.login||''),
      factory:String(kind==='sectors'?(typeof formatFactoryLabel==='function'?formatFactoryLabel(MOCK_DATA[row.factory]?.label||row.factory):MOCK_DATA[row.factory]?.label||row.factory):''),
      skill:String(row.requiredSkill||''),
      line:String(row.lineKey||row.code||'')
    };
  }
  function renderStructure(){
    const kind=$('e030StructureKind').value,field=$('e047StructureFilterField').value||'all',q=norm($('e047StructureSearch').value);
    let rows=kind==='factories'?factories():kind==='sectors'?factories().flatMap(f=>sectors(f.code)):cache.roles;
    rows=rows.filter(row=>{
      if(!q)return true;
      const data=structureFilterData(kind,row);
      return field==='all'?Object.values(data).some(value=>norm(value).includes(q)):norm(data[field]||'').includes(q);
    });
    const head=$('e030StructurePanel')?.querySelector('thead tr');
    if(head)head.innerHTML=kind==='factories'
      ?'<th>Código</th><th>Fábrica</th><th>Usuário operacional</th><th>Ações</th>'
      :kind==='sectors'
        ?'<th>Código</th><th>Setor</th><th>Fábrica</th><th>Habilidade / linha</th><th>Ações</th>'
        :'<th>Código</th><th>Cargo</th><th>Aplicação</th><th>Ações</th>';
    $('e030StructureRows').innerHTML=rows.map(r=>{
      if(kind==='factories')return `<tr data-structure-code="${escape(r.code)}" data-structure-factory="${escape(r.factory||'')}"><td><strong>${escape(r.code)}</strong></td><td class="e046-structure-name"><strong>${escape(r.name)}</strong></td><td>${escape(r.login||'Sem acesso operacional vinculado')}</td><td class="e028-table-actions"><div class="e046-row-actions"><button class="e030-button" type="button" data-edit-structure="${escape(r.code)}" data-factory="${escape(r.factory||'')}">Editar</button><button class="e030-button e046-table-danger" type="button" data-delete-factory="${escape(r.code)}" aria-label="Excluir fábrica ${escape(r.name)}">Excluir</button></div></td></tr>`;
      if(kind==='sectors')return `<tr data-structure-code="${escape(r.code)}" data-structure-factory="${escape(r.factory||'')}"><td><strong>${escape(r.code)}</strong></td><td class="e046-structure-name"><strong>${escape(r.name)}</strong></td><td><strong>${escape(typeof formatFactoryLabel==='function'?formatFactoryLabel(MOCK_DATA[r.factory]?.label||r.factory):MOCK_DATA[r.factory]?.label||r.factory)}</strong><small>${escape(r.factory||'')}</small></td><td>${escape(r.requiredSkill||'Sem habilidade definida')}<small>${escape(r.lineKey||r.code)}</small></td><td class="e028-table-actions"><div class="e046-row-actions"><button class="e030-button" type="button" data-edit-structure="${escape(r.code)}" data-factory="${escape(r.factory||'')}">Editar</button><button class="e030-button e046-table-danger" type="button" data-delete-structure="${escape(r.code)}" aria-label="Excluir setor ${escape(r.name)}">Excluir</button></div></td></tr>`;
      return `<tr data-structure-code="${escape(r.code)}" data-structure-factory="${escape(r.factory||'')}"><td><strong>${escape(r.code)}</strong></td><td class="e046-structure-name"><strong>${escape(r.name)}</strong></td><td>Cargo utilizado na composição de colaboradores e filtros operacionais.</td><td class="e028-table-actions"><div class="e046-row-actions"><button class="e030-button" type="button" data-edit-structure="${escape(r.code)}" data-factory="${escape(r.factory||'')}">Editar</button><button class="e030-button e046-table-danger" type="button" data-delete-structure="${escape(r.code)}" aria-label="Excluir cargo ${escape(r.name)}">Excluir</button></div></td></tr>`;
    }).join('')||`<tr><td colspan="${kind==='sectors'?5:4}" class="e028-table-empty">${emptyState('Nenhum cadastro encontrado','Cadastre ou importe os registros de fábricas, setores e cargos para preencher esta lista.')}</td></tr>`;
  }
  function closeStructureDrawer(){window.FacchiniE047Drawers?.close('e047StructureDrawer');}
  function openStructureDrawer(editing=null){
    const kind=$('e030StructureKind').value;
    const dialog=$('e047StructureDrawer');
    $('e047StructureDrawerFeedback').textContent='';
    $('e047StructureEditing').value=editing?.code||'';
    $('e030StructureCode').value=editing?.code||'';
    $('e030StructureName').value=editing?.name||'';
    $('e030StructureCode').readOnly=Boolean(editing&&kind!=='factories');
    if(editing?.factory)$('e030StructureFactory').value=editing.factory;
    if(editing?.requiredSkill)$('e030StructureSkill').value=editing.requiredSkill;
    $('e047StructureDrawerTitle').textContent=(editing?'Editar ':'Adicionar ')+(kind==='factories'?'fábrica':kind==='sectors'?'setor':'cargo');
    $('e046StructureCreate').textContent=kind==='factories'?'Salvar fábrica':kind==='sectors'?'Salvar setor':'Salvar cargo';
    window.FacchiniE047Drawers?.open(dialog);
    requestAnimationFrame(()=>$('e030StructureCode')?.focus({preventScroll:true}));
  }
  function editStructureFromTable(row){
    const kind=$('e030StructureKind').value,code=row.dataset.structureCode,factory=row.dataset.structureFactory;
    const found=(kind==='factories'?factories():kind==='sectors'?sectors(factory):cache.roles).find(x=>x.code===code);
    if(found)openStructureDrawer(found);
  }
  function updateFactoryRefs(master,oldCode,newCode){
    master.factories=master.factories.map(f=>f.code===oldCode?{...f,code:newCode}:f);
    master.sectors=master.sectors.map(r=>r.factory===oldCode?{...r,factory:newCode}:r);
    master.employees=master.employees.map(r=>r.factory===oldCode?{...r,factory:newCode}:r);
    master.users=master.users.map(r=>r.factoryKey===oldCode?{...r,factoryKey:newCode}:r);
    master.routings=Object.fromEntries(Object.entries(master.routings).map(([k,v])=>{
      let f,p;try{[f,p]=JSON.parse(k);}catch{return [k,v];}
      return [JSON.stringify([f===oldCode?newCode:f,p]),v];
    }));
  }
  async function renameLocalFactory(oldCode,newCode,name){
    const impact=factoryImpact(oldCode);
    if(impact.transactions)throw Error('Há apontamentos, importações ou empréstimos vinculados. O código está protegido na simulação local para preservar o histórico.');
    const oldProducts=structuredClone(MOCK_DATA[oldCode]?.products||{});
    const next=structuredClone(cache);
    // Registra os produtos como roteiros antes de mudar o codigo para que a
    // instalacao local possa reconstruir os produtos depois de F5.
    for(const [p,product] of Object.entries(oldProducts)){
      const key=routeId(newCode,p);
      if(!next.routings[key])next.routings[key]={label:product.label,sector:product.e030SectorCode||p,minutes:product.standardManMinutesPerUnit,
        goal:product.goal,present:product.presentEmployees,registered:product.registeredEmployees,updatedAt:now()};
      if(!next.sectors.some(r=>r.factory===oldCode&&r.lineKey===p) && !next.sectors.some(r=>r.factory===newCode&&r.lineKey===p)){
        next.sectors.push({code:p,name:product.sector,factory:newCode,lineKey:p,requiredSkill:inferSkill(product.sector)});
      }
    }
    next.deletedFactories=[...new Set([...(next.deletedFactories||[]),oldCode])];
    updateFactoryRefs(next,oldCode,newCode);
    next.factories=next.factories.filter(f=>f.code!==newCode);
    next.factories.push({code:newCode,name,updatedAt:now()});
    await save(next);
  }
  async function commitFactoryEdit(oldCode,newCode,name){
    if(!MOCK_DATA[oldCode])throw Error('Fábrica original não encontrada.');
    if(oldCode!==newCode && (MOCK_DATA[newCode] || (cache.deletedFactories||[]).includes(newCode)))throw Error('Código de fábrica já cadastrado ou reservado.');
    if(oldCode!==newCode){
      if(window.FacchiniShared?.authenticated())await window.FacchiniShared.renameFactory(oldCode,newCode,name);
      else await renameLocalFactory(oldCode,newCode,name);
    }else{
      const next=structuredClone(cache),i=next.factories.findIndex(f=>f.code===oldCode);
      if(i>=0)next.factories[i]={...next.factories[i],name,updatedAt:now()};
      else next.factories.push({code:oldCode,name,updatedAt:now()});
      await save(next);
    }
    if(state.managementFactoryKey===oldCode)state.managementFactoryKey=newCode;
    if(state.operationalFactoryKey===oldCode)state.operationalFactoryKey=newCode;
    renderedKey='';render();
    try{populateManagementFactorySelect();renderOperationalSelectors(false);renderManagementDashboard();renderOperationalDashboard();}catch(_e){}
  }
  let pendingFactoryDelete='';
  function factoryImpact(code){
    const catalog=MOCK_DATA[code]||{},master=cache;
    const production=window.FacchiniShared?.state?.()?.production||{};
    const history=window.FacchiniShared?.state?.()?.productionHistory||[];
    const imported=window.FacchiniShared?.state?.()?.imported||window.FacchiniE010?.exportRows?.()||[];
    const loans=window.FacchiniLoans?.records?.()||[];
    const tx=Object.entries(production).some(([key,row])=>{try{return JSON.parse(key)[1]===code&&Number(row.quantity)>0;}catch{return false;}})
      ||history.some(row=>row.factory===code)||imported.some(row=>row.factoryKey===code)||loans.some(row=>row.factory===code)
      ||Object.values(catalog.products||{}).some(p=>Number(p.monthProduction)>0||Number(p.yearProduction)>0);
    return {products:Object.keys(catalog.products||{}).length,sectors:master.sectors.filter(r=>r.factory===code).length,employees:master.employees.filter(r=>r.factory===code).length,accounts:master.users.filter(r=>r.factoryKey===code).length,transactions:tx};
  }
  function closeFactoryDelete(){pendingFactoryDelete='';const dialog=$('e046FactoryDeleteDialog');if(dialog.open)dialog.close();}
  function openFactoryDelete(code){
    const item=factories().find(f=>f.code===code);if(!item)return;
    pendingFactoryDelete=code;const impact=factoryImpact(code);
    $('e046FactoryDeleteDescription').textContent=`Você solicitou excluir ${item.name} (${code}). Produtos demonstrativos e vínculos estruturais desta fábrica serão removidos após confirmação.`;
    $('e046FactoryDeleteImpact').textContent=`${impact.products} produtos · ${impact.sectors} setores cadastrados · ${impact.employees} colaboradores · ${impact.accounts} usuários vinculados.`;
    if(impact.transactions||impact.employees){$('e046FactoryDeleteImpact').textContent+=' Há dados operacionais ou colaboradores vinculados: por segurança, a exclusão será recusada até a regularização.';}
    $('e046FactoryDeleteType').value='';$('e046FactoryDeleteConfirm').disabled=true;
    $('e046FactoryDeleteError').hidden=true;$('e046FactoryDeleteError').textContent='';
    $('e046FactoryDeleteDialog').showModal();
    $('e046FactoryDeleteType').focus({preventScroll:true});
  }
  async function confirmFactoryDelete(){
    const code=pendingFactoryDelete,button=$('e046FactoryDeleteConfirm');if(!code||button.disabled)return;
    button.disabled=true;
    try{
      if($('e046FactoryDeleteType').value.trim()!==code)throw Error('O código digitado não corresponde à fábrica selecionada.');
      const impact=factoryImpact(code);
      if(impact.transactions||impact.employees)throw Error('A fábrica possui apontamentos, empréstimos, importações ou colaboradores. Preserve os dados antes de excluir.');
      if(window.FacchiniShared?.authenticated()){
        await window.FacchiniShared.deleteFactory(code);
      }else{
        const next=structuredClone(cache);next.deletedFactories=[...new Set([...(next.deletedFactories||[]),code])];
        next.factories=next.factories.filter(r=>r.code!==code);
        next.sectors=next.sectors.filter(r=>r.factory!==code);
        next.users=next.users.filter(r=>r.factoryKey!==code);
        next.routings=Object.fromEntries(Object.entries(next.routings).filter(([key])=>{try{return JSON.parse(key)[0]!==code;}catch{return true;}}));
        await save(next);
      }
      closeFactoryDelete();renderedKey='';render();renderStructure();
      try{populateManagementFactorySelect();renderOperationalSelectors(true);renderManagementDashboard();renderOperationalDashboard();}catch(_e){}
      message('e030StructureFeedback','Fábrica excluída com sucesso; os demais cadastros foram preservados.');
    }catch(error){$('e046FactoryDeleteError').hidden=false;$('e046FactoryDeleteError').textContent=error.message;}
    finally{button.disabled=false;}
  }
  function openControlledDelete(title,description,action){
    if(pendingDeletion)return;
    pendingDeletion=action;
    $('e050DeleteTitle').textContent=title;
    $('e050DeleteDescription').textContent=description;
    $('e050DeleteError').textContent='';$('e050DeleteError').hidden=true;
    $('e050DeleteConfirm').disabled=false;
    $('e050DeleteDialog').showModal();
    $('e050DeleteCancel').focus({preventScroll:true});
  }
  function closeControlledDelete(){
    if($('e050DeleteDialog').open)$('e050DeleteDialog').close();
    pendingDeletion=null;
  }
  function structureDependencies(kind,record){
    if(kind==='roles' && cache.employees.some(e=>e.roleCode===record.code))
      throw Error('Este cargo esta vinculado a colaboradores. Altere os vinculos antes de excluir.');
    if(kind==='sectors'){
      const f=record.factory,code=record.code,line=record.lineKey||code;
      if(cache.employees.some(e=>e.factory===f&&(e.line===code||e.line===line||sector(f,e.line)?.code===code)))
        throw Error('Existem colaboradores vinculados a este setor. Realize a transferencia antes de excluir.');
      if(Object.entries(MOCK_DATA[f]?.products||{}).some(([key,p])=>key===line||key===code||p.e030SectorCode===code||p.e030SectorCode===line))
        throw Error('Este setor atende a roteiros/produtos. Remova ou remapeie as dependencias antes de excluir.');
      if((window.FacchiniLoans?.records?.()||[]).some(r=>r.factory===f&&(r.from===line||r.to===line||r.from===code||r.to===code)))
        throw Error('Existem emprestimos historicos vinculados ao setor. Exclusao nao permitida.');
    }
  }
  function deleteStructureFromTable(row){
    const kind=$('e030StructureKind').value;
    if(!['sectors','roles'].includes(kind))return;
    const code=row.dataset.structureCode,factory=row.dataset.structureFactory;
    const item=(kind==='roles'?cache.roles:sectors(factory)).find(x=>x.code===code);
    if(!item)return;
    openControlledDelete(`Excluir ${kind==='sectors'?'setor':'cargo'}?`,
      `O cadastro ${item.name} (${code}) sera removido. Vinculos com colaboradores, roteiros e emprestimos precisam estar resolvidos.`,async()=>{
      structureDependencies(kind,item);
      const next=structuredClone(cache);
      const before=next[kind].length;
      next[kind]=next[kind].filter(x=>!(x.code===code&&(kind!=='sectors'||x.factory===factory)));
      if(next[kind].length===before)throw Error('Este setor e parte da estrutura inicial do produto e nao pode ser excluido isoladamente.');
      await save(next);renderedKey='';render();
      message('e030StructureFeedback',kind==='sectors'?'Setor excluido.':'Cargo excluido.');
    });
  }
  function routingDependencies(factory,product){
    const p=MOCK_DATA[factory]?.products?.[product];if(!p)throw Error('Produto nao encontrado.');
    if(Number(p.monthProduction)>0||Number(p.yearProduction)>0||Number(p.productiveDaysYTD)>0)
      throw Error('Este produto possui historico produtivo acumulado; exclusao bloqueada.');
    if(cache.employees.some(e=>e.factory===factory&&(e.line===product||sector(factory,e.line)?.lineKey===product)))
      throw Error('Existem colaboradores vinculados a esta linha. Mova-os antes de excluir o roteiro.');
    if(cache.users.some(a=>a.factoryKey===factory&&a.sectorKey===product))
      throw Error('Existe um usuario operacional vinculado a este produto. Altere seu acesso antes de excluir.');
    if(cache.sectors.some(s=>s.factory===factory&&(s.lineKey===product||s.code===product)))
      throw Error('Existe um setor cadastrado vinculado a este produto. Remapeie-o antes de excluir.');
    const related=window.FacchiniShared?.state?.()||{},imported=[...(related.imported||[]),...(window.FacchiniE010?.exportRows?.()||[])];
    if(imported.some(r=>r.factoryKey===factory&&r.productKey===product))throw Error('Existem importacoes historicas do produto. Exclusao bloqueada.');
    if((related.productionHistory||[]).some(r=>r.factory===factory&&r.product===product))throw Error('Existem apontamentos no historico. Exclusao bloqueada.');
    if(Object.keys(related.production||{}).some(key=>{try{const [,f,pk]=JSON.parse(key);return f===factory&&pk===product;}catch{return false;}}))throw Error('Existem registros de producao vinculados. Exclusao bloqueada.');
    if((window.FacchiniLoans?.records?.()||[]).some(r=>r.factory===factory&&(r.from===product||r.to===product)))throw Error('Existem emprestimos vinculados. Exclusao bloqueada.');
    try{
      const local=JSON.parse(localStorage.getItem(window.FacchiniRuntime.storageKey('facchini.eficiencia.producao-manual.v1'))||'{}');
      if((local.history||[]).some(r=>r.factory===factory&&r.product===product)||Object.keys(local.entries||{}).some(key=>{const [,f,pk]=JSON.parse(key);return f===factory&&pk===product;}))
        throw Error('Existem apontamentos locais vinculados. Exclusao bloqueada.');
    }catch(error){if(error.message.includes('Exclusao bloqueada'))throw error;}
  }
  function deleteRoutingFromTable(factory,product){
    const p=MOCK_DATA[factory]?.products?.[product];if(!p)return;
    openControlledDelete('Excluir tempo por produto?',
      `O produto ${p.label} (${product}) sera removido da lista de tempos e dos paineis desta fabrica. Registros operacionais vinculados impedem esta exclusao.`,async()=>{
      routingDependencies(factory,product);
      if(window.FacchiniShared?.authenticated()){
        await window.FacchiniShared.deleteRouting(factory,product);
      }else{
        const next=structuredClone(cache),id=routeId(factory,product);
        delete next.routings[id];next.deletedRoutings=[...new Set([...(next.deletedRoutings||[]),id])];
        await save(next);
      }
      editingRouting='';renderedKey='';render();
      try{populateManagementFactorySelect();renderOperationalSelectors(false);renderManagementDashboard();renderOperationalDashboard();}catch(_error){}
      message('e028RoutingFeedback','Tempo e produto excluidos da base de analise.');
    });
  }
  async function submitStructure(event){
    event.preventDefault();
    const kind=$('e030StructureKind').value,code=$('e030StructureCode').value.trim().toUpperCase(),name=$('e030StructureName').value.trim(),factory=$('e030StructureFactory').value;
    const editing=$('e047StructureEditing').value,submit=$('e046StructureCreate');
    if(submit.disabled)return;
    try{
      if(!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code))throw Error('Informe um código alfanumérico de 2 a 40 caracteres.');
      if(!name||name.length>120)throw Error('Informe o nome do cadastro (máximo 120 caracteres).');
      if(editing && kind==='factories'){
        submit.disabled=true;
        await commitFactoryEdit(editing,code,name);
        message('e030StructureFeedback','Fábrica atualizada, incluindo os vínculos do código.');
        closeStructureDrawer();return;
      }
      const next=structuredClone(cache);let item={code,name,updatedAt:now()};
      if(kind==='sectors')item={...item,factory,lineKey:sector(factory,editing||code)?.lineKey||code,requiredSkill:$('e030StructureSkill').value};
      if(kind==='factories'){
        if(factories().some(f=>f.code===code))throw Error('A fábrica já existe. Utilize Editar na lista.');
        if((next.deletedFactories||[]).includes(code))throw Error('O código de uma fábrica excluída está reservado.');
        item.login='';
      }
      const idx=next[kind].findIndex(r=>r.code===(editing||code)&&(kind!=='sectors'||r.factory===factory));
      if(idx>=0)next[kind][idx]=item;else next[kind].push(item);
      submit.disabled=true;await save(next);renderedKey='';render();
      if(kind==='factories')try{populateManagementFactorySelect();renderOperationalSelectors(false);}catch(_e){}
      message('e030StructureFeedback',editing?'Cadastro atualizado.':'Cadastro adicionado.');
      closeStructureDrawer();
    }catch(e){message('e047StructureDrawerFeedback',e.message,'error');message('e030StructureFeedback',e.message,'error');}
    finally{submit.disabled=false;}
  }
  function activateTab(tab){
    const selected=['routing','staff','access'].includes(tab)?tab:null;
    for(const [key,id] of [['routing','e028Routing'],['staff','e028Staff'],['access','e031Access']]){
      const active=key===selected;
      $(id+'Panel').hidden=!active;
      $(id+'Tab').classList.toggle('is-selected',active);
      $(id+'Tab').setAttribute('aria-selected',String(active));
      $(id+'Tab').tabIndex=!selected||active?0:-1;
    }
    $('processesView')?.classList.toggle('e058-landing-active',!selected);
    const welcome=$('e056MasterWelcome');if(welcome)welcome.hidden=Boolean(selected);
    if(selected==='access')renderAccess();
    if(selected==='routing')requestAnimationFrame(sizeRoutingViewport);
  }
  const templateFiles={factories:'FABRICAS',sectors:'SETORES',roles:'CARGOS',employees:'COLABORADORES',routings:'TEMPOS_ROTEIRO'};
  function openImport(kind){
    if(!permitted())return;
    $('e030ImportKind').value=kind;schema();$('e031ImportTitle').textContent='Importar '+labels[kind].toLocaleLowerCase('pt-BR');
    const stem='modelos/MODELO_'+templateFiles[kind];
    $('e077MasterCsvTemplate').href=stem+'.csv';
    $('e077MasterExcelTemplate').href=stem+'.xlsx';
    $('e030MigrateLocalMaster').hidden=true;$('e030MigrationFeedback').hidden=true;$('e030MigrationFeedback').textContent='';
    window.FacchiniCentralImport?.showKind('master');
  }
  function accessAccounts(){return structuredClone(window.FacchiniE013Auth.accounts());}
  function setAccessFormMode(editing=''){
    const banner=$('e044AccessMode'),help=$('e044AccessPasswordHelp');
    if(!banner)return;
    const strong=banner.querySelector('strong'),description=banner.querySelector('span:last-child');
    banner.classList.toggle('is-editing',!!editing);
    if(editing){
      strong.textContent='Editando '+editing;
      description.textContent='Revise o perfil e salve as alterações. Para cadastrar outro usuário, digite um login diferente; o usuário anterior será preservado.';
      help.textContent='Deixe em branco para manter a senha atual; preencha para substituí-la.';
    }else{
      strong.textContent='Novo cadastro';
      description.textContent='Informe um login novo e uma senha. Para atualizar uma conta existente, selecione Editar na lista abaixo.';
      help.textContent=$('e039AccessRole').value==='factory'?'Em branco: senha inicial igual ao nome do setor (homologação).':'Mínimo de 6 caracteres para um novo usuário.';
    }
  }
  function fillAccessSectors(value=''){
    const f=$('e031AccessFactory').value;
    select('e039AccessSector',Object.entries(MOCK_DATA[f]?.products||{}).map(([k,p])=>[k,p.sector||p.label]),'Selecione o setor');
    if(value)$('e039AccessSector').value=value;
    const operational=$('e039AccessRole').value==='factory';
    const passwordHelp=$('e044AccessPasswordHelp');if(passwordHelp&&!$('e039AccessEditing').value)passwordHelp.textContent=operational?'Em branco: senha inicial igual ao nome do setor (homologação).':'Mínimo de 6 caracteres para um novo usuário.';
    const scope=$('e044AccessScope');if(scope)scope.hidden=operational;
    for(const [id,field] of [['e031AccessFactory','e044AccessFactoryField'],['e039AccessSector','e044AccessSectorField']]){
      $(field).hidden=!operational;
      $(id).required=operational;
      $(id).disabled=!operational;
    }
  }
  function openAccessDrawer(editing=false){
    const dialog=$('e046AccessDrawer');
    $('e046AccessDrawerTitle').textContent=editing?'Editar usuário':'Adicionar usuário';
    window.FacchiniE047Drawers?.open(dialog);
    requestAnimationFrame(()=>$('e031AccessUser')?.focus({preventScroll:true}));
  }
  function closeAccessDrawer(){window.FacchiniE047Drawers?.close('e046AccessDrawer');}
  function editAccess(user){
    const a=accessAccounts().find(a=>a.user===user);if(!a)return;
    $('e039AccessEditing').value=a.user;
    $('e031AccessUser').value=a.user;
    $('e031AccessUser').readOnly=false;
    $('e039AccessRole').value=a.role;
    $('e031AccessFactory').value=a.factoryKey||factories()[0]?.code||'';
    fillAccessSectors(a.sectorKey);
    $('e031AccessEnabled').checked=a.enabled!==false;
    $('e039AccessPassword').value='';
    setAccessFormMode(a.user);
    message('e031AccessFeedback','');
    openAccessDrawer(true);
    $('e031AccessUser').focus({preventScroll:true});
    $('e031AccessUser').select();
  }
  function newAccess(){
    $('e031AccessForm').reset();
    $('e039AccessEditing').value='';
    $('e031AccessUser').readOnly=false;
    fillAccessSectors();
    setAccessFormMode();
  }
  function renderAccess(force=false){
    if(!force&&document.activeElement?.closest('#e031AccessForm'))return;
    select('e031AccessFactory',factoryOpts());fillAccessSectors();
    const names={processes:'Processos',factory:'Operacional',admin:'Gerencial'};
    $('e031AccessRows').innerHTML=accessAccounts().map(a=>`<tr data-access-user="${escape(a.user)}"><td><strong>${escape(a.factoryKey?(typeof formatFactoryLabel==='function'?formatFactoryLabel(MOCK_DATA[a.factoryKey]?.label||a.factoryKey):MOCK_DATA[a.factoryKey]?.label||a.factoryKey):'Todas as fábricas')}</strong><small>${escape(a.sectorKey?MOCK_DATA[a.factoryKey]?.products?.[a.sectorKey]?.sector||a.sectorKey:a.role==='factory'?'Vínculo de setor pendente':'Todos os setores')}</small></td><td><strong>${escape(a.user)}</strong></td><td>${names[a.role]}</td><td><span class="e028-status-pill ${a.enabled!==false?'e028-status-pill--filled':''}">${a.enabled!==false?'Liberado':'Bloqueado'}</span></td><td><div class="e039-access-row-actions"><button type="button" class="e030-button" data-edit-access="${escape(a.user)}" aria-label="Editar usuário ${escape(a.user)}">Editar</button><button type="button" class="e030-button e044-delete-access-button" data-delete-access="${escape(a.user)}" aria-label="Excluir usuário ${escape(a.user)}">Excluir</button></div></td></tr>`).join('');
  }
  function validateAccounts(users){
    if(!users.some(a=>a.role==='processes'&&a.enabled!==false))throw Error('Mantenha pelo menos um usuário de Processos ativo.');
    const mine=window.FacchiniE013Auth.current().user,me=users.find(a=>a.user===mine);
    if(!me||me.enabled===false||me.role!=='processes')throw Error('Utilize outro acesso de Processos para excluir ou restringir seu próprio usuário.');
  }
  async function saveAccess(event){
    event.preventDefault();
    const user=$('e031AccessUser').value.trim().toLowerCase(),role=$('e039AccessRole').value,editing=$('e039AccessEditing').value;
    const submit=$('e031AccessForm').querySelector('[type=submit]');
    if(submit.disabled)return;
    try{
      if(!/^[a-z0-9_.-]{3,40}$/.test(user))throw Error('Use de 3 a 40 letras minúsculas, números, ponto, traço ou sublinhado.');
      const users=accessAccounts(),at=users.findIndex(a=>a.user===user);
      const update=Boolean(editing&&editing===user&&at>=0);
      if(!update&&at>=0)throw Error('Este usuário já existe. Para atualizar seus dados, use Editar na lista.');
      if(!['processes','factory','admin'].includes(role))throw Error('Perfil de usuário inválido.');
      const value={...(update?users[at]:{}),user,role,factoryKey:role==='factory'?$('e031AccessFactory').value:null,sectorKey:role==='factory'?$('e039AccessSector').value:null,enabled:$('e031AccessEnabled').checked};
      if(role==='factory'&&!MOCK_DATA[value.factoryKey]?.products?.[value.sectorKey])throw Error('Selecione uma fábrica e um setor válidos para o perfil Operacional.');
      const password=$('e039AccessPassword').value;
      if(role==='factory'&&users.some(a=>a.user!==user&&a.role==='factory'&&a.factoryKey===value.factoryKey&&a.sectorKey===value.sectorKey))throw Error('Já existe acesso cadastrado para esta fábrica e setor. Edite o registro existente.');
      const previous=update?users[at]:null;
      const scopeChanged=role==='factory'&&(previous?.role!=='factory'||previous?.factoryKey!==value.factoryKey||previous?.sectorKey!==value.sectorKey);
      const product=MOCK_DATA[value.factoryKey]?.products?.[value.sectorKey];
      const initial=role==='factory'&&(!update||scopeChanged||(!previous?.passwordHash&&!previous?.initialSectorPassword))&&!password;
      const sectorPassword=product?.sector||product?.label;
      const chosen=initial?sectorPassword:password;
      if(!update&&role!=='factory'&&password.length<6)throw Error('Informe uma senha de pelo menos 6 caracteres.');
      if(chosen){
        const temporary=role==='factory'&&chosen===sectorPassword?{factory:value.factoryKey,sector:value.sectorKey}:null;
        if(!temporary&&chosen.length<6)throw Error('A senha deve ter pelo menos 6 caracteres.');
        Object.assign(value,await window.FacchiniE013Auth.passwordRecord(chosen,null,temporary));delete value.initialSectorPassword;
      }
      if(update)users[at]=value;else users.push(value);
      validateAccounts(users);
      const next=structuredClone(cache);next.users=users;
      submit.disabled=true;
      await save(next);
      newAccess();closeAccessDrawer();renderAccess(true);
      if(typeof showToast==='function')showToast(update?'Usuário atualizado com sucesso.':'Usuário criado com sucesso.');
    }catch(e){message('e031AccessFeedback',e.message,'error');}
    finally{submit.disabled=false;}
  }
  let pendingDeleteUser='';
  function deleteAccess(user){
    const account=accessAccounts().find(a=>a.user===user);
    if(!account)return;
    const dialog=$('e044AccessDeleteDialog');
    pendingDeleteUser=user;
    $('e044DeleteAccessName').textContent=user;
    $('e044DeleteAccessError').hidden=true;
    $('e044DeleteAccessError').textContent='';
    dialog.showModal();
  }
  function closeDeleteAccess(){
    pendingDeleteUser='';
    const dialog=$('e044AccessDeleteDialog');if(dialog.open)dialog.close();
  }
  async function confirmDeleteAccess(){
    if(!pendingDeleteUser)return;
    const user=pendingDeleteUser,button=$('e044DeleteAccessConfirm');
    if(button.disabled)return;
    button.disabled=true;
    try{
      const users=accessAccounts().filter(a=>a.user!==user);
      validateAccounts(users);
      const next=structuredClone(cache);next.users=users;
      await save(next);
      closeDeleteAccess();newAccess();renderAccess(true);
      message('e031AccessFeedback','Usuário excluído com sucesso.');
    }catch(e){
      $('e044DeleteAccessError').hidden=false;
      $('e044DeleteAccessError').textContent=e.message;
    }finally{button.disabled=false;}
  }
  // E038 | Cadastro manual usa exatamente a fonte de dados mestre da importação.
  // Não cria metas, colaboradores nem valores de presença fictícios.
  function refreshRoutingFormSectors(preferred=''){
    const factory=$('e038RoutingFactory').value;
    const options=sectors(factory).map(row=>[row.code,row.name]);
    select('e038RoutingSector',options,'Selecione o setor');
    if(preferred&&sector(factory,preferred))$('e038RoutingSector').value=sector(factory,preferred).code;
  }
  function fillExistingRouting(){
    if($('e057RoutingEditId').value)return;
    const f=$('e038RoutingFactory').value,p=$('e038RoutingProduct').value.trim();
    const item=MOCK_DATA[f]?.products?.[p];if(!item)return;
    const route=cache.routings[routeId(f,p)]||{};
    $('e038RoutingName').value=route.e057MetaEdited?route.label:item.label||p;
    refreshRoutingFormSectors(route.sector||item.e030SectorCode||p);
    $('e038RoutingMinutes').value=route.minutes??item.standardManMinutesPerUnit??'';
    $('e057RoutingGoal').value=route.e057MetaEdited?route.goal??'':item.goal??'';
    $('e057RoutingPresent').value=route.e057MetaEdited?route.present??'':item.presentEmployees??'';
    $('e057RoutingRegistered').value=route.e057MetaEdited?route.registered??'':item.registeredEmployees??'';
  }
  function openManualRouting(factory='',product=''){
    const dialog=$('e038RoutingDialog'),form=$('e038RoutingForm');
    if(dialog.open)return;
    form.reset();message('e038RoutingFeedback','');
    $('e057RoutingEditId').value='';
    $('e038RoutingFactory').disabled=false;
    $('e038RoutingProduct').readOnly=false;
    select('e038RoutingFactory',factoryOpts());
    const edit=!!factory&&!!product;
    $('e038RoutingTitle').textContent=edit?'Editar roteiro do produto':'Adicionar tempo de roteiro';
    $('e038RoutingSubmit').textContent=edit?'Salvar alterações':'Salvar tempo';
    $('e038RoutingClose').setAttribute('aria-label',edit?'Fechar edição do roteiro':'Fechar cadastro de tempo');
    const hint=$('e057RoutingModeHint');
    hint.hidden=!edit;
    if(edit){
      const item=MOCK_DATA[factory]?.products?.[product];
      if(!item){message('e028RoutingFeedback','Produto não encontrado para edição.','error');return;}
      const route=cache.routings[routeId(factory,product)]||{};
      $('e057RoutingEditId').value=routeId(factory,product);
      $('e038RoutingFactory').value=factory;
      $('e038RoutingProduct').value=product;
      $('e038RoutingFactory').disabled=true;
      $('e038RoutingProduct').readOnly=true;
      $('e038RoutingName').value=route.e057MetaEdited?route.label:item.label;
      refreshRoutingFormSectors(route.sector||item.e030SectorCode||product);
      $('e038RoutingMinutes').value=route.minutes??item.standardManMinutesPerUnit??'';
      $('e057RoutingGoal').value=route.e057MetaEdited?route.goal??0:item.goal??0;
      $('e057RoutingPresent').value=route.e057MetaEdited?route.present??0:item.presentEmployees??0;
      $('e057RoutingRegistered').value=route.e057MetaEdited?route.registered??0:item.registeredEmployees??0;
      hint.textContent='Editando '+(item.label||product)+' · '+(MOCK_DATA[factory]?.label||factory)+'. Fábrica e código são identificadores preservados para manter vínculos e históricos.';
    }else{
      const chosen=$('e028RoutingFactory').value;
      if(chosen&&chosen!=='all')$('e038RoutingFactory').value=chosen;
      refreshRoutingFormSectors();
      hint.textContent='';
    }
    window.FacchiniE047Drawers.open(dialog);
    requestAnimationFrame(()=>(edit?$('e038RoutingName'):$('e038RoutingProduct')).focus({preventScroll:true}));
  }
  function routingCount(value,field){
    if(value==='')return 0;
    const count=Number(value);
    if(!Number.isSafeInteger(count)||count<0||count>999)throw Error(field+' deve ser um número inteiro de 0 a 999.');
    return count;
  }
  async function submitManualRouting(event){
    event.preventDefault();
    const f=$('e038RoutingFactory').value,p=$('e038RoutingProduct').value.trim();
    const name=$('e038RoutingName').value.trim(),sectorCode=$('e038RoutingSector').value;
    const minutes=Number($('e038RoutingMinutes').value),editId=$('e057RoutingEditId').value;
    const button=$('e038RoutingSubmit');
    if(button.disabled)return;
    try{
      if(!factories().some(row=>row.code===f))throw Error('Selecione uma fábrica válida.');
      if(!p||p.length>70||!name||name.length>140)throw Error('Informe código e descrição válidos do produto.');
      if(!sectorCode||!sector(f,sectorCode))throw Error('Selecione um setor cadastrado para a fábrica.');
      if(!Number.isFinite(minutes)||minutes<.01||minutes>100000)throw Error('O tempo deve estar entre 0,01 e 100.000 min-h por unidade.');
      const goal=routingCount($('e057RoutingGoal').value,'Meta diária');
      const present=routingCount($('e057RoutingPresent').value,'Equipe presente');
      const registered=routingCount($('e057RoutingRegistered').value,'Equipe cadastrada');
      if(present>registered)throw Error('A equipe presente não pode superar a equipe cadastrada.');
      const next=structuredClone(cache),key=routeId(f,p),existing=next.routings[key]||{};
      if(editId){
        if(editId!==key)throw Error('O identificador do roteiro não pode ser alterado durante a edição.');
        if(!MOCK_DATA[f]?.products?.[p])throw Error('O produto original não está mais cadastrado. Atualize a lista.');
      }
      next.routings[key]={...existing,minutes:Math.round(minutes*100)/100,label:name,sector:sectorCode,
        goal,present,registered,e057MetaEdited:true,updatedAt:now()};
      next.deletedRoutings=(next.deletedRoutings||[]).filter(x=>x!==key);
      button.disabled=true;
      await save(next);
      window.FacchiniE047Drawers?.close('e038RoutingDialog');
      if(!editId)$('e028RoutingFactory').value=f;
      renderedKey='';render();
      try{renderOperationalSelectors(false);renderManagementDashboard();renderOperationalDashboard();}catch(_error){}
      message('e028RoutingFeedback',editId?'Roteiro atualizado: produto, setor, meta, equipe e tempo foram revisados.':'Tempo cadastrado. O roteiro atualizado já está disponível para análise.');
    }catch(error){message('e038RoutingFeedback',error.message,'error');}
    finally{button.disabled=false;}
  }
  function resetStage(){stage=null;$('e030ConfirmMasterImport').disabled=true;$('e030ImportPreview').hidden=true;$('e030ImportTotals').textContent='Nenhum arquivo validado';}
  function schema(){loadRevision++;resetStage();$('e030MasterFile').value='';renderImportSchema($('e030ImportKind').value);message('e030MasterImportFeedback','');}
  function csvTable(text){
    if(window.FacchiniCentralImport?.parseCsv)return window.FacchiniCentralImport.parseCsv(text);
    text=text.replace(/^\uFEFF/,'');const first=text.split(/\r?\n/,1)[0],separator=first.includes(';')?';':',';
    let table=[],row=[],value='',quoted=false;
    for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===separator){row.push(value);value='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))table.push(row);row=[];value='';}else value+=c;}
    if(quoted)throw Error('CSV com aspas não fechadas.');row.push(value);if(row.some(v=>v.trim()))table.push(row);return table;
  }
  function validateImport(kind,table){
    if(table.length<2)throw Error('O arquivo precisa de cabeçalho e registros.');if(table.length>6001)throw Error('Limite de 6.000 registros.');
    const headers=table[0].map(h=>String(h??'').trim().replace(/^\uFEFF/,'').toUpperCase());
    if(new Set(headers).size!==headers.length)throw Error('O cabeçalho contém colunas duplicadas.');
    const required=requiredImportColumns[kind];
    const missing=required.filter(k=>!headers.includes(k));if(missing.length)throw Error('Colunas obrigatórias ausentes: '+missing.join(', '));
    const next=structuredClone(cache),seen=new Set(),errors=[],records=[];let added=0,updated=0;
    const n=(s,field)=>{const value=String(s).trim(),num=Number(value.includes(',')?value.replace(/\./g,'').replace(',','.'):value);if(!value||!Number.isFinite(num))throw Error(field+' inválido');return num;};
    for(let i=1;i<table.length;i++){
      try{
        const d=Object.fromEntries(headers.map((k,j)=>[k,String(table[i][j]??'').trim()]));
        for(const k of required)if(!d[k])throw Error(k+' obrigatório');
        const f=d.FABRICA_CODIGO;
        if(f&&!factories().some(x=>x.code===f)&&kind!=='factories')throw Error('Fábrica inexistente: '+f+'. Importe fábricas primeiro');
        let r,key,at;
        if(kind==='factories'){
          r={...factories().find(x=>x.code===f),code:f,name:d.FABRICA_NOME,login:d.USUARIO_OPERACIONAL||factories().find(x=>x.code===f)?.login||(/^P\d+$/.test(f)?'fabrica'+f.slice(1):''),updatedAt:now()};if(r.login&&!/^fabrica[1-9]\d*$/.test(r.login))throw Error('Usuário deve seguir fabrica1, fabrica2...');if(r.login&&[...factories(),...next.factories,...records].some(x=>x.code!==f&&(x.login||(/^P\d+$/.test(x.code)?'fabrica'+x.code.slice(1):''))===r.login))throw Error('Usuário operacional duplicado');key=f;
        }else if(kind==='sectors'){
          r={code:d.SETOR_CODIGO,name:d.SETOR_NOME,factory:f,lineKey:d.LINHA_CODIGO||d.SETOR_CODIGO,requiredSkill:norm(d.HABILIDADE_EXIGIDA||inferSkill(d.SETOR_NOME)),updatedAt:now()};if(!['geral','pintura','solda','montagem'].includes(r.requiredSkill))throw Error('Habilidade inválida');key=routeId(f,r.code);
        }else if(kind==='roles'){r={code:d.CARGO_CODIGO,name:d.CARGO_NOME,updatedAt:now()};key=r.code;
        }else if(kind==='employees'){
          if(!sector(f,d.SETOR_CODIGO))throw Error('Setor inexistente: '+d.SETOR_CODIGO);
          if(d.CARGO_CODIGO&&!cache.roles.some(r=>r.code===d.CARGO_CODIGO))throw Error('Cargo inexistente: '+d.CARGO_CODIGO);
          const shift=norm(d.TURNO);if(!['diurno','noturno','day','night'].includes(shift))throw Error('Turno deve ser Diurno ou Noturno');
          const status=norm(d.SITUACAO||'ativo');if(!['ativo','inativo','active','inactive'].includes(status))throw Error('Situação inválida');
          const skills=d.HABILIDADES?d.HABILIDADES.split(/[|,;]/).map(norm).filter(Boolean):[];if(skills.some(s=>!['geral','pintura','solda','montagem'].includes(s)))throw Error('Habilidades: use geral|pintura|solda|montagem');
          const presence=norm(d.PRESENTE_HOJE||'');if(presence&&!['sim','nao','yes','no'].includes(presence))throw Error('Presença deve ser Sim, Não ou em branco');
          const qual=norm(d.QUALIFICACAO||'unspecified'),quals={habilitado:'qualified',multifuncional:'multi',referencia:'reference',treinamento:'training',qualified:'qualified',multi:'multi',reference:'reference',training:'training',unspecified:'unspecified'};if(!quals[qual])throw Error('Qualificação inválida');
          const old=next.employees.find(e=>e.factory===f&&norm(e.code)===norm(d.MATRICULA));
          r={id:old?.id||uid(),code:d.MATRICULA,name:d.NOME,factory:f,line:d.SETOR_CODIGO,roleCode:d.CARGO_CODIGO||'',shift:['night','noturno'].includes(shift)?'night':'day',status:['inativo','inactive'].includes(status)?'inactive':'active',qualification:quals[qual],skills:[...new Set(skills)],present:presence?['sim','yes'].includes(presence):null,presenceDate:today(),updatedAt:now()};key=routeId(f,norm(r.code));
        }else{
          const minutes=n(d.TEMPO_MIN_HOMEM,'Tempo');if(minutes<0.01||minutes>100000)throw Error('Tempo deve ser maior que zero e no máximo 100.000');
          const existing=MOCK_DATA[f]?.products?.[d.PRODUTO_CODIGO];
          if(!existing&&!d.PRODUTO_NOME)throw Error('Informe PRODUTO_NOME para um produto novo');
          if(d.SETOR_CODIGO&&!sector(f,d.SETOR_CODIGO))throw Error('Setor inexistente: '+d.SETOR_CODIGO);
          r={minutes:Math.round(minutes*100)/100,label:d.PRODUTO_NOME||existing?.label,sector:d.SETOR_CODIGO||existing?.e030SectorCode||d.PRODUTO_CODIGO,updatedAt:now()};
          for(const [column,prop] of [['META_DIARIA','goal'],['PRESENTES','present'],['REGISTRADOS','registered']])if(d[column]){r[prop]=n(d[column],column);if(!Number.isSafeInteger(r[prop])||r[prop]<0||r[prop]>999)throw Error(column+' deve ser inteiro de 0 a 999');}
          if(r.present!==undefined&&r.registered!==undefined&&r.present>r.registered)throw Error('Presentes excedem registrados');
          key=routeId(f,d.PRODUTO_CODIGO);r.id=key;
        }
        if(seen.has(key))throw Error('Chave duplicada no arquivo: '+key);seen.add(key);
        if(kind==='routings'){if(next.routings[key])updated++;else added++;next.routings[key]={...next.routings[key],...r};delete next.routings[key].id;}
        else{at=next[kind].findIndex(x=>kind==='employees'?x.factory===r.factory&&norm(x.code)===norm(r.code):x.code===r.code&&(kind!=='sectors'||x.factory===r.factory));if(at<0){next[kind].push(r);added++;}else{next[kind][at]=r;updated++;}}
        records.push(r);
      }catch(e){errors.push('Linha '+(i+1)+': '+e.message);}
    }
    if(errors.length)throw Error(errors.slice(0,15).join('\n')+(errors.length>15?'\nMais '+(errors.length-15)+' erro(s).':''));
    return {kind,next,records,added,updated,base:JSON.stringify(cache)};
  }
  async function loadFile(file){
    const rev=++loadRevision;resetStage();if(!file)return;
    try{if(file.size>10*1024*1024)throw Error('Arquivo acima de 10 MB.');if(!/\.(csv|xlsx)$/i.test(file.name))throw Error('Selecione CSV ou XLSX.');const kind=$('e030ImportKind').value;
      const table=/\.csv$/i.test(file.name)?csvTable(await file.text()):await window.FacchiniE010.parseXlsx(file);const result=validateImport(kind,table);if(rev!==loadRevision)return;stage=result;
      const preview=$('e030ImportPreview');preview.hidden=false;preview.innerHTML='<strong>'+escape(file.name)+'</strong><div class="e028-table-shell"><table class="e028-master-table"><tbody>'+table.slice(0,9).map((row,i)=>'<tr>'+row.map(v=>`<${i?'td':'th'}>${escape(v)}</${i?'td':'th'}>`).join('')+'</tr>').join('')+'</tbody></table></div>';
      $('e030ImportTotals').textContent=`${result.added} novos · ${result.updated} atualizados · ${result.records.length} válidos`;$('e030ConfirmMasterImport').disabled=false;message('e030MasterImportFeedback','Arquivo validado. Confira a amostra e confirme a importação.');
    }catch(e){if(rev===loadRevision)message('e030MasterImportFeedback',e.message,'error');}
  }
  async function confirmImport(){if(!stage)return;const pending=stage;$('e030ConfirmMasterImport').disabled=true;try{if(pending.base!==JSON.stringify(cache))throw Error('Os cadastros mudaram após a prévia. Selecione o arquivo novamente.');await save(pending.next);resetStage();render();message('e030MasterImportFeedback',`${pending.records.length} registros importados. Os demais cadastros foram preservados.`);}catch(e){message('e030MasterImportFeedback',e.message,'error');}}
  function render(){
    if(!permitted())return;
    applyCatalog();
    const key=JSON.stringify([cache,today(),Object.entries(MOCK_DATA).map(([f,value])=>[f,value.label,Object.entries(value.products||{}).map(([p,v])=>[p,v.label,v.sector,v.e030SectorCode,v.standardManMinutesPerUnit,v.e030ReferenceMinutes])])]);
    if(renderedKey===key)return;
    refreshSelects();renderRoutings();renderStaff();renderStructure();renderAccess();
    $('e029FactoryCount').textContent=factories().length;
    $('e029SectorCount').textContent=factories().reduce((n,f)=>n+sectors(f.code).length,0);
    $('e028StaffCount').textContent=cache.employees.filter(e=>e.status==='active').length;
    $('e028RoutingsCount').textContent=Object.values(MOCK_DATA).reduce((n,item)=>n+Object.keys(item.products||{}).length,0);
    $('e030RolesCount').textContent=cache.roles.length;
    renderedKey=key;
  }
  function init(){if(initialized)return;initialized=true;read();refreshSelects();schema();structureVisibility();
    document.querySelectorAll('[data-master-tab]').forEach(b=>b.addEventListener('click',()=>activateTab(b.dataset.masterTab)));
    new ResizeObserver(()=>requestAnimationFrame(sizeRoutingViewport)).observe($('e028RoutingPanel'));
    document.querySelector('.e028-master-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...document.querySelectorAll('[data-master-tab]')],i=tabs.indexOf(document.activeElement),n=e.key==='Home'?0:e.key==='End'?tabs.length-1:i<0?(e.key==='ArrowLeft'?tabs.length-1:0):(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length;activateTab(tabs[n].dataset.masterTab);tabs[n].focus();});
    document.addEventListener('facchini:view-change',e=>{if(e.detail?.view==='processes')activateTab(null);});
    activateTab(null);
    document.querySelectorAll('[data-open-import]').forEach(b=>b.addEventListener('click',()=>openImport(b.dataset.openImport)));
    $('e038NewRouting').addEventListener('click',()=>openManualRouting());
    $('e038RoutingClose').addEventListener('click',()=>window.FacchiniE047Drawers?.close('e038RoutingDialog'));
    $('e038RoutingCancel').addEventListener('click',()=>window.FacchiniE047Drawers?.close('e038RoutingDialog'));
    $('e038RoutingDialog').addEventListener('click',event=>{if(event.target===$('e038RoutingDialog'))window.FacchiniE047Drawers?.close('e038RoutingDialog');});
    $('e038RoutingFactory').addEventListener('change',()=>{refreshRoutingFormSectors();fillExistingRouting();});
    $('e038RoutingProduct').addEventListener('change',fillExistingRouting);
    $('e038RoutingForm').addEventListener('submit',submitManualRouting);

    $('e031ImportClose').addEventListener('click',()=>window.FacchiniCentralImport?.showHome());
    $('e031ImportCancel').addEventListener('click',()=>window.FacchiniCentralImport?.showHome());
    $('e031AccessFactory').addEventListener('change',()=>fillAccessSectors());
    $('e039AccessRole').addEventListener('change',()=>fillAccessSectors());
    $('e031AccessUser').addEventListener('input',()=>{
      const editing=$('e039AccessEditing').value;
      if(editing&&$('e031AccessUser').value.trim().toLowerCase()!==editing){$('e039AccessEditing').value='';setAccessFormMode();}
    });
    $('e044AddStaff').addEventListener('click',()=>{resetForm();openStaffDrawer();});
    $('e045StaffClose').addEventListener('click',closeStaffDrawer);
    $('e045StaffDrawer').addEventListener('close',()=>{$('e044AddStaff')?.setAttribute('aria-expanded','false');});
    $('e045StaffDrawer').addEventListener('click',e=>{if(e.target===$('e045StaffDrawer'))closeStaffDrawer();});
    $('e044DeleteAccessClose').addEventListener('click',closeDeleteAccess);
    $('e044DeleteAccessCancel').addEventListener('click',closeDeleteAccess);
    $('e044DeleteAccessConfirm').addEventListener('click',confirmDeleteAccess);
    $('e044AccessDeleteDialog').addEventListener('close',()=>{if(!$('e044AccessDeleteDialog').open)pendingDeleteUser='';});
    $('e044AccessDeleteDialog').addEventListener('click',event=>{if(event.target===$('e044AccessDeleteDialog'))closeDeleteAccess();});

    $('e046AccessAdd').addEventListener('click',()=>{newAccess();message('e031AccessFeedback','');openAccessDrawer();});
    $('e046AccessDrawerClose').addEventListener('click',closeAccessDrawer);
    $('e046AccessDrawer').addEventListener('click',event=>{if(event.target===$('e046AccessDrawer'))closeAccessDrawer();});
    $('e031AccessForm').addEventListener('submit',saveAccess);
    $('e031AccessRows').addEventListener('click',event=>{const d=event.target.closest('[data-delete-access]');if(d){deleteAccess(d.dataset.deleteAccess);return;}const b=event.target.closest('[data-edit-access]');if(b){editAccess(b.dataset.editAccess);}});
    $('e028RoutingFactory').addEventListener('change',()=>{editingRouting='';renderRoutings();});
    $('e028RoutingSearch').addEventListener('input',()=>{editingRouting='';renderRoutings();});
    $('e050RoutingClearFilters').addEventListener('click',()=>{
      editingRouting='';$('e028RoutingFactory').value='all';$('e028RoutingSearch').value='';renderRoutings();
      $('e028RoutingSearch').focus({preventScroll:true});
    });
    $('e050DeleteCancel').addEventListener('click',closeControlledDelete);
    $('e050DeleteClose').addEventListener('click',closeControlledDelete);
    $('e050DeleteDialog').addEventListener('close',()=>{pendingDeletion=null;});
    $('e050DeleteDialog').addEventListener('click',event=>{if(event.target===$('e050DeleteDialog'))closeControlledDelete();});
    $('e050DeleteConfirm').addEventListener('click',async()=>{
      const action=pendingDeletion,button=$('e050DeleteConfirm');if(!action||button.disabled)return;
      button.disabled=true;
      try{await action();closeControlledDelete();}
      catch(error){$('e050DeleteError').textContent=error.message;$('e050DeleteError').hidden=false;}
      finally{button.disabled=false;}
    });
    $('e028RoutingRows').addEventListener('click',event=>{
      const button=event.target.closest('[data-action]'),row=button?.closest('[data-product]');
      if(!row||button.disabled)return;
      const f=row.dataset.factory,p=row.dataset.product,action=button.dataset.action;
      if(action==='delete')return deleteRoutingFromTable(f,p);
      if(action==='edit')return openManualRouting(f,p);
    });
    $('e029StaffSummary').addEventListener('click',event=>{
      const summary=event.target.closest('summary');
      if(!summary||!$('e029StaffSummary').contains(summary))return;
      const details=summary.parentElement;
      if(!details.matches('details.e045-tree-factory,details.e045-tree-sector'))return;
      // O comportamento nativo do <details> acontece depois do click.
      // Esperar o proximo frame evita filtrar quando o usuario apenas recolhe.
      const key=details.dataset.treeKey;
      requestAnimationFrame(()=>{
        const current=[...$('e029StaffSummary').querySelectorAll('details[data-tree-key]')].find(item=>item.dataset.treeKey===key);
        if(!current?.open)return;
        const parts=key.split(':');
        if(parts[0]==='f')selectStaffFromTree(parts[1]);
        if(parts[0]==='s')selectStaffFromTree(parts[1],parts.slice(2).join(':'));
      });
    });
    $('e028StaffFactory').addEventListener('change',()=>fillStaffLines());$('e028StaffForm').addEventListener('submit',submitStaff);$('e028StaffReset').addEventListener('click',resetForm);
    $('e028StaffFilterFactory').addEventListener('change',()=>{filterSectors();$('e029StaffFilterSector').value='';renderStaff({expandList:true});});
    $('e029StaffFilterSector').addEventListener('change',()=>renderStaff({expandList:true}));
    $('e028StaffSearch').addEventListener('input',()=>renderStaff({expandList:true}));
    $('e046StaffClearFilters').addEventListener('click',()=>{clearStaffFilters();$('e028StaffSearch').focus({preventScroll:true});});
    $('e028StaffRows').addEventListener('click',async e=>{const b=e.target.closest('[data-action]'),id=b?.closest('[data-staff-id]')?.dataset.staffId;if(!id)return;if(b.dataset.action==='edit')return editStaff(id);const item=cache.employees.find(x=>x.id===id);if(!confirm(`Excluir ${item.name}?`))return;try{const next=structuredClone(cache);next.employees=next.employees.filter(x=>x.id!==id);await save(next);render();}catch(x){message('e028StaffFeedback',x.message,'error');}});
    $('e030StructureKind').addEventListener('change',structureVisibility);
    $('e047StructureKindView').addEventListener('change',e=>{$('e030StructureKind').value=e.target.value;structureVisibility();});
    $('e047StructureFilterField').addEventListener('change',renderStructure);
    $('e047StructureSearch').addEventListener('input',renderStructure);
    $('e047StructureClearFilters').addEventListener('click',()=>{$('e047StructureFilterField').value='all';$('e047StructureSearch').value='';renderStructure();$('e047StructureSearch').focus({preventScroll:true});});
    $('e047OpenStructure').addEventListener('click',()=>openStructureDrawer());
    $('e047StructureClose').addEventListener('click',closeStructureDrawer);
    $('e047StructureCancel').addEventListener('click',closeStructureDrawer);
    $('e047StructureDrawer').addEventListener('click',e=>{const d=$('e047StructureDrawer'),r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeStructureDrawer();});
    $('e030StructureForm').addEventListener('submit',submitStructure);
    $('e030StructureRows').addEventListener('click',e=>{
      const row=e.target.closest('[data-structure-code]');if(!row)return;
      if(e.target.closest('[data-delete-factory]')){openFactoryDelete(row.dataset.structureCode);return;}
      if(e.target.closest('[data-delete-structure]')){deleteStructureFromTable(row);return;}
      if(e.target.closest('[data-edit-structure]'))editStructureFromTable(row);
    });
    $('e046FactoryDeleteClose').addEventListener('click',closeFactoryDelete);
    $('e046FactoryDeleteCancel').addEventListener('click',closeFactoryDelete);
    $('e046FactoryDeleteConfirm').addEventListener('click',confirmFactoryDelete);
    $('e046FactoryDeleteType').addEventListener('input',()=>{$('e046FactoryDeleteConfirm').disabled=$('e046FactoryDeleteType').value.trim()!==pendingFactoryDelete;});
    $('e046FactoryDeleteDialog').addEventListener('close',()=>{pendingFactoryDelete='';});
    window.addEventListener('storage',e=>{if(e.key===KEY&&!window.FacchiniShared?.authenticated()){read();if(permitted())render();window.FacchiniLoans?.refresh?.();}});
    $('e030ImportKind').addEventListener('change',schema);$('e030MasterFile').addEventListener('change',e=>loadFile(e.target.files[0]));$('e030ConfirmMasterImport').addEventListener('click',confirmImport);
  }
  window.FacchiniProcessMaster={init,render,read,permitted,replaceFromShared,data:()=>structuredClone(cache),snapshot:()=>cache,applyCatalog,factories,sectors,sector,lineFor,inferSkill,roleName,validateImport,csvTable,loadFile,confirmImport,routeId,openImport,activateTab,renderAccess,resetImportSelection:schema};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
