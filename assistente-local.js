"use strict";

/**
 * Recuperação local explicável: cada pergunta consulta o estado atual dos
 * produtos, plantas, indicadores e regras. Respostas usam templates verificáveis
 * e referências aos registros recuperados; nenhuma API de LLM é utilizada.
 * O índice é reconstruído a cada pergunta para refletir alterações no painel.
 */
const RAG_SEARCH_STOPWORDS = new Set([
  "o", "a", "os", "as", "de", "da", "do", "das", "dos", "em", "na", "no", "nas", "nos", "e", "é", "um", "uma", "por", "pra", "para", "qual", "quais", "quanto", "quantas", "quantos", "tem", "sao", "são", "me", "mostre", "mostrar", "consegue", "pode", "sobre", "meu", "minha", "neste", "esse", "este", "aqui", "hoje", "agora", "sistema", "que", "como"
]);

function normalizeRagText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function ragWords(value) {
  return normalizeRagText(value).split(" ").filter((word) => word.length > 1 && !RAG_SEARCH_STOPWORDS.has(word));
}
function ragReferenceContext() {
  return state.activeView === "operational" ? state.operationalFactoryKey : state.managementFactoryKey;
}
function localDataOrigin() {
  if (window.FacchiniE010?.active()) {
    return "Registros diários importados por planilha; os valores de eficiência medida são utilizados quando informados. Conexões automáticas ainda não habilitadas.";
  }
  return INTEGRATION_CONFIG.mode === "mock"
    ? "Valores iniciais de referência do sistema, com eventuais ajustes efetuados na interface."
    : "Registros carregados na aplicação, com integração configurada no ambiente.";
}
function ragDateLabel() {
  const date = state.managementDateKey || window.FacchiniE010?.today();
  return date || "data atual";
}
function ragDayProduction(summary) {
  return summary.details.length
    ? `${formatInteger(summary.totalDailyPlanned)} unidades planejadas${summary.totalDailyProduced === null ? "" : ` e ${formatInteger(summary.totalDailyProduced)} produzidas`}`
    : "sem registros nessa data";
}
function buildLocalRagIndex() {
  const docs = [];
  const date = ragDateLabel();
  Object.entries(MOCK_DATA).forEach(([factoryKey, factory]) => {
    const summary = calculateManagementSummary(factoryKey);
    const hasRecords = summary.details.length > 0;
    const average = summary.measuredCount ? summary.measuredAverage : summary.averageEfficiency;
    const efficiencyLabel = summary.measuredCount ? "eficiência medida média" : "eficiência teórica média";
    docs.push({
      type: "factory", factoryKey, label: factory.label, productKey: null,
      title: `${factory.label} · indicadores de ${date}`,
      searchable: `${factory.label} ${factoryKey} fabrica unidade plantas media eficiencia producao diaria planejado realizado mes mensal efetivo quadro colaboradores presente registrados absenteismo setores linhas`,
      summary: !hasRecords
        ? `${factory.label}: não há registros para ${date}. Selecione outra data ou importe os dados correspondentes.`
        : `${factory.label}, ${date}: ${efficiencyLabel} ${formatDecimal(average)}%; produção diária ${ragDayProduction(summary)}; ${summary.totalPresent} colaboradores presentes de ${summary.totalRegistered} registrados; ${summary.attentionLines} linha(s) em atenção.`,
      source: `Indicadores calculados / ${factory.label} / ${date}`,
      data: summary
    });
    const plans = buildDecisionPlans(factoryKey);
    getCurrentProducts(factoryKey).forEach(([productKey, product]) => {
      const metrics = calculateProductMetrics(product);
      const plan = plans.get(productKey);
      const measured = Number(product.measuredEfficiency);
      const hasMeasured = product.measuredEfficiency !== null && product.measuredEfficiency !== undefined && Number.isFinite(measured);
      const measuredLabel = hasMeasured ? `eficiência medida ${formatDecimal(measured)}%` : `eficiência teórica ${formatDecimal(metrics.realEfficiency)}%`;
      const dailyProduced = product.producedUnits === null || product.producedUnits === undefined ? "não informada" : formatInteger(Number(product.producedUnits));
      docs.push({
        type: "line", factoryKey, productKey, label: product.label,
        title: `${factory.label} · ${product.label} · ${date}`,
        searchable: `${factory.label} ${factoryKey} ${product.label} ${product.sector} eficiencia medida teorica meta producao diaria realizada planejada efetivo colaboradores presentes registrados necessidade solicitar emprestimo hora extra contratacao dias absenteismo minutos`,
        summary: `${factory.label} / ${product.label} / ${date}: meta diária ${formatInteger(metrics.goal)} unidades, produção realizada ${dailyProduced}, ${measuredLabel}; presentes ${metrics.present}, necessários ${metrics.requiredEmployees} (exatos ${formatDecimal(metrics.requiredEmployeesExact, 2)}), registrados ${metrics.registered}, absenteísmo ${formatDecimal(metrics.absenteeism)}%. ${plan ? `Recomendação: ${plan.recommendation}.` : "Sem recomendação disponível."}`,
        source: `Dados do produto / ${factory.label} / ${product.label} / ${date}`,
        product, metrics, plan,
        measuredEfficiency: hasMeasured ? measured : null,
        dailyProduced: product.producedUnits === null || product.producedUnits === undefined ? null : Number(product.producedUnits)
      });
    });
  });
  const methodology = [
    {
      type: "rule", title: "Capacidade, eficiência e meta de 85%",
      searchable: "formula calcular calculo eficiencia 85 produtividade capacidade teórica teorica tempo turno meta carga min homem capacidade pessoas necessarias",
      summary: "Carga total = meta do dia × minutos-homem por unidade. Pessoas exatas necessárias = carga ÷ (468 × 0,85). Eficiência de capacidade = 85 × colaboradores presentes ÷ necessidade exata. O índice não é OEE; turno líquido de cálculo 468 minutos.",
      source: "calculateProductMetrics / regras do código"
    },
    {
      type: "rule", title: "Empréstimo de colaboradores",
      searchable: "emprestimo emprestar ceder cedivel colaborador transferir realocar remanejar doador emprestimos setores prioridade",
      summary: "Primeira prioridade: avaliar empréstimo de excedentes inteiros em outras linhas da mesma fábrica, mantendo a capacidade mínima estimada de cada doadora. A disponibilidade depende de habilidades, distância, supervisão e aprovação; não é garantida só pelo número.",
      source: "buildDecisionPlans / diretriz de prioridade informada"
    },
    {
      type: "rule", title: "Contingência de hora extra",
      searchable: "hora extra overtime he calculo minutos adicional contingencia custo pessoas turno capacidade",
      summary: "Segunda prioridade: após empréstimos possíveis, minutos adicionais por pessoa = carga em min-h ainda descoberta ÷ (pessoas após empréstimo × 0,85). Triagem ilustrativa de 120 min/pessoa, condicionada à política, legislação, custo, supervisão e máquinas.",
      source: "buildDecisionPlans / cálculo local de contingência"
    },
    {
      type: "rule", title: "Avaliação de contratação",
      searchable: "contratacao contratar vaga contratar funcionarios urgencia recorrencia demanda aumento excessivo rh",
      summary: "Terceira prioridade: apenas avaliar contratação quando nem empréstimos nem hora extra de triagem resolvem a carga. A base local não contém projeção de demanda, custos, orçamento ou tempo de admissão; portanto não é possível recomendar uma contratação aprovada ou comprovar urgência/recorrência.",
      source: "buildDecisionPlans / limitações dos dados"
    },
    {
      type: "rule", title: "Simulações de capacidade e planejamento do mês",
      searchable: "simular simulacao hipotetico cenario meta mensal dias disponiveis calculo capacidade horas pessoas planejamento",
      summary: "O simulador calcula carga em minutos-homem, efetivo necessário, capacidade por dia, projeção de meta mensal (meta diária × dias disponíveis) e hora extra teórica. Não altera os registros. Não otimiza sequências multioperacionais ou gargalos sem dados de roteiro/recursos.",
      source: "simulador-local.js / fórmulas de capacidade"
    },
    {
      type: "rule", title: "Dias disponíveis e projeção mensal",
      searchable: "dias disponiveis mes mensal meta diaria producao acumulada projeção planejamento",
      summary: "Os dias disponíveis ajustam a projeção do volume planejado no mês (meta diária × dias). Não alteram automaticamente a meta do dia nem a produção efetivamente registrada. Uma demanda mensal desejada deve ser informada separadamente para calcular a meta diária necessária.",
      source: "FacchiniE026Planning / renderManagementTable"
    },
    {
      type: "rule", title: "Origem e integração de dados",
      searchable: "teep hcm agf api integracao dados fonte origem mock simulado simulacao simulados real atualizado medicao apontamento previsao historico",
      summary: localDataOrigin() + " A atualização automática por TEEP, HCM e AGF ainda não está habilitada; a análise diária utiliza a data selecionada no painel.",
      source: "Configuração de origem e integração do sistema"
    }
  ];
  docs.push(...methodology);
  return docs;
}
function detectRagFactory(question) {
  const normalized = normalizeRagText(question);
  for (const [key, factory] of Object.entries(MOCK_DATA)) {
    if (new RegExp(`\\b${normalizeRagText(factory.label)}\\b`).test(normalized) ||
        new RegExp(`\\b${key.toLowerCase()}\\b`).test(normalized) ||
        new RegExp(`\\b(?:fabrica|unidade) ${key.slice(1)}\\b`).test(normalized)) return key;
  }
  return null;
}
function detectRagProducts(question) {
  const normalized = normalizeRagText(question);
  return [...new Set(Object.values(MOCK_DATA).flatMap((factory) => Object.values(factory.products).map((item) => item.label)))]
    .filter((label) => normalized.includes(normalizeRagText(label)));
}
function ragResponse(answer, sources = []) {
  return { answer, sources: [...new Set(sources)] };
}
function factoryLines(factoryKey, index) {
  return index.filter((item) => item.type === "line" && item.factoryKey === factoryKey);
}
function answerLocalRagQuestion(question) {
  const quick=window.FacchiniQuickQueries?.definitions.find(item=>[item.label,item.question].some(value=>normalizeRagText(value)===normalizeRagText(question)));
  if(quick)return window.FacchiniQuickQueries.answer(quick.id);
  const scenario=window.FacchiniScenario?.tryAnswer(question);
  if(scenario)return scenario;
  const raw = String(question || "").trim();
  if (!raw) return ragResponse("Digite uma pergunta sobre fábricas, produtos, efetivo ou regras do painel.");
  const text = normalizeRagText(raw);
  const docs = buildLocalRagIndex();
  const factoryKey = detectRagFactory(raw);
  const chosenFactory = factoryKey || ragReferenceContext();
  const products = detectRagProducts(raw);
  const allFactories = Object.keys(MOCK_DATA);
  const isGlobal = /\b(todas|todos|geral|fabrica[s]?|plantas|unidades)\b/.test(text) && !factoryKey;
  const context = isGlobal ? docs.filter((doc) => doc.type === "line") : factoryLines(chosenFactory, docs);

  // A base não contém campos individuais de pessoas, custos ou planos futuros.
  if (/\b(nomes? de funcionarios?|nomes? de colaboradores?|quem sao os funcionarios?|cpf|salario|salarios|custo real|valor em reais|orcamento)\b/.test(text)) {
    return ragResponse("A base atual contém apenas contagens de colaboradores e parâmetros de capacidade. Não há nomes, CPF, salários, custos monetários ou orçamento disponíveis; não vou estimá-los.", ["Esquema de MOCK_DATA / script.js"]);
  }
  if (/\b(hora extra|overtime|emprestimo|emprestar|contratacao|contratar|realocar|remanejar)\b/.test(text) && /\b(como|calcula|criterio|regra|prioridad|quando|decidir|melhor)\b/.test(text)) {
    const options = docs.filter((item) => item.type === "rule" && /(Empréstimo|Contingência|contratação)/i.test(item.title));
    const compare = /\b(criterio|regra|prioridad|melhor|decidir)\b/.test(text);
    const methods = compare ? options : options.filter((item) =>
      /\b(contratacao|contratar)\b/.test(text) ? item.title.includes("contratação") :
      /\b(hora extra|overtime)\b/.test(text) ? item.title.includes("hora extra") :
      /\b(emprestimo|emprestar|realocar|remanejar)\b/.test(text) ? item.title.includes("Empréstimo") : true
    );
    const selected = methods.length ? methods : options;
    return ragResponse(selected.map((method, i) => `${selected.length > 1 ? `${i + 1}. ` : ""}${method.summary}`).join("\n\n"), selected.map((item) => item.source));
  }
  if (/\b(como|calcula|formula|metodologia|explica)\b/.test(text) && /\b(eficiencia|85|necessarios|capacidade|pessoas)\b/.test(text)) {
    const item = docs.find((doc) => doc.type === "rule" && doc.title.includes("85%"));
    return ragResponse(item.summary, [item.source]);
  }
  if (/\b(dias disponiveis|dias do mes|dias produtivos|projecao mensal)\b/.test(text)) {
    const record=docs.find(item=>item.type==='rule'&&item.title==='Dias disponíveis e projeção mensal');
    return ragResponse(record.summary,[record.source]);
  }
  if (/\b(teep|hcm|agf|api|fonte|origem|simulado|reais|historico|previsao|integracao|de onde|dados do sistema|vem os dados)\b/.test(text)) {
    const item = docs.find((doc) => doc.type === "rule" && doc.title.includes("Origem"));
    return ragResponse(item.summary, [item.source]);
  }
  if (/\b(quantas fabricas|quantas plantas|numero de fabricas|quais fabricas|quais plantas)\b/.test(text)) {
    const factories = Object.values(MOCK_DATA).map((f) => f.label);
    return ragResponse(`O sistema contém ${factories.length} fábricas cadastradas: ${factories.join(", ")}. Há ${docs.filter((item) => item.type === "line").length} combinações de fábrica/produto.`, ["Cadastro atual de fábricas e produtos"]);
  }
  const metric = /absenteismo/.test(text) ? "absenteeism" : /producao|produzida|produzido/.test(text) ? "production" : "efficiency";
  const isRanking = /\b(maior|menor|mais|menos|melhor|pior|ranking|lidera|principal)\b/.test(text);
  const askingFactory = /\b(fabrica|planta|unidade)\b/.test(text) && !factoryKey && products.length === 0;
  if (isRanking && askingFactory) {
    const factoryDocs = docs.filter((item) => item.type === "factory");
    const asc = /\b(menor|menos|pior)\b/.test(text);
    const getValue = (item) => metric === "absenteeism" ? item.data.consolidatedAbsenteeism : metric === "production" ? item.data.totalDailyProduced ?? item.data.totalDailyPlanned : item.data.measuredCount ? item.data.measuredAverage : item.data.averageEfficiency;
    const sorted = factoryDocs.sort((a, b) => (asc ? 1 : -1) * (getValue(a) - getValue(b)));
    const first = sorted[0];
    const value = metric === "production" ? `${formatInteger(getValue(first))} unidades no dia selecionado` : `${formatDecimal(getValue(first))}%`;
    return ragResponse(`${first.label} apresenta ${asc ? "o menor" : "o maior"} valor de ${metric === "efficiency" ? "eficiência média" : metric === "production" ? "produção diária" : "absenteísmo consolidado"}: ${value}. Comparação de ${sorted.map((item) => `${item.label}: ${metric === "production" ? formatInteger(getValue(item)) : formatDecimal(getValue(item)) + "%"}`).join("; ")}.`, sorted.map((item) => item.source));
  }
  if (products.length > 0) {
    const subset = docs.filter((item) => item.type === "line" && products.includes(item.label) && (!factoryKey || item.factoryKey === factoryKey));
    if (!subset.length) return ragResponse("Este produto não está cadastrado na fábrica indicada.", ["MOCK_DATA / cadastro de produtos"]);
    return ragResponse(subset.map((item) => item.summary).join("\n\n"), subset.map((item) => item.source));
  }
  if (isRanking && /\b(linha|setor|produto|eficiencia|atencao|deficit)\b/.test(text)) {
    const lines = [...context];
    const asc = /\b(menor|menos|pior|deficit|atencao)\b/.test(text);
    const getValue = (item) => metric === "absenteeism" ? item.metrics.absenteeism : metric === "production" ? item.dailyProduced ?? item.metrics.goal : item.measuredEfficiency ?? item.metrics.realEfficiency;
    lines.sort((a, b) => (asc ? 1 : -1) * (getValue(a) - getValue(b)));
    const best = lines.slice(0, Math.min(lines.length, 6));
    return ragResponse(`Linhas ${asc ? "com valores mais baixos" : "com valores mais altos"} de ${metric === "production" ? "produção diária" : metric === "absenteeism" ? "absenteísmo" : "eficiência"}:\n${best.map((item) => `• ${item.title}: ${metric === "production" ? `${item.dailyProduced === null ? "não informada" : item.dailyProduced} unidades` : `${formatDecimal(getValue(item))}%`}`).join("\n")}`, best.map((item) => item.source));
  }
  if (/\b(abaixo|deficit|deficitario|atencao|critico|emprestimos|emprestimo disponivel|doadores|ceder|faltam)\b/.test(text)) {
    const relevant = context.filter((item) => /\b(ceder|doadores|disponivel|disponiveis|emprestimos)\b/.test(text)
      ? item.metrics.employeesToLend > 0 : item.metrics.realEfficiency < THEORETICAL_EFFICIENCY);
    const list = relevant.slice(0, 8).map((item) => `• ${item.title}: ${formatDecimal(item.metrics.realEfficiency)}%; ${item.metrics.employeesToRequest ? `déficit de ${item.metrics.employeesToRequest} pessoa(s); ${describePlanLoanAvailability(item.plan).label}; ${describePlanLoanAvailability(item.plan).detail}` : `${item.metrics.employeesToLend} cedível(is) estimada(s)`}.`);
    return ragResponse(relevant.length ? `${relevant.length} linha(s) correspondem ao critério:\n${list.join("\n")}` : "Não encontrei linhas com essa condição no recorte atual.", (relevant.length ? relevant : context).slice(0, 8).map((item) => item.source));
  }
  if (factoryKey || /\b(eficiencia|meta|colaboradores|absenteismo|producao|efetivo|resumo|indicadores)\b/.test(text)) {
    const factoryDoc = docs.find((doc) => doc.type === "factory" && doc.factoryKey === chosenFactory);
    const activeLines = factoryLines(chosenFactory, docs);
    const isMetaList = /\b(metas|meta de cada|linhas|setores|produtos)\b/.test(text);
    return ragResponse((factoryDoc?.summary || "Nenhum registro disponível na data selecionada.") + (isMetaList ? `\n${activeLines.map((item) => `• ${item.label}: meta ${item.metrics.goal} unidades/dia; eficiência ${formatDecimal(item.metrics.realEfficiency)}%; ${item.metrics.present} presentes.`).join("\n")}` : ""), [factoryDoc.source, ...(isMetaList ? activeLines.map((item) => item.source) : [])]);
  }
  // Recuperação adicional por termos: recupera apenas excertos do índice local.
  const tokens = ragWords(raw);
  const results = docs.map((item) => {
    const searchable = normalizeRagText(item.searchable + " " + item.title);
    const score = tokens.reduce((acc, token) => acc + (searchable.includes(token) ? (searchable.split(" ").includes(token) ? 3 : 1) : 0), 0);
    return { item, score };
  }).filter(({ score }) => score >= 2).sort((a, b) => b.score - a.score).slice(0, 3);
  if (results.length) {
    return ragResponse(`Encontrei os seguintes registros na base local:\n\n${results.map(({ item }) => `• ${item.summary}`).join("\n\n")}`, results.map(({ item }) => item.source));
  }
  return ragResponse("Não encontrei essa informação entre os dados e regras disponíveis. Posso consultar eficiência, metas, produção, absenteísmo, efetivo, empréstimos, hora extra, contratação e origem dos dados. Não consulto sites externos.");
}

