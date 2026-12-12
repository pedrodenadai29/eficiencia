/* Componentes de interface; sem modificar cálculos ou persistência. */
(()=>{
  'use strict';
  const icon=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const icons={routing:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M5 4 3 6m16-2 2 2"/>',people:'<path d="M4 21v-2a5 5 0 0 1 10 0v2M17 4a4 4 0 0 1 0 8m3 9v-2a5 5 0 0 0-3-4"/><circle cx="9" cy="7" r="4"/>',access:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',factory:'<path d="M3 21V9l6 3V7l6 4V3h5v18H3ZM7 17h1m4 0h1m4 0h1"/>',management:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',sector:'<path d="M3 8h18M6 8V4h12v4M4 8v12h16V8m-8 3v6m-4-3h8"/>',role:'<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M9 7V3h6v4M4 12h16m-10 0v3h4v-3"/>'};
  function init(){
    const header=document.querySelector('.executive-header');
    const measure=()=>document.documentElement.style.setProperty('--e030-header-height',Math.ceil(header.getBoundingClientRect().height)+'px');
    new ResizeObserver(measure).observe(header);measure();
    const h=document.getElementById('e027OpenDayHistory');h.innerHTML=icon('<path d="M3 11a9 9 0 1 1 2.7 7M3 4v7h7M12 7v5l3 2"/>')+'<span>Histórico do dia</span>';
    document.querySelector('#e027HistoryDialog .e028-dialog-symbol').innerHTML=icon('<path d="M3 11a9 9 0 1 1 2.7 7M3 4v7h7M12 7v5l3 2"/>');
    const loan=document.getElementById('e029OpenTransfer');loan.insertAdjacentHTML('afterbegin',icon('<path d="M3 7h16m-4-4 4 4-4 4M21 17H5m4-4-4 4 4 4"/>'));
    document.querySelectorAll('.production-table thead th').forEach(th=>{const explanation=th.dataset.tooltip||'Produto ou linha de produção e setor correspondente. O tempo padrão expressa o esforço humano por unidade.';th.dataset.tooltip=explanation;th.title=explanation;th.tabIndex=0;th.setAttribute('aria-label',th.textContent.trim().replace(/\s+/g,' ')+'. '+explanation);});
    document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(icons[el.dataset.icon]||icons.sector);});
    const types=['factory','sector','people','routing','role'];document.querySelectorAll('.e028-master-kpis>div').forEach((card,i)=>{const el=document.createElement('span');el.className='e031-kpi-icon e031-kpi-icon--'+types[i];el.innerHTML=icon(icons[types[i]]);card.prepend(el);});
    document.querySelectorAll('#processesView .e028-section-intro').forEach(intro=>{const mark=document.createElement('span');mark.className='e031-section-icon';const panel=intro.closest('section')?.id;mark.innerHTML=icon(panel==='e028RoutingPanel'?icons.routing:panel==='e028StaffPanel'?icons.people:icons.access);intro.prepend(mark);});
    window.FacchiniLoans?.render();
  }
  window.FacchiniUI={icon,icons};
  document.addEventListener('DOMContentLoaded',init,{once:true});
})();
