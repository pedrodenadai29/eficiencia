"use strict";

/**
 * FACCHINI - Gestão de Eficiência
 * Dashboard Gerencial + Visão Operacional
 * ------------------------------------------------------------
 * Arquitetura atual:
 * - MOCK_DATA é o catálogo operacional em memória (nome histórico da API).
 * - Inputs gerenciais alteram o estado em memória e são persistidos no localStorage.
 * - As funções de cálculo foram isoladas para facilitar futura substituição por APIs.
 *
 * Regra central solicitada:
 * - 85% representa o ponto de equilíbrio operacional.
 * - Eficiência abaixo de 85% = déficit de capacidade do quadro atual.
 * - Eficiência acima de 85% = margem/superávit com potencial de cessão.
 */

const THEORETICAL_EFFICIENCY = 85;
const DEFAULT_SHIFT_MINUTES = 7 * 60 + 48; // 468 minutos líquidos usados nos cálculos
const DAY_SHIFT_START = "07:00";
const DAY_SHIFT_END = "16:48"; // janela real do turno diurno (9h48 de permanência)
const STORAGE_KEY = window.FacchiniRuntime.storageKey("facchini_eficiencia_management_v1");
const ABSENTEEISM_WARNING_LIMIT = 3;
const ABSENTEEISM_CRITICAL_LIMIT = 5;
const EFFICIENCY_CRITICAL_LIMIT = 75;
const EFFICIENCY_SURPLUS_LIMIT = 92;
// Apenas referência de TRIAGEM operacional para contingência; não representa autorização legal ou política de RH.
const OVERTIME_TRIAGE_LIMIT_MINUTES = 120;
const EDIT_ACCESS_USERNAME = "gerencial";
const EDIT_ACCESS_PASSWORD = window.FACCHINI_EFICIENCIA_CONFIG?.editAccessPassword || "";
const EDIT_ACCESS_SESSION_KEY = window.FacchiniRuntime.storageKey("facchini_eficiencia_edit_access_v1");
const EDIT_ACCESS_HEARTBEAT_INTERVAL_MS = 15_000;
const EDIT_ACCESS_HEARTBEAT_STALE_MS = 120_000;
const EDIT_ACCESS_IDLE_TIMEOUT_MS = 30 * 60_000;
const EDIT_ACCESS_MAX_SESSION_MS = 8 * 60 * 60_000;

/**
 * Camada de integração preparada para TEEP/HCM/AGF.
 * ----------------------------------------------------
 * mode = "mock": nome legado do modo de apontamento manual, sem geração automática de registros.
 * mode = "api": habilita consumo HTTP por polling nos endpoints configurados.
 * mode = "websocket": habilita canal TEEP em tempo real quando websocketUrl existir.
 *
 * Em produção, os apontamentos producedUnits do TEEP alimentarão dinamicamente
 * a produção realizada; a eficiência será correlacionada ao ritmo de apontamentos e ao efetivo HCM.
 */
const INTEGRATION_CONFIG = Object.freeze({
  mode: "mock",
  staleAfterMs: 30_000,
  teep: {
    enabled: true,
    transport: "polling",
    pollingIntervalMs: 5_000,
    apiBaseUrl: "",
    websocketUrl: "",
    endpoints: {
      productionSnapshot: "/api/teep/production/snapshot"
    }
  },
  hcm: {
    enabled: true,
    transport: "polling",
    pollingIntervalMs: 15_000,
    apiBaseUrl: "",
    endpoints: {
      workforceSnapshot: "/api/hcm/workforce/snapshot"
    }
  }
});

const integrationRuntime = {
  overallStatus: "warning",
  teepStatus: "warning",
  hcmStatus: "warning",
  lastSync: null,
  teepLastSync: null,
  hcmLastSync: null,
  lastError: "Aguardando informações operacionais",
  teepSnapshot: null,
  hcmSnapshot: null,
  teepPollTimer: null,
  hcmPollTimer: null,
  websocket: null
};

const OPERATIONAL_TELEMETRY_MAX_POINTS = 96;
const OPERATIONAL_TELEMETRY_SAMPLE_INTERVAL_MS = 5 * 60_000;
// Antes da chegada de histórico TEEP real, a linha nasce neutra/estável, sem ruído artificial.
const operationalTelemetryRuntime = {
  seriesByKey: new Map(),
  lastTimestampByKey: new Map()
};

// E072: catálogo inicialmente vazio, populado apenas por cadastros/importações autorizados.
// O identificador MOCK_DATA foi mantido por compatibilidade entre módulos.
const MOCK_DATA = {};

const state = {
  activeView: "management",
  managementFactoryKey: "",
  operationalFactoryKey: "",
  operationalProductKey: "",
  toastTimer: null,
  theme: "light",
  operationalShiftMode: "day",
  customShiftStart: "",
  customShiftEnd: "",
  customDayShiftStart: "",
  customDayShiftEnd: "",
  forecastChart: null,
  forecastRenderSignature: "",
  forecastMonthKey: "",
  forecastPulseRaf: null,
  operationalTelemetryKey: "",
  editAccessUnlocked: false,
  editAccessUnlockedAt: 0,
  editAccessLastActivityAt: 0,
  editAccessLastHeartbeatAt: 0,
  editAccessHeartbeatTimer: null,
  editAccessLastPersistAt: 0,
  pendingEditControl: null,
  scrollIdleTimer: null,
  tableScrollRaf: null,
  systemHealthTimer: null,
  managementDateKey: ""
};

const dom = {};

function cacheDom() {
  [
    "splashScreen",
    "app",
    "systemHealthBadge",
    "systemHealthDot",
    "systemHealthText",
    "systemHealthDetail",
    "managementViewButton",
    "operationalViewButton",
    "themeToggleButton",
    "themeToggleIcon",
    "fullscreenToggleButton",
    "fullscreenToggleIcon",
    "managementView",
    "operationalView",
    "currentDate",
    "currentTime",
    "managementFactorySelect",
    "managementPeriodLabel",
    "managementDecisionSummary",
    "chatbotToggleButton", "chatbotDrawer", "chatbotBackdrop", "chatbotCloseButton", "chatbotMessages", "chatbotForm", "chatbotInput",
    "exportExcelButton", "exportPdfButton", "operationalDetails", "operationalActionUnit",
    "averageEfficiencyCard",
    "averageEfficiencyBadge",
    "averageEfficiencyValue",
    "averageEfficiencyHint",
    "monthlyProductionValue",
    "monthlyProductionHint",
    "absenteeismCard",
    "absenteeismBadge",
    "absenteeismValue",
    "absenteeismHint",
    "attentionLinesCard",
    "attentionLinesValue",
    "attentionLinesHint",
    "workforceBalanceCard",
    "workforceBalanceValue",
    "workforceBalanceHint",
    "alertCounter",
    "alertList",
    "forecastMonthSelect",
    "forecastWeeklyBadge",
    "forecastTrendBadge",
    "forecastConfidenceBadge",
    "efficiencyForecastChart",
    "forecastPointPulse",
    "forecastChartFallback",
    "forecastInsightTitle",
    "forecastInsightText",
    "forecastActionText",
    "productionTableBody",
    "productionTableScroll",
    "tableScrollLeft",
    "tableScrollRight",
    "lastCalculationLabel",
    "operationalFactorySelect",
    "operationalLineSelect",
    "operationalShiftModeSelect",
    "customShiftFields",
    "customShiftStart",
    "customShiftEnd",
    "operationalLineContext",
    "operationalShiftLabel",
    "operationalShiftProgressText",
    "operationalShiftProgressBar",
    "operationalEfficiencyCard",
    "operationalEfficiencyBadge",
    "operationalEfficiencyValue",
    "operationalEfficiencyDelta",
    "operationalEfficiencyBar",
    "operationalEfficiencyHint",
    "operationalEfficiencyRequiredEmployees",
    "operationalEfficiencyPresentEmployees",
    "operationalPaceBadge",
    "operationalProducedUnits",
    "operationalGoal",
    "operationalProductionBar",
    "operationalProductionHint",
    "operationalExpectedUnits",
    "operationalPaceDeltaValue",
    "operationalStaffingBadge",
    "operationalNeededEmployees",
    "operationalPresentEmployees",
    "operationalRegisteredEmployees",
    "operationalAbsenteeism",
    "operationalAbsenteeismDetail",
    "operationalActionPanel",
    "operationalActionIcon",
    "operationalActionTitle",
    "operationalActionDescription",
    "operationalActionNumber",
    "operationalStabilityBadge",
    "operationalTelemetryChart",
    "operationalAverageEfficiency",
    "operationalEfficiencyRange",
    "operationalEfficiencyTrend",
    "editAccessModal",
    "editAccessDialog",
    "editAccessCloseButton",
    "editAccessForm",
    "editAccessUsername",
    "editAccessPassword",
    "editAccessError",
    "editAccessCancelButton",
    "toast",
    "toastMessage"
  ].forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

function clonePlainData(value) {
  return JSON.parse(JSON.stringify(value));
}

function applyStoredOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const stored = JSON.parse(raw);
    Object.entries(stored).forEach(([factoryKey, productOverrides]) => {
      if (!MOCK_DATA[factoryKey]) return;

      Object.entries(productOverrides).forEach(([productKey, values]) => {
        if (!MOCK_DATA[factoryKey].products[productKey]) return;
        Object.assign(MOCK_DATA[factoryKey].products[productKey], values);
      });
    });
  } catch (error) {
    console.warn("Não foi possível recuperar parâmetros armazenados.", error);
  }
}

function persistEditableData() {
  const payload = {};

  Object.entries(MOCK_DATA).forEach(([factoryKey, factory]) => {
    payload[factoryKey] = {};
    Object.entries(factory.products).forEach(([productKey, product]) => {
      payload[factoryKey][productKey] = {
        goal: product.goal,
        availableDaysOverride: product.availableDaysOverride,
        presentEmployees: product.presentEmployees,
        registeredEmployees: product.registeredEmployees
      };
    });
  });

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    window.FacchiniShared?.publishCatalog?.();
  } catch (error) {
    console.warn("Não foi possível persistir parâmetros localmente.", error);
  }
}

function formatFactoryLabel(value) {
  return String(value ?? '').replace(/^Planta(?=\s+\d+\b)/i, 'Fábrica');
}
function getCurrentFactory(factoryKey) {
  return MOCK_DATA[factoryKey];
}
/** A navegação do chão de fábrica não deve depender do filtro de importação da data gerencial.
 * Se um produto não foi apontado/importado para a data, ele continua selecionável.
 */
function getOperationalProducts(factoryKey) {
  const map = new Map(Object.entries(MOCK_DATA[factoryKey]?.products || {}));
  if (window.FacchiniE010?.active()) {
    const today = window.FacchiniE010.today();
    for (const [key, value] of window.FacchiniE010.productsForDate(factoryKey, today) || []) {
      map.set(key, {...(map.get(key) || {}), ...value});
    }
  }
  return [...map.entries()];
}

function getCurrentProducts(factoryKey) {
  if (window.FacchiniE010?.active()) return window.FacchiniE010.productsForDate(factoryKey, state.managementDateKey).map(([key,p])=>[key,window.FacchiniLoans?.effective(factoryKey,key,p,state.managementDateKey)||p]);
  if (state.managementDateKey && state.managementDateKey !== window.FacchiniE010?.today()) return [];
  return Object.entries(getCurrentFactory(factoryKey)?.products || {}).map(([productKey, product])=>{
    const month=state.managementDateKey?.slice(0,7)||getMonthKey();
    const actual=window.FacchiniManualProduction?.monthTotal(factoryKey,productKey,month);
    const daily=window.FacchiniManualProduction?.getForDate(factoryKey,productKey,state.managementDateKey||window.FacchiniManualProduction.today());
    const effective=window.FacchiniLoans?.effective(factoryKey,productKey,product,state.managementDateKey)||product;
    return [productKey,{...effective,
      monthProduction:actual===null||actual===undefined?product.monthProduction:actual,
      producedUnits:daily===undefined?null:daily
    }];
  });
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function debounce(callback, waitMs = 160) {
  let timeoutId = null;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => callback(...args), waitMs);
  };
}

function handleViewportResize() {
  scheduleTableScrollButtonUpdate();

  // Chart.js já possui ResizeObserver responsivo. Evitamos chamar resize() manualmente,
  // pois a chamada duplicada durante redimensionamento pode forçar layouts e repaints.
  if (state.activeView === "operational") {
    window.requestAnimationFrame(() => {
      const series = operationalTelemetryRuntime.seriesByKey.get(getOperationalTelemetryKey()) || [];
      renderOperationalTelemetryCanvas(series);
    });
  }
}

function runWhenBrowserIdle(callback, timeout = 1200) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => callback(), { timeout });
    return;
  }
  window.setTimeout(callback, 180);
}

function handleWindowScrollPerformance() {
  if (!document.body.classList.contains("is-scrolling")) {
    document.body.classList.add("is-scrolling");
  }

  clearTimeout(state.scrollIdleTimer);
  state.scrollIdleTimer = window.setTimeout(() => {
    document.body.classList.remove("is-scrolling");
  }, 140);
}

function formatInteger(value) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function formatDecimal(value, digits = 1) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(Number(value) || 0);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
}

function formatMonthYear(date) {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric"
  }).format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