function createReportPayload() {
  const factoryKey = state.managementFactoryKey;
  const summary = calculateManagementSummary(factoryKey);
  const plans = buildDecisionPlans(factoryKey);
  const date=state.managementDateKey||new Date().toISOString().slice(0,10);
  const period=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'long',year:'numeric'}).format(new Date(`${date}T12:00:00`));
  const efficiency=summary.measuredCount>0?summary.measuredAverage:summary.averageEfficiency;
  return {
    factory: MOCK_DATA[factoryKey].label,
    period,
    date,
    generatedAt: new Date().toLocaleString("pt-BR"),
    dataOrigin: localDataOrigin(),
    summary: {
      averageEfficiency: +efficiency.toFixed(3),
      measuredCount:summary.measuredCount,
      hasRecords:summary.details.length>0,
      dailyPlanned:summary.totalDailyPlanned,
      dailyProduced:summary.totalDailyProduced,
      monthProduction: summary.totalMonthlyProduction,
      presentEmployees: summary.totalPresent,
      registeredEmployees: summary.totalRegistered,
      absenteeism: +summary.consolidatedAbsenteeism.toFixed(3),
      attentionLines: summary.attentionLines,
      employeesToRequest: summary.totalToRequest,
      employeesToLend: summary.totalToLend
    },
    rows: summary.details.map(({ productKey, product, metrics }) => {
      const plan = plans.get(productKey);
      return {
        product: product.label, sector: product.sector,
        efficiency: +metrics.realEfficiency.toFixed(3), goal: metrics.goal,
        measuredEfficiency:Number.isFinite(Number(product.measuredEfficiency))&&product.measuredEfficiency!==null?+Number(product.measuredEfficiency).toFixed(3):null,
        dailyProduced:Number.isFinite(Number(product.producedUnits))&&product.producedUnits!==null?Number(product.producedUnits):null,
        monthProduction: Number(product.monthProduction) || 0,
        yearProduction: Number(product.yearProduction) || 0,
        availableDays: window.FacchiniE026Planning?.getDays(factoryKey,productKey,date.slice(0,7)) ?? product.availableDaysOverride ?? countWeekdaysInMonth(new Date(date.slice(0,7)+'-01T12:00:00')),
        productiveDaysYTD: Number(product.productiveDaysYTD) || 0,
        standardMinutes: metrics.standardMinutes, requiredExact: +metrics.requiredEmployeesExact.toFixed(3),
        required: metrics.requiredEmployees, present: metrics.present, registered: metrics.registered,
        absenteeism: +metrics.absenteeism.toFixed(3), toRequest: metrics.employeesToRequest,
        toLend: metrics.employeesToLend, borrowPossible: plan.potentialBorrowed??plan.borrowed,
        borrowQualified:plan.borrowed,borrowPendingValidation:plan.pendingValidation||0,borrowEligibilityNote:describePlanLoanAvailability(plan).detail,
        overtimeMinutes: plan.overtimeMinutes === null ? null : +plan.overtimeMinutes.toFixed(2),
        recommendation: plan.recommendation, finalStaff: metrics.finalSectorEmployees
      };
    })
  };
}

