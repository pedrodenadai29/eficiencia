"use strict";
/** E026 | Motor determinístico de cenários, ligado ao índice local de consulta.
 * Não executa código enviado pelo usuário, não consulta LLM e NÃO modifica dados.
 * Usa parâmetros explícitos com rastreabilidade. Casos fora da formulação são rejeitados.
 */
window.FacchiniScenario = (()=>{
  const N=(v)=>Number.isFinite(Number(v))?Number(v):NaN;
  const fmt=(n,d=1)=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
  const keyName={meta:'goal',meta_diaria:'goal',goal:'goal',presentes:'present',colaboradores:'present',pessoas:'present',present:'present',tempo_padrao:'standard',minutos_unidade:'standard',standard:'standard',minutos:'standard',dias:'days',dias_disponiveis:'days',days:'days',turno:'shiftMinutes',minutos_turno:'shiftMinutes',shift:'shiftMinutes',eficiencia_alvo:'efficiency',eficiencia:'efficiency',alvo:'efficiency',produzido:'produced',produzidas:'produced',produced:'produced',meta_mensal:'monthlyTarget',demanda_mensal:'monthlyTarget',quantidade_mes:'monthlyTarget',monthlytarget:'monthlyTarget'};
  function bounds(o){
    for(const [key,max,min] of [['goal',1e7,0],['present',10000,0],['standard',1e6,0.01],['days',31,0],['shiftMinutes',1440,1],['efficiency',120,1],['produced',1e7,0],['monthlyTarget',1e8,0]]){
      if(o[key]!==undefined&&(!Number.isFinite(o[key])||o[key]<min||o[key]>max))throw Error(`${key}: valor fora do intervalo permitido.`);
    }
    if(!Number.isInteger(o.days)||!Number.isInteger(o.present)||!Number.isInteger(o.goal))throw Error('Meta diária, presentes e dias devem ser números inteiros.');
  }
  function model(input){
    const a={...input};
    if(a.monthlyTarget!==undefined){
      a.dailyNeededForMonth=a.days>0?Math.ceil(a.monthlyTarget/a.days):null;
      if(a.goal===undefined||a.useMonthlyTargetAsGoal)a.goal=a.dailyNeededForMonth??0;
    }
    bounds(a);
    const target=a.efficiency/100,work=a.goal*a.standard,available=a.present*a.shiftMinutes*target;
    const exact=target*a.shiftMinutes>0?work/(target*a.shiftMinutes):0;
    const required=a.goal>0?Math.ceil(exact):0;
    const capacityDay=a.standard>0?available/a.standard:0;
    const shortage=Math.max(0,work-available);
    const overtime=a.present>0&&target>0?shortage/(a.present*target):null;
    const monthlyPlan=a.days*a.goal;
    const ratio=a.goal>0?capacityDay/a.goal:null;
    return {...a,requiredExact:exact,required,capacityDay,monthlyPlan,capacityMonth:capacityDay*a.days,shortagePeople:Math.max(0,required-a.present),surplusPeople:Math.max(0,Math.floor(a.present-exact)),work,available,overtime,ratio};
  }
  function baseline(){
    const factoryKey=state.activeView==='operational'?state.operationalFactoryKey:state.managementFactoryKey;
    const factory=MOCK_DATA?.[factoryKey];
    if(!factory)throw Error('Selecione uma fábrica com dados cadastrados.');
    const productKey=state.activeView==='operational'?state.operationalProductKey:Object.keys(factory.products||{})[0];
    const product=factory.products?.[productKey];
    if(!product)throw Error('Não existem produtos no recorte selecionado.');
    const reference=state.managementDateKey?.slice(0,7) || new Date().toISOString().slice(0,7);
    const defaultDays=countWeekdaysInMonth(new Date(`${reference}-01T12:00:00`));
    const days=window.FacchiniE026Planning?.getDays(factoryKey,productKey,reference)??product.availableDaysOverride??defaultDays;
    return {factoryKey,productKey,description:`${factory.label} / ${product.label} / ${reference}`,
      goal:Math.max(0,Number(product.goal)||0),present:Math.max(0,Number(product.presentEmployees)||0),
      standard:Math.max(.01,Number(product.standardManMinutesPerUnit)||0),shiftMinutes:Math.max(1,Number(product.shiftMinutes)||468),days,
      efficiency:85};
  }
  function answer(input,extra={}) {
    const b=baseline(),parameters={...b,...input};
    const value=model(parameters);
    const suffix=parameters.monthlyTarget!==undefined?`\n• Demanda mensal hipotética: ${fmt(parameters.monthlyTarget,0)} un.; meta diária mínima para atendê-la: ${value.dailyNeededForMonth===null?'não calculável sem dias':fmt(value.dailyNeededForMonth,0)+' un./dia'}.`:'';
    const monthlyGap=parameters.monthlyTarget!==undefined?`\n• Saldo de programação do mês: ${fmt(value.monthlyPlan-parameters.monthlyTarget,0)} un. (capacidade planejada menos demanda definida).`:'';
    const exact=value.requiredExact?fmt(value.requiredExact,2):'0,00';
    const text=`SIMULAÇÃO HIPOTÉTICA · ${b.description}\n\nParâmetros: meta ${fmt(value.goal,0)} un./dia; ${fmt(value.present,0)} presentes; padrão ${fmt(value.standard,2)} min-h/un.; turno líquido ${fmt(value.shiftMinutes,0)} min; eficiência-alvo ${fmt(value.efficiency,1)}%; ${fmt(value.days,0)} dias disponíveis.\n\n• Carga da meta: ${fmt(value.work,1)} min-h/dia.\n• Efetivo necessário: ${exact} pessoas (arredondado para ${fmt(value.required,0)}).\n• Diferença do quadro: ${value.shortagePeople>0?`faltam ${fmt(value.shortagePeople,0)}`:value.surplusPeople>0?`excedem ${fmt(value.surplusPeople,0)}`:'equilibrado'} colaborador(es), pelo critério de capacidade.\n• Capacidade estimada com os presentes: ${fmt(value.capacityDay,1)} un./dia (equivalente a ${fmt(value.capacityMonth,1)} un. no mês).\n• Projeção da meta mensal: ${fmt(value.monthlyPlan,0)} un. = meta diária × dias disponíveis.${suffix}${monthlyGap}\n• Hora extra teórica para alcançar a meta: ${value.overtime===null?'não calculável sem colaboradores':fmt(value.overtime,0)+' min por presente'}, sujeita a turnos, equipamentos, segurança e aprovação.\n\nPremissas: produtividade linear, minutos-homem do roteiro e disponibilidade integral dos presentes; não modela sequência de operações, gargalos, habilidades ou paradas. Este cenário NÃO altera a programação real.`;
    return {answer:text,sources:['Parâmetros atuais / '+b.description,'Motor local de cenários','Fórmulas de capacidade (min-h/unidade, meta, 468 min de referência)']};
  }
  const normalized=(s)=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function numeric(s){return Number(String(s).replace(/\./g,'').replace(',','.'));}
  function parse(question){
    const q=normalized(question),values={},explicit={};
    // Sintaxe explícita previsível: "meta=15; presentes=8; dias=22".
    const re=/\b([a-z_]+)\s*[:=]\s*(\d+(?:[.,]\d+)?)/g;
    for(const found of q.matchAll(re)){
      const key=keyName[found[1]];if(key){values[key]=numeric(found[2]);explicit[key]=true;}
    }
    const patterns={
      monthlyTarget:[/\b(?:meta|demanda|quantidade)\s*mensal\s*(?:de|para|em|=|:)??\s*(\d+(?:[.,]\d+)?)/],
      goal:[/\bmeta\s*(?:diaria|do dia)?\s*(?:de|para|em|=|:)?\s*(\d+(?:[.,]\d+)?)/,/\b(\d+)\s*unidades?\s*(?:por dia|\/dia)/],
      present:[/\b(?:com|tenho|presentes?|colaboradores?|funcionarios?)\s*(\d+)\s*(?:colaboradores?|funcionarios?|pessoas?)?\b/,/\b(\d+)\s*(?:pessoas|colaboradores|funcionarios)\b/],
      days:[/\b(?:em|com|para|durante|dias disponiveis)\s*(\d+)\s*dias?\b/,/\b(\d+)\s*dias?\b/],
      standard:[/\b(?:tempo padrao|minutos por unidade|padrao)\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)/],
      shiftMinutes:[/\b(?:turno|jornada|minutos de turno)\s*(?:de|=|:)?\s*(\d+)\s*(?:minutos|min)?\b/],
      efficiency:[/\b(?:eficiencia alvo|alvo de eficiencia|objetivo de eficiencia)\s*(?:de|=|:)?\s*(\d+(?:[.,]\d+)?)\s*%?/],
      produced:[/\b(?:produzido|produzidas|realizado)\s*(?:de|=|:)?\s*(\d+)\s*(?:unidades?)?\b/]
    };
    for(const [key,attempts] of Object.entries(patterns)){
      if(explicit[key])continue;
      for(const pattern of attempts){const match=q.match(pattern);if(match){values[key]=numeric(match[1]);break;}}
    }
    return values;
  }
  function tryAnswer(question){
    const q=normalized(question),matching=/(simul|cenario|hipotet|se eu|e se|quantas? pessoas? (?:preciso|seriam)|meta mensal|demanda mensal|capacidade mensal|meta\s*[:=]|presentes\s*[:=]|dias\s*[:=])/.test(q);
    if(!matching)return null;
    const vals=parse(question);
    // Demanda mensal, sem meta diaria explicita, dimensiona automaticamente a meta minima.
    if(vals.monthlyTarget!==undefined && vals.goal===undefined) vals.useMonthlyTargetAsGoal=true;
    const count=Object.keys(vals).length;
    if(!count)return {answer:'Posso calcular cenários de capacidade, efetivo, meta diária e projeção mensal. Informe, por exemplo: "Simule meta=15; presentes=8; dias=22; tempo_padrao=278". Ou abra o formulário “Simular um cenário”. Para gargalos, operações em sequência e programação multi-centro, são necessários roteiros/capacidades adicionais.',sources:['Motor de cenários local · parâmetros suportados']};
    try{return answer(vals,{source:'natural'});}catch(error){return {answer:`Não foi possível simular: ${error.message}. Verifique os parâmetros numéricos.`,sources:['Validação do motor de simulações']};}
  }
  function init(){
    const options=document.getElementById('e026ScenarioOptions'),form=document.getElementById('e026ScenarioForm');
    if(!options||!form)return;
    options.addEventListener('toggle',()=>{if(!options.open)return;try{const b=baseline();for(const [key,field] of [['goal','goal'],['present','present'],['standard','standard'],['days','days']]){const input=form.elements.namedItem(key);if(input)input.value=b[field];}}catch(_){}});
    form.addEventListener('submit',event=>{
      event.preventDefault();const inputs={};for(const key of ['goal','present','standard','days'])inputs[key]=N(form.elements.namedItem(key)?.value);
      let result;try{result=answer(inputs);}catch(ex){result={answer:`Parâmetros inválidos: ${ex.message}`,sources:['Validação dos cenários']};}
      if(typeof appendAssistantMessage==='function'){
        appendAssistantMessage(`Cenário: meta=${inputs.goal}; presentes=${inputs.present}; padrão=${inputs.standard}; dias=${inputs.days}`,'user');
        appendAssistantMessage(result.answer,'bot',result.sources);
      }
      options.open=false;
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  return {model,answer,tryAnswer,parse,init};
})();