function formatMinutesAsHours(totalMinutes) {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "—";

  const rounded = Math.ceil(totalMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;

  if (hours === 0) return `${minutes} minuto${minutes === 1 ? "" : "s"}`;
  if (minutes === 0) return `${hours} hora${hours === 1 ? "" : "s"}`;
  return `${hours} hora${hours === 1 ? "" : "s"} e ${minutes} minuto${minutes === 1 ? "" : "s"}`;
}

function formatShiftDuration(totalMinutes) {
  const safeMinutes = Number(totalMinutes) || DEFAULT_SHIFT_MINUTES;
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${hours} hora${hours === 1 ? "" : "s"} e ${minutes} minuto${minutes === 1 ? "" : "s"}`;
}

function countWeekdaysInMonth(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  let weekdays = 0;

  for (let day = 1; day <= lastDay; day += 1) {
    const dayOfWeek = new Date(year, month, day).getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) weekdays += 1;
  }

  return weekdays;
}

function capacityStaffGroup(product) {
  return [String(product.e030SectorCode||product.sector||product.label||'').trim().toLocaleLowerCase('pt-BR'),
    String(product.shiftStart||''),Number(product.shiftMinutes||DEFAULT_SHIFT_MINUTES)].join('|');
}

function calculateProductMetrics(product) {
  const goal = Math.max(0, Number(product.goal) || 0);
  const standardMinutes = Math.max(0, Number(product.standardManMinutesPerUnit) || 0);
  const present = Math.max(0, Number(product.presentEmployees) || 0);
  const registered = Math.max(0, Number(product.registeredEmployees) || 0);
  const shiftMinutes = Math.max(1, Number(product.shiftMinutes) || DEFAULT_SHIFT_MINUTES);

  const planningValid = goal > 0 && standardMinutes > 0;
  const totalWorkloadMinutes = goal * standardMinutes;
  const productiveMinutesPerEmployeeAtTarget = shiftMinutes * (THEORETICAL_EFFICIENCY / 100);
  const requiredEmployeesExact = productiveMinutesPerEmployeeAtTarget > 0
    ? totalWorkloadMinutes / productiveMinutesPerEmployeeAtTarget
    : 0;
  const requiredEmployees = planningValid ? Math.max(1, Math.ceil(requiredEmployeesExact)) : 0;

  // Índice de capacidade solicitado: 85% é o ponto de equilíbrio.
  // present === requiredEmployeesExact -> eficiência = 85.
  // menos pessoas -> abaixo de 85 (déficit); mais pessoas -> acima de 85 (superávit).
  const realEfficiency = planningValid && requiredEmployeesExact > 0
    ? THEORETICAL_EFFICIENCY * (present / requiredEmployeesExact)
    : null;

  const absences = Math.max(0, registered - (product.e030BasePresent ?? present));
  const absenteeism = registered > 0 ? (absences / registered) * 100 : null;

  const deficitExact = Math.max(0, requiredEmployeesExact - present);
  const surplusExact = Math.max(0, present - requiredEmployeesExact);
  const employeesToRequest = planningValid && deficitExact > 0.001 ? Math.ceil(deficitExact) : 0;
  const employeesToLend = planningValid && surplusExact >= 1 ? Math.floor(surplusExact) : 0;

  const regularEffectiveCapacityMinutes = present * shiftMinutes * (THEORETICAL_EFFICIENCY / 100);
  const missingEffectiveMinutes = Math.max(0, totalWorkloadMinutes - regularEffectiveCapacityMinutes);
  const overtimeMinutesPerPresentEmployee = present > 0 && missingEffectiveMinutes > 0
    ? missingEffectiveMinutes / (present * (THEORETICAL_EFFICIENCY / 100))
    : 0;

  let finalSectorEmployees = present;
  let workforceAction = "balanced";
  let workforceActionQuantity = 0;

  if (employeesToRequest > 0) {
    finalSectorEmployees = present + employeesToRequest;
    workforceAction = "request";
    workforceActionQuantity = employeesToRequest;
  } else if (employeesToLend > 0) {
    finalSectorEmployees = present - employeesToLend;
    workforceAction = "lend";
    workforceActionQuantity = employeesToLend;
  }

  return {
    planningValid,
    goal,
    standardMinutes,
    present,
    registered,
    shiftMinutes,
    totalWorkloadMinutes,
    productiveMinutesPerEmployeeAtTarget,
    requiredEmployeesExact,
    requiredEmployees,
    realEfficiency,
    absences,
    absenteeism,
    deficitExact,
    surplusExact,
    employeesToRequest,
    employeesToLend,
    overtimeMinutesPerPresentEmployee,
    finalSectorEmployees,
    workforceAction,
    workforceActionQuantity
  };
}

/**
 * Planejamento de capacidade por fábrica, baseado somente no estado presente.
 * 1) Reserva empréstimos INTEIROS em linhas doadoras sem comprometer sua meta;
 * 2) Calcula contingência em minutos por pessoa após empréstimos;
 * 3) Pede AVALIAÇÃO estrutural apenas se o déficit não couber na triagem de HE.
 * A existência de um doador calculado não confirma competência, disponibilidade,
 * localização física, autorização, custo ou viabilidade de máquinas.
 */
function buildDecisionPlans(factoryKey, operationalOverride = null) {
  const details = getCurrentProducts(factoryKey).map(([productKey, product]) => ({
    productKey,
    product,
    metrics: (operationalOverride && operationalOverride.productKey === productKey)
      ? operationalOverride.metrics : calculateProductMetrics(product)
  }));
  // Sem código de setor, repetições de rótulo também exigem reconciliação do quadro.
  // Isso impede contabilizar duas vezes os mesmos colaboradores em produtos distintos.
  const sectorGroup=capacityStaffGroup;
  const sectorUses=new Map();details.forEach(({product})=>{
    const group=sectorGroup(product);if(group)sectorUses.set(group,(sectorUses.get(group)||0)+1);
  });
  const donors = details.filter((detail) => detail.metrics.planningValid && detail.metrics.employeesToLend > 0).map((detail) => ({
    productKey: detail.productKey, label: detail.product.sector || detail.product.label, available: detail.metrics.employeesToLend,
    initialAvailable: detail.metrics.employeesToLend,
    requiresConsolidation: (sectorUses.get(sectorGroup(detail.product))||0)>1,
    shiftStart: detail.product.shiftStart, shiftMinutes: detail.product.shiftMinutes
  })).sort((a, b) => b.available - a.available);
  const deficits = details.filter((detail) => detail.metrics.planningValid && detail.metrics.employeesToRequest > 0 &&
    (sectorUses.get(sectorGroup(detail.product))||0)<=1).sort((a, b) =>
    (b.metrics.requiredEmployeesExact - b.metrics.present) - (a.metrics.requiredEmployeesExact - a.metrics.present)
  );
  const plans = new Map();
  const reservedSuggestions=new Set();
  for (const detail of deficits) {
    const metrics = detail.metrics;
    let desired = metrics.employeesToRequest;
    let borrowed = 0;
    const sources = [];
    const allocations = [];
    for (const donor of donors) {
      if (desired <= 0) break;
      if (donor.productKey === detail.productKey || donor.available <= 0 || donor.requiresConsolidation) continue;
      // A capacidade no outro turno não pode ser emprestada automaticamente.
      if (String(donor.shiftStart||'')!==String(detail.product.shiftStart||'') ||
          Number(donor.shiftMinutes||DEFAULT_SHIFT_MINUTES)!==Number(detail.product.shiftMinutes||DEFAULT_SHIFT_MINUTES)) continue;
      const qualified=window.FacchiniLoans?.eligible(factoryKey,donor.productKey,detail.productKey).filter(e=>!reservedSuggestions.has(e.id))||[];
      const amount = Math.min(desired, donor.available, qualified.length);
      if(amount<=0)continue;
      qualified?.slice(0,amount).forEach(e=>reservedSuggestions.add(e.id));
      donor.available -= amount;
      desired -= amount;
      borrowed += amount;
      sources.push(`${donor.label}: ${amount}`);
      allocations.push({fromKey:donor.productKey,fromLabel:donor.label,toKey:detail.productKey,
        toLabel:detail.product.sector || detail.product.label,count:amount});
    }
    const staffedAfterBorrow = metrics.present + borrowed;
    const workloadRemaining = Math.max(0, metrics.totalWorkloadMinutes - staffedAfterBorrow * metrics.shiftMinutes * 0.85);
    const overtimeMinutes = staffedAfterBorrow > 0 ? workloadRemaining / (staffedAfterBorrow * 0.85) : null;
    const uncoveredAfterTriage = Math.max(0, workloadRemaining - staffedAfterBorrow * OVERTIME_TRIAGE_LIMIT_MINUTES * 0.85);
    const hiringReview = workloadRemaining > 0.001 && (staffedAfterBorrow === 0 || uncoveredAfterTriage > 0.001);
    let recommendation;
    if (borrowed >= metrics.employeesToRequest && workloadRemaining < 0.001) recommendation = "Empréstimo (validar)";
    else if (hiringReview) recommendation = borrowed > 0 ? "Empréstimo + avaliar capacidade estrutural" : "Avaliar capacidade estrutural";
    else if (borrowed > 0 && overtimeMinutes > 0) recommendation = "Empréstimo + hora extra (validar)";
    else if (borrowed > 0) recommendation = "Empréstimo (validar)";
    else recommendation = "Hora extra (validar)";
    plans.set(detail.productKey, {
      productKey: detail.productKey, needed: metrics.employeesToRequest, borrowed,
      donors: sources, allocations, remainingPeople: Math.max(0, desired), staffedAfterBorrow,
      overtimeMinutes: overtimeMinutes === null ? null : Math.max(0, overtimeMinutes),
      hiringReview, uncoveredAfterTriage, recommendation
    });
  }
  details.forEach(({ productKey, metrics }) => {
    if (!plans.has(productKey)) plans.set(productKey, {
      productKey, needed: 0, borrowed: 0, donors: [], allocations: [], remainingPeople: 0,
      staffedAfterBorrow: metrics.present, overtimeMinutes: 0, hiringReview: false,
      uncoveredAfterTriage: 0,
      recommendation: !metrics.planningValid ? "Cadastro incompleto: revisar meta e roteiro" : metrics.employeesToLend > 0 ? "Possível cessão (validar)" : "Efetivo equilibrado"
    });
  });
  // A capacidade potencial complementa a equipe elegível sem confirmar pessoas.
  // As reservas elegíveis já foram descontadas de donors.available acima.
  const factorySurplus=donors.filter(donor=>!donor.requiresConsolidation).reduce((sum,donor)=>sum+donor.initialAvailable,0);
  const shiftKey=product=>`${String(product.shiftStart||'')}|${Number(product.shiftMinutes||DEFAULT_SHIFT_MINUTES)}`;
  const sameShift=(donor,product)=>shiftKey(donor)===shiftKey(product);
  const shiftSurplus=new Map();donors.filter(donor=>!donor.requiresConsolidation).forEach(donor=>shiftSurplus.set(shiftKey(donor),(shiftSurplus.get(shiftKey(donor))||0)+donor.initialAvailable));
  const sharedSectorSurplus=donors.some(donor=>donor.requiresConsolidation);
  details.forEach(detail=>{
    const plan=plans.get(detail.productKey);
    const requiresConsolidation=(sectorUses.get(sectorGroup(detail.product))||0)>1;
    if(requiresConsolidation){
      // Product workload is known but staffing is shared. Never add it twice.
      plan.recommendation='Consolidar efetivo compartilhado antes de decidir';
      plan.needed=0;
      plan.borrowed=0;
      plan.remainingPeople=0;
      plan.overtimeMinutes=null;
      plan.hiringReview=false;
    }
    Object.assign(plan,{requiresConsolidation,potentialBorrowed:plan.borrowed,pendingValidation:0,
      potentialAllocations:plan.allocations.map(allocation=>({...allocation,eligibility:'confirmed'})),
      factorySurplus,compatibleSurplus:shiftSurplus.get(shiftKey(detail.product))||0,sharedSectorSurplus});
  });
  for(const detail of deficits) {
    const plan=plans.get(detail.productKey);let remaining=plan.needed-plan.borrowed;
    for(const donor of donors) {
      if(remaining<=0)break;
      if(donor.productKey===detail.productKey||donor.available<=0||donor.requiresConsolidation||!sameShift(donor,detail.product))continue;
      const amount=Math.min(remaining,donor.available);donor.available-=amount;remaining-=amount;
      plan.pendingValidation+=amount;plan.potentialBorrowed+=amount;
      plan.potentialAllocations.push({fromKey:donor.productKey,fromLabel:donor.label,toKey:detail.productKey,toLabel:detail.product.sector||detail.product.label,count:amount,eligibility:'pending'});
    }
    if(plan.pendingValidation>0)plan.recommendation='Validar equipe para empréstimo';
  }
  return plans;
}

function describePlanLoanAvailability(plan) {
  if(!plan)return {label:'Planejamento indisponível',detail:''};
  if(plan.requiresConsolidation)return {label:'Quadro compartilhado a consolidar',detail:'Não somar o mesmo efetivo em produtos do mesmo setor.'};
  const potential=plan.potentialBorrowed??plan.borrowed??0,eligible=plan.borrowed||0,pending=plan.pendingValidation||0;
  if(potential>0) {
    const sources=[...new Set((plan.potentialAllocations||plan.allocations||[]).map(row=>row.fromLabel))].join(', ');
    return {label:`${potential} ${potential===1?'possível':'possíveis'}${sources?' · '+sources:''}`,
      detail:pending>0?(eligible?`${eligible} com habilitação confirmada; ${pending} a validar.`:'Presença e habilidade a validar.'):'Equipe elegível; liberação do setor pendente.'};
  }
  if(plan.factorySurplus>0)return {label:plan.compatibleSurplus>0?'Excedente reservado para outras necessidades':'Excedente em outro turno',detail:'Sem apoio elegível reservado para esta linha.'};
  if(plan.sharedSectorSurplus)return {label:'Quadro compartilhado a consolidar',detail:'Validar a capacidade dos produtos do mesmo setor.'};
  return {label:'Sem excedente calculado',detail:''};
}

function renderOperationalTransferMap(factoryKey) {
  if(window.FacchiniLoans){window.FacchiniLoans.render(factoryKey);return;}
  const counter=document.getElementById('e029TransferCounter');
  const host=document.getElementById('e029TransferBody');
  if(!host)return;
  if(state.operationalShiftMode==='custom'){
    if(counter)counter.textContent='Quadro noturno não validado';
    const quick=document.getElementById('e029TransferQuickCount');if(quick)quick.textContent='—';
    host.innerHTML='<div class="e029-transfer-empty"><strong>Sem quadro confirmado para o turno noturno.</strong><p>Os dados de capacidade disponíveis são referências do turno cadastrado. Confirme a equipe do turno noturno antes de sugerir empréstimos entre setores.</p></div>';
    return;
  }
  const plans=[...buildDecisionPlans(factoryKey).values()];
  const deficits=plans.filter(plan=>plan.needed>0);
  const allocations=deficits.flatMap(plan=>plan.allocations||[]);
  const needed=deficits.reduce((total,plan)=>total+plan.needed,0);
  const assigned=allocations.reduce((total,item)=>total+item.count,0);
  const unfilled=deficits.reduce((total,plan)=>total+plan.remainingPeople,0);
  if(counter)counter.textContent=needed?`${assigned} de ${needed} possíveis · ${unfilled} sem cobertura`:'Sem déficit calculado';
  const quick=document.getElementById('e029TransferQuickCount');
  if(quick)quick.textContent=needed?`${deficits.length} ${deficits.length===1?'setor':'setores'}`:'0';
  const rows=deficits.map(plan=>{
    const product=MOCK_DATA?.[factoryKey]?.products?.[plan.productKey];
    const receiver=product?.sector||product?.label||plan.productKey;
    const assignments=plan.allocations||[];
    const sources=assignments.length?assignments.map(item=>`<span class="e029-transfer-source">${escapeMarkup(item.fromLabel)} <strong>cede ${formatInteger(item.count)}</strong></span>`).join(''):
      '<span class="e029-transfer-unknown">Nenhum doador compatível calculado</span>';
    return `<tr><th scope="row">${escapeMarkup(receiver)}<small>Necessita de ${formatInteger(plan.needed)} ${plan.needed===1?'pessoa':'pessoas'}</small></th>
      <td><div class="e029-transfer-sources">${sources}</div></td>
      <td><strong class="${plan.remainingPeople?'e029-transfer-open':''}">${formatInteger(plan.borrowed)} / ${formatInteger(plan.needed)}</strong>
      <small>${plan.remainingPeople?`${formatInteger(plan.remainingPeople)} ainda sem cobertura`:'Necessidade estimada coberta'}</small></td></tr>`;
  }).join('');
  if(deficits.length){host.innerHTML=`<div class="e029-transfer-table-wrap"><table class="e029-transfer-table"><thead><tr><th>Setor receptor</th><th>Possíveis setores doadores</th><th>Cobertura calculada</th></tr></thead><tbody>${rows}</tbody></table></div>`;return;}
  const donors=plans.filter(plan=>MOCK_DATA?.[factoryKey]?.products?.[plan.productKey] &&
    calculateProductMetrics(MOCK_DATA[factoryKey].products[plan.productKey]).employeesToLend>0);
  const list=donors.map(plan=>{
    const product=MOCK_DATA[factoryKey].products[plan.productKey];
    return `<span class="e029-donor-chip">${escapeMarkup(product.sector||product.label)}: ${formatInteger(calculateProductMetrics(product).employeesToLend)} possíveis</span>`;
  }).join('');
  host.innerHTML=`<div class="e029-transfer-empty"><strong>Sem setor receptor com déficit nesta fábrica.</strong><p>${donors.length?'Existe capacidade potencial para cessão, mas nenhum empréstimo é necessário no cenário atual.':'Não há necessidade de transferência calculada neste momento.'}</p>${list?`<div class="e029-donor-chips">${list}</div>`:''}</div>`;
}

function renderManagementDecisionSummary(summary) {
  if (!dom.managementDecisionSummary) return;
  if(summary.details.length && !summary.validPlanningCount){dom.managementDecisionSummary.textContent='Concilie equipes compartilhadas e confira metas diárias e roteiros válidos antes de avaliar capacidade.';return;}
  if(!summary.details.length){dom.managementDecisionSummary.textContent='Aguardando informações reais para avaliar a capacidade.';return;}
  const plans = buildDecisionPlans(state.managementFactoryKey);
  const deficits = [...plans.values()].filter((plan) => plan.needed > 0);
  const lent = deficits.reduce((sum, plan) => sum + plan.borrowed, 0);
  const potential=deficits.reduce((sum,plan)=>sum+(plan.potentialBorrowed??plan.borrowed),0);
  const overtime = deficits.filter((plan) => plan.overtimeMinutes > 0 && !plan.hiringReview).length;
  const structural = deficits.filter((plan) => plan.hiringReview).length;
  dom.managementDecisionSummary.textContent = deficits.length
    ? `${deficits.length} setores com déficit · ${potential} apoios potenciais · ${lent} com habilitação confirmada · ${overtime} contingências de hora extra${structural ? ` · ${structural} setores para análise estrutural` : ""}.`
    : "Não há setores com déficit na meta atual. Avalie cessão somente quando existir demanda comprovada.";
}

function getEfficiencyStatus(efficiency) {
  if (efficiency === null || efficiency === undefined || !Number.isFinite(Number(efficiency))) {
    return {key:'neutral',label:'SEM BASE',className:'status-pill--neutral',rowClass:'row-status--neutral',hint:'Informe uma meta diária e um tempo de roteiro válido.'};
  }
  if (efficiency < EFFICIENCY_CRITICAL_LIMIT) {
    return {
      key: "critical",
      label: "CRÍTICO",
      className: "status-pill--red",
      rowClass: "row-status--critical",
      hint: "Capacidade muito abaixo da eficiência teórica de 85%. Priorizar reforço de efetivo ou contingência de hora extra."
    };
  }

  if (efficiency < THEORETICAL_EFFICIENCY) {
    return {
      key: "attention",
      label: "DEFICITÁRIO",
      className: "status-pill--yellow",
      rowClass: "row-status--attention",
      hint: "Capacidade abaixo do ponto de equilíbrio de 85%."
    };
  }

  if (efficiency > EFFICIENCY_SURPLUS_LIMIT) {
    return {
      key: "surplus",
      label: "SUPERÁVIT",
      className: "status-pill--blue",
      rowClass: "row-status--surplus",
      hint: "Há margem de capacidade. Verificar possibilidade de cessão de colaboradores."
    };
  }

  return {
    key: "ideal",
    label: "ADEQUADO",
    className: "status-pill--green",
    rowClass: "row-status--ideal",
    hint: "Capacidade alinhada ao ponto de equilíbrio operacional."
  };
}

function getAbsenteeismStatus(absenteeism) {
  if (absenteeism === null || absenteeism === undefined || !Number.isFinite(Number(absenteeism)))
    return {key:'neutral',label:'SEM BASE',className:'status-pill--neutral'};
  if (absenteeism > ABSENTEEISM_CRITICAL_LIMIT) {
    return { key: "critical", label: "CRÍTICO", className: "status-pill--red" };
  }

  if (absenteeism > ABSENTEEISM_WARNING_LIMIT) {
    return { key: "attention", label: "ATENÇÃO", className: "status-pill--yellow" };
  }

  return { key: "ideal", label: "CONTROLADO", className: "status-pill--green" };
}

function buildEfficiencyCell(metrics) {
  if(metrics.sharedSector)return '<div class="efficiency-focus" title="Compartilhamento de quadro entre produtos: consolide as horas-homem disponíveis antes de calcular."><strong class="cell-emphasis">—</strong><span class="status-pill status-pill--neutral">CONCILIAR EFETIVO</span></div>';
  const status = getEfficiencyStatus(metrics.realEfficiency);
  const width = metrics.planningValid ? clamp(metrics.realEfficiency, 0, 120) / 1.2 : 0;

  return `
    <div class="cell-stack cell-stack--metric efficiency-focus">
      <span class="efficiency-focus__pulse" aria-hidden="true"></span>
      <strong class="cell-emphasis">${metrics.planningValid?formatDecimal(metrics.realEfficiency)+'%':'—'}</strong>
      <span class="status-pill ${status.className}">${status.label}</span>
      <div class="cell-progress" aria-hidden="true"><span style="width:${width}%"></span></div>
    </div>
  `;
}

function buildAbsenteeismCell(metrics) {
  const status = getAbsenteeismStatus(metrics.absenteeism);
  const absenceLabel = `${metrics.absences} falta${metrics.absences === 1 ? "" : "s"}`;

  return `
    <div class="cell-stack cell-stack--metric">
      <strong class="cell-emphasis">${metrics.absenteeism===null?'—':formatDecimal(metrics.absenteeism)+'%'}</strong>
      <span class="status-pill ${status.className}">${status.label}</span>
      <small>${metrics.absenteeism===null?'Cadastro de efetivo pendente':absenceLabel}</small>
    </div>
  `;
}

function buildWorkforceActionCell(metrics, plan = null) {
  if(plan?.requiresConsolidation)return '<span class="overtime-value overtime-value--none">Consolidar equipe do setor</span>';
  if(!metrics.planningValid)return '<span class="overtime-value overtime-value--none">Sem base para ajuste</span>';
  const frame=(chip,notes='')=>`<div class="e041-analytic-control e041-analytic-control--adjustment"><div class="e041-analytic-main">${chip}</div><div class="e041-analytic-footnote">${notes.trim()?`<span class="e041-observation" tabindex="0" aria-label="Observação: passe o cursor ou use o foco do teclado" aria-describedby="e041ObservationTooltip"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/></svg><span>Observação</span><span class="e041-observation-source" hidden>${notes}</span></span>`:''}</div></div>`;
  if (metrics.workforceAction === "request") {
    const availability=describePlanLoanAvailability(plan);
    return frame(`
      <div class="workforce-balance-chip workforce-balance-chip--request">
        <span class="workforce-balance-chip__value">+${metrics.employeesToRequest}</span>
        <span class="workforce-balance-chip__label">Operadores necessários</span>
      </div>`, `
      <small class="decision-cell-detail">${escapeMarkup(availability.label)}</small>
      ${availability.detail?`<small class="decision-cell-detail">${escapeMarkup(availability.detail)}</small>`:''}
    `);
  }

  if (metrics.workforceAction === "lend") {
    return frame(`
      <div class="workforce-balance-chip workforce-balance-chip--lend">
        <span class="workforce-balance-chip__value">−${metrics.employeesToLend}</span>
        <span class="workforce-balance-chip__label">Operadores cedíveis</span>
      </div>
    `);
  }

  return frame(`
    <div class="workforce-balance-chip workforce-balance-chip--balanced">
      <span class="workforce-balance-chip__value">0</span>
      <span class="workforce-balance-chip__label">Quadro equilibrado</span>
    </div>
  `);
}

function buildOvertimeCell(metrics, plan = null) {
  if (plan?.requiresConsolidation)return '<span class="overtime-value overtime-value--none">Aguardar consolidação setorial</span>';
  if (!metrics.planningValid)return '<span class="overtime-value overtime-value--none">Não calculada</span>';
  if (metrics.employeesToRequest === 0) return `<span class="overtime-value overtime-value--none">Não necessária</span>`;
  if (!plan) {
    return metrics.present > 0 ? `<span>${formatMinutesAsHours(metrics.overtimeMinutesPerPresentEmployee)}</span>`
      : `<span class="overtime-value overtime-value--critical">Sem quadro presente</span>`;
  }
  if (plan.overtimeMinutes === null) {
    return `<span class="overtime-value overtime-value--critical">Sem quadro presente</span>`;
  }
  if (plan.overtimeMinutes < 0.01) {
    return `<span class="overtime-value overtime-value--none">Coberta por empréstimo*</span>`;
  }
  return `<div class="overtime-value overtime-value--required">
    <strong>${formatMinutesAsHours(plan.overtimeMinutes)}</strong>
    <span>${plan.borrowed>0?'por pessoa após apoio elegível':'por pessoa sem apoio elegível'}</span>
    
  </div>`;
}

// Escapar todo texto proveniente de planilhas antes de montar células HTML/atributos.
function escapeMarkup(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function buildEditableInput(factoryKey, productKey, field, value, options = {}) {
  const min = options.min ?? 0;
  const max = options.max ?? 9999;
  const label = options.label || "Valor editável";
  const safeValue = clamp(Math.round(Number(value) || 0), min, max);
  const locked = !state.editAccessUnlocked;

  return `
    <div class="table-stepper${locked ? " is-locked" : " is-unlocked"}">
      <button class="table-stepper__button" type="button" data-stepper="-1" aria-disabled="${locked}" aria-label="Diminuir ${escapeMarkup(label)}">−</button>
      <input
        class="table-input"
        type="number"
        inputmode="numeric"
        min="${min}"
        max="${max}"
        step="1"
        value="${safeValue}"
        data-min="${min}"
        data-max="${max}"
        data-factory="${escapeMarkup(factoryKey)}"
        data-product="${escapeMarkup(productKey)}"
        data-field="${field}"
        aria-label="${escapeMarkup(label)}"
        aria-readonly="${locked}"
        ${locked ? "readonly" : ""}
      />
      <button class="table-stepper__button" type="button" data-stepper="1" aria-disabled="${locked}" aria-label="Aumentar ${escapeMarkup(label)}">+</button>
    </div>
  `;
}

function renderManagementTable() {
  const factoryKey = state.managementFactoryKey;
  const products = getCurrentProducts(factoryKey);
  const referenceMonth = state.managementDateKey ? new Date(`${state.managementDateKey.slice(0,7)}-01T12:00:00`) : new Date();
  const defaultAvailableDays = countWeekdaysInMonth(referenceMonth);
  const plans = buildDecisionPlans(factoryKey);

  const noProducts = products.length === 0;
  document.getElementById('e012AnalyticTable')?.classList.toggle('e074-empty-analytical', noProducts);
  dom.productionTableBody.innerHTML = noProducts
    ? '<tr class="e073-analytic-empty-row"><td colspan="12"><div class="e073-empty-state e073-empty-state--analytical" role="status"><span class="e073-empty-icon" aria-hidden="true">▤</span><strong>Nenhum produto cadastrado</strong><p>Cadastre fábricas, setores e tempos de roteiro na aba Cadastros para iniciar a análise.</p></div></td></tr>'
    : products.map(([productKey, product]) => {
    const metrics = calculateProductMetrics(product);
    const plan = plans.get(productKey);
    if(plan?.requiresConsolidation){
      metrics.sharedSector=true;metrics.planningValid=false;metrics.realEfficiency=null;
      metrics.employeesToRequest=0;metrics.employeesToLend=0;
    }
    const efficiencyStatus = getEfficiencyStatus(metrics.realEfficiency);
    const availableDays = window.FacchiniE026Planning?.getDays(factoryKey, productKey, state.managementDateKey?.slice(0,7)) ?? product.availableDaysOverride ?? defaultAvailableDays;
    const monthlyPlannedUnits = Math.max(0, Number(product.goal) || 0) * availableDays;
    const sectorLabel = product.sector || "Setor não informado";
    const monthAchievement = monthlyPlannedUnits > 0 ? (Math.max(0,Number(product.monthProduction)||0)/monthlyPlannedUnits)*100 : null;


    return `
      <tr class="${efficiencyStatus.rowClass}" data-product-row="${escapeMarkup(productKey)}">
        <th data-column="product" data-label="Produto e setor" headers="analytic-col-product" class="product-column sticky-column" scope="row">
          <div class="product-identity" title="${escapeMarkup(product.sector)} · ${formatInteger(product.standardManMinutesPerUnit)} minutos-homem por unidade">
            <span class="product-identity__status" aria-hidden="true"></span>
            <div>
              <strong>${escapeMarkup(product.label)}</strong>
              <span class="product-identity__sector">${escapeMarkup(sectorLabel)}</span>
              <small class="product-identity__standard" title="Tempo padrão de mão de obra por unidade">Roteiro: ${formatInteger(product.standardManMinutesPerUnit)} min-h/un.</small>
            </div>
          </div>
        </th>
        <td data-column="capacity" data-label="Índice de capacidade" headers="analytic-col-capacity" class="efficiency-real-cell efficiency-real-cell--${efficiencyStatus.key}" title="${plan?.requiresConsolidation?'Índice isolado: efetivo possivelmente compartilhado com outros produtos do setor. Consolidar a equipe antes de decidir.':efficiencyStatus.hint}">${buildEfficiencyCell(metrics)}</td>
        <td data-column="goal" data-label="Meta do dia" headers="analytic-col-goal"><div class="e041-analytic-control"><div class="e041-analytic-main">${buildEditableInput(factoryKey, productKey, "goal", product.goal, { min: 0, max: 999, label: `Meta do dia - ${product.label}` })}</div><div class="e041-analytic-footnote"></div></div></td>
        <td data-column="days" data-label="Dias disponíveis no mês" headers="analytic-col-days"><div class="e041-analytic-control"><div class="e041-analytic-main">${buildEditableInput(factoryKey, productKey, "availableDaysOverride", availableDays, { min: 0, max: 31, label: `Dias disponíveis no mês - ${product.label}` })}</div><small class="e041-analytic-footnote" title="Projeção calculada a partir da meta diária, não é produção realizada"><strong>Projeção: ${formatInteger(monthlyPlannedUnits)} un./mês</strong></small></div></td>
        <td data-column="produced" data-label="Produção do mês" headers="analytic-col-produced"><div class="numeric-cell"><strong>${formatInteger(product.monthProduction)}</strong><span>unidades</span></div></td>
        <td data-column="achievement" data-label="Meta mensal atendida (%)" headers="analytic-col-achievement"><div class="e029-month-achievement"><strong>${monthAchievement===null?'—':formatDecimal(monthAchievement)+'%'}</strong><span>${monthlyPlannedUnits>0?'do plano mensal completo':'Sem meta mensal'}</span><div class="e029-achievement-track" aria-hidden="true"><i style="width:${monthAchievement===null?0:clamp(monthAchievement,0,100)}%"></i></div></div></td>
        <td data-column="registered" data-label="Colaboradores registrados" headers="analytic-col-registered"><div class="e041-analytic-control"><div class="e041-analytic-main">${buildEditableInput(factoryKey, productKey, "registeredEmployees", product.registeredEmployees, { min: 0, max: 999, label: `Colaboradores registrados - ${product.label}` })}</div><div class="e041-analytic-footnote"></div></div></td>
        <td data-column="present" data-label="Colaboradores presentes" headers="analytic-col-present"><div class="e041-analytic-control"><div class="e041-analytic-main">${buildEditableInput(factoryKey, productKey, "presentEmployees", product.e030BasePresent ?? product.presentEmployees, { min: 0, max: 999, label: `Colaboradores presentes - ${product.label}` })}</div><small class="e041-analytic-footnote">${product.e030LoanBalance?`<strong>${product.e030LoanBalance>0?'+':''}${product.e030LoanBalance} empréstimo · ${metrics.present} em operação</strong>`:'<strong>presentes no setor</strong>'}</small></div></td>
        <td data-column="absenteeism" data-label="Absenteísmo" headers="analytic-col-absenteeism">${buildAbsenteeismCell(metrics)}</td>
        <td data-column="adjustment" data-label="Ajuste de efetivo" headers="analytic-col-adjustment">${buildWorkforceActionCell(metrics, plan)}</td>
        <td data-column="recommended" data-label="Quadro após ajuste estimado" headers="analytic-col-recommended">
          <div class="final-workforce ${metrics.workforceAction === "request" ? "final-workforce--request" : metrics.workforceAction === "lend" ? "final-workforce--lend" : "final-workforce--balanced"}">
            <strong>${metrics.planningValid&&!plan?.requiresConsolidation?metrics.finalSectorEmployees:'—'}</strong>
            <span>${plan?.requiresConsolidation?'consolidar quadro do setor':metrics.planningValid?'quadro ideal teórico':'sem base para estimativa'}</span>
          </div>
        </td>
        <td data-column="overtime" data-label="Hora extra" headers="analytic-col-overtime">${buildOvertimeCell(metrics, plan)}</td>
      </tr>
    `;
  }).join("");

  bindTableInputs();
  document.querySelectorAll('#productionTableBody .product-identity').forEach((node) => {
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', `Detalhar produto ${node.querySelector('strong')?.textContent || ''}`);
  });
  dom.lastCalculationLabel.textContent = `Último recálculo: ${formatTime(new Date())}`;
  // A altura acompanha exatamente o cabeçalho mais quatro linhas reais,
  // independentemente de nomes compridos e ajustes nos campos da tabela.
  window.requestAnimationFrame(() => {
    const scroll=dom.productionTableScroll;
    const table=scroll?.querySelector('table');
    const rows=[...(table?.tBodies[0]?.rows||[])].filter(row=>row.hasAttribute('data-product-row')).slice(0,4);
    if(!scroll||!table)return;
    if(!rows.length){scroll.style.removeProperty('--e044-visible-table-height');return;}
    const header=table.tHead?.getBoundingClientRect().height||0;
    const bodyHeight=rows.reduce((sum,row)=>sum+row.getBoundingClientRect().height,0);
    scroll.style.setProperty('--e044-visible-table-height',Math.ceil(header+bodyHeight+3)+'px');
  });
}

function bindTableInputs() {
  dom.productionTableBody.querySelectorAll("input[data-field]").forEach((input) => {
    input.addEventListener("click", handleLockedInputRequest);
    input.addEventListener("change", handleTableInputChange);
    input.addEventListener("keydown", (event) => {
      if (!state.editAccessUnlocked && !["Tab", "Shift", "Escape"].includes(event.key)) {
        event.preventDefault();
        openEditAccessModal(input);
        return;
      }
      if (event.key === "Enter") input.blur();
    });
  });

  dom.productionTableBody.querySelectorAll("button[data-stepper]").forEach((button) => {
    button.addEventListener("click", handleStepperClick);
  });
}

function handleLockedInputRequest(event) {
  if (state.editAccessUnlocked) return;
  event.preventDefault();
  openEditAccessModal(event.currentTarget);
}

function handleStepperClick(event) {
  const button = event.currentTarget;
  if (!state.editAccessUnlocked) {
    event.preventDefault();
    openEditAccessModal(button);
    return;
  }

  const stepper = button.closest(".table-stepper");
  const input = stepper?.querySelector("input[data-field]");
  if (!input) return;

  const delta = Number(button.dataset.stepper) || 0;
  const min = Number(input.dataset.min ?? input.min ?? 0);
  const max = Number(input.dataset.max ?? input.max ?? 9999);
  const current = Number(input.value) || 0;
  input.value = clamp(current + delta, min, max);
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function handleTableInputChange(event) {
  const input = event.currentTarget;
  if (!state.editAccessUnlocked) {
    openEditAccessModal(input);
    renderManagementTable();
    return;
  }
  const factoryKey = input.dataset.factory;
  const productKey = input.dataset.product;
  const field = input.dataset.field;
  const product = window.FacchiniE010?.active()
    ? getCurrentProducts(factoryKey).find(([key]) => key === productKey)?.[1]
    : MOCK_DATA[factoryKey]?.products[productKey];

  if (!product) return;

  const lowerLimit = Number(input.dataset.min ?? 0);
  const upperLimit = Number(input.dataset.max ?? 9999);
  const numericValue = clamp(Math.round(Number(input.value) || 0), lowerLimit, upperLimit);
  input.value = numericValue;
  if (field === "availableDaysOverride") {
    window.FacchiniE026Planning?.setDays(factoryKey, productKey, state.managementDateKey?.slice(0,7), numericValue);
    // Parametro mensal isolado da persistencia global do produto. 
  } else {
    product[field] = numericValue;
    if (window.FacchiniE010?.active()) window.FacchiniE010.updateCurrentProduct(factoryKey, productKey, field, numericValue);
    else persistEditableData();
  }
  renderManagementDashboard();
  renderOperationalSelectors(false);
  renderOperationalDashboard();
  showToast("Indicadores recalculados com os novos parâmetros.");
}

function calculateManagementSummary(factoryKey) {
  const products = getCurrentProducts(factoryKey);
  const groupCounts=new Map();
  for(const [,product] of products){const key=capacityStaffGroup(product);groupCounts.set(key,(groupCounts.get(key)||0)+1);}
  const details = products.map(([productKey, product]) => {
    const metrics=calculateProductMetrics(product);
    if((groupCounts.get(capacityStaffGroup(product))||0)>1){
      metrics.sharedSector=true;metrics.planningValid=false;metrics.realEfficiency=null;
      metrics.employeesToRequest=0;metrics.employeesToLend=0;
    }
    return {productKey,product,metrics};
  });

  const totalMonthlyProduction = details.reduce((sum, item) => sum + (Number(item.product.monthProduction) || 0), 0);
  const totalDailyPlanned = details.reduce((sum, item) => sum + Math.max(0, Number(item.product.goal) || 0), 0);
  const hasProduction=details.some(item=>item.product.producedUnits!==null&&item.product.producedUnits!==undefined);
  const totalDailyProduced = hasProduction
    ? details.reduce((sum,item)=>sum+Math.max(0,Number(item.product.producedUnits)||0),0)
    : null;
  const totalRegistered = details.reduce((sum, item) => sum + item.metrics.registered, 0);
  const totalPresent = details.reduce((sum, item) => sum + item.metrics.present, 0);
  const totalAbsences = details.reduce((sum, item) => sum + item.metrics.absences, 0);
  const sharedStaffing=[...groupCounts.values()].some(count=>count>1);
  const consolidatedAbsenteeism = !sharedStaffing && totalRegistered > 0
    ? (totalAbsences / totalRegistered) * 100
    : null;
  const validPlanning = details.filter(item=>item.metrics.planningValid);
  const averageEfficiency = validPlanning.length
    ? validPlanning.reduce((sum, item) => sum + item.metrics.realEfficiency, 0) / validPlanning.length
    : null;
  const measuredRows=details.filter(item=>Number.isFinite(Number(item.product.measuredEfficiency))&&item.product.measuredEfficiency!==null);
  const measuredAverage=measuredRows.length ? measuredRows.reduce((sum,item)=>sum+Number(item.product.measuredEfficiency),0)/measuredRows.length:null;
  const attentionLines = validPlanning.filter((item) => item.metrics.realEfficiency < THEORETICAL_EFFICIENCY).length;
  const totalToRequest = details.reduce((sum, item) => sum + item.metrics.employeesToRequest, 0);
  const totalToLend = details.reduce((sum, item) => sum + item.metrics.employeesToLend, 0);

  return {
    details,
    totalMonthlyProduction,
    totalDailyPlanned,
    totalDailyProduced,
    totalRegistered,
    totalPresent,
    consolidatedAbsenteeism,
    sharedStaffing,
    averageEfficiency,
    validPlanningCount:validPlanning.length,
    measuredAverage,
    measuredCount:measuredRows.length,
    attentionLines,
    totalToRequest,
    totalToLend
  };
}

function applyKpiTone(card, tone) {
  if (!card) return;
  card.classList.remove("executive-kpi--green", "executive-kpi--yellow", "executive-kpi--red", "executive-kpi--blue");
  if (tone) card.classList.add(`executive-kpi--${tone}`);
}

function renderManagementKpis(summary) {
  if (!summary.details.length) {
    document.querySelectorAll('.executive-kpi').forEach(card=>card.classList.add('e073-kpi-empty'));
    [dom.averageEfficiencyBadge,dom.absenteeismBadge].forEach(b=>{if(b){b.textContent='AGUARDANDO';b.className='status-pill status-pill--neutral';}});
    [dom.averageEfficiencyValue,dom.monthlyProductionValue,dom.absenteeismValue,dom.attentionLinesValue,dom.workforceBalanceValue].forEach(node => {if (node) node.textContent='—';});
    [dom.averageEfficiencyHint,dom.monthlyProductionHint,dom.absenteeismHint,dom.attentionLinesHint,dom.workforceBalanceHint].forEach(node => {if(node)node.textContent='Nenhum registro para o dia selecionado.';});
    return;
  }
  document.querySelectorAll('.executive-kpi').forEach(card=>card.classList.remove('e073-kpi-empty'));
  const kpiEfficiency=summary.measuredCount>0?summary.measuredAverage:summary.averageEfficiency;
  const efficiencyStatus = getEfficiencyStatus(kpiEfficiency);
  const absenteeismStatus = getAbsenteeismStatus(summary.consolidatedAbsenteeism);

  dom.averageEfficiencyValue.textContent = kpiEfficiency === null ? '—' : `${formatDecimal(kpiEfficiency)}%`;
  dom.averageEfficiencyBadge.textContent = efficiencyStatus.label;
  dom.averageEfficiencyBadge.className = `status-pill ${efficiencyStatus.className}`;
  dom.averageEfficiencyHint.textContent = summary.measuredCount>0
    ? `Eficiência medida informada em ${summary.measuredCount} de ${summary.details.length} linhas.`
    : summary.validPlanningCount>0 ? `Índice teórico de capacidade para ${summary.validPlanningCount} linha(s) com meta e roteiro válidos.`
    : 'Configure meta diária e tempo de roteiro para calcular a capacidade.';
  applyKpiTone(dom.averageEfficiencyCard, efficiencyStatus.key === 'neutral' ? null : efficiencyStatus.key === "critical" ? "red" : efficiencyStatus.key === "attention" ? "yellow" : efficiencyStatus.key === "surplus" ? "blue" : "green");

  dom.monthlyProductionValue.textContent = formatInteger(summary.totalDailyPlanned);
  dom.monthlyProductionHint.textContent = summary.totalDailyProduced === null
    ? 'Planejamento do dia · realizado não informado.'
    : `${formatInteger(summary.totalDailyProduced)} unidades produzidas de ${formatInteger(summary.totalDailyPlanned)} planejadas.`;

  dom.absenteeismValue.textContent = summary.consolidatedAbsenteeism===null?'—':`${formatDecimal(summary.consolidatedAbsenteeism)}%`;
  dom.absenteeismBadge.textContent = absenteeismStatus.label;
  dom.absenteeismBadge.className = `status-pill ${absenteeismStatus.className}`;
  dom.absenteeismHint.textContent = summary.sharedStaffing
    ? 'Quadro compartilhado entre produtos: consolidar antes de calcular o absenteísmo global.'
    : summary.consolidatedAbsenteeism===null ? 'Cadastre colaboradores registrados para calcular o absenteísmo.'
    : `${Math.max(0, summary.totalRegistered - summary.totalPresent)} ausências em ${summary.totalRegistered} colaboradores registrados.`;
  applyKpiTone(dom.absenteeismCard, absenteeismStatus.key === 'neutral'?null:absenteeismStatus.key === "critical" ? "red" : absenteeismStatus.key === "attention" ? "yellow" : "green");

  dom.attentionLinesValue.textContent = summary.attentionLines;
  dom.attentionLinesHint.textContent = summary.attentionLines === 0
    ? "Nenhum produto abaixo do ponto de equilíbrio."
    : `${summary.attentionLines} setores abaixo da eficiência teórica de 85%.`;
  applyKpiTone(dom.attentionLinesCard, summary.attentionLines === 0 ? "green" : summary.attentionLines >= 2 ? "red" : "yellow");

  if(summary.sharedStaffing){
    dom.workforceBalanceValue.textContent='—';
    dom.workforceBalanceHint.textContent='Quadro compartilhado: consolidar pessoal por setor antes de somar ajustes.';
    applyKpiTone(dom.workforceBalanceCard,null);
  }else if (summary.totalToRequest > 0) {
    dom.workforceBalanceValue.textContent = `+${summary.totalToRequest}`;
    dom.workforceBalanceHint.textContent = `${summary.totalToRequest} colaboradores necessários; ${summary.totalToLend} disponíveis para avaliação de cessão.`;
    applyKpiTone(dom.workforceBalanceCard, "red");
  } else if (summary.totalToLend > 0) {
    dom.workforceBalanceValue.textContent = `−${summary.totalToLend}`;
    dom.workforceBalanceHint.textContent = `${summary.totalToLend} colaboradores com potencial de cessão entre setores.`;
    applyKpiTone(dom.workforceBalanceCard, "blue");
  } else {
    dom.workforceBalanceValue.textContent = "0";
    dom.workforceBalanceHint.textContent = "Quadro compatível com as metas atuais.";
    applyKpiTone(dom.workforceBalanceCard, "green");
  }
}

function renderManagerReading(summary) {
  const lead = document.getElementById("managerReadingLead");
  const transfers = document.getElementById("managerAvailableTransfers");
  const overtime = document.getElementById("managerOvertimeLines");
  const structural = document.getElementById("managerStructuralLines");
  const action = document.getElementById("managerReadingAction");
  if (!lead || !transfers || !overtime || !structural || !action) return;

  const plans = [...buildDecisionPlans(state.managementFactoryKey).values()];
  const needingPeople = plans.filter(plan => plan.needed > 0);
  const allocatable = needingPeople.reduce((sum, plan) => sum + plan.borrowed, 0);
  const potential=needingPeople.reduce((sum,plan)=>sum+(plan.potentialBorrowed??plan.borrowed),0);
  const overtimeCount = needingPeople.filter(plan => plan.overtimeMinutes > 0.001 && !plan.hiringReview).length;
  const structuralCount = needingPeople.filter(plan => plan.hiringReview).length;
  const difference = summary.averageEfficiency===null?null:THEORETICAL_EFFICIENCY - summary.averageEfficiency;
  const factoryName = formatFactoryLabel(getCurrentFactory(state.managementFactoryKey)?.label||'Fábrica não selecionada');
  const emptyReading = document.getElementById('e073ManagerReadingEmpty');
  lead.closest('.decision-card')?.classList.toggle('e073-reading-empty', !summary.details.length);
  if(emptyReading) emptyReading.hidden=Boolean(summary.details.length);
  if(!summary.details.length){
    lead.textContent='Aguardando cadastro de fábricas, produtos e informações operacionais reais.';
    transfers.textContent='—';overtime.textContent='—';structural.textContent='—';
    action && (action.textContent='Cadastre os dados mestres antes de avaliar alternativas de capacidade.');
    return;
  }
  if(!summary.validPlanningCount){
    lead.textContent='Preencha metas e roteiros, e concilie equipes de setores compartilhados, para habilitar os critérios de decisão.';
    transfers.textContent='—';overtime.textContent='—';structural.textContent='—';
    action.textContent='Nenhum empréstimo ou hora extra deve ser sugerido sem demanda e tempo padrão verificáveis.';
    action.dataset.tone='attention';return;
  }
  lead.textContent = needingPeople.length
    ? `${factoryName} tem ${needingPeople.length} setores com necessidade calculada de reforço. A eficiência média das linhas válidas está ${formatDecimal(Math.abs(difference??0))} pontos percentuais ${difference > 0 ? "abaixo" : "acima"} da eficiência teórica de 85%.`
    : `${factoryName} não apresenta déficit de equipe na meta atual. Verifique absenteísmo, ritmo e manutenção das condições de produção.`;
  transfers.textContent = formatInteger(potential);
  transfers.title=`${potential} apoios potenciais; ${allocatable} com presença e habilidade confirmadas.`;
  const transferDetail=transfers.closest('div')?.querySelector('small');if(transferDetail)transferDetail.textContent=`${allocatable} com habilitação confirmada`;
  overtime.textContent = formatInteger(overtimeCount);
  structural.textContent = formatInteger(structuralCount);
  if (potential>allocatable) {
    action.textContent=`Prioridade: validar presença e habilidade para ${potential} apoios potenciais, dos quais ${allocatable} já possuem elegibilidade confirmada. A contingência continua calculada para a cobertura ainda não validada.`;
    action.dataset.tone='attention';
  } else if (structuralCount > 0) {
    action.textContent = `Prioridade: validar realocações e horas extras possíveis. Existem ${structuralCount} setores que também exigem avaliação estrutural de capacidade; isso não significa contratação automática.`;
    action.dataset.tone = "critical";
  } else if (overtimeCount > 0) {
    action.textContent = "Prioridade: confirmar a disponibilidade de colaboradores entre setores e submeter as horas extras residuais à aprovação de gestores e recursos humanos.";
    action.dataset.tone = "attention";
  } else if (allocatable > 0) {
    action.textContent = "Prioridade: validar as habilidades e liberar os empréstimos sugeridos sem comprometer as metas dos setores doadores.";
    action.dataset.tone = "normal";
  } else {
    action.textContent = "Prioridade: manter a capacidade equilibrada, acompanhar faltas e agir quando surgirem novas necessidades.";
    action.dataset.tone = "normal";
  }
}

function createAlert(type, title, description, meta, productKey, targetColumn) {
  return { type, title, description, meta, productKey, targetColumn };
}

function buildManagementAlerts(summary) {
  const alerts = [];
  const plans = buildDecisionPlans(state.managementFactoryKey);

  summary.details.forEach(({ productKey, product, metrics }) => {
    const plan = plans.get(productKey);
    if (metrics.planningValid && metrics.realEfficiency < EFFICIENCY_CRITICAL_LIMIT) {
      alerts.push(createAlert(
        "critical",
        `${product.label}: capacidade crítica`,
        `Eficiência de capacidade ${formatDecimal(metrics.realEfficiency)}%. ${plan.recommendation}; ${plan.potentialBorrowed??plan.borrowed} apoios potenciais, ${plan.borrowed} com habilitação confirmada.`,
        plan.hiringReview ? "Validar déficit estrutural e urgência da demanda" : `Hora extra residual: ${plan.overtimeMinutes === null ? "sem quadro presente" : formatMinutesAsHours(plan.overtimeMinutes) + " por pessoa"}`,
        productKey, "present"
      ));
    } else if (metrics.planningValid && metrics.realEfficiency < THEORETICAL_EFFICIENCY) {
      alerts.push(createAlert(
        "attention",
        `${product.label}: abaixo de 85%`,
        `Déficit de capacidade calculado. ${plan.recommendation}; empréstimo sujeito a habilitação e autorização.`,
        `Eficiência: ${formatDecimal(metrics.realEfficiency)}%`,
        productKey, "goal"
      ));
    }

    if (metrics.absenteeism > ABSENTEEISM_CRITICAL_LIMIT) {
      alerts.push(createAlert(
        "critical",
        `${product.label}: absenteísmo elevado`,
        `${formatDecimal(metrics.absenteeism)}% de absenteísmo, com ${metrics.absences} faltas no quadro registrado.`,
        "Limite crítico: > 5%",
        productKey, "present"
      ));
    } else if (metrics.absenteeism > ABSENTEEISM_WARNING_LIMIT) {
      alerts.push(createAlert(
        "attention",
        `${product.label}: acompanhar absenteísmo`,
        `${formatDecimal(metrics.absenteeism)}% de absenteísmo. Monitorar impacto no plano diário.`,
        "Faixa de atenção: 3% a 5%",
        productKey, "present"
      ));
    }

    if (metrics.planningValid && metrics.employeesToLend > 0) {
      alerts.push(createAlert(
        "opportunity",
        `${product.label}: oportunidade de balanceamento`,
        `O quadro atual permite avaliar a cessão de ${metrics.employeesToLend} colaboradores sem reduzir o setor abaixo da necessidade calculada.`,
        `Eficiência equivalente: ${formatDecimal(metrics.realEfficiency)}%`,
        productKey, "adjustment"
      ));
    }
  });

  const priority = { critical: 0, attention: 1, opportunity: 2, positive: 3 };
  alerts.sort((a, b) => priority[a.type] - priority[b.type]);
  return alerts.slice(0, 8);
}

function renderManagementAlerts(summary) {
  const alerts = buildManagementAlerts(summary);
  dom.alertCounter.textContent = `${alerts.length} alerta${alerts.length === 1 ? "" : "s"}`;

  if (alerts.length === 0) {
    dom.alertList.innerHTML = !summary.details.length ? `
      <div class="e073-empty-state e073-empty-state--alerts" role="status">
        <span class="e073-empty-icon" aria-hidden="true">▤</span>
        <strong>Sem dados para monitoramento</strong>
        <p>Cadastre fábricas e produtos para visualizar os alertas e recomendações.</p>
      </div>` : `
      <div class="alert-item alert-item--positive">
        <div class="alert-item__icon">✓</div>
        <div><strong>${summary.details.length?'Operação sem alertas prioritários':'Dados operacionais ainda não cadastrados'}</strong><p>${summary.details.length?'Os indicadores estão dentro das faixas de acompanhamento.':'Cadastre uma fábrica e importe os dados reais para iniciar o monitoramento.'}</p></div>
        <span>${summary.details.length?'Monitoramento ativo':'Aguardando dados'}</span>
      </div>
    `;
    return;
  }

  dom.alertList.innerHTML = alerts.map((alert) => {
    const icon = alert.type === "critical" ? "!" : alert.type === "attention" ? "△" : "↗";
    return `
      <button class="alert-item alert-item--${alert.type} e066-alert-link" type="button"
        data-alert-product="${escapeMarkup(alert.productKey)}" data-alert-column="${escapeMarkup(alert.targetColumn)}"
        aria-label="Ir ao ajuste de ${escapeMarkup(alert.title)} no Painel Analítico">
        <span class="alert-item__icon" aria-hidden="true">${icon}</span>
        <span class="e066-alert-copy"><strong>${escapeMarkup(alert.title)}</strong><span class="e066-alert-description">${escapeMarkup(alert.description)}</span></span>
        <span class="e066-alert-meta">${escapeMarkup(alert.meta)}<span class="e066-alert-arrow" aria-hidden="true">↗</span></span>
      </button>
    `;
  }).join("");
}

/* E066: monitoramento gerencial direciona ao produto e ao controle correlato.
 * Não altera valores automaticamente: mantém o ajuste sob decisão humana. */
function navigateToAlertAdjustment(event) {
  const alert = event.target.closest('.e066-alert-link');
  if(!alert || !dom.alertList?.contains(alert)) return;
  const productKey=alert.dataset.alertProduct;
  const column=alert.dataset.alertColumn || 'present';
  const row=[...document.querySelectorAll('#productionTableBody tr[data-product-row]')]
    .find(tr=>tr.dataset.productRow===productKey);
  if(!row) {dom.alertCounter.textContent='Produto não localizado no painel';return;}
  const panel=document.getElementById('e012AnalyticTable');
  const cell=row.querySelector(`[data-column="${column}"]`) || row.querySelector('[data-column="present"]');
  const scroll=dom.productionTableScroll;
  if(!panel||!cell||!scroll)return;
  panel.scrollIntoView({behavior:'smooth',block:'start'});
  const rc=row.getBoundingClientRect(),sc=scroll.getBoundingClientRect();
  scroll.scrollTo({top:Math.max(0,scroll.scrollTop+rc.top-sc.top-sc.height/2+rc.height/2),behavior:'smooth'});
  const control=cell.querySelector('input,button,[tabindex="0"]');
  document.querySelectorAll('.e066-alert-target').forEach(node=>node.classList.remove('e066-alert-target'));
  row.classList.add('e066-alert-target');
  cell.classList.add('e066-alert-target');
  window.setTimeout(()=>{row.classList.remove('e066-alert-target');cell.classList.remove('e066-alert-target');},4200);
  window.setTimeout(()=>{
    if(!row.isConnected)return;
    if(control)control.focus({preventScroll:true});
    else {cell.tabIndex=-1;cell.focus({preventScroll:true});}
  },290);
}
function renderManagementDashboard() {
  const factory = getCurrentFactory(state.managementFactoryKey);
  const now = new Date();
  const summary = calculateManagementSummary(state.managementFactoryKey);

  const selectedDate = state.managementDateKey ? new Date(`${state.managementDateKey}T12:00:00`) : now;
  dom.managementPeriodLabel.textContent = `${formatDate(selectedDate)} · ${factory?formatFactoryLabel(factory.label):'Sem fábrica cadastrada'}`;

  renderManagementKpis(summary);
  renderManagerReading(summary);
  renderManagementAlerts(summary);
  renderForecastPanel(summary);
  renderManagementTable();
  renderManagementDecisionSummary(summary);
}

function populateSelectOptions(selectElement, entries, selectedKey, labelResolver) {
  if (!selectElement) return;

  const fragment = document.createDocumentFragment();
  selectElement.replaceChildren();

  entries.forEach(([key, value]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = labelResolver(value, key);
    option.selected = key === selectedKey;
    fragment.appendChild(option);
  });

  selectElement.appendChild(fragment);
  if (entries.some(([key]) => key === selectedKey)) {
    selectElement.value = selectedKey;
  }
}

function populateFactorySelect(selectElement, selectedKey) {
  const operational=selectElement?.id==='operationalFactorySelect';
  const fixed=operational?window.FacchiniE013Auth?.factoryKey?.():null;
  if(fixed){populateSelectOptions(selectElement,MOCK_DATA[fixed]?[[fixed,MOCK_DATA[fixed]]]:[],fixed,(factory)=>formatFactoryLabel(factory.label));return;}
  const entries=operational
    ? Object.entries(MOCK_DATA)
    : window.FacchiniE010?.active() ? window.FacchiniE010.factoryEntries() : Object.entries(MOCK_DATA);
  populateSelectOptions(selectElement,entries,selectedKey,(factory)=>formatFactoryLabel(factory.label));
}

function populateManagementFactorySelect() {
  populateFactorySelect(dom.managementFactorySelect, state.managementFactoryKey);
}

function renderOperationalSelectors(forceFirstProduct = false) {
  const fixed=window.FacchiniE013Auth?.factoryKey?.();if(fixed&&MOCK_DATA[fixed])state.operationalFactoryKey=fixed;
  populateFactorySelect(dom.operationalFactorySelect, state.operationalFactoryKey);

  const products = getOperationalProducts(state.operationalFactoryKey);
  const validKeys = products.map(([key]) => key);
  const ownSector=window.FacchiniE013Auth?.sectorKey?.();
  if (forceFirstProduct || !validKeys.includes(state.operationalProductKey)) {
    state.operationalProductKey = validKeys.includes(ownSector)?ownSector:validKeys[0];
  }

  populateSelectOptions(
    dom.operationalLineSelect,
    products,
    state.operationalProductKey,
    (product) => product.label
  );
}

function createTimeOnDate(referenceDate, timeValue) {
  const [hour, minute] = String(timeValue || "00:00").split(":").map(Number);
  const date = new Date(referenceDate);
  date.setHours(Number.isFinite(hour) ? hour : 0, Number.isFinite(minute) ? minute : 0, 0, 0);
  return date;
}

function isOperationalShiftIncomplete() {
  if (state.operationalShiftMode === "day") return false;
  const isDayAdjusted = state.operationalShiftMode === "day_custom";
  return !(isDayAdjusted ? state.customDayShiftStart && state.customDayShiftEnd : state.customShiftStart && state.customShiftEnd);
}

function getOperationalShiftProfile() {
  if (state.operationalShiftMode === "day_custom") {
    return { mode:"day_custom", start:state.customDayShiftStart, end:state.customDayShiftEnd,
      label:"Diurno ajustado", valid:!isOperationalShiftIncomplete() };
  }
  if (state.operationalShiftMode === "custom") {
    return { mode:"custom", start:state.customShiftStart, end:state.customShiftEnd,
      label:"Noturno", valid:!isOperationalShiftIncomplete() };
  }
  return { mode:"day", start:DAY_SHIFT_START, end:DAY_SHIFT_END, label:"Diurno", valid:true };
}

function getShiftWindow(startTime, endTime, now = new Date()) {
  const startToday = createTimeOnDate(now, startTime);
  const endToday = createTimeOnDate(now, endTime);
  let shiftStart = new Date(startToday);
  let shiftEnd = new Date(endToday);

  if (endToday.getTime() <= startToday.getTime()) {
    // Turno que atravessa a meia-noite.
    if (now.getTime() < endToday.getTime()) {
      shiftStart.setDate(shiftStart.getDate() - 1);
    } else {
      shiftEnd.setDate(shiftEnd.getDate() + 1);
    }
  }

  return { shiftStart, shiftEnd };
}

function getShiftSnapshot(product) {
  const now = new Date();
  const profile = getOperationalShiftProfile();
  if (!profile.valid) {
    return { now, shiftStart:null, shiftEnd:null, grossMinutes:0,
      productiveMinutes:Number(product.shiftMinutes) || DEFAULT_SHIFT_MINUTES,
      elapsedMinutes:0, progress:0, profile, valid:false };
  }
  const { shiftStart, shiftEnd } = getShiftWindow(profile.start, profile.end, now);
  const grossMinutes = Math.max(1, (shiftEnd.getTime() - shiftStart.getTime()) / 60_000);
  const elapsedMinutes = clamp((now.getTime() - shiftStart.getTime()) / 60_000, 0, grossMinutes);
  const progress = grossMinutes > 0 ? elapsedMinutes / grossMinutes : 0;

  return {
    now,
    shiftStart,
    shiftEnd,
    grossMinutes,
    productiveMinutes: Number(product.shiftMinutes) || DEFAULT_SHIFT_MINUTES,
    elapsedMinutes,
    progress,
    profile,
    valid:true
  };
}

function renderOperationalShiftStatus(snapshot) {
  if(!snapshot||!dom.operationalShiftLabel)return;
  dom.operationalShiftLabel.textContent = snapshot.valid
    ? `${snapshot.profile.label}: ${snapshot.profile.start} — ${snapshot.profile.end}`
    : `${snapshot.profile.label}: configurar horários`;
  dom.operationalShiftProgressText.textContent = snapshot.valid ? `${Math.round(snapshot.progress * 100)}%` : '—';
  dom.operationalShiftProgressBar.style.width = `${snapshot.valid ? snapshot.progress * 100 : 0}%`;
}

function calculateOperationalProducedUnits(product, metrics, snapshot) {
  if (snapshot.progress <= 0 || metrics.goal <= 0) return 0;

  const capacityFactor = clamp(metrics.realEfficiency / THEORETICAL_EFFICIENCY, 0, 1.25);
  const estimate = metrics.goal * snapshot.progress * capacityFactor;
  return clamp(Math.floor(estimate + 0.35), 0, Math.ceil(metrics.goal * 1.25));
}

function renderOperationalAction(metrics, plan = null) {
  dom.operationalActionPanel.classList.remove(
    "operational-action--request", "operational-action--lend", "operational-action--ideal"
  );
  if (dom.operationalActionUnit) dom.operationalActionUnit.textContent = "colaboradores";
  if (metrics.employeesToRequest > 0) {
    dom.operationalActionPanel.classList.add("operational-action--request");
    dom.operationalActionIcon.textContent = "!";
    if (plan?.pendingValidation>0) {
      const availability=describePlanLoanAvailability(plan);
      dom.operationalActionTitle.textContent='VALIDAR APOIO ENTRE SETORES';
      dom.operationalActionNumber.textContent=plan.potentialBorrowed;
      dom.operationalActionDescription.textContent=`${availability.label}. ${availability.detail} ${plan.overtimeMinutes===null?'Contingência sem quadro elegível.':`Contingência atual: ${formatMinutesAsHours(plan.overtimeMinutes)} por pessoa.`}`;
    } else if (plan && plan.borrowed > 0) {
      dom.operationalActionTitle.textContent = plan.hiringReview ? "EMPRÉSTIMO + REVISAR CAPACIDADE" : plan.overtimeMinutes > 0.01 ? "EMPRÉSTIMO + CONTINGÊNCIA" : "PRIORIZAR EMPRÉSTIMO";
      dom.operationalActionNumber.textContent = plan.borrowed;
      dom.operationalActionDescription.textContent = `Priorizar empréstimo de ${plan.borrowed} colaboradores. ${plan.overtimeMinutes > 0.01 ? `Hora extra residual: ${formatMinutesAsHours(plan.overtimeMinutes)} por pessoa.` : "Sem hora extra residual."} ${plan.hiringReview ? "Revisar capacidade estrutural." : "Validar disponibilidade e autorização."}`;
    } else if (plan && !plan.hiringReview && Number.isFinite(plan.overtimeMinutes)) {
      dom.operationalActionTitle.textContent = "AVALIAR HORA EXTRA";
      dom.operationalActionNumber.textContent = Math.ceil(plan.overtimeMinutes);
      if (dom.operationalActionUnit) dom.operationalActionUnit.textContent = "minutos por pessoa";
      dom.operationalActionDescription.textContent = `Sem apoio elegível reservado para este turno. Avaliar ${formatMinutesAsHours(plan.overtimeMinutes)} por pessoa, sujeito à aprovação.`;
    } else {
      dom.operationalActionTitle.textContent = "REVISAR CAPACIDADE";
      dom.operationalActionNumber.textContent = metrics.employeesToRequest;
      dom.operationalActionDescription.textContent = `Déficit de ${metrics.employeesToRequest} colaboradores. Avaliar reforço estrutural após confirmar urgência, demanda e aprovação.`;
    }
    return;
  }
  if (metrics.employeesToLend > 0) {
    dom.operationalActionPanel.classList.add("operational-action--lend");
    dom.operationalActionIcon.textContent = "↗";
    dom.operationalActionTitle.textContent = "AVALIAR CESSÃO";
    dom.operationalActionDescription.textContent = `Possibilidade de ceder ${metrics.employeesToLend} ${metrics.employeesToLend === 1 ? "colaborador" : "colaboradores"} sem comprometer a meta. Validar liberação.`;
    dom.operationalActionNumber.textContent = metrics.employeesToLend;
    return;
  }
  dom.operationalActionPanel.classList.add("operational-action--ideal");
  dom.operationalActionIcon.textContent = "✓";
  dom.operationalActionTitle.textContent = "EFETIVO EQUILIBRADO";
  dom.operationalActionDescription.textContent = "Efetivo compatível com a meta. Acompanhar o ritmo do turno.";
  dom.operationalActionNumber.textContent = "0";
}

function getOperationalTelemetryKey(factoryKey = state.operationalFactoryKey, productKey = state.operationalProductKey) {
  return `${factoryKey}::${productKey}`;
}

function ensureOperationalTelemetrySeries() {
  const key = getOperationalTelemetryKey();
  if (!operationalTelemetryRuntime.seriesByKey.has(key)) {
    operationalTelemetryRuntime.seriesByKey.set(key, []);
    operationalTelemetryRuntime.lastTimestampByKey.set(key, 0);
  }
  state.operationalTelemetryKey = key;
  return operationalTelemetryRuntime.seriesByKey.get(key);
}

function recordOperationalTelemetry(efficiency, sourceTimestamp, context = {}) {
  const series = ensureOperationalTelemetrySeries(efficiency);
  const key = getOperationalTelemetryKey();
  const numericTimestamp = Number(sourceTimestamp) || Date.now();
  const lastPoint = series[series.length - 1] || null;

  const nextPoint = {
    value: Math.max(0, Number.isFinite(Number(efficiency)) ? Number(efficiency) : 0),
    timestamp: numericTimestamp,
    source: context.source || "TEEP",
    producedUnits: Math.max(0, Number(context.producedUnits) || 0),
    expectedUnits: Math.max(0, Number(context.expectedUnits) || 0),
    goal: Math.max(0, Number(context.goal) || 0),
    shiftProgress: clamp(Number(context.shiftProgress) || 0, 0, 1),
    presentEmployees: Math.max(0, Number(context.presentEmployees) || 0)
  };

  const intervalElapsed = !lastPoint || (numericTimestamp - Number(lastPoint.timestamp || 0)) >= OPERATIONAL_TELEMETRY_SAMPLE_INTERVAL_MS;
  const operatingContextChanged = Boolean(lastPoint) && (
    nextPoint.producedUnits !== Number(lastPoint.producedUnits || 0) ||
    nextPoint.goal !== Number(lastPoint.goal || 0) ||
    nextPoint.presentEmployees !== Number(lastPoint.presentEmployees || 0)
  );

  // O TEEP pode ser consultado a cada poucos segundos, mas o gráfico do turno não
  // precisa redesenhar nessa frequência. Guardamos amostras a cada 5 min e também
  // imediatamente quando produção, meta ou efetivo mudarem.
  if (lastPoint && !intervalElapsed && !operatingContextChanged) return series;

  if (lastPoint && numericTimestamp <= Number(lastPoint.timestamp || 0)) {
    nextPoint.timestamp = Date.now();
  }

  series.push(nextPoint);
  while (series.length > OPERATIONAL_TELEMETRY_MAX_POINTS) series.shift();
  operationalTelemetryRuntime.lastTimestampByKey.set(key, nextPoint.timestamp);
  return series;
}

function calculateOperationalTelemetryStats(series) {
  const valid = series.filter(point => Number.isFinite(Number(point.value)));
  const values = valid.map(point => Number(point.value));
  const count = values.length;
  const average = count ? values.reduce((sum, value) => sum + value, 0) / count : 0;
  const minimum = count ? Math.min(...values) : 0;
  const maximum = count ? Math.max(...values) : 0;
  const range = maximum - minimum;
  const variance = count ? values.reduce((sum, value) => sum + ((value - average) ** 2), 0) / count : 0;
  const standardDeviation = Math.sqrt(variance);
  const firstTime = Number(valid[0]?.timestamp) || 0;
  const lastTime = Number(valid[count - 1]?.timestamp) || 0;
  const spanMinutes = Math.max(0, (lastTime - firstTime) / 60_000);
  const sufficient = count >= 3 && spanMinutes >= 5;
  const regression = sufficient ? linearRegression(values) : { slope: 0 };

  let stability = "AMOSTRAS INSUFICIENTES";
  let stabilityClass = "status-pill--neutral";
  let trendLabel = "Não determinada";
  if (sufficient) {
    stability = "ESTÁVEL";
    stabilityClass = "status-pill--green";
    if (standardDeviation >= 3 || range >= 8) {
      stability = "OSCILAÇÃO ALTA";
      stabilityClass = "status-pill--red";
    } else if (standardDeviation >= 1.5 || range >= 4.5) {
      stability = "OSCILAÇÃO MODERADA";
      stabilityClass = "status-pill--yellow";
    }
    trendLabel = regression.slope > 0.12 ? "Alta" : regression.slope < -0.12 ? "Queda" : "Estável";
  }
  return { count, sufficient, spanMinutes, average, min:minimum, max:maximum,
    range, standardDeviation, slope:regression.slope, stability, stabilityClass, trendLabel };
}

function renderOperationalTelemetryCanvas(series) {
  const canvas=dom.operationalTelemetryChart;
  if(!canvas)return;
  const context=canvas.getContext('2d');if(!context)return;
  const width=Math.max(300,Math.round(canvas.clientWidth||360));
  const height=Math.max(160,Math.round(canvas.clientHeight||200));
  const valid=Array.isArray(series)?series.filter(p=>Number.isFinite(Number(p.value))&&Number.isFinite(Number(p.timestamp))):[];
  if(!valid.length){
    const signature=['sem-leituras',state.theme,width,height].join('|');
    if(canvas.dataset.renderSignature===signature)return;
    canvas.dataset.renderSignature=signature;
    const dpr=Math.min(2,Math.max(1,Number(window.devicePixelRatio)||1));
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,width,height);
    const isDark=state.theme==='dark';
    context.font='700 14px "Segoe UI",Arial,sans-serif';context.textAlign='center';context.textBaseline='middle';
    context.fillStyle=isDark?'#e0eaf6':'#344b62';
    context.fillText('Sem leituras do turno',width/2,height/2-12);
    context.font='500 12px "Segoe UI",Arial,sans-serif';context.fillStyle=isDark?'#b3c0d1':'#708298';
    context.fillText('Os dados aparecerão após o registro de produção.',width/2,height/2+16);
    canvas.setAttribute('aria-label','Sem leituras do turno; aguardando registros para apresentar a escala de eficiência.');
    return;
  }
  const latest=valid[valid.length-1];
  const signature=[state.theme,valid.length,latest.timestamp,width,height,valid.map(v=>v.value).join(',')].join('|');
  if(canvas.dataset.renderSignature===signature)return;
  canvas.dataset.renderSignature=signature;
  const dpr=Math.min(2,Math.max(1,Number(window.devicePixelRatio)||1));
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,width,height);
  const isDark=state.theme==='dark',values=valid.map(p=>Number(p.value));
  const low=Math.min(85,...values),high=Math.max(85,...values);
  const span=Math.max(6,high-low),stepCandidates=[1,2,2.5,5,10,20,25,50,100];
  const desired=span/4,step=stepCandidates.find(x=>x>=desired)||Math.ceil(desired/50)*50;
  const minY=Math.max(0,Math.floor((low-step*.25)/step)*step);
  const maxY=Math.max(minY+step*2,Math.ceil((high+step*.25)/step)*step);
  const rangeY=maxY-minY;
  const pad={top:25,right:16,bottom:33,left:53};
  const cw=Math.max(20,width-pad.left-pad.right),ch=Math.max(30,height-pad.top-pad.bottom);
  const xAt=i=>valid.length===1?pad.left+cw/2:pad.left+cw*i/(valid.length-1);
  const yAt=v=>pad.top+ch-(Number(v)-minY)/rangeY*ch;
  const ink=isDark?'#c4cfde':'#506579',grid=isDark?'rgba(255,255,255,.12)':'rgba(40,65,90,.12)';
  context.textBaseline='middle';context.font='600 12px "Segoe UI",Arial,sans-serif';
  const precision=step<1?1:0;
  const formatAxis=v=>`${v.toLocaleString('pt-BR',{minimumFractionDigits:precision,maximumFractionDigits:precision})}%`;
  context.lineWidth=1;
  const lines=Math.round((maxY-minY)/step);
  for(let i=0;i<=lines;i++){
    const v=minY+i*step,y=yAt(v);
    context.strokeStyle=grid;context.beginPath();context.moveTo(pad.left,y);context.lineTo(width-pad.right,y);context.stroke();
    context.fillStyle=ink;context.textAlign='right';context.fillText(formatAxis(v),pad.left-8,y);
  }
  const referenceY=yAt(85);
  context.save();context.setLineDash([5,5]);context.lineWidth=1.6;context.strokeStyle=isDark?'#e3b85d':'#b97d24';
  context.beginPath();context.moveTo(pad.left,referenceY);context.lineTo(width-pad.right,referenceY);context.stroke();context.restore();
  const positive=values[values.length-1]>=85,stroke=positive?'#0c9666':'#d71933';
  const gradient=context.createLinearGradient(0,pad.top,0,pad.top+ch);
  gradient.addColorStop(0,positive?'rgba(12,150,102,.20)':'rgba(215,25,51,.16)');gradient.addColorStop(1,'rgba(35,117,200,0)');
  if(valid.length>1){
    context.beginPath();valid.forEach((v,i)=>i?context.lineTo(xAt(i),yAt(v.value)):context.moveTo(xAt(i),yAt(v.value)));
    context.lineTo(xAt(valid.length-1),pad.top+ch);context.lineTo(xAt(0),pad.top+ch);context.closePath();context.fillStyle=gradient;context.fill();
  }
  context.beginPath();valid.forEach((v,i)=>i?context.lineTo(xAt(i),yAt(v.value)):context.moveTo(xAt(i),yAt(v.value)));
  context.strokeStyle=stroke;context.lineWidth=3;context.lineCap='round';context.lineJoin='round';
  if(valid.length>1)context.stroke();
  valid.forEach((v,i)=>{const x=xAt(i),y=yAt(v.value);context.beginPath();context.arc(x,y,i===valid.length-1?5.3:3.3,0,Math.PI*2);context.fillStyle=stroke;context.fill();});
  // Uma observação representa um ponto, nunca uma série artificial.
  context.font='700 13px "Segoe UI",Arial,sans-serif';context.fillStyle=stroke;context.textAlign='center';
  const label=`${formatDecimal(latest.value)}%`;
  const px=xAt(valid.length-1),py=yAt(latest.value);
  context.fillText(label,Math.max(pad.left+35,Math.min(width-pad.right-35,px)),Math.max(12,py-16));
  context.fillStyle=ink;context.font='600 11px "Segoe UI",Arial,sans-serif';context.textBaseline='alphabetic';
  const firstTime=formatTime(new Date(valid[0].timestamp)).slice(0,5),lastTime=formatTime(new Date(latest.timestamp)).slice(0,5);
  context.textAlign=valid.length===1?'center':'left';context.fillText(firstTime,valid.length===1?pad.left+cw/2:pad.left,height-7);
  if(valid.length>1){context.textAlign='right';context.fillText(lastTime,width-pad.right,height-7);}
  canvas.setAttribute('aria-label',`${valid.length} ${valid.length===1?'leitura':'leituras'} do turno. Escala de ${formatAxis(minY)} até ${formatAxis(maxY)}. Referência 85%. Última leitura ${label}.`);
}

function renderOperationalTelemetryPanel(metrics, teepSnapshot, context = {}) {
  if (!dom.operationalTelemetryChart) return;
  // Uma média do dia importada é uma observação, não uma sequência intraturno.
  // Não acumulá-la artificialmente como se fossem novas leituras ao renderizar a tela.
  const isImportedDaily=Boolean(context.importedDaily);
  const series = isImportedDaily
    ? [{value:metrics.realEfficiency,timestamp:new Date(`${context.importDate}T12:00:00`).getTime(),source:'PLANILHA_DIARIA'}]
    : recordOperationalTelemetry(metrics.realEfficiency, teepSnapshot?.timestamp, {
        source: teepSnapshot?.source || "cálculo local",...context
      });
  const stats = calculateOperationalTelemetryStats(series);

  dom.operationalAverageEfficiency.textContent = stats.count ? `${formatDecimal(stats.average)}%` : "—";
  dom.operationalEfficiencyRange.textContent = stats.sufficient ? `${formatDecimal(stats.range)} pontos percentuais` : "Aguardando dados";
  dom.operationalEfficiencyTrend.textContent = stats.trendLabel;
  const telemetryNotice = document.getElementById("operationalTelemetryNotice");
  if (telemetryNotice) {
    const origin = isImportedDaily
      ? 'Valor de eficiência informado no registro diário importado; não constitui histórico intraturno.'
      : teepSnapshot && teepSnapshot.source !== 'TEEP_MOCK'
        ? 'Dados de produção recebidos da integração TEEP.'
        : 'Índice calculado com os dados disponíveis; sem medições intraturno confirmadas.';
    telemetryNotice.textContent = stats.sufficient
      ? `Oscilação de ${stats.count} amostras desta sessão em ${Math.round(stats.spanMinutes)} minutos; amplitude de ${formatDecimal(stats.range)} pontos percentuais e desvio padrão de ${formatDecimal(stats.standardDeviation)} pontos percentuais. ${origin} Estes pontos não são um histórico diário certificado.`
      : `${stats.count} ${stats.count === 1 ? 'amostra disponível' : 'amostras disponíveis'} nesta sessão. A avaliação exige pelo menos três amostras ao longo de cinco minutos. ${origin}`;
  }
  dom.operationalStabilityBadge.textContent = stats.stability;
  dom.operationalStabilityBadge.className = `status-pill ${stats.stabilityClass}`;
  dom.operationalEfficiencyTrend.className = stats.trendLabel === "Queda" ? "text-danger" : stats.trendLabel === "Alta" ? "text-success" : "";
  renderOperationalTelemetryCanvas(series);
}

function renderOperationalPriorityNotice(metrics, paceDelta, snapshot) {
  const box = document.getElementById("operationalPriorityNotice");
  const label = document.getElementById("operationalPriorityLabel");
  const text = document.getElementById("operationalPriorityText");
  if (!box || !label || !text) return;
  const value=Number(metrics.realEfficiency),delta=value-THEORETICAL_EFFICIENCY;
  const direction=delta<0?'deficit':delta>0?'surplus':'balanced';
  const soft=Math.abs(delta)<=5;
  const tone=direction==='balanced'?'normal':`${direction}-${soft?'soft':'strong'}`;
  const title=direction==='balanced'?'Eficiência no alvo de 85%':`${direction==='deficit'?'Déficit':'Superávit'} de eficiência · ${soft?'dentro da faixa de segurança':'desvio acentuado'}`;
  const efficiencyLabel=metrics.sourceMeasured?'Eficiência medida':'Eficiência calculada';
  const details=[`${efficiencyLabel}: ${formatDecimal(value)}% · ${delta>=0?'+':''}${formatDecimal(delta)} p.p. em relação ao alvo.`];
  details.push(direction==='deficit'?'Confira o ritmo e a capacidade da equipe.':direction==='surplus'?'Valide o ritmo e a distribuição de capacidade.':'Mantenha o acompanhamento do turno.');
  if(metrics.absenteeism>ABSENTEEISM_CRITICAL_LIMIT)details.push(`Absenteísmo elevado: ${formatDecimal(metrics.absenteeism)}%.`);
  if(snapshot.progress>0&&paceDelta<-.5)details.push(`Produção em atraso: ${formatDecimal(Math.abs(paceDelta),1)} unidades em relação ao ritmo esperado.`);
  box.className=`operation-priority operation-priority--${tone}`;
  box.dataset.direction=direction;
  box.dataset.severity=soft?'within-band':'outside-band';
  const icon=box.querySelector('.operation-priority__dot');
  if(icon)icon.textContent=direction==='deficit'?'↘':direction==='surplus'?'↗':'✓';
  label.textContent=title;
  text.textContent=details.join(' ');
}

function renderOperationalDashboard() {
  const factory = getCurrentFactory(state.operationalFactoryKey);
  const product = factory?.products[state.operationalProductKey];
  window.FacchiniManualProduction?.syncProductionControls?.();
  if (!product) {
    // The selected shift is independent from the presence of a registered product.
    renderOperationalShiftStatus(getShiftSnapshot({shiftMinutes:DEFAULT_SHIFT_MINUTES}));
    dom.operationalLineContext.textContent = `${factory ? formatFactoryLabel(factory.label) : 'Sem fábrica cadastrada'} · Sem produto disponível`;
    dom.operationalEfficiencyValue.textContent='—';
    dom.operationalEfficiencyDelta.textContent='Sem dados para calcular';
    dom.operationalEfficiencyBadge.textContent='SEM DADOS';
    dom.operationalEfficiencyBadge.className='status-pill status-pill--neutral';
    dom.operationalEfficiencyBar.style.width='0%';
    dom.operationalEfficiencyCard.classList.remove('metric-card--green','metric-card--yellow','metric-card--red','metric-card--blue');
    dom.operationalEfficiencyRequiredEmployees.textContent='—';
    dom.operationalEfficiencyPresentEmployees.textContent='—';
    dom.operationalProducedUnits.textContent='—';
    dom.operationalGoal.textContent='—';
    dom.operationalProductionBar.style.width='0%';
    dom.operationalPaceBadge.textContent='SEM DADOS';
    dom.operationalPaceBadge.className='status-pill status-pill--neutral';
    dom.operationalExpectedUnits.textContent='—';
    dom.operationalPaceDeltaValue.textContent='—';
    dom.operationalPaceDeltaValue.className='';
    dom.operationalEfficiencyHint.textContent='Cadastre uma fábrica e um produto para calcular a eficiência do turno.';
    dom.operationalProductionHint.textContent='Aguardando cadastro e meta do produto para avaliar o ritmo.';
    dom.operationalStaffingBadge.textContent='SEM DADOS';
    dom.operationalStaffingBadge.className='status-pill status-pill--neutral';
    dom.operationalNeededEmployees.textContent='—';
    dom.operationalPresentEmployees.textContent='—';
    dom.operationalRegisteredEmployees.textContent='—';
    dom.operationalAbsenteeism.textContent='—';
    dom.operationalAbsenteeismDetail.textContent='—';
    dom.operationalActionPanel.classList.remove('operational-action--ideal','operational-action--lend','operational-action--request');
    dom.operationalActionIcon.textContent='—';
    dom.operationalActionTitle.textContent='AGUARDANDO DADOS';
    dom.operationalActionDescription.textContent='Cadastre fábrica, produto, meta e tempo de roteiro para avaliar o efetivo.';
    dom.operationalActionNumber.textContent='—';
    if(dom.operationalActionUnit)dom.operationalActionUnit.textContent='colaboradores';
    const progress=document.getElementById('e027ProductionProgressTrack');
    if(progress){progress.setAttribute('aria-valuenow','0');progress.title='Sem dados para cálculo';}
    const notice=document.getElementById('operationalPriorityNotice');
    if(notice){notice.className='operation-priority operation-priority--neutral';delete notice.dataset.direction;delete notice.dataset.severity;}
    const noticeLabel=document.getElementById('operationalPriorityLabel');
    const noticeCopy=document.getElementById('operationalPriorityText');
    if(noticeLabel)noticeLabel.textContent='Aguardando cadastros';
    if(noticeCopy)noticeCopy.textContent='Nenhuma avaliação do turno é possível sem fábrica, produto e dados de referência.';
    scheduleOperationalHeroResize();
    return;
  }

  const hcmSnapshot = getMatchingHcmSnapshot(state.operationalFactoryKey, state.operationalProductKey);
  const rawEffectiveProduct = hcmSnapshot
    ? {
        ...product,
        presentEmployees: Number(hcmSnapshot.presentEmployees) || 0,
        registeredEmployees: Number(hcmSnapshot.registeredEmployees) || 0
      }
    : product;
  const effectiveProduct=window.FacchiniLoans?.effective(state.operationalFactoryKey,state.operationalProductKey,rawEffectiveProduct)||rawEffectiveProduct;

  const calculatedMetrics = calculateProductMetrics(effectiveProduct);
  const snapshot = getShiftSnapshot(effectiveProduct);
  if (window.FacchiniE010?.active() && product.importDate && product.importDate < window.FacchiniE010.today()) snapshot.progress=1;
  const teepSnapshot = getMatchingTeepSnapshot(state.operationalFactoryKey, state.operationalProductKey);
  const producedUnits = INTEGRATION_CONFIG.mode === "mock" && window.FacchiniManualProduction
    ? window.FacchiniManualProduction.get(state.operationalFactoryKey, state.operationalProductKey)
    : teepSnapshot ? Math.max(0, Number(teepSnapshot.producedUnits) || 0)
    : Math.max(0, Number(product.producedUnits) || 0);

  /* E026: no modo manual, calcula eficiencia operacional do turno com
   * produzido registrado, tempo decorrido e efetivo presente. Sem apontamento,
   * exibe estado pendente. Em eventual modo integrado, o calculo por snapshots
   * do TEEP/HCM permanece separado, sem criar dados automaticamente. */
  const hasProductionRecord = INTEGRATION_CONFIG.mode !== "mock" ||
    Boolean(window.FacchiniManualProduction?.hasRecord(state.operationalFactoryKey,state.operationalProductKey));
  const dynamicEfficiency = INTEGRATION_CONFIG.mode === "mock"
    ? calculateManualShiftEfficiency(calculatedMetrics, snapshot, producedUnits)
    : calculateTeepDynamicEfficiency(calculatedMetrics, snapshot, producedUnits);
  const isImportedMeasured = Boolean(window.FacchiniE010?.active() && product.importDate &&
    product.measuredEfficiency !== null && product.measuredEfficiency !== undefined &&
    Number.isFinite(Number(product.measuredEfficiency)));
  const metrics = { ...calculatedMetrics,
    realEfficiency: INTEGRATION_CONFIG.mode !== "mock" && isImportedMeasured ? Number(product.measuredEfficiency) : dynamicEfficiency,
    sourceMeasured: INTEGRATION_CONFIG.mode !== "mock" && isImportedMeasured
  };
  const efficiencyStatus = getEfficiencyStatus(metrics.realEfficiency);
  const absenteeismStatus = getAbsenteeismStatus(metrics.absenteeism);
  const productionProgress = metrics.goal > 0 ? clamp((producedUnits / metrics.goal) * 100, 0, 100) : 0;
  const expectedUnits = metrics.goal * snapshot.progress;
  const paceDelta = producedUnits - expectedUnits;

  dom.operationalLineContext.textContent = `${formatFactoryLabel(factory.label)} · ${product.label}`;
  const fullProductName = document.getElementById("operationalProductCompleteName");
  if (fullProductName) fullProductName.textContent = `${product.label} — ${product.sector}`;
  renderOperationalShiftStatus(snapshot);

  dom.operationalEfficiencyValue.innerHTML = `${formatDecimal(metrics.realEfficiency)}<span>%</span>`;
  const efficiencyDelta = metrics.realEfficiency - THEORETICAL_EFFICIENCY;
  dom.operationalEfficiencyDelta.textContent = `${efficiencyDelta >= 0 ? "+" : ""}${formatDecimal(efficiencyDelta)} pontos percentuais`;
  dom.operationalEfficiencyBadge.textContent = efficiencyStatus.label;
  dom.operationalEfficiencyBadge.className = `status-pill ${efficiencyStatus.className}`;
  dom.operationalEfficiencyHint.textContent = INTEGRATION_CONFIG.mode === "mock"
    ? snapshot.progress > 0
      ? `Meta concluída: ${formatDecimal(productionProgress)}%. Eficiência calculada com produção manual, tempo decorrido e presentes.`
      : "Aguardando o turno. Registre a produção manualmente para atualizar a eficiência."
    : isImportedMeasured
      ? `Eficiência medida para ${product.importDate.split('-').reverse().join('/')}; meta concluída: ${formatDecimal(productionProgress)}%.`
      : `Meta concluída: ${formatDecimal(productionProgress)}%.`;
  dom.operationalEfficiencyBar.style.width = `${clamp(metrics.realEfficiency, 0, 100)}%`;
  dom.operationalEfficiencyRequiredEmployees.textContent = metrics.requiredEmployees;
  dom.operationalEfficiencyPresentEmployees.textContent = metrics.present;
  dom.operationalEfficiencyCard.classList.remove("metric-card--green", "metric-card--yellow", "metric-card--red", "metric-card--blue");
  dom.operationalEfficiencyCard.classList.add(
    efficiencyStatus.key === "critical" ? "metric-card--red" :
    efficiencyStatus.key === "attention" ? "metric-card--yellow" :
    efficiencyStatus.key === "surplus" ? "metric-card--blue" :
    "metric-card--green"
  );

  dom.operationalProducedUnits.textContent = formatInteger(producedUnits);
  dom.operationalGoal.textContent = formatInteger(metrics.goal);
  dom.operationalProductionBar.style.width = `${productionProgress}%`;
  // E027: percentual da meta diaria; vermelho <80, amarelo <100, azul >=100.
  const targetBand = metrics.goal > 0 && producedUnits >= metrics.goal ? 'blue'
    : metrics.goal > 0 && producedUnits / metrics.goal >= .8 ? 'yellow' : 'red';
  dom.operationalProductionBar.classList.remove('mini-progress__fill--red','e027-target--red','e027-target--yellow','e027-target--blue');
  dom.operationalProductionBar.classList.add(`e027-target--${targetBand}`);
  const goalTrack=document.getElementById('e027ProductionProgressTrack');
  if(goalTrack){goalTrack.setAttribute('aria-valuenow',String(Math.round(productionProgress)));
    goalTrack.title=`${formatDecimal(productionProgress)}% da meta diaria · ${formatInteger(producedUnits)} / ${formatInteger(metrics.goal)} un.`;}

  dom.operationalExpectedUnits.textContent = formatDecimal(expectedUnits, 1);
  dom.operationalPaceDeltaValue.textContent = `${paceDelta >= 0 ? "+" : ""}${formatDecimal(paceDelta, 1)} unidades`;
  dom.operationalPaceDeltaValue.className = paceDelta >= 0.5 ? "text-success" : paceDelta <= -0.5 ? "text-danger" : "";

  if (snapshot.progress === 0) {
    dom.operationalPaceBadge.textContent = "AGUARDANDO";
    dom.operationalPaceBadge.className = "status-pill status-pill--neutral";
    dom.operationalProductionHint.textContent = "Aguardando início do turno.";
  } else if (paceDelta >= 0.5) {
    dom.operationalPaceBadge.textContent = "ADIANTADO";
    dom.operationalPaceBadge.className = "status-pill status-pill--green";
    dom.operationalProductionHint.textContent = "Produção acima do ritmo planejado.";
  } else if (paceDelta <= -0.5) {
    dom.operationalPaceBadge.textContent = "ATRASO";
    dom.operationalPaceBadge.className = "status-pill status-pill--red";
    dom.operationalProductionHint.textContent = "Ritmo abaixo do necessário para cumprir a meta.";
  } else {
    dom.operationalPaceBadge.textContent = "NO RITMO";
    dom.operationalPaceBadge.className = "status-pill status-pill--green";
    dom.operationalProductionHint.textContent = "Produção no ritmo necessário para cumprir a meta.";
  }

  const staffingSignature=JSON.stringify([state.operationalFactoryKey,state.operationalProductKey,state.operationalShiftMode,metrics.requiredEmployees,metrics.present,metrics.registered,metrics.absenteeism,metrics.absences,metrics.workforceAction]);
  const staffingCard=document.getElementById('operationalStaffingCard');
  if(staffingCard.dataset.metrics!==staffingSignature) {
    staffingCard.dataset.metrics=staffingSignature;
    dom.operationalNeededEmployees.textContent = metrics.requiredEmployees;
    dom.operationalPresentEmployees.textContent = metrics.present;
    dom.operationalRegisteredEmployees.textContent = metrics.registered;
    dom.operationalAbsenteeism.textContent = `${formatDecimal(metrics.absenteeism)}%`;
    dom.operationalAbsenteeismDetail.textContent = `${metrics.absences} falta${metrics.absences === 1 ? "" : "s"}`;
    dom.operationalStaffingBadge.textContent = metrics.workforceAction === "request" ? "DÉFICIT" : metrics.workforceAction === "lend" ? "SUPERÁVIT" : "EQUILIBRADO";
    dom.operationalStaffingBadge.className = `status-pill ${metrics.workforceAction === "request" ? "status-pill--red" : metrics.workforceAction === "lend" ? "status-pill--blue" : "status-pill--green"}`;
    dom.operationalAbsenteeism.className = absenteeismStatus.key === "critical" ? "text-danger" : absenteeismStatus.key === "attention" ? "text-warning" : "text-success";
  }

  const plan = buildDecisionPlans(state.operationalFactoryKey, {
    productKey: state.operationalProductKey, metrics: calculatedMetrics
  }).get(state.operationalProductKey);
  renderOperationalAction(metrics, plan);
  renderOperationalTransferMap(state.operationalFactoryKey);
  updateCustomShiftVisibility();
  if(!hasProductionRecord && INTEGRATION_CONFIG.mode === "mock") {
    dom.operationalEfficiencyValue.textContent = "—";
    dom.operationalEfficiencyDelta.textContent = "Aguardando registro";
    dom.operationalEfficiencyBadge.textContent = "SEM APONTAMENTO";
    dom.operationalEfficiencyBadge.className = "status-pill status-pill--neutral";
    dom.operationalEfficiencyHint.textContent = "Registre a produção para medir a eficiência.";
    dom.operationalEfficiencyBar.style.width = "0%";
    dom.operationalEfficiencyCard.classList.remove("metric-card--red","metric-card--yellow","metric-card--blue","metric-card--green");
    dom.operationalPaceBadge.textContent = "SEM APONTAMENTO";
    dom.operationalPaceBadge.className = "status-pill status-pill--neutral";
    dom.operationalProductionHint.textContent = "Aguardando o primeiro apontamento.";
    const notice=document.getElementById("operationalPriorityNotice");
    const label=document.getElementById("operationalPriorityLabel");
    const content=document.getElementById("operationalPriorityText");
    if(notice)notice.className="operation-priority operation-priority--neutral";
    if(notice){delete notice.dataset.direction;delete notice.dataset.severity;const icon=notice.querySelector('.operation-priority__dot');if(icon)icon.textContent='—';}
    if(label)label.textContent="Aguardando apontamento do turno";
    if(content)content.textContent="Sem produção registrada neste turno. Informe o produzido para iniciar o acompanhamento da eficiência.";
  } else {
    renderOperationalPriorityNotice(metrics, paceDelta, snapshot);
  }
  if(!hasProductionRecord && INTEGRATION_CONFIG.mode === "mock") {
    dom.operationalStabilityBadge.textContent="AGUARDANDO";
    dom.operationalStabilityBadge.className="status-pill status-pill--neutral";
    dom.operationalAverageEfficiency.textContent="—";
    dom.operationalEfficiencyRange.textContent="—";
    dom.operationalEfficiencyTrend.textContent="—";
  } else renderOperationalTelemetryPanel(metrics, teepSnapshot, {
    importedDaily:isImportedMeasured,
    importDate:product.importDate||null,
    producedUnits,
    expectedUnits,
    goal: metrics.goal,
    shiftProgress: snapshot.progress,
    presentEmployees: metrics.present
  });
  if (typeof renderWorkforceVisualization === "function") {
    renderWorkforceVisualization(metrics, state.operationalFactoryKey, state.operationalProductKey);
  }
  if (window.FacchiniE010Pixel) window.FacchiniE010Pixel.update(metrics);
  if (typeof refreshSectorHistoryIfOpen === "function") refreshSectorHistoryIfOpen();
  scheduleOperationalHeroResize();
}

let operationalHeroResizeQueued=false;
let operationalHeroResizeObserverBound=false;
function calculateMetricTextFontSize(element,widthContainer,heightContainer,options={}){
  if(!element||!widthContainer||!heightContainer)return 0;
  const widthRect=widthContainer.getBoundingClientRect();
  const heightRect=heightContainer.getBoundingClientRect();
  if(widthRect.width<12||heightRect.height<12)return 0;
  const {min=40,max=148,widthFactor=.88,heightFactor=.7,charFactor=.6}=options;
  const raw=(element.textContent||'').replace(/\s+/g,' ').trim()||'0';
  const numeric=raw.replace(/[^0-9,.-]/g,'');
  const length=Math.max(1,(numeric||raw).length);
  const widthSize=(widthRect.width*widthFactor)/(Math.max(2.2,length*charFactor));
  const heightSize=heightRect.height*heightFactor;
  return Math.round(clamp(Math.min(widthSize,heightSize),min,max));
}
function fitMetricTextToBox(element,widthContainer,heightContainer,options={}){
  const size=calculateMetricTextFontSize(element,widthContainer,heightContainer,options);
  if(size>0)element.style.setProperty('font-size',`${size}px`,'important');
}
function fitOperationalHeroNumbers(){
  const efficiencyValue=document.getElementById('operationalEfficiencyValue');
  const efficiencyCard=document.getElementById('operationalEfficiencyCard');
  if(efficiencyValue&&efficiencyCard){
    const widthBox=efficiencyCard.querySelector('.metric-card__split')||efficiencyCard;
    const heightBox=efficiencyCard.querySelector('.operational-card__main')||efficiencyCard;
    fitMetricTextToBox(efficiencyValue,widthBox,heightBox,{min:42,max:168,widthFactor:.78,heightFactor:.58,charFactor:.48});
  }
  const productionCard=document.getElementById('operationalProductionCard');
  const produced=document.getElementById('operationalProducedUnits');
  const goal=document.getElementById('operationalGoal');
  if(productionCard&&produced&&goal){
    // A escala comum dos dois indicadores é definida pelo container CSS
    // (.production-pair), não pela largura intrínseca do texto/botões de +/−.
    // Remover estilos inline antigos evita que uma medição prematura prevaleça.
    produced.style.removeProperty('font-size');
    goal.style.removeProperty('font-size');
  }
  const actionNumber=document.getElementById('operationalActionNumber');
  const actionPanel=document.getElementById('operationalActionPanel');
  if(actionNumber&&actionPanel){
    const valueWrap=actionPanel.querySelector('.operational-action__value')||actionPanel;
    fitMetricTextToBox(actionNumber,valueWrap,valueWrap,{min:46,max:176,widthFactor:.8,heightFactor:.7,charFactor:.52});
  }
}
function bindOperationalHeroResizeObserver(){
  if(operationalHeroResizeObserverBound)return;
  operationalHeroResizeObserverBound=true;
  const targets=['operationalEfficiencyCard','operationalProductionCard','operationalActionPanel']
    .map(id=>document.getElementById(id)).filter(Boolean);
  if(typeof ResizeObserver!=='undefined'&&targets.length){
    const ro=new ResizeObserver(()=>scheduleOperationalHeroResize());
    targets.forEach(node=>ro.observe(node));
  }
  window.addEventListener('resize',scheduleOperationalHeroResize,{passive:true});
  window.addEventListener('orientationchange',scheduleOperationalHeroResize,{passive:true});
  scheduleOperationalHeroResize();
}

function scheduleOperationalHeroResize(){
  if(operationalHeroResizeQueued)return;
  operationalHeroResizeQueued=true;
  requestAnimationFrame(()=>{
    operationalHeroResizeQueued=false;
    fitOperationalHeroNumbers();
  });
}
function enableForecastFallbackHover(canvas,analytics,{width,height,padding,actualCount,forecastStartIndex,xAt,yAt,colors}){
  if(!canvas)return;
  const wrap=canvas.closest('.forecast-chart-wrap')||canvas.parentElement;
  if(!wrap)return;
  let tooltip=wrap.querySelector('.forecast-hover-tooltip');
  if(!tooltip){
    tooltip=document.createElement('div');
    tooltip.className='forecast-hover-tooltip';
    tooltip.hidden=true;
    wrap.appendChild(tooltip);
  }
  let dot=wrap.querySelector('.forecast-hover-dot');
  if(!dot){
    dot=document.createElement('div');
    dot.className='forecast-hover-dot';
    dot.hidden=true;
    wrap.appendChild(dot);
  }
  const pointList=[];
  (analytics.actualValues||[]).forEach((value,index)=>{if(Number.isFinite(value))pointList.push({series:'Diário',value,label:analytics.labels[index]||`Dia ${index+1}`,projected:false,x:xAt(index),y:yAt(value),color:colors.actual});});
  (analytics.weeklyValues||[]).forEach((value,index)=>{if(Number.isFinite(value))pointList.push({series:'Média 7d',value,label:analytics.labels[index]||`Dia ${index+1}`,projected:false,x:xAt(index),y:yAt(value),color:colors.weekly});});
  [analytics.current,...(analytics.forecastValues||[])].forEach((value,localIndex)=>{if(Number.isFinite(value))pointList.push({series:localIndex===0?'Atual':'Projeção',value,label:analytics.labels[forecastStartIndex+localIndex]||`Dia ${forecastStartIndex+localIndex+1}`,projected:localIndex>0,x:xAt(forecastStartIndex+localIndex),y:yAt(value),color:localIndex>0?colors.forecast:colors.actual});});
  const threshold=Math.max(14,Math.min(22,width*.024));
  const formatValue=value=>`${formatDecimal(value)}%`;
  const showPoint=point=>{
    const rect=canvas.getBoundingClientRect();
    const wrapRect=wrap.getBoundingClientRect();
    const left=(rect.left-wrapRect.left)+point.x;
    const top=(rect.top-wrapRect.top)+point.y;
    const valueOrigin=point.projected?'valor projetado':'valor real';
    tooltip.innerHTML=`<strong>${point.series}: ${formatValue(point.value)}</strong><small>${point.label} · ${valueOrigin}</small>`;
    tooltip.hidden=false;
    dot.hidden=false;
    dot.classList.toggle('is-projected',Boolean(point.projected));
    dot.style.left=`${left}px`;
    dot.style.top=`${top}px`;
    const tooltipWidth=Math.min(tooltip.offsetWidth||160,wrap.clientWidth-16);
    const desiredLeft=Math.max(8,Math.min(left-tooltipWidth/2,wrap.clientWidth-tooltipWidth-8));
    const desiredTop=Math.max(8,top-(tooltip.offsetHeight||50)-18);
    tooltip.style.left=`${desiredLeft}px`;
    tooltip.style.top=`${desiredTop}px`;
  };
  const hide=()=>{tooltip.hidden=true;dot.hidden=true;};
  const onMove=event=>{
    const rect=canvas.getBoundingClientRect();
    const px=event.clientX-rect.left,py=event.clientY-rect.top;
    const near=pointList.reduce((best,point)=>{const dist=Math.hypot(point.x-px,point.y-py);return !best||dist<best.dist?{point,dist}:best;},null);
    if(!near||near.dist>threshold){hide();return;}
    showPoint(near.point);
  };
  if(canvas.__forecastHoverBound){
    canvas.removeEventListener('mousemove',canvas.__forecastHoverMove);
    canvas.removeEventListener('mouseleave',canvas.__forecastHoverHide);
    canvas.removeEventListener('touchstart',canvas.__forecastHoverTouch);
    canvas.removeEventListener('touchmove',canvas.__forecastHoverTouch);
    canvas.removeEventListener('touchend',canvas.__forecastHoverHide);
  }
  const onTouch=event=>{
    const touch=event.touches&&event.touches[0];
    if(!touch)return;
    onMove({clientX:touch.clientX,clientY:touch.clientY});
  };
  canvas.__forecastHoverBound=true;
  canvas.__forecastHoverMove=onMove;
  canvas.__forecastHoverHide=hide;
  canvas.__forecastHoverTouch=onTouch;
  canvas.dataset.enhancedTooltip='true';
  canvas.addEventListener('mousemove',onMove);
  canvas.addEventListener('mouseleave',hide);
  canvas.addEventListener('touchstart',onTouch,{passive:true});
  canvas.addEventListener('touchmove',onTouch,{passive:true});
  canvas.addEventListener('touchend',hide,{passive:true});
}

document.addEventListener('DOMContentLoaded',bindOperationalHeroResizeObserver,{once:true});

function getMonthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function parseMonthKey(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ""));
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }

  const year = Number(match[1]);
  const month = clamp(Number(match[2]), 1, 12) - 1;
  return new Date(year, month, 1);
}

function populateForecastMonthSelect() {
  if (!dom.forecastMonthSelect) return;
  if (window.FacchiniE010?.active()) {
    const latest=window.FacchiniE010.dateKey();
    state.forecastMonthKey=state.forecastMonthKey||latest.slice(0,7);
    return;
  }
  const now = new Date();
  const currentKey = getMonthKey(now);
  if (!state.forecastMonthKey) state.forecastMonthKey = currentKey;

  const options = [];
  for (let offset = 0; offset < 60; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    options.push([getMonthKey(date), date]);
  }

  populateSelectOptions(
    dom.forecastMonthSelect,
    options,
    state.forecastMonthKey,
    (date) => formatMonthYear(date)
  );
}

function linearRegression(values) {
  const points = values.map((value, index) => ({ x: index, y: Number(value) || 0 }));
  const count = points.length;
  if (count === 0) return { slope: 0, intercept: 0, residualStd: 0 };

  const meanX = points.reduce((sum, point) => sum + point.x, 0) / count;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / count;
  const numerator = points.reduce((sum, point) => sum + ((point.x - meanX) * (point.y - meanY)), 0);
  const denominator = points.reduce((sum, point) => sum + ((point.x - meanX) ** 2), 0);
  const slope = denominator > 0 ? numerator / denominator : 0;
  const intercept = meanY - (slope * meanX);
  const residualSum = points.reduce((sum, point) => {
    const predicted = intercept + (slope * point.x);
    return sum + ((point.y - predicted) ** 2);
  }, 0);
  const residualStd = Math.sqrt(residualSum / Math.max(1, count - 2));

  return { slope, intercept, residualStd };
}

function buildDailyEfficiencySeries(factoryKey,selectedMonth){
  // E072: somente medições existentes na importação diária compõem o histórico.
  return window.FacchiniE010?.efficiencySeries?.(factoryKey,selectedMonth)||[];
}

function calculateRollingAverage(values, windowSize = 7) {
  return values.map((_, index) => {
    if (index < windowSize - 1) return null;
    const sample = values.slice(index - windowSize + 1, index + 1);
    return sample.reduce((sum, value) => sum + value, 0) / sample.length;
  });
}

function getForecastDecision(summary, analytics) {
  const weakest = [...summary.details].sort((a, b) => a.metrics.realEfficiency - b.metrics.realEfficiency)[0];
  const futureLow = Math.min(...analytics.forecastValues);
  const slope = analytics.regression.slope;
  const weekly = analytics.latestWeeklyAverage;

  if (weakest && (futureLow < THEORETICAL_EFFICIENCY || slope < -0.08)) {
    const request = weakest.metrics.employeesToRequest;
    const action = request > 0
      ? `Avaliar a alocação de mais ${request} ${request === 1 ? "colaborador" : "colaboradores"} em ${weakest.product.label}, ou reavaliar a meta em cinco por cento, mediante aprovação.`
      : `Avaliar a revisão da meta de ${weakest.product.label} em até cinco por cento e investigar possíveis perdas de ritmo.`;

    return {
      tone: "risk",
      title: "Variabilidade com tendência de atenção",
      text: `No mês analisado, a média móvel dos últimos ${analytics.windowSize} ${analytics.windowSize === 1 ? "dia está" : "dias está"} em ${formatDecimal(weekly)}% e a tendência é ${slope < 0 ? "decrescente" : "próxima da eficiência teórica de 85%"}. A amplitude diária foi de ${formatDecimal(analytics.dailyAmplitude)} pontos percentuais`,
      action
    };
  }

  if (slope > 0.08) {
    return {
      tone: "positive",
      title: "Tendência semanal de ganho",
      text: `A média móvel dos últimos ${analytics.windowSize} ${analytics.windowSize === 1 ? "dia está" : "dias está"} em ${formatDecimal(weekly)}% e cresce aproximadamente ${formatDecimal(slope, 2)} pontos percentuais por dia. A amplitude diária do mês é ${formatDecimal(analytics.dailyAmplitude)} pontos percentuais`,
      action: "Preservar o quadro atual e investigar quais condições sustentam os dias de melhor eficiência."
    };
  }

  return {
    tone: "stable",
    title: "Comportamento semanal estável",
    text: `A média móvel dos últimos ${analytics.windowSize} ${analytics.windowSize === 1 ? "dia está" : "dias está"} em ${formatDecimal(weekly)}%. A inclinação é ${slope >= 0 ? "+" : ""}${formatDecimal(slope, 2)} pontos percentuais por dia e a amplitude diária é ${formatDecimal(analytics.dailyAmplitude)} pontos percentuais`,
    action: "Manter o monitoramento diário e correlacionar oscilações com meta, efetivo e apontamentos TEEP."
  };
}

function buildForecastAnalytics(summary) {
  const selectedMonth = parseMonthKey(state.forecastMonthKey || getMonthKey());
  const dailySeries = buildDailyEfficiencySeries(state.managementFactoryKey, selectedMonth, summary);
  const actualValues = dailySeries.map((point) => point.value);
  const windowSize = Math.min(7, actualValues.length);
  const weeklyValues = calculateRollingAverage(actualValues, Math.max(1, windowSize));
  const weeklyTrendValues = weeklyValues.filter((value) => Number.isFinite(value));
  const regression = linearRegression(weeklyTrendValues.length >= 2 ? weeklyTrendValues : actualValues);
  const futureCount = 7;
  const current = actualValues[actualValues.length - 1] || Number(summary.averageEfficiency) || 0;
  const latestWeeklyAverage = weeklyTrendValues[weeklyTrendValues.length - 1] || current;
  const forecastValues = [];
  const lowerValues = [];
  const upperValues = [];

  for (let horizon = 1; horizon <= futureCount; horizon += 1) {
    const predicted = clamp(current + (regression.slope * horizon), 0, 120);
    const uncertainty = Math.max(0.9, (regression.residualStd * 1.5) + (horizon * 0.12));
    forecastValues.push(predicted);
    lowerValues.push(clamp(predicted - uncertainty, 0, 120));
    upperValues.push(clamp(predicted + uncertainty, 0, 120));
  }

  const confidenceScore = clamp(
    Math.round(96 - (regression.residualStd * 6.2) - (Math.abs(regression.slope) * 8)),
    68,
    96
  );

  const futureDates = [];
  const lastDate = dailySeries[dailySeries.length - 1]?.date || selectedMonth;
  for (let horizon = 1; horizon <= futureCount; horizon += 1) {
    const date = new Date(lastDate);
    date.setDate(date.getDate() + horizon);
    futureDates.push(date);
  }

  const labels = [...dailySeries.map((point) => point.date), ...futureDates].map((date) =>
    new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(date)
  );

  const minActual = Math.min(...actualValues);
  const maxActual = Math.max(...actualValues);
  const monthlyAverage = actualValues.reduce((sum, value) => sum + value, 0) / Math.max(1, actualValues.length);

  const analytics = {
    labels,
    selectedMonth,
    dailySeries,
    current,
    actualValues,
    weeklyValues,
    windowSize,
    regression,
    forecastValues,
    lowerValues,
    upperValues,
    confidenceScore,
    latestWeeklyAverage,
    monthlyAverage,
    dailyAmplitude: maxActual - minActual
  };

  analytics.decision = getForecastDecision(summary, analytics);
  return analytics;
}

function getForecastTooltipAdvice(analytics, summary) {
  const weakest = [...summary.details].sort((a, b) => a.metrics.realEfficiency - b.metrics.realEfficiency)[0];
  if (!weakest) return ["Inferência simulada: dados insuficientes para recomendação setorial."];

  const request = weakest.metrics.employeesToRequest;
  const action = request > 0
    ? `Ação: alocar +${request} operador${request > 1 ? "es" : ""} ou reduzir meta em 5%.`
    : "Ação: revisar ritmo, gargalos e aderência ao tempo padrão.";

  return [
    `Média móvel dos últimos dias: ${formatDecimal(analytics.latestWeeklyAverage)}%.`,
    `Amplitude diária do mês: ${formatDecimal(analytics.dailyAmplitude)} pontos percentuais`,
    `Setor sensível: ${weakest.product.label} (${formatDecimal(weakest.metrics.realEfficiency)}%).`,
    action
  ];
}

function getForecastYBounds(analytics) {
  const values = [
    ...analytics.actualValues,
    ...analytics.weeklyValues.filter((value) => Number.isFinite(value)),
    ...analytics.forecastValues,
    ...analytics.lowerValues,
    ...analytics.upperValues,
    THEORETICAL_EFFICIENCY
  ];
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const center = (rawMin + rawMax) / 2;
  const desiredRange = Math.max(10, rawMax - rawMin + 4);
  const min = Math.max(50, Math.floor((center - (desiredRange / 2)) / 2) * 2);
  const max = Math.min(120, Math.ceil((center + (desiredRange / 2)) / 2) * 2);
  return { min, max: Math.max(max, min + 10) };
}

function setForecastPulsePosition(x, y, tone = "actual") {
  const pulse = dom.forecastPointPulse;
  if (!pulse || !Number.isFinite(x) || !Number.isFinite(y)) return;

  pulse.className = `forecast-point-pulse forecast-point-pulse--${tone} is-visible`;
  pulse.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
}

function positionForecastPulseFromChart(chart, datasetIndex, dataIndex) {
  if (!chart || !dom.forecastPointPulse) return;
  const meta = chart.getDatasetMeta(datasetIndex);
  const point = meta?.data?.[dataIndex];
  if (!point || point.skip) return;

  const x = (chart.canvas.offsetLeft || 0) + point.x;
  const y = (chart.canvas.offsetTop || 0) + point.y;
  setForecastPulsePosition(x, y, datasetIndex === 5 ? "forecast" : "actual");
}

function resetForecastPulseToLatest(chart, actualCount) {
  if (!chart || actualCount <= 0) return;
  window.cancelAnimationFrame(state.forecastPulseRaf);
  state.forecastPulseRaf = window.requestAnimationFrame(() => {
    positionForecastPulseFromChart(chart, 2, actualCount - 1);
  });
}

function renderNativeForecastFallback(analytics) {
  const canvas = dom.efficiencyForecastChart;
  if (!canvas) return false;
  const context = canvas.getContext("2d");
  if (!context) return false;

  const width = Math.max(320, canvas.clientWidth || 680);
  const height = Math.max(235, canvas.clientHeight || 300);
  const dpr = Math.min(2.5, Math.max(1, Number(window.devicePixelRatio) || 1));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  const isDark = state.theme === "dark";
  const colors = {
    text: isDark ? "#d2d7e0" : "#475467",
    grid: isDark ? "rgba(255,255,255,.08)" : "rgba(15,23,42,.08)",
    actual: "#d71920",
    weekly: isDark ? "#20c77a" : "#087a47",
    forecast: isDark ? "#54a6ff" : "#2563eb",
    baseline: isDark ? "#f1b94b" : "#b7791f",
    band: isDark ? "rgba(84,166,255,.13)" : "rgba(37,99,235,.10)"
  };
  const padding = { top: 30, right: 24, bottom: 44, left: 56 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const bounds = getForecastYBounds(analytics);
  const rangeY = Math.max(10, bounds.max - bounds.min);
  const totalPoints = analytics.labels.length;
  const xAt = (index) => padding.left + ((chartWidth * index) / Math.max(1, totalPoints - 1));
  const yAt = (value) => padding.top + chartHeight - (((value - bounds.min) / rangeY) * chartHeight);
  const gridStep = rangeY <= 16 ? 2 : 5;

  context.font = '600 11px Inter, "Segoe UI", sans-serif';
  context.textBaseline = "middle";
  context.strokeStyle = colors.grid;
  context.fillStyle = colors.text;
  context.lineWidth = 1;

  for (let value = bounds.min; value <= bounds.max; value += gridStep) {
    const y = yAt(value);
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.textAlign = "right";
    context.fillText(`${value}%`, padding.left - 9, y);
  }

  analytics.labels.forEach((label, index) => {
    if (index % 4 !== 0 && index !== analytics.actualValues.length - 1 && index !== analytics.labels.length - 1) return;
    context.textAlign = "center";
    context.fillText(label, xAt(index), height - 18);
  });

  const baselineY = yAt(THEORETICAL_EFFICIENCY);
  context.save();
  context.setLineDash([7, 6]);
  context.strokeStyle = colors.baseline;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(padding.left, baselineY);
  context.lineTo(width - padding.right, baselineY);
  context.stroke();
  context.restore();

  const actualCount = analytics.actualValues.length;
  const forecastStartIndex = actualCount - 1;
  const upperSeries = [analytics.current, ...analytics.upperValues];
  const lowerSeries = [analytics.current, ...analytics.lowerValues];
  context.fillStyle = colors.band;
  context.beginPath();
  upperSeries.forEach((value, localIndex) => {
    const x = xAt(forecastStartIndex + localIndex);
    const y = yAt(value);
    if (localIndex === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  for (let localIndex = lowerSeries.length - 1; localIndex >= 0; localIndex -= 1) {
    context.lineTo(xAt(forecastStartIndex + localIndex), yAt(lowerSeries[localIndex]));
  }
  context.closePath();
  context.fill();

  const drawSeries = (values, startIndex, color, dashed = false, points = true) => {
    context.save();
    context.strokeStyle = color;
    context.lineWidth = dashed ? 2.5 : 2.8;
    if (dashed) context.setLineDash([8, 6]);
    context.beginPath();
    let started = false;
    values.forEach((value, localIndex) => {
      if (!Number.isFinite(value)) return;
      const x = xAt(startIndex + localIndex);
      const y = yAt(value);
      if (!started) { context.moveTo(x, y); started = true; }
      else context.lineTo(x, y);
    });
    context.stroke();
    context.restore();

    if (!points) return;
    values.forEach((value, localIndex) => {
      if (!Number.isFinite(value)) return;
      context.beginPath();
      context.fillStyle = color;
      context.arc(xAt(startIndex + localIndex), yAt(value), 2.7, 0, Math.PI * 2);
      context.fill();
    });
  };

  drawSeries(analytics.actualValues, 0, colors.actual, false, true);
  drawSeries(analytics.weeklyValues, 0, colors.weekly, false, false);
  drawSeries([analytics.current, ...analytics.forecastValues], forecastStartIndex, colors.forecast, true, true);

  // A legenda deve permanecer à direita do filtro de mês (sobreposto à esquerda).
  // Em telas estreitas ela é omitida, preservando o gráfico e o espaço de seleção.
  if (width >= 690) {
    const legendStart = Math.max(padding.left, width - 282);
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    context.font = '800 11px Inter, "Segoe UI", sans-serif';
    context.fillStyle = colors.actual;
    context.fillText("Diário", legendStart, 17);
    context.fillStyle = colors.weekly;
    context.fillText("Média 7d", legendStart + 58, 17);
    context.fillStyle = colors.forecast;
    context.fillText("Projeção", legendStart + 132, 17);
    context.fillStyle = colors.baseline;
    context.fillText("85%", legendStart + 202, 17);
  }

  setForecastPulsePosition((canvas.offsetLeft || 0) + xAt(actualCount - 1), (canvas.offsetTop || 0) + yAt(analytics.current), "actual");
  enableForecastFallbackHover(canvas,analytics,{width,height,padding,actualCount,forecastStartIndex,xAt,yAt,colors});
  return true;
}

function setForecastBadge(id, label, value) {
  const badge = document.getElementById(id);
  if (!badge) return;
  badge.textContent = `${label}${id==='forecastTrendBadge'?' ':': '}${value}`;
  badge.setAttribute("aria-label", `${label}: ${value}`);
  badge.title = `${label}: ${value}`;
}

function renderForecastPanel(summary) {
  if (!dom.efficiencyForecastChart) return;
  {
    const month=parseMonthKey(state.forecastMonthKey || getMonthKey());
    const points=buildDailyEfficiencySeries(state.managementFactoryKey,month);
    const count=points.length;
    // Uma ou duas datas não sustentam tendência: não anunciar projeção de alta confiança.
    if (count<5) {
      const average=points.length?points.reduce((total,p)=>total+p.value,0)/points.length:null;
      if(state.forecastChart){state.forecastChart.destroy();state.forecastChart=null;}
      dom.efficiencyForecastChart.hidden=true;
      dom.forecastChartFallback.hidden=false;
      if (count) {
        dom.forecastChartFallback.textContent=`${count} dia(s) com eficiência medida no mês. A tendência exige ao menos cinco dias.`;
      } else {
        dom.forecastChartFallback.innerHTML='<div class="e073-empty-state e080-forecast-empty" role="status"><span class="e073-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M5 15l5-4 4 3 5-7"/><path d="M15 7h4v4"/></svg></span><strong>Sem medições de eficiência</strong><p>Não há medições para o mês selecionado. Registre a eficiência para acompanhar a tendência.</p></div>';
      }
      setForecastBadge('forecastWeeklyBadge', count ? `MÉDIA DOS ${count} DIAS` : 'MÉDIA RECENTE', average===null?'—':`${formatDecimal(average)}%`);
      setForecastBadge('forecastTrendBadge', 'TENDÊNCIA', 'INDETERMINADA');
      dom.forecastTrendBadge.className = 'forecast-badge forecast-badge--neutral';
      setForecastBadge('forecastConfidenceBadge', 'CONSISTÊNCIA ESTIMADA', '—');
      setForecastBadge('forecastNextDayBadge', 'PROJEÇÃO PRÓXIMO DIA', '—');
      dom.forecastInsightTitle.textContent='Histórico diário em formação';
      dom.forecastInsightText.textContent=`${count} medição(ões) disponíveis. A avaliação da projeção requer no mínimo cinco datas com valores medidos.`;
      dom.forecastActionText.textContent='Acompanhar os próximos apontamentos antes de estimar tendência.';
      return;
    }
    dom.efficiencyForecastChart.hidden=false;
    dom.forecastChartFallback.hidden=true;
  }
  const analytics = buildForecastAnalytics(summary);
  const slope = analytics.regression.slope;
  const trendLabel = slope < -0.08 ? "TENDÊNCIA DE QUEDA" : slope > 0.08 ? "TENDÊNCIA DE ALTA" : "TENDÊNCIA ESTÁVEL";

  setForecastBadge('forecastNextDayBadge', 'PROJEÇÃO PRÓXIMO DIA', `${formatDecimal(analytics.forecastValues[0])}%`);
  setForecastBadge('forecastWeeklyBadge', `MÉDIA DOS ÚLTIMOS ${analytics.windowSize} DIAS`, `${formatDecimal(analytics.latestWeeklyAverage)}%`);
  setForecastBadge('forecastTrendBadge', 'TENDÊNCIA', trendLabel.replace(/^TENDÊNCIA\s+/, ''));
  dom.forecastTrendBadge.className = `forecast-badge ${slope < -0.08 ? "forecast-badge--risk" : slope > 0.08 ? "forecast-badge--positive" : "forecast-badge--neutral"}`;
  setForecastBadge('forecastConfidenceBadge', 'CONSISTÊNCIA ESTIMADA', `${analytics.confidenceScore}%`);
  dom.forecastInsightTitle.textContent = analytics.decision.title;
  const recent = Number(analytics.latestWeeklyAverage);
  const gapToReference = Number.isFinite(recent) ? Math.abs(recent - THEORETICAL_EFFICIENCY) : null;
  const position = gapToReference === null ? '' : (recent >= THEORETICAL_EFFICIENCY ? 'acima' : 'abaixo');
  const context = gapToReference === null ? '' : ` A média recente está ${formatDecimal(gapToReference)} pontos percentuais ${position} da eficiência teórica de ${formatDecimal(THEORETICAL_EFFICIENCY, 0)}%.`;
  const insightBase = String(analytics.decision.text || '').trim().replace(/\s+/g, ' ');
  const normalizedInsightBase = insightBase && !/[.!?]$/.test(insightBase) ? `${insightBase}.` : insightBase;
  dom.forecastInsightText.textContent = `${normalizedInsightBase}${context} Considere a evolução diária, a disponibilidade do quadro e a execução da meta antes de alterar o planejamento.`.trim();
  dom.forecastActionText.textContent = analytics.decision.action;

  if (typeof window.Chart !== "function") {
    dom.efficiencyForecastChart.hidden = false;
    const fallbackRendered = renderNativeForecastFallback(analytics);
    dom.forecastChartFallback.hidden = fallbackRendered;
    return;
  }

  dom.forecastChartFallback.hidden = true;
  dom.efficiencyForecastChart.hidden = false;

  const isDark = state.theme === "dark";
  const actualCount = analytics.actualValues.length;
  const futureCount = analytics.forecastValues.length;
  const forecastPadding = Array(actualCount - 1).fill(null);
  const forecastSeries = [...forecastPadding, analytics.current, ...analytics.forecastValues];
  const lowerSeries = [...forecastPadding, analytics.current, ...analytics.lowerValues];
  const upperSeries = [...forecastPadding, analytics.current, ...analytics.upperValues];
  const actualSeries = [...analytics.actualValues, ...Array(futureCount).fill(null)];
  const weeklySeries = [...analytics.weeklyValues, ...Array(futureCount).fill(null)];
  const baselineSeries = Array(analytics.labels.length).fill(THEORETICAL_EFFICIENCY);
  const textColor = isDark ? "#d2d7e0" : "#475467";
  const gridColor = isDark ? "rgba(255,255,255,.08)" : "rgba(15,23,42,.08)";
  const tooltipAdvice = getForecastTooltipAdvice(analytics, summary);
  const bounds = getForecastYBounds(analytics);
  const signature = JSON.stringify({
    factory: state.managementFactoryKey,
    month: state.forecastMonthKey,
    theme: state.theme,
    actual: analytics.actualValues.map((value) => Number(value.toFixed(2))),
    weekly: analytics.weeklyValues.map((value) => Number.isFinite(value) ? Number(value.toFixed(2)) : null),
    forecast: analytics.forecastValues.map((value) => Number(value.toFixed(2)))
  });

  if (state.forecastChart && state.forecastRenderSignature === signature) {
    resetForecastPulseToLatest(state.forecastChart, actualCount);
    return;
  }

  const datasets = [
    {
      label: "Limite inferior da projeção",
      data: lowerSeries,
      borderColor: "rgba(37,99,235,0)",
      backgroundColor: "rgba(37,99,235,0)",
      pointRadius: 0,
      pointHoverRadius: 0,
      borderWidth: 0,
      spanGaps: true
    },
    {
      label: "Faixa projetada",
      data: upperSeries,
      borderColor: "rgba(37,99,235,0)",
      backgroundColor: isDark ? "rgba(84,166,255,.13)" : "rgba(37,99,235,.10)",
      pointRadius: 0,
      pointHoverRadius: 0,
      borderWidth: 0,
      fill: "-1",
      spanGaps: true
    },
    {
      label: "Eficiência diária",
      data: actualSeries,
      borderColor: "#d71920",
      backgroundColor: "rgba(215,25,32,.10)",
      pointBackgroundColor: "#d71920",
      pointBorderColor: isDark ? "#11141b" : "#ffffff",
      pointBorderWidth: 1.5,
      pointRadius: 2.8,
      pointHoverRadius: 5.5,
      pointHitRadius: 9,
      borderWidth: 2.6,
      tension: 0.24,
      spanGaps: false
    },
    {
      label: "Média móvel · até 7 dias",
      data: weeklySeries,
      borderColor: isDark ? "#20c77a" : "#087a47",
      backgroundColor: "rgba(32,199,122,.06)",
      pointRadius: 0,
      pointHoverRadius: 0,
      borderWidth: 2.4,
      tension: 0.32,
      spanGaps: true
    },
    {
      label: "Eficiência teórica · 85%",
      data: baselineSeries,
      borderColor: isDark ? "#f1b94b" : "#b7791f",
      borderDash: [7, 6],
      borderWidth: 1.8,
      pointRadius: 0,
      pointHoverRadius: 0,
      tension: 0
    },
    {
      label: "Projeção estatística · 7 dias",
      data: forecastSeries,
      borderColor: isDark ? "#54a6ff" : "#2563eb",
      backgroundColor: "rgba(37,99,235,.08)",
      pointBackgroundColor: isDark ? "#54a6ff" : "#2563eb",
      pointBorderColor: isDark ? "#11141b" : "#ffffff",
      pointBorderWidth: 1.5,
      pointRadius: (context) => context.dataIndex >= actualCount ? 3 : 0,
      pointHoverRadius: (context) => context.dataIndex >= actualCount ? 5.5 : 0,
      pointHitRadius: 9,
      borderDash: [8, 6],
      borderWidth: 2.5,
      tension: 0.28,
      spanGaps: true
    }
  ];

  const tooltipCallbacks = {
    label: (context) => `${context.dataset.label}: ${formatDecimal(context.parsed.y)}%`,
    afterBody: (items) => {
      const forecastItem = items.find((item) => item.dataset.label === "Projeção estatística · 7 dias" && item.dataIndex >= actualCount);
      return forecastItem ? ["", ...tooltipAdvice] : [];
    }
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    resizeDelay: 220,
    normalized: true,
    devicePixelRatio: Math.min(2.5, Math.max(1, Number(window.devicePixelRatio) || 1)),
    animation: false,
    animations: false,
    interaction: { mode: "index", intersect: false, axis: "x" },
    hover: { mode: "index", intersect: false },
    events: ["mousemove", "mouseout", "click", "touchstart", "touchmove"],
    transitions: {
      active: { animation: { duration: 0 } },
      resize: { animation: { duration: 0 } }
    },
    onHover: (_event, elements, chart) => {
      if (document.body.classList.contains("is-scrolling")) return;
      const selected = elements.find((item) => item.datasetIndex === 2 || item.datasetIndex === 5);
      if (selected) {
        window.cancelAnimationFrame(state.forecastPulseRaf);
        state.forecastPulseRaf = window.requestAnimationFrame(() => {
          positionForecastPulseFromChart(chart, selected.datasetIndex, selected.index);
        });
      } else {
        resetForecastPulseToLatest(chart, actualCount);
      }
    },
    plugins: {
      legend: {
        position: "top",
        align: "end",
        labels: {
          color: textColor,
          boxWidth: 13,
          boxHeight: 3,
          usePointStyle: true,
          pointStyle: "line",
          padding: 12,
          font: { family: 'Inter, "Segoe UI", Arial, sans-serif', size: 12, weight: 700 },
          filter: (item) => !["Limite inferior da projeção", "Faixa projetada"].includes(item.text)
        }
      },
      tooltip: {
        backgroundColor: isDark ? "rgba(17,20,27,.98)" : "rgba(255,255,255,.985)",
        titleColor: isDark ? "#f7f8fb" : "#101828",
        bodyColor: isDark ? "#d2d7e0" : "#344054",
        borderColor: isDark ? "rgba(255,255,255,.14)" : "rgba(15,23,42,.14)",
        borderWidth: 1,
        padding: 11,
        displayColors: true,
        animation: false,
        filter: (item) => !["Limite inferior da projeção", "Faixa projetada", "Eficiência teórica · 85%"].includes(item.dataset.label),
        callbacks: tooltipCallbacks
      }
    },
    scales: {
      x: {
        grid: { color: gridColor, drawBorder: false },
        ticks: {
          color: textColor,
          font: { family: 'Inter, "Segoe UI", Arial, sans-serif', weight: 700, size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 12
        }
      },
      y: {
        min: bounds.min,
        max: bounds.max,
        grid: { color: gridColor, drawBorder: false },
        ticks: {
          color: textColor,
          stepSize: (bounds.max - bounds.min) <= 16 ? 2 : 5,
          callback: (value) => `${value}%`
        }
      }
    }
  };

  if (!state.forecastChart) {
    state.forecastChart = new window.Chart(dom.efficiencyForecastChart.getContext("2d"), {
      type: "line",
      data: { labels: analytics.labels, datasets },
      options: chartOptions
    });
  } else {
    state.forecastChart.data.labels = analytics.labels;
    state.forecastChart.data.datasets = datasets;
    state.forecastChart.options = chartOptions;
    state.forecastChart.update("none");
  }

  state.forecastRenderSignature = signature;
  resetForecastPulseToLatest(state.forecastChart, actualCount);
}

function scrollProductionTable(direction) {
  if (!dom.productionTableScroll) return;
  const distance = Math.max(420, dom.productionTableScroll.clientWidth * 0.72);
  dom.productionTableScroll.scrollBy({ left: direction * distance, behavior: "smooth" });
  window.setTimeout(updateTableScrollButtons, 320);
}

function scheduleTableScrollButtonUpdate() {
  if (state.tableScrollRaf) return;
  state.tableScrollRaf = window.requestAnimationFrame(() => {
    state.tableScrollRaf = null;
    updateTableScrollButtons();
  });
}

function updateTableScrollButtons() {
  if (!dom.productionTableScroll) return;
  const { scrollLeft, scrollWidth, clientWidth } = dom.productionTableScroll;
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  const atStart = scrollLeft <= 4;
  const atEnd = scrollLeft >= maxScroll - 4;

  if (dom.tableScrollLeft) {
    dom.tableScrollLeft.disabled = atStart;
    dom.tableScrollLeft.classList.toggle("is-hidden", atStart);
  }
  if (dom.tableScrollRight) {
    dom.tableScrollRight.disabled = atEnd;
    dom.tableScrollRight.classList.toggle("is-hidden", atEnd || maxScroll <= 4);
  }
}

function getMatchingTeepSnapshot(factoryKey, productKey) {
  const snapshot = integrationRuntime.teepSnapshot;
  if (!snapshot) return null;
  if (snapshot.factoryKey !== factoryKey || snapshot.productKey !== productKey) return null;
  if (!snapshot.timestamp) return null;
  if ((Date.now() - snapshot.timestamp) > INTEGRATION_CONFIG.staleAfterMs) return null;
  return snapshot;
}

function getMatchingHcmSnapshot(factoryKey, productKey) {
  const snapshot = integrationRuntime.hcmSnapshot;
  if (!snapshot) return null;
  if (snapshot.factoryKey !== factoryKey || snapshot.productKey !== productKey) return null;
  if (!snapshot.timestamp) return null;
  if ((Date.now() - snapshot.timestamp) > INTEGRATION_CONFIG.staleAfterMs) return null;
  return snapshot;
}

/** Desempenho do turno com apontamentos manuais, não é a eficiência de capacidade gerencial.
 * Minutos-homem ganhos = realizado * padrão. Minutos-homem utilizados = presentes *
 * minutos líquidos de referência * fração decorrido do turno. Se não começou ou se
 * não há equipe, o percentual não é estimável e começa neutro em zero. */
function calculateManualShiftEfficiency(metrics, shiftSnapshot, producedUnits) {
  const progress = clamp(Number(shiftSnapshot?.progress)||0, 0, 1);
  const present = Math.max(0, Number(metrics?.present)||0);
  const shiftMinutes = Math.max(0, Number(metrics?.shiftMinutes)||0);
  const std = Math.max(0, Number(metrics?.standardMinutes)||0);
  if (progress <= 0 || present <= 0 || shiftMinutes <= 0 || std <= 0) return 0;
  return Math.max(0,(Math.max(0,Number(producedUnits)||0)*std/(present*shiftMinutes*progress))*100);
}

function calculateTeepDynamicEfficiency(metrics, shiftSnapshot, producedUnits) {
  const baseEfficiency = Number(metrics?.realEfficiency) || 0;
  const goal = Math.max(0, Number(metrics?.goal) || 0);
  const progress = clamp(Number(shiftSnapshot?.progress) || 0, 0, 1);
  const expectedUnits = goal * progress;

  if (progress <= 0 || expectedUnits <= 0.05) return Math.max(0,baseEfficiency);

  // Evita multiplicar indice de capacidade por ritmo de unidades (grandezas distintas).
  // Sem eficiencia medida fornecida, usar a mesma estimativa em minutos-homem do modo manual.
  return calculateManualShiftEfficiency(metrics, shiftSnapshot, producedUnits);
}

function buildMockTeepSnapshot() {
  const factoryKey = state.operationalFactoryKey;
  const productKey = state.operationalProductKey;
  const product = MOCK_DATA[factoryKey]?.products[productKey];
  if (!product) throw new Error("Produto operacional não encontrado para simulação TEEP.");

  const metrics = calculateProductMetrics(product);
  const shiftSnapshot = getShiftSnapshot(product);
  const producedUnits = calculateOperationalProducedUnits(product, metrics, shiftSnapshot);

  return {
    source: "TEEP_MOCK",
    factoryKey,
    productKey,
    producedUnits,
    efficiencyReal: calculateTeepDynamicEfficiency(metrics, shiftSnapshot, producedUnits),
    timestamp: Date.now()
  };
}

function buildMockHcmSnapshot() {
  const factoryKey = state.operationalFactoryKey;
  const productKey = state.operationalProductKey;
  const product = MOCK_DATA[factoryKey]?.products[productKey];
  if (!product) throw new Error("Produto operacional não encontrado para simulação HCM.");

  return {
    source: "HCM_MOCK",
    factoryKey,
    productKey,
    presentEmployees: Number(product.presentEmployees) || 0,
    registeredEmployees: Number(product.registeredEmployees) || 0,
    timestamp: Date.now()
  };
}

async function fetchTeepSnapshot() {
  if (INTEGRATION_CONFIG.mode === "mock") return buildMockTeepSnapshot();
  if (!INTEGRATION_CONFIG.teep.apiBaseUrl) throw new Error("TEEP apiBaseUrl não configurada.");

  const response = await fetch(`${INTEGRATION_CONFIG.teep.apiBaseUrl}${INTEGRATION_CONFIG.teep.endpoints.productionSnapshot}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include"
  });
  if (!response.ok) throw new Error(`TEEP HTTP ${response.status}`);
  return response.json();
}