let assistantScrollFrame=0,assistantScrollAnchor=null,assistantOpen=false,assistantCloseTimer=0;
function cancelAssistantAutoScroll() {
  cancelAnimationFrame(assistantScrollFrame);assistantScrollFrame=0;assistantScrollAnchor=null;
}
function appendAssistantText(node,text) {
  const value=String(text),colon=value.indexOf(':');
  if(colon>0&&colon<85) {
    const strong=document.createElement('strong');strong.textContent=value.slice(0,colon+1);
    node.append(strong,document.createTextNode(value.slice(colon+1)));
  } else node.textContent=value;
}
function appendAssistantPlain(message,text) {
  let list=null;
  for(const line of String(text).slice(0,9000).split(/\n/).map(s=>s.trim()).filter(Boolean)) {
    const bullet=/^(?:[•*\-]|\d+\.)\s+/.test(line);
    if(bullet) {
      if(!list){list=document.createElement('ul');list.className='chatbot-text-list';message.append(list);}
      const li=document.createElement('li');appendAssistantText(li,line.replace(/^(?:[•*\-]|\d+\.)\s+/,''));list.append(li);
    } else {
      list=null;const paragraph=document.createElement('p');appendAssistantText(paragraph,line);message.append(paragraph);
    }
  }
}
function appendAssistantStructured(message,result) {
  message.classList.add('chatbot-message--structured');
  const heading=document.createElement('h3');heading.textContent=result.title||'Resultado da consulta';message.append(heading);
  if(result.context){const context=document.createElement('p');context.className='chatbot-answer-context';context.textContent=result.context;message.append(context);}
  if(result.summary){const summary=document.createElement('p');summary.className='chatbot-answer-intro';summary.textContent=result.summary;message.append(summary);}
  for(const part of result.sections||[]) {
    const section=document.createElement('section');section.className='chatbot-answer-section';
    const title=document.createElement('h4');title.textContent=part.heading;section.append(title);
    if(!part.items?.length){const empty=document.createElement('p');empty.className='chatbot-answer-empty';empty.textContent=part.empty||'Nenhum registro no recorte.';section.append(empty);}
    else {
      const list=document.createElement('ul');list.className='chatbot-answer-list';
      let shown=0;
      const more=document.createElement('button');more.type='button';more.className='chatbot-answer-more';
      function nextBatch() {
      const fragment=document.createDocumentFragment();
      for(const item of part.items.slice(shown,shown+12)) {
        const li=document.createElement('li');li.dataset.tone=['risk','warning','positive','info'].includes(item.tone)?item.tone:'neutral';
        const row=document.createElement('div');row.className='chatbot-answer-row';
        const label=document.createElement('span');label.className='chatbot-answer-label';label.textContent=item.label;
        const value=document.createElement('strong');value.className='chatbot-answer-value';value.textContent=item.value;
        row.append(label,value);li.append(row);
        if(item.detail){const detail=document.createElement('p');detail.className='chatbot-answer-detail';detail.textContent=item.detail;li.append(detail);}
        fragment.append(li);
      }
      list.append(fragment);shown=Math.min(part.items.length,shown+12);
      if(shown<part.items.length)more.textContent=`Mostrar mais · ${part.items.length-shown} registros restantes`;
      else more.remove();
      }
      more.addEventListener('click',nextBatch);
      section.append(list);nextBatch();if(shown<part.items.length)section.append(more);
    }
    message.append(section);
  }
}
// Orientação inicial restaurada; aparece uma vez e volta após limpar a conversa.
function ensureAssistantGreeting() {
  const container=dom.chatbotMessages||document.getElementById('chatbotMessages');
  if(!container||container.children.length)return;
  appendAssistantMessage('Olá! Posso ajudar a interpretar os indicadores de eficiência, produção e capacidade do sistema. Selecione uma consulta rápida, simule um cenário ou digite sua pergunta abaixo. As respostas consideram os dados e filtros disponíveis no seu perfil.', 'bot');
  container.lastElementChild?.classList.add('chatbot-message--welcome');
}
function appendAssistantMessage(text, who, sources = []) {
  const container=dom.chatbotMessages||document.getElementById('chatbotMessages');if(!container)return;
  const message=document.createElement('div');message.className=`chatbot-message chatbot-message--${who==='user'?'user':'bot'}`;
  const result=text&&typeof text==='object'?text:null;
  if(result?.sections)appendAssistantStructured(message,result);else appendAssistantPlain(message,result?.answer??text);
  const origins=[...new Set(result?.sources||sources)];
  if(origins.length) {
    const details=document.createElement('details');details.className='chatbot-message-sources';
    const summary=document.createElement('summary');summary.textContent=`Fontes (${origins.length})`;details.append(summary);
    const list=document.createElement('ul');for(const origin of origins.slice(0,5)){const li=document.createElement('li');li.textContent=origin;list.append(li);}
    if(origins.length>5){const li=document.createElement('li');li.textContent=`Mais ${origins.length-5} registros utilizados.`;list.append(li);}details.append(list);message.append(details);
  }
  container.append(message);
  while(container.children.length>26)container.firstElementChild.remove();
  if(who==='user'||!assistantScrollAnchor)assistantScrollAnchor=message;
  if(!assistantScrollFrame)assistantScrollFrame=requestAnimationFrame(()=>{
    assistantScrollFrame=0;const anchor=assistantScrollAnchor;assistantScrollAnchor=null;
    if(!anchor?.isConnected||container.closest('[hidden]'))return;
    const top=Math.max(0,anchor.offsetTop-16);
    if(typeof container.scrollTo==='function')container.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    else container.scrollTop=top;
  });
}
function finishAssistantClose() {
  if(assistantOpen)return;
  clearTimeout(assistantCloseTimer);
  const drawer=document.getElementById('chatbotDrawer'),backdrop=document.getElementById('chatbotBackdrop');
  if(drawer){drawer.hidden=true;drawer.classList.remove('is-closing');}
  if(backdrop){backdrop.hidden=true;backdrop.classList.remove('is-closing');}
  document.body.classList.remove('chatbot-open');
  document.dispatchEvent(new CustomEvent('facchini:assistant-visibility',{detail:{open:false,complete:true}}));
}
function toggleAssistant(open) {
  const drawer = dom.chatbotDrawer || document.getElementById("chatbotDrawer");
  const backdrop = dom.chatbotBackdrop || document.getElementById("chatbotBackdrop");
  const button = dom.chatbotToggleButton || document.getElementById("chatbotToggleButton");
  if (!drawer || !backdrop || !button) return;
  const isOpen=Boolean(open),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(isOpen)ensureAssistantGreeting();
  if(isOpen===assistantOpen&&((isOpen&&!drawer.hidden)||(!isOpen&&drawer.hidden)))return;
  assistantOpen=isOpen;clearTimeout(assistantCloseTimer);cancelAssistantAutoScroll();
  drawer.classList.remove('is-open','is-closing');backdrop.classList.remove('is-open','is-closing');
  if(isOpen) {
    drawer.hidden=false;backdrop.hidden=false;drawer.inert=false;
    drawer.setAttribute('aria-hidden','false');button.setAttribute('aria-expanded','true');
    document.body.classList.add('chatbot-open');drawer.classList.add('is-open');backdrop.classList.add('is-open');
    (dom.chatbotInput||drawer.querySelector('#chatbotInput'))?.focus({preventScroll:true});
  } else {
    if(!button.hidden)button.focus({preventScroll:true});
    drawer.inert=true;drawer.setAttribute('aria-hidden','true');button.setAttribute('aria-expanded','false');
    if(reduced)finishAssistantClose();else{drawer.classList.add('is-closing');backdrop.classList.add('is-closing');assistantCloseTimer=setTimeout(finishAssistantClose,250);}
  }
  document.dispatchEvent(new CustomEvent('facchini:assistant-visibility',{detail:{open:isOpen}}));
}
function sendAssistantQuestion(query,quickId=null) {
  const question = String(query).trim();
  if (!question) return;
  appendAssistantMessage(question, "user");
  let result;
  try{result=(quickId&&window.FacchiniQuickQueries?.answer(quickId))||answerLocalRagQuestion(question);}
  catch(error){console.warn('Consulta não concluída:',error.message);result=ragResponse('Não foi possível concluir a consulta. Confira a fábrica e o período selecionados.');}
  appendAssistantMessage(result, "bot", result.sources);
  if (dom.chatbotInput) dom.chatbotInput.value = "";
}
function closeDecisionTooltips() {
  const dialog = document.getElementById("decisionHelpDialog");
  if (!dialog) return;
  if (dialog.open) dialog.close();
  document.querySelectorAll("[data-decision-help]").forEach(button => button.setAttribute("aria-expanded", "false"));
}
function bindDecisionTooltips() {
  const dialog = document.getElementById("decisionHelpDialog");
  if (!dialog) return;
  document.querySelectorAll("[data-decision-help]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!dialog.open) {
        dialog.showModal();
        button.setAttribute("aria-expanded", "true");
      } else closeDecisionTooltips();
    });
  });
  document.getElementById("decisionHelpCloseButton")?.addEventListener("click", closeDecisionTooltips);
  dialog.addEventListener("close", () => {
    document.querySelectorAll("[data-decision-help]").forEach(button => button.setAttribute("aria-expanded", "false"));
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDecisionTooltips();
  });
}

