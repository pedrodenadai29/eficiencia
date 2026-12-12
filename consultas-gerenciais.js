/* Consultas de gestão: leitura do estado atual, sem escrita ou identificação de pessoas. */
window.FacchiniQuickQueries = (() => {
  'use strict';
  const groups = [
    { title:'Visão gerencial', queries:[
      ['summary','Resumo da fábrica','Resumir os indicadores da fábrica selecionada'],
      ['priorities','Prioridades do dia','Quais setores precisam de atenção na fábrica selecionada?'],
      ['factories','Comparar fábricas','Comparar a capacidade e os resultados das fábricas'],
      ['forecast','Projeção de eficiência','Mostrar a projeção do mês analisado']
    ]},
    { title:'Metas e produção', queries:[
      ['goals','Metas por produto','Mostrar as metas diárias por produto'],
      ['production','Produção realizada','Mostrar a produção realizada por produto'],
      ['monthly','Atendimento da meta mensal','Mostrar o atendimento da meta mensal por produto'],
      ['calendar','Dias e planejamento mensal','Mostrar dias disponíveis e planejamento mensal']
    ]},
    { title:'Equipe e capacidade', queries:[
      ['staff','Efetivo e ausências','Mostrar efetivo e ausências por setor'],
      ['capacity','Capacidade e eficiência','Comparar capacidade e eficiência medida por setor'],
      ['deficits','Setores com déficit','Quais setores precisam de colaboradores?'],
      ['donors','Setores que podem ceder','Quais setores têm excedente estimado?'],
      ['overtime','Horas extras estimadas','Mostrar a contingência estimada de horas extras']
    ]},
    { title:'Decisão e referências', queries:[
      ['loans','Empréstimos registrados','Mostrar solicitações e empréstimos registrados na fábrica'],
      ['structural','Revisões de capacidade','Quais setores exigem revisão estrutural de capacidade?'],
      ['routings','Tempos de roteiro','Mostrar os tempos de roteiro dos produtos'],
      ['rules','Critérios e fórmulas','Explicar os critérios de capacidade e de decisão'],
      ['origin','Origem e cobertura dos dados','Mostrar a origem e a cobertura dos dados utilizados']
    ]}
  ];
  const definitions = groups.flatMap(group=>group.queries.map(([id,label,question])=>({id,label,question,group:group.title})));
  const format = (n,unit='') => `${formatInteger(n)}${unit}`;
  const pct = n => `${formatDecimal(n)}%`;
  const item = (label,value,detail='',tone='neutral') => ({label,value:String(value),detail,tone});
  const section = (heading,items,empty='Nenhum registro atende a esse critério no recorte selecionado.') => ({heading,items,empty});
  function context() {
    const factoryKey=ragReferenceContext(),factory=MOCK_DATA[factoryKey];
    if(!factory)return null;
    const date=state.managementDateKey||window.FacchiniE010?.today?.()||getMonthKey()+'-01';
    const month=date.slice(0,7),summary=calculateManagementSummary(factoryKey),plans=buildDecisionPlans(factoryKey);
    const defaultDays=countWeekdaysInMonth(parseMonthKey(month));
    const rows=summary.details.map(row=>{
      const days=window.FacchiniE026Planning?.getDays(factoryKey,row.productKey,month)??row.product.availableDaysOverride??defaultDays;
      const monthlyGoal=Math.max(0,Number(row.product.goal)||0)*days;
      const produced=row.product.producedUnits;
      const measured=row.product.measuredEfficiency;
      return {...row,plan:plans.get(row.productKey),days,monthlyGoal,
        produced:produced===null||produced===undefined||!Number.isFinite(Number(produced))?null:Number(produced),
        measured:measured===null||measured===undefined||!Number.isFinite(Number(measured))?null:Number(measured)};
    });
    return {factoryKey,factory,date,month,summary,rows};
  }
  function answer(id) {
    const definition=definitions.find(query=>query.id===id);
    if(!definition)return null;
    if(!window.FacchiniE013Auth?.canManage?.())return {title:'Consulta indisponível',summary:'Seu perfil não possui acesso ao assistente gerencial.',sections:[],sources:[]};
    const c=context();
    if(!c)return {title:definition.label,summary:'Selecione uma fábrica com dados cadastrados.',sections:[],sources:[]};
    const {factoryKey,factory,date,month,summary,rows}=c;
    const result={title:definition.label,context:`${factory.label} · ${date}`,summary:'',sections:[],sources:[`Painel atual / ${factory.label} / ${date}`]};
    if(!rows.length&&!['factories','loans','rules','origin','forecast'].includes(id)) {
      result.summary='Sem registros para a fábrica e data selecionadas. Selecione outro período ou importe os dados correspondentes.';
      result.answer=result.title+'\n'+result.context+'\n'+result.summary;return result;
    }
    const label=r=>`${r.product.label} · ${r.product.sector||'Setor não informado'}`;
    const capacityTone=r=>r.metrics.employeesToRequest>0?'risk':r.metrics.employeesToLend>0?'info':'positive';
    if(id==='summary') {
      result.sections=[section('Indicadores do recorte',[
        item('Meta diária',format(summary.totalDailyPlanned,' un.')),
        item('Produção informada',summary.totalDailyProduced===null?'Não informada':format(summary.totalDailyProduced,' un.'),`${rows.filter(r=>r.produced!==null).length} de ${rows.length} linhas com produção diária informada.`),
        item('Capacidade média calculada',pct(summary.averageEfficiency),'Índice de capacidade do quadro, distinto da eficiência medida.'),
        item('Eficiência medida média',summary.measuredCount?pct(summary.measuredAverage):'Não informada',`${summary.measuredCount} linhas com eficiência medida.`),
        item('Efetivo presente / registrado',`${format(summary.totalPresent)} / ${format(summary.totalRegistered)}`),
        item('Absenteísmo consolidado',pct(summary.consolidatedAbsenteeism),'',summary.consolidatedAbsenteeism>5?'risk':'neutral'),
        item('Linhas em atenção',format(summary.attentionLines),'Capacidade abaixo da referência de 85%.',summary.attentionLines?'warning':'positive')])];
    } else if(id==='priorities') {
      const selected=rows.filter(r=>r.metrics.employeesToRequest>0||r.metrics.absenteeism>5).sort((a,b)=>b.metrics.employeesToRequest-a.metrics.employeesToRequest||b.metrics.absenteeism-a.metrics.absenteeism);
      result.sections=[section('Atenção por produto e setor',selected.map(r=>item(label(r),r.metrics.employeesToRequest?`${format(r.metrics.employeesToRequest)} pessoas em falta`:'Absenteísmo elevado',`Capacidade ${pct(r.metrics.realEfficiency)}; absenteísmo ${pct(r.metrics.absenteeism)}. ${r.plan?.recommendation||''}`,r.metrics.employeesToRequest?'risk':'warning')),'Não há déficit ou absenteísmo acima de 5% no recorte.')];
    } else if(id==='factories') {
      result.context=`Todas as fábricas acessíveis · ${date}`;
      result.sections=[section('Comparação de capacidade',Object.entries(MOCK_DATA).map(([key,f])=>({key,f,s:calculateManagementSummary(key)})).sort((a,b)=>b.s.averageEfficiency-a.s.averageEfficiency).map(({f,s})=>item(f.label,s.details.length?pct(s.averageEfficiency):'Sem registros',`Capacidade média calculada. Eficiência medida: ${s.measuredCount?pct(s.measuredAverage):'não informada'}; meta diária ${format(s.totalDailyPlanned)} un.; produção diária ${s.totalDailyProduced===null?'não informada':format(s.totalDailyProduced)+' un.'}; absenteísmo ${pct(s.consolidatedAbsenteeism)}.`)))];
      result.summary='Comparação do índice de capacidade; valores maiores representam margem de quadro frente à carga calculada.';
      result.sources=[`Indicadores das fábricas acessíveis / ${date}`];
    } else if(id==='goals') {
      result.sections=[section('Meta diária e realização',rows.map(r=>item(label(r),format(r.metrics.goal,' un./dia'),`Produção diária: ${r.produced===null?'não informada':format(r.produced)+' un.'}; roteiro ${format(r.metrics.standardMinutes)} min-h/un.`)))];
    } else if(id==='production') {
      result.sections=[section('Produção por produto',rows.map(r=>item(label(r),r.produced===null?'Dia não informado':format(r.produced,' un. no dia'),`Acumulado do mês: ${format(r.product.monthProduction||0)} un.; meta diária: ${format(r.metrics.goal)} un.`,r.produced===null?'neutral':r.produced>=r.metrics.goal?'positive':'warning')))];
    } else if(id==='monthly') {
      result.summary='Atendimento do plano mensal completo: produção acumulada ÷ (meta diária × dias disponíveis).';
      result.sections=[section('Atendimento por produto',rows.map(r=>item(label(r),r.monthlyGoal>0?pct(Math.max(0,Number(r.product.monthProduction)||0)/r.monthlyGoal*100):'Sem meta mensal',`${format(r.product.monthProduction||0)} un. produzidas / ${format(r.monthlyGoal)} un. planejadas; ${format(r.days)} dias disponíveis.`,r.monthlyGoal>0&&r.product.monthProduction>=r.monthlyGoal?'positive':'neutral')))];
    } else if(id==='calendar') {
      result.sections=[section(`Planejamento de ${month}`,rows.map(r=>item(label(r),format(r.days,' dias'),`Meta diária ${format(r.metrics.goal)} un.; plano do mês ${format(r.monthlyGoal)} un.`)))];
    } else if(id==='staff') {
      result.sections=[section('Quadro por produto e setor',rows.map(r=>item(label(r),`${format(r.metrics.present)} presentes / ${format(r.metrics.registered)} registrados`,`${format(r.metrics.absences)} ausências; absenteísmo ${pct(r.metrics.absenteeism)}; necessidade calculada ${format(r.metrics.requiredEmployees)} pessoas.`,r.metrics.absenteeism>5?'risk':'neutral')))];
    } else if(id==='capacity') {
      result.sections=[section('Capacidade e medição separadas',rows.map(r=>item(label(r),pct(r.metrics.realEfficiency),`Índice de capacidade. Eficiência medida: ${r.measured===null?'não informada':pct(r.measured)}; presentes ${format(r.metrics.present)} / necessários ${format(r.metrics.requiredEmployees)}.`,capacityTone(r))))];
    } else if(id==='deficits'||id==='donors') {
      const donor=id==='donors',selected=rows.filter(r=>donor?r.metrics.employeesToLend>0:r.metrics.employeesToRequest>0).sort((a,b)=>donor?b.metrics.employeesToLend-a.metrics.employeesToLend:b.metrics.employeesToRequest-a.metrics.employeesToRequest);
      result.summary=donor?'Excedente estimado de capacidade. Presença, habilidade, turno e liberação são revalidados no modal de empréstimos.':'Déficit calculado para a meta atual. As alternativas dependem da equipe habilitada e da aprovação do responsável.';
      result.sections=[section(donor?'Possíveis setores cedentes':'Necessidade por setor',selected.map(r=>item(label(r),format(donor?r.metrics.employeesToLend:r.metrics.employeesToRequest,donor?' cedíveis estimados':' pessoas em falta'),`Capacidade ${pct(r.metrics.realEfficiency)}; ${format(r.metrics.present)} presentes / ${format(r.metrics.requiredEmployees)} necessários.`,donor?'info':'risk')))];
    } else if(id==='overtime'||id==='structural') {
      const structural=id==='structural',selected=rows.filter(r=>structural?r.plan?.hiringReview:r.metrics.employeesToRequest>0);
      result.summary=structural?'Sinalização para análise de capacidade e demanda; não representa aprovação de contratação.':'Tempo adicional estimado por pessoa após os empréstimos considerados pelo modelo; sujeito à validação operacional.';
      result.sections=[section(structural?'Setores para revisão':'Contingência por setor',selected.map(r=>item(label(r),r.plan?.overtimeMinutes===null?'Sem quadro disponível':formatMinutesAsHours(r.plan?.overtimeMinutes||0),`${r.plan?.recommendation||'Sem recomendação'}; ${format(r.plan?.potentialBorrowed??r.plan?.borrowed??0)} apoios potenciais, ${format(r.plan?.borrowed||0)} com habilitação confirmada. A contingência não considera como confirmado o apoio pendente.`,structural?'risk':'warning')))];
    } else if(id==='loans') {
      const mode=state.activeView==='operational'&&state.operationalShiftMode==='custom'?'night':'day';
      const records=(window.FacchiniLoans?.records?.()||[]).filter(r=>r.factory===factoryKey&&r.date===date&&r.shift===mode);
      const names={pending:'Aguardando cedente',offered:'Oferta aguardando receptor',approved:'Em andamento',returned:'Devolvido',rejected:'Recusado',cancelled:'Cancelado'};
      const sector=key=>MOCK_DATA[factoryKey]?.products?.[key]?.sector||MOCK_DATA[factoryKey]?.products?.[key]?.label||key;
      result.summary=`Registros do turno ${mode==='night'?'noturno':'diurno'} no dia selecionado.`;
      result.sections=[section('Solicitações e decisões registradas',records.map(r=>item(`${sector(r.from)} → ${sector(r.to)}`,`${format(r.count)} pessoa(s) · ${names[r.status]||r.status}`,'',['pending','offered'].includes(r.status)?'warning':r.status==='approved'?'positive':'neutral')),'Nenhum empréstimo registrado para esta fábrica, data e turno.')];
      result.sources=[`Registros de empréstimo / ${factory.label} / ${date}`];
    } else if(id==='routings') {
      result.sections=[section('Tempo padrão por unidade',rows.map(r=>item(label(r),`${formatDecimal(r.metrics.standardMinutes,2)} min-h/un.`,`Carga diária calculada: ${formatDecimal(r.metrics.totalWorkloadMinutes,1)} min-h; turno líquido ${format(r.metrics.shiftMinutes)} min.`)))];
    } else if(id==='forecast') {
      const selectedMonth=state.forecastMonthKey||month;
      result.context=`${factory.label} · mês analisado ${selectedMonth}`;
      const points=window.FacchiniE010?.active()?window.FacchiniE010.efficiencySeries(factoryKey,parseMonthKey(selectedMonth)):null;
      if(!points&&!rows.length){result.summary='Sem registros para analisar a projeção neste recorte.';result.answer=result.title+'\n'+result.context+'\n'+result.summary;return result;}
      if(points&&points.length<5) {
        result.summary='Histórico insuficiente para estimar tendência: são necessárias pelo menos cinco datas.';
        result.sections=[section('Histórico disponível',[
          item('Medições disponíveis',format(points.length)),
          item('Média informada',points.length?pct(points.reduce((n,p)=>n+p.value,0)/points.length):'Não informada'),
          item('Tendência','Indeterminada')])];
      } else {
        const a=buildForecastAnalytics(summary),slope=a.regression.slope;
        result.summary='Estimativa do modelo exibido no painel; não é uma garantia de produção futura.';
        result.sections=[section('Leitura do mês',[
          item('Projeção do próximo dia',pct(a.forecastValues[0])),
          item(`Média dos últimos ${a.windowSize} dias`,pct(a.latestWeeklyAverage)),
          item('Tendência',slope<-.08?'Queda':slope>.08?'Alta':'Estável','',slope<-.08?'risk':slope>.08?'positive':'neutral'),
          item('Consistência estimada',pct(a.confidenceScore)),
          item('Ação sugerida',a.decision.title,a.decision.text)])];
      }
      result.sources=[`Modelo de projeção / ${factory.label} / ${selectedMonth}`];
    } else if(id==='rules') {
      result.sections=[section('Cálculos e ordem de decisão',[
        item('Carga da meta','Meta diária × tempo do roteiro','Unidade: minutos-homem por dia.'),
        item('Necessidade de pessoas','Carga ÷ (minutos líquidos × 0,85)','O planejamento arredonda a necessidade para cima.'),
        item('Índice de capacidade','85% × presentes ÷ necessidade exata','A eficiência medida é um campo independente.'),
        item('Primeira alternativa','Avaliar empréstimo','Verificar habilidades, presença, turno e liberação do cedente.'),
        item('Contingência','Avaliar hora extra residual','O cálculo não autoriza a execução de horas extras.'),
        item('Revisão estrutural','Reavaliar capacidade e demanda','Quando as alternativas estimadas não cobrem a carga.')])];
      result.sources=['calculateProductMetrics / buildDecisionPlans'];
    } else if(id==='origin') {
      result.summary=localDataOrigin();
      result.sections=[section('Cobertura do recorte',[
        item('Linhas no recorte',format(rows.length)),
        item('Produção diária informada',`${rows.filter(r=>r.produced!==null).length} de ${rows.length}`),
        item('Eficiência medida informada',`${rows.filter(r=>r.measured!==null).length} de ${rows.length}`),
        item('Modo de trabalho',window.FacchiniShared?.authenticated?.()?'Servidor compartilhado':'Dados deste navegador'),
        item('Atualização automática industrial','Não habilitada','A presença e os indicadores refletem os dados disponíveis; os atalhos não consultam serviços externos.')])];
    }
    result.answer=[result.title,result.context,result.summary,...result.sections.flatMap(s=>[s.heading,...(s.items.length?s.items.map(i=>`${i.label}: ${i.value}${i.detail?' — '+i.detail:''}`):[s.empty])])].filter(Boolean).join('\n');
    return result;
  }
  function populate(host) {
    if(!host)return;
    const fragment=document.createDocumentFragment();
    for(const group of groups) {
      const section=document.createElement('section');section.className='chatbot-query-group';
      const heading=document.createElement('h3');heading.textContent=group.title;section.append(heading);
      const grid=document.createElement('div');grid.className='chatbot-query-grid';
      for(const [id,label,question] of group.queries) {
        const button=document.createElement('button');button.type='button';button.dataset.chatQuick=id;button.dataset.chatQuery=question;
        button.textContent=label;button.title=question;grid.append(button);
      }
      section.append(grid);fragment.append(section);
    }
    host.replaceChildren(fragment);
  }
  return {definitions,answer,populate};
})();