async function fetchHcmSnapshot() {
  if (INTEGRATION_CONFIG.mode === "mock") return buildMockHcmSnapshot();
  if (!INTEGRATION_CONFIG.hcm.apiBaseUrl) throw new Error("HCM apiBaseUrl não configurada.");

  const response = await fetch(`${INTEGRATION_CONFIG.hcm.apiBaseUrl}${INTEGRATION_CONFIG.hcm.endpoints.workforceSnapshot}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include"
  });
  if (!response.ok) throw new Error(`HCM HTTP ${response.status}`);
  return response.json();
}

function updateIntegrationOverallStatus() {
  const enabledStatuses = [];
  if (INTEGRATION_CONFIG.teep.enabled) enabledStatuses.push(integrationRuntime.teepStatus);
  if (INTEGRATION_CONFIG.hcm.enabled) enabledStatuses.push(integrationRuntime.hcmStatus);

  const healthyCount = enabledStatuses.filter((status) => status === "ok").length;
  integrationRuntime.overallStatus = enabledStatuses.length === 0
    ? "warning"
    : healthyCount === enabledStatuses.length
      ? "ok"
      : healthyCount > 0
        ? "warning"
        : "error";

  const syncTimes = [integrationRuntime.teepLastSync, integrationRuntime.hcmLastSync].filter(Boolean);
  integrationRuntime.lastSync = syncTimes.length > 0
    ? new Date(Math.max(...syncTimes.map((date) => date.getTime())))
    : integrationRuntime.lastSync;

  if (integrationRuntime.overallStatus === "ok") integrationRuntime.lastError = "";
}

function renderSystemHealth() {
  if (!dom.systemHealthBadge) return;

  const now = Date.now();
  const teepStale = INTEGRATION_CONFIG.teep.enabled && (
    !integrationRuntime.teepLastSync ||
    (now - integrationRuntime.teepLastSync.getTime()) > INTEGRATION_CONFIG.staleAfterMs
  );
  const hcmStale = INTEGRATION_CONFIG.hcm.enabled && (
    !integrationRuntime.hcmLastSync ||
    (now - integrationRuntime.hcmLastSync.getTime()) > INTEGRATION_CONFIG.staleAfterMs
  );
  let status = integrationRuntime.overallStatus;
  if ((teepStale || hcmStale) && status === "ok") status = "warning";

  dom.systemHealthBadge.classList.remove("system-health--ok", "system-health--warning", "system-health--error");
  dom.systemHealthBadge.classList.add(`system-health--${status}`);

  if (status === "ok") {
    dom.systemHealthText.textContent = "Monitoramento ativo";
    dom.systemHealthDetail.textContent = "TEEP/HCM/AGF";
    dom.systemHealthBadge.title = `Última sincronização: ${integrationRuntime.lastSync ? formatTime(integrationRuntime.lastSync) : "--"}.`;
  } else if (status === "warning") {
    dom.systemHealthText.textContent = "Monitoramento em atenção";
    dom.systemHealthDetail.textContent = "TEEP/HCM/AGF";
    dom.systemHealthBadge.title = integrationRuntime.lastError || "Aguardando sincronização TEEP/HCM/AGF.";
  } else {
    dom.systemHealthText.textContent = "Falha de integração";
    dom.systemHealthDetail.textContent = "TEEP/HCM/AGF";
    dom.systemHealthBadge.title = integrationRuntime.lastError || "Falha de comunicação com as integrações.";
  }
}

async function refreshTeepIntegration() {
  if (!INTEGRATION_CONFIG.teep.enabled) return;
  try {
    integrationRuntime.teepSnapshot = await fetchTeepSnapshot();
    integrationRuntime.teepStatus = "ok";
    integrationRuntime.teepLastSync = new Date();
  } catch (error) {
    integrationRuntime.teepStatus = "error";
    integrationRuntime.lastError = error?.message || "Falha TEEP";
  }

  updateIntegrationOverallStatus();
  renderSystemHealth();
  if (state.activeView === "operational") renderOperationalDashboard();
}

async function refreshHcmIntegration() {
  if (!INTEGRATION_CONFIG.hcm.enabled) return;
  try {
    integrationRuntime.hcmSnapshot = await fetchHcmSnapshot();
    integrationRuntime.hcmStatus = "ok";
    integrationRuntime.hcmLastSync = new Date();
  } catch (error) {
    integrationRuntime.hcmStatus = "error";
    integrationRuntime.lastError = error?.message || "Falha HCM";
  }

  updateIntegrationOverallStatus();
  renderSystemHealth();
  if (state.activeView === "operational") renderOperationalDashboard();
}

async function runIntegrationCycle() {
  await Promise.allSettled([refreshTeepIntegration(), refreshHcmIntegration()]);
}

function connectTeepWebSocket() {
  const url = INTEGRATION_CONFIG.teep.websocketUrl;
  if (!url || typeof WebSocket !== "function") return false;

  try {
    integrationRuntime.websocket = new WebSocket(url);
    integrationRuntime.websocket.addEventListener("message", (event) => {
      const payload = JSON.parse(event.data);
      integrationRuntime.teepSnapshot = { ...payload, timestamp: Date.now() };
      integrationRuntime.teepStatus = "ok";
      integrationRuntime.teepLastSync = new Date();
      updateIntegrationOverallStatus();
      renderSystemHealth();
      if (state.activeView === "operational") renderOperationalDashboard();
    });
    integrationRuntime.websocket.addEventListener("error", () => {
      integrationRuntime.teepStatus = "error";
      integrationRuntime.lastError = "Falha no canal WebSocket do TEEP.";
      updateIntegrationOverallStatus();
      renderSystemHealth();
    });
    return true;
  } catch (error) {
    integrationRuntime.lastError = error?.message || "Não foi possível abrir o WebSocket do TEEP.";
    return false;
  }
}

function startIntegrationEngine() {
  clearInterval(integrationRuntime.teepPollTimer);
  clearInterval(integrationRuntime.hcmPollTimer);
  // Modo inicial: sem geração fictícia de unidades nem polling de TEEP/HCM.
  if (INTEGRATION_CONFIG.mode === "mock") {
    integrationRuntime.teepSnapshot = null;
    integrationRuntime.hcmSnapshot = null;
    integrationRuntime.overallStatus = "warning";
    integrationRuntime.lastError = "Operação manual; integrações TEEP/HCM ainda desabilitadas.";
    renderSystemHealth();
    return;
  }

  const teepUsesWebSocket = INTEGRATION_CONFIG.mode === "websocket" && INTEGRATION_CONFIG.teep.transport === "websocket";
  if (teepUsesWebSocket) {
    connectTeepWebSocket();
  } else if (INTEGRATION_CONFIG.teep.enabled) {
    refreshTeepIntegration();
    const teepIntervalMs = Math.max(1_000, Number(INTEGRATION_CONFIG.teep.pollingIntervalMs) || 5_000);
    integrationRuntime.teepPollTimer = window.setInterval(refreshTeepIntegration, teepIntervalMs);
  }

  if (INTEGRATION_CONFIG.hcm.enabled) {
    refreshHcmIntegration();
    const hcmIntervalMs = Math.max(1_000, Number(INTEGRATION_CONFIG.hcm.pollingIntervalMs) || 15_000);
    integrationRuntime.hcmPollTimer = window.setInterval(refreshHcmIntegration, hcmIntervalMs);
  }
}

function clearEditAccessSessionStorage() {
  try {
    sessionStorage.removeItem(EDIT_ACCESS_SESSION_KEY);
  } catch (error) {
    console.warn("Não foi possível limpar a sessão de edição.", error);
  }
}

function persistEditAccessSession() {
  if (!state.editAccessUnlocked) return;

  try {
    sessionStorage.setItem(EDIT_ACCESS_SESSION_KEY, JSON.stringify({
      unlocked: true,
      unlockedAt: state.editAccessUnlockedAt,
      lastActivityAt: state.editAccessLastActivityAt,
      lastHeartbeatAt: state.editAccessLastHeartbeatAt,
      version: 1
    }));
    state.editAccessLastPersistAt = Date.now();
  } catch (error) {
    console.warn("Não foi possível persistir o heartbeat da sessão de edição.", error);
  }
}

function isEditAccessSessionRecordValid(record, now = Date.now()) {
  if (!record || record.unlocked !== true || Number(record.version) !== 1) return false;

  const unlockedAt = Number(record.unlockedAt) || 0;
  const lastActivityAt = Number(record.lastActivityAt) || 0;
  const lastHeartbeatAt = Number(record.lastHeartbeatAt) || 0;
  if (!unlockedAt || !lastActivityAt || !lastHeartbeatAt) return false;
  if (now < unlockedAt || now < lastActivityAt || now < lastHeartbeatAt) return false;
  if ((now - unlockedAt) > EDIT_ACCESS_MAX_SESSION_MS) return false;
  if ((now - lastActivityAt) > EDIT_ACCESS_IDLE_TIMEOUT_MS) return false;
  if ((now - lastHeartbeatAt) > EDIT_ACCESS_HEARTBEAT_STALE_MS) return false;
  return true;
}

function restoreEditAccessSession() {
  state.editAccessUnlocked = false;
  state.editAccessUnlockedAt = 0;
  state.editAccessLastActivityAt = 0;
  state.editAccessLastHeartbeatAt = 0;

  try {
    const raw = sessionStorage.getItem(EDIT_ACCESS_SESSION_KEY);
    if (!raw) return;

    const record = JSON.parse(raw);
    const now = Date.now();
    if (!isEditAccessSessionRecordValid(record, now)) {
      clearEditAccessSessionStorage();
      return;
    }

    state.editAccessUnlocked = true;
    state.editAccessUnlockedAt = Number(record.unlockedAt);
    state.editAccessLastActivityAt = Number(record.lastActivityAt);
    state.editAccessLastHeartbeatAt = Number(record.lastHeartbeatAt);
  } catch (error) {
    clearEditAccessSessionStorage();
    console.warn("Não foi possível recuperar a liberação de edição da sessão.", error);
  }
}

function expireEditAccessSession(message = "Sessão administrativa expirada. Faça login novamente para editar.") {
  const wasUnlocked = state.editAccessUnlocked;
  state.editAccessUnlocked = false;
  state.editAccessUnlockedAt = 0;
  state.editAccessLastActivityAt = 0;
  state.editAccessLastHeartbeatAt = 0;
  state.editAccessLastPersistAt = 0;
  clearEditAccessSessionStorage();
  updateEditableControlState();
  if (wasUnlocked && message) showToast(message);
}

function markEditAccessActivity() {
  if (!state.editAccessUnlocked) return;
  const now = Date.now();
  if (['admin','processes'].includes(window.FacchiniE013Auth?.role())) {
    state.editAccessLastActivityAt = now;
    state.editAccessLastHeartbeatAt = now;
    if ((now - state.editAccessLastPersistAt) >= 5_000) persistEditAccessSession();
    return;
  }

  if ((now - state.editAccessLastHeartbeatAt) > EDIT_ACCESS_HEARTBEAT_STALE_MS ||
      (now - state.editAccessLastActivityAt) > EDIT_ACCESS_IDLE_TIMEOUT_MS ||
      (now - state.editAccessUnlockedAt) > EDIT_ACCESS_MAX_SESSION_MS) {
    expireEditAccessSession();
    return;
  }

  state.editAccessLastActivityAt = now;
  if ((now - state.editAccessLastPersistAt) >= 5_000) persistEditAccessSession();
}

function runEditAccessHeartbeat() {
  if (!state.editAccessUnlocked) return;
  const now = Date.now();
  if (['admin','processes'].includes(window.FacchiniE013Auth?.role())) {
    state.editAccessLastActivityAt = now;
    state.editAccessLastHeartbeatAt = now;
    persistEditAccessSession();
    return;
  }

  const heartbeatExpired = !state.editAccessLastHeartbeatAt || (now - state.editAccessLastHeartbeatAt) > EDIT_ACCESS_HEARTBEAT_STALE_MS;
  const idleExpired = !state.editAccessLastActivityAt || (now - state.editAccessLastActivityAt) > EDIT_ACCESS_IDLE_TIMEOUT_MS;
  const maxAgeExpired = !state.editAccessUnlockedAt || (now - state.editAccessUnlockedAt) > EDIT_ACCESS_MAX_SESSION_MS;

  if (heartbeatExpired || idleExpired || maxAgeExpired) {
    expireEditAccessSession();
    return;
  }

  state.editAccessLastHeartbeatAt = now;
  persistEditAccessSession();
}

function startEditAccessHeartbeat() {
  clearInterval(state.editAccessHeartbeatTimer);
  state.editAccessHeartbeatTimer = window.setInterval(runEditAccessHeartbeat, EDIT_ACCESS_HEARTBEAT_INTERVAL_MS);
}

function updateEditableControlState() {
  if (!dom.productionTableBody) return;
  const locked = !state.editAccessUnlocked;

  dom.productionTableBody.querySelectorAll(".table-stepper").forEach((stepper) => {
    stepper.classList.toggle("is-locked", locked);
    stepper.classList.toggle("is-unlocked", !locked);
  });

  dom.productionTableBody.querySelectorAll("input[data-field]").forEach((input) => {
    input.readOnly = locked;
    input.setAttribute("aria-readonly", String(locked));
  });

  dom.productionTableBody.querySelectorAll("button[data-stepper]").forEach((button) => {
    button.setAttribute("aria-disabled", String(locked));
  });
}

function setEditAccessUnlocked(unlocked) {
  if (!unlocked) {
    expireEditAccessSession("");
    return;
  }

  const now = Date.now();
  state.editAccessUnlocked = true;
  state.editAccessUnlockedAt = now;
  state.editAccessLastActivityAt = now;
  state.editAccessLastHeartbeatAt = now;
  state.editAccessLastPersistAt = 0;
  persistEditAccessSession();
  updateEditableControlState();
}

function setAccessModalError(message = "") {
  if (!dom.editAccessError) return;
  dom.editAccessError.textContent = message || "Usuário ou senha inválidos.";
  dom.editAccessError.hidden = !message;
}

function openEditAccessModal(control = null) {
  if (['admin','processes'].includes(window.FacchiniE013Auth?.role())) { setEditAccessUnlocked(true); if(control instanceof HTMLElement)control.focus({preventScroll:true}); return; }
  if (state.editAccessUnlocked || !dom.editAccessModal) return;
  state.pendingEditControl = control;
  setAccessModalError("");
  if (dom.editAccessForm) dom.editAccessForm.reset();
  dom.editAccessModal.classList.add("is-visible");
  dom.editAccessModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("access-modal-open");
  window.requestAnimationFrame(() => dom.editAccessUsername?.focus());
}

function closeEditAccessModal() {
  if (!dom.editAccessModal) return;
  dom.editAccessModal.classList.remove("is-visible");
  dom.editAccessModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("access-modal-open");
  const pending = state.pendingEditControl;
  state.pendingEditControl = null;
  if (pending instanceof HTMLElement) window.requestAnimationFrame(() => pending.focus());
}

function handleEditAccessSubmit(event) {
  event.preventDefault();
  const username = dom.editAccessUsername?.value ?? "";
  const password = dom.editAccessPassword?.value ?? "";

  if (EDIT_ACCESS_PASSWORD && username === EDIT_ACCESS_USERNAME && password === EDIT_ACCESS_PASSWORD) {
    setEditAccessUnlocked(true);
    setAccessModalError("");
    closeEditAccessModal();
    showToast("Edição administrativa liberada nesta sessão.");
    return;
  }

  setAccessModalError("Usuário ou senha inválidos. Tente novamente.");
  if (dom.editAccessPassword) {
    dom.editAccessPassword.focus();
    dom.editAccessPassword.select();
  }
}

function applyTheme(theme) {
  state.theme = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = state.theme;

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", state.theme === "dark" ? "#080a0f" : "#f4f7fb");
  }

  if (dom.themeToggleButton && dom.themeToggleIcon) {
    const isDark = state.theme === "dark";
    dom.themeToggleButton.setAttribute("aria-pressed", String(isDark));
    dom.themeToggleButton.setAttribute("aria-label", isDark ? "Ativar modo claro" : "Ativar modo escuro");
    dom.themeToggleButton.title = isDark ? "Ativar modo claro" : "Ativar modo escuro";
  }
}

function toggleTheme() {
  applyTheme(state.theme === "light" ? "dark" : "light");
  if (state.activeView === "management") {
    renderForecastPanel(calculateManagementSummary(state.managementFactoryKey));
  } else {
    renderOperationalDashboard();
  }
  showToast(state.theme === "dark" ? "Modo escuro ativado." : "Modo claro ativado.");
}

function updateFullscreenButton() {
  if (!dom.fullscreenToggleButton || !dom.fullscreenToggleIcon) return;
  const isFullscreen = Boolean(document.fullscreenElement);
  dom.fullscreenToggleButton.setAttribute("aria-pressed", String(isFullscreen));
  dom.fullscreenToggleButton.setAttribute("aria-label", isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia");
  dom.fullscreenToggleButton.title = isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia";
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.warn("Não foi possível alterar o modo de tela cheia.", error);
    showToast("O navegador bloqueou a alteração de tela cheia.");
  }
}

let customShiftPopupOpen = false;
function updateCustomShiftVisibility() {
  const adjusted = state.operationalShiftMode !== "day";
  const dayAdjusted = state.operationalShiftMode === "day_custom";
  const missing = isOperationalShiftIncomplete();
  if (dom.customShiftFields) dom.customShiftFields.hidden = !(adjusted && customShiftPopupOpen);
  if (dom.customShiftStart && dom.customShiftEnd) {
    dom.customShiftStart.value = dayAdjusted ? state.customDayShiftStart : state.customShiftStart;
    dom.customShiftEnd.value = dayAdjusted ? state.customDayShiftEnd : state.customShiftEnd;
  }
  const select = dom.operationalShiftModeSelect;
  if (select) {
    select.setAttribute("aria-invalid", String(missing));
    select.title = missing ? "Informe o horário de início e fim do turno selecionado." : "Selecionar turno operacional";
    const label = select.closest("label");
    if (label) label.classList.toggle("is-shift-invalid", missing);
  }
}
function dismissCustomShiftPopover() {
  customShiftPopupOpen = false;
  updateCustomShiftVisibility();
}

function resetViewportToTop() {
  const scrollingElement = document.scrollingElement || document.documentElement;
  if (scrollingElement) scrollingElement.scrollTop = 0;
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  window.scrollTo({left:0,top:0,behavior:'instant'});
  if (dom.operationalView) dom.operationalView.scrollTop = 0;
}

let viewNavigationFrame=0,viewNavigationToken=0,viewNavigationTarget=null;
function cancelViewNavigation() {
  cancelAnimationFrame(viewNavigationFrame);viewNavigationFrame=0;viewNavigationToken++;
  viewNavigationTarget=null;
  document.documentElement.classList.remove('is-view-navigating');
  document.querySelector('.view-switcher')?.removeAttribute('aria-busy');
  window.removeEventListener('wheel',cancelViewNavigation);
  window.removeEventListener('touchstart',cancelViewNavigation);
  window.removeEventListener('keydown',interruptViewNavigation);
}
function interruptViewNavigation(event) {
  if(['Escape','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))cancelViewNavigation();
}
function navigateToView(viewName) {
  if(window.FacchiniE013Auth&&!window.FacchiniE013Auth.canView(viewName))return;
  if(viewName!==state.activeView){cancelViewNavigation();switchView(viewName);return;}
  if(viewNavigationFrame)return;
  cancelViewNavigation();
  viewNavigationTarget=viewName;
  const start=window.scrollY||(document.scrollingElement||document.documentElement).scrollTop||0;
  if(start<2||matchMedia('(prefers-reduced-motion: reduce)').matches){resetViewportToTop();return;}
  const token=viewNavigationToken,duration=Math.min(720,Math.max(360,start/3));
  let began=null;
  document.documentElement.classList.add('is-view-navigating');
  document.querySelector('.view-switcher')?.setAttribute('aria-busy','true');
  window.addEventListener('wheel',cancelViewNavigation,{passive:true});
  window.addEventListener('touchstart',cancelViewNavigation,{passive:true});
  window.addEventListener('keydown',interruptViewNavigation);
  function step(time) {
    if(token!==viewNavigationToken)return;
    if(document.hidden||window.FacchiniE013Auth&&!window.FacchiniE013Auth.canView(viewNavigationTarget)){cancelViewNavigation();return;}
    if(began===null)began=time;
    const progress=Math.min(1,(time-began)/duration);
    const eased=progress<.5?4*progress**3:1-(-2*progress+2)**3/2;
    window.scrollTo({left:0,top:start*(1-eased),behavior:'instant'});
    if(progress<1)viewNavigationFrame=requestAnimationFrame(step);
    else {cancelViewNavigation();resetViewportToTop();}
  }
  viewNavigationFrame=requestAnimationFrame(step);
}

function switchView(viewName) {
  const mode = ['management','operational','processes'].includes(viewName) ? viewName : 'management';
  if (window.FacchiniE013Auth && !window.FacchiniE013Auth.canView(mode)) return;
  const management = mode === 'management', operational = mode === 'operational', processes = mode === 'processes';
  const masterPanel = document.getElementById('processesView');
  state.activeView = mode;
  dom.managementView.hidden = !management;
  dom.operationalView.hidden = !operational;
  if(masterPanel)masterPanel.hidden=!processes;
  dom.managementView.classList.toggle('is-active', management);
  dom.operationalView.classList.toggle('is-active', operational);
  masterPanel?.classList.toggle('is-active', processes);
  document.querySelectorAll('.view-switcher .view-button').forEach(button => {
    const active = button.dataset.view === mode;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  dom.app.classList.toggle('app-shell--operational', operational);
  dom.app.classList.remove('app-shell--analysis');
  dom.app.classList.toggle('app-shell--processes', processes);
  document.body.classList.toggle('body--operational', operational);
  document.body.classList.toggle('body--processes', processes);
  document.body.classList.remove('body--analysis');
  if (management) renderManagementDashboard();
  else if (operational) renderOperationalDashboard();
  else window.FacchiniProcessMaster?.render?.();
  document.dispatchEvent(new CustomEvent('facchini:view-change',{detail:{view:mode}}));
  resetViewportToTop();
}

function initE012Controls() {
  const reset=document.getElementById('e012ClearPeriod');
  reset?.addEventListener('click',()=>{
    const today=window.FacchiniE010?.today?.()||new Date().toLocaleDateString('en-CA');
    const month=document.getElementById('managementMonthInput');
    const day=document.getElementById('managementDaySelect');
    if(month){month.value=today.slice(0,7);month.dispatchEvent(new Event('change',{bubbles:true}));}
    if(day){day.value=today.slice(8,10);day.dispatchEvent(new Event('change',{bubbles:true}));}
    state.managementDateKey=today;
    window.FacchiniE011Month?.refresh?.();
    renderManagementDashboard();

  });
  // A data padrão é hoje (ou a última data importada, quando houver).
  // O seletor personalizado de mês deve refletir esse estado desde a primeira abertura.
  window.setTimeout(()=>{
    const input=document.getElementById('managementMonthInput');
    const date=state.managementDateKey||window.FacchiniE010?.today?.()||'';
    if(input&&date&&(!input.value||input.value!==date.slice(0,7))){
      input.value=date.slice(0,7);
    }
    window.FacchiniE011Month?.refresh?.();
  },10);
}

function updateClock() {
  const now = new Date();
  dom.currentDate.textContent = formatDate(now);
  dom.currentTime.textContent = formatTime(now);
}

function showToast(message) {
  if (!dom.toast || !dom.toastMessage) return;

  dom.toastMessage.textContent = String(message || '');
  dom.toast.classList.add("is-visible");
  dom.toast.setAttribute("aria-hidden", "false");
  // O popover manual fica na camada superior, inclusive com um modal de importação aberto.
  try { if (dom.toast.showPopover && !dom.toast.matches(':popover-open')) dom.toast.showPopover(); } catch (_error) {}
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.classList.remove("is-visible");
    dom.toast.setAttribute("aria-hidden", "true");
    try { if (dom.toast.matches(':popover-open')) dom.toast.hidePopover(); } catch (_error) {}
  }, 2600);
}

function startSplashSequence() {
  // E049: toda recarga (F5/Ctrl+R) executa a abertura, preservando login e filtros.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const visibleDuration = reducedMotion ? 500 : 2700;
  const transitionDuration = reducedMotion ? 120 : 650;

  window.setTimeout(() => {
    dom.splashScreen.classList.add("splash-screen--leaving");
    dom.app.classList.remove("app-shell--loading");
    dom.app.classList.add("app-shell--ready");
    // The login exists behind the fading splash from the very first transition frame.
    // There is no intermediate unprotected/undimmed frame before authentication.
    document.body.classList.add('e016-splash-complete');
    window.FacchiniE013Auth?.revealAfterSplash?.();
    window.setTimeout(() => { dom.splashScreen?.remove(); }, transitionDuration);
  }, visibleDuration);
}

function bindEvents() {
  dom.managementViewButton.addEventListener("click", () => navigateToView("management"));
  dom.operationalViewButton.addEventListener("click", () => navigateToView("operational"));
  const transferDialog=document.getElementById('e029TransferDialog');
  document.getElementById('e029OpenTransfer')?.addEventListener('click',()=>{
    if(window.FacchiniLoans){window.FacchiniLoans.open();return;}
    renderOperationalTransferMap(state.operationalFactoryKey);
    if(transferDialog && !transferDialog.open)transferDialog.showModal();
  });
  document.getElementById('e029CloseTransfer')?.addEventListener('click',()=>{if(transferDialog?.open)transferDialog.close();});
  transferDialog?.addEventListener('click',event=>{if(event.target===transferDialog)transferDialog.close();});
  document.getElementById('processesViewButton')?.addEventListener('click', () => navigateToView('processes'));
  initE012Controls();
  dom.themeToggleButton.addEventListener("click", toggleTheme);
  // E020: a tabela cresce com os dados. A rolagem vertical e gestos do
  // touchpad pertencem ao navegador/documento, nunca a um wheel manual.
  // Os botoes e o scroll horizontal da tabela permanecem nativos.
  dom.fullscreenToggleButton.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", updateFullscreenButton);

  dom.editAccessForm?.addEventListener("submit", handleEditAccessSubmit);
  dom.editAccessCloseButton?.addEventListener("click", closeEditAccessModal);
  dom.editAccessCancelButton?.addEventListener("click", closeEditAccessModal);
  dom.editAccessModal?.querySelector("[data-access-close]")?.addEventListener("click", closeEditAccessModal);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dom.editAccessModal?.classList.contains("is-visible")) {
      closeEditAccessModal();
    }
  });

  document.addEventListener("pointerdown", markEditAccessActivity, { passive: true, capture: true });
  document.addEventListener("touchstart", markEditAccessActivity, { passive: true, capture: true });
  document.addEventListener("keydown", markEditAccessActivity, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") runEditAccessHeartbeat();
  });

  const chartJsLibrary = document.getElementById("chartJsLibrary");
  if (chartJsLibrary) {
    chartJsLibrary.addEventListener("load", () => {
      runWhenBrowserIdle(() => {
        if (state.activeView === "management" && !document.body.classList.contains("is-scrolling")) {
          renderForecastPanel(calculateManagementSummary(state.managementFactoryKey));
        }
      });
    });
  }

  if (dom.tableScrollLeft) {
    dom.tableScrollLeft.addEventListener("click", () => scrollProductionTable(-1));
  }
  if (dom.tableScrollRight) {
    dom.tableScrollRight.addEventListener("click", () => scrollProductionTable(1));
  }
  if (dom.productionTableScroll) {
    dom.productionTableScroll.addEventListener("scroll", scheduleTableScrollButtonUpdate, { passive: true });
  }
  window.addEventListener("scroll", handleWindowScrollPerformance, { passive: true });
  window.addEventListener("resize", debounce(handleViewportResize, 220), { passive: true });

  dom.managementFactorySelect.addEventListener("change", (event) => {
    state.managementFactoryKey = event.target.value;
    renderManagementDashboard();
    showToast(`Dashboard atualizado para ${formatFactoryLabel(getCurrentFactory(state.managementFactoryKey).label)}.`);
  });

  dom.forecastMonthSelect?.addEventListener("change", (event) => {
    state.forecastMonthKey = event.target.value;
    state.forecastRenderSignature = "";
    renderForecastPanel(calculateManagementSummary(state.managementFactoryKey));
  });

  dom.operationalFactorySelect.addEventListener("change", (event) => {
    const fixed=window.FacchiniE013Auth?.factoryKey?.();
    const requested=fixed || event.target.value;
    if (!MOCK_DATA[requested]) {
      event.target.value=state.operationalFactoryKey;
      showToast('Fábrica não disponível. Selecione uma unidade cadastrada.');
      return;
    }
    // Seleção explícita: o catálogo do novo contexto é consultado antes de renderizar os cartões.
    state.operationalFactoryKey=requested;
    renderOperationalSelectors(true);
    renderOperationalDashboard();
    document.dispatchEvent(new CustomEvent('facchini:operational-factory-selected',{detail:{factoryKey:requested,productKey:state.operationalProductKey}}));
  });

  dom.operationalLineSelect.addEventListener("change", (event) => {
    state.operationalProductKey = event.target.value;
    renderOperationalDashboard();
  });

  // Os rótulos dos filtros são apenas informativos; somente o campo do filtro deve abrir a lista.
  document.querySelectorAll('#operationalView .operational-filters label').forEach(label=>{
    label.querySelector(':scope > span')?.addEventListener('click', event=>{event.preventDefault();event.stopPropagation();});
    label.addEventListener('click', event=>{
      if(event.target.closest('.e009-picker,select,button,input,textarea,option,[role="listbox"],[role="option"]'))return;
      event.preventDefault();
      event.stopPropagation();
    });
  });
  dom.operationalShiftModeSelect.addEventListener("reopen-shift", () => {
    if (state.operationalShiftMode !== "day") {
      customShiftPopupOpen = true;
      updateCustomShiftVisibility();
      window.requestAnimationFrame(() => dom.customShiftStart?.focus({ preventScroll:true }));
    }
  });
  dom.operationalShiftModeSelect.addEventListener("change", (event) => {
    const mode = event.target.value;
    state.operationalShiftMode = ["day", "day_custom", "custom"].includes(mode) ? mode : "day";
    customShiftPopupOpen = mode !== "day";
    updateCustomShiftVisibility();
    renderOperationalDashboard();
    if (customShiftPopupOpen) {
      window.requestAnimationFrame(() => dom.customShiftStart?.focus({ preventScroll:true }));
    }
  });
  dom.customShiftStart.addEventListener("change", (event) => {
    if (state.operationalShiftMode === "day_custom") state.customDayShiftStart = event.target.value;
    else state.customShiftStart = event.target.value;
    updateCustomShiftVisibility(); renderOperationalDashboard();
  });
  dom.customShiftEnd.addEventListener("change", (event) => {
    if (state.operationalShiftMode === "day_custom") state.customDayShiftEnd = event.target.value;
    else state.customShiftEnd = event.target.value;
    updateCustomShiftVisibility(); renderOperationalDashboard();
  });
  document.getElementById("customShiftDone")?.addEventListener("click", dismissCustomShiftPopover);
  dom.operationalShiftModeSelect?.addEventListener("click", () => {
    if (state.operationalShiftMode !== "day" && !customShiftPopupOpen) {
      customShiftPopupOpen = true; updateCustomShiftVisibility();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!customShiftPopupOpen) return;
    const area = dom.customShiftFields;
    if (!area?.contains(event.target) && event.target !== dom.operationalShiftModeSelect && !event.target.closest('[data-picker-id="operationalShiftModeSelect"]')) dismissCustomShiftPopover();
  });
  const operationalDetails = document.getElementById("operationalDetails");
  const refreshOperationalTelemetry = () => {
    if (!operationalDetails?.open || !dom.operationalTelemetryChart) return;
    const canvas = dom.operationalTelemetryChart;
    const rectangle = canvas.getBoundingClientRect();
    if (rectangle.width < 40 || rectangle.height < 40) return;
    delete canvas.dataset.renderSignature;
    const series = operationalTelemetryRuntime.seriesByKey.get(getOperationalTelemetryKey()) || [];
    renderOperationalTelemetryCanvas(series);
  };
  operationalDetails?.addEventListener("toggle", (event) => {
    if (!event.target.open) return;
    // Duas etapas de layout: <dialog> entra no top layer e o canvas passa
    // a ter medidas reais, inclusive apos trocar para a visao operacional.
    window.requestAnimationFrame(() => window.requestAnimationFrame(refreshOperationalTelemetry));
  });
  if (window.ResizeObserver && dom.operationalTelemetryChart) {
    const resizeObserver = new ResizeObserver(() => {
      if (operationalDetails?.open) window.requestAnimationFrame(refreshOperationalTelemetry);
    });
    resizeObserver.observe(dom.operationalTelemetryChart.parentElement);
  }
}

function init() {
  cacheDom();
  dom.alertList?.addEventListener('click',navigateToAlertAdjustment);
  restoreEditAccessSession();
  startEditAccessHeartbeat();
  applyTheme("light");
  applyStoredOverrides();
  if (window.FacchiniE010) window.FacchiniE010.restore();
  populateManagementFactorySelect();
  populateForecastMonthSelect();
  renderOperationalSelectors(true);
  dom.operationalShiftModeSelect.value = state.operationalShiftMode;
  updateCustomShiftVisibility();
  bindEvents();
  if (window.FacchiniE010) window.FacchiniE010.initControls();
  updateFullscreenButton();
  updateClock();
  renderManagementDashboard();
  renderOperationalDashboard();
  updateTableScrollButtons();
  renderSystemHealth();
  if (typeof initializeEnhancements === "function") initializeEnhancements();
  startIntegrationEngine();
  startSplashSequence();

  window.setInterval(updateClock, 1000);
  window.setInterval(()=>{
    if(document.hidden||state.activeView!=='operational')return;
    renderOperationalDashboard();
  },60_000);
  clearInterval(state.systemHealthTimer);
  state.systemHealthTimer = window.setInterval(renderSystemHealth, 10_000);
}

document.addEventListener("DOMContentLoaded", init);