let enhancementsInitialized = false;
function initializeEnhancements() {
  if (enhancementsInitialized) return;
  if (!dom.chatbotToggleButton) dom.chatbotToggleButton = document.getElementById("chatbotToggleButton");
  if (!dom.chatbotDrawer) dom.chatbotDrawer = document.getElementById("chatbotDrawer");
  if (!dom.chatbotBackdrop) dom.chatbotBackdrop = document.getElementById("chatbotBackdrop");
  if (!dom.chatbotCloseButton) dom.chatbotCloseButton = document.getElementById("chatbotCloseButton");
  if (!dom.chatbotForm) dom.chatbotForm = document.getElementById("chatbotForm");
  if (!dom.chatbotInput) dom.chatbotInput = document.getElementById("chatbotInput");
  // Arquivos deferidos executam com readyState "interactive" antes do cacheDom()
  // registrar todas as referencias impede que Exportar Excel/PDF fiquem sem listener.
  if (!dom.exportExcelButton) dom.exportExcelButton = document.getElementById("exportExcelButton");
  if (!dom.exportPdfButton) dom.exportPdfButton = document.getElementById("exportPdfButton");
  if (!dom.operationalDetails) dom.operationalDetails = document.getElementById("operationalDetails");
  if (!dom.chatbotMessages) dom.chatbotMessages = document.getElementById("chatbotMessages");
  // Priorizar o acesso às consultas rápidas acima da conversa: os detalhes abrem para baixo.
  const assistantOptions=dom.chatbotDrawer?.querySelector('.chatbot-options');
  if(assistantOptions && dom.chatbotMessages)dom.chatbotDrawer.insertBefore(assistantOptions,dom.chatbotMessages);
  if (!dom.chatbotToggleButton || !dom.chatbotDrawer || !dom.chatbotBackdrop || !dom.chatbotForm ||
      !dom.exportExcelButton || !dom.exportPdfButton) return;
  enhancementsInitialized = true;
  window.closeChatbot=()=>toggleAssistant(false);
  window.FacchiniQuickQueries?.populate(document.getElementById('chatbotQuickQueryList'));
  dom.chatbotToggleButton.addEventListener("click", () => toggleAssistant(!assistantOpen));
  dom.chatbotCloseButton.addEventListener("click", () => toggleAssistant(false));
  dom.chatbotBackdrop.addEventListener("click", () => toggleAssistant(false));
  dom.chatbotDrawer.addEventListener('animationend',event=>{if(event.target===dom.chatbotDrawer&&event.animationName==='assistantDrawerOut')finishAssistantClose();});
  dom.chatbotMessages.addEventListener('wheel',cancelAssistantAutoScroll,{passive:true});
  dom.chatbotMessages.addEventListener('touchstart',cancelAssistantAutoScroll,{passive:true});
  document.addEventListener("keydown", (event) => {
    if(assistantOpen&&event.key==='Tab') {
      const focusable=[...dom.chatbotDrawer.querySelectorAll('button,input,select,summary,[tabindex="0"]')].filter(node=>!node.disabled&&!node.closest('[hidden]')&&(node.matches('summary')||!node.closest('details:not([open])')));
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus({preventScroll:true});}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus({preventScroll:true});}
    }
    if (event.key === "Escape") {
      closeDecisionTooltips();
      if (!dom.chatbotDrawer.hidden) toggleAssistant(false);
    }
  });
  dom.chatbotForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendAssistantQuestion(dom.chatbotInput.value);
  });
  dom.chatbotDrawer.querySelectorAll("[data-chat-query]").forEach((button) => {
    button.addEventListener("click", () => sendAssistantQuestion(button.dataset.chatQuery,button.dataset.chatQuick));
  });
  bindDecisionTooltips();
  dom.operationalDetails?.addEventListener("toggle", () => {
    if (dom.operationalDetails.open && state.activeView === "operational") renderOperationalDashboard();
  });
  const onExport = (format) => {
    try {
      if (!window.EfficiencyReports) throw new Error("O módulo de exportação não está disponível.");
      const payload = createReportPayload();
      const name = `Facchini_Eficiencia_${state.managementFactoryKey}_${new Date().toISOString().slice(0, 10)}.${format}`;
      if (format === "xlsx") window.EfficiencyReports.downloadExcel(payload, name);
      else window.EfficiencyReports.downloadPdf(payload, name);
      showToast(`Relatório ${format.toUpperCase()} gerado com os dados atuais de ${payload.factory}.`);
    } catch (error) {
      console.error("Erro na exportação do relatório", error);
      showToast(`Não foi possível gerar o ${format.toUpperCase()}. Verifique o navegador.`);
    }
  };
  dom.exportExcelButton?.addEventListener("click", () => onExport("xlsx"));
  dom.exportPdfButton?.addEventListener("click", () => onExport("pdf"));
}

// Inicializacao autonoma da camada de UI. O guard evita listeners duplicados.
if (typeof document !== "undefined" && typeof document.getElementById === "function") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeEnhancements, { once: true });
  } else {
    initializeEnhancements();
  }
}
