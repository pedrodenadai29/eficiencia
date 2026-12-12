/* E047 | Preferencias visuais por usuario. Somente filtros e aba, nunca credenciais/dados pessoais. */
(() => {
 'use strict';
 const KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.ui.e047.');
 const IDS=['managementFactorySelect','managementMonthInput','managementDaySelect','forecastMonthSelect',
   'operationalFactorySelect','operationalLineSelect','operationalShiftModeSelect',
   'customShiftStart','customShiftEnd','customDayShiftStart','customDayShiftEnd',
   'e028RoutingFactory','e028RoutingSearch','e028StaffFilterFactory','e029StaffFilterSector','e028StaffSearch'];
 let activeUser='',ready=false,restoring=false;
 const get=id=>document.getElementById(id);
 const user=()=>window.FacchiniE013Auth?.current?.()?.user||'';
 const navReload=()=>performance.getEntriesByType?.('navigation')?.[0]?.type==='reload';
 function read(u){try{const item=JSON.parse(localStorage.getItem(KEY+u)||'null');return item?.version===1?item:null;}catch{return null;}}
 function save(){
   if(!ready||restoring||user()!==activeUser)return;
   const obj={version:1,filters:{},view:state.activeView||'management',tab:document.querySelector('[data-master-tab][aria-selected="true"]')?.dataset.masterTab||'routing'};
   for(const id of IDS){const el=get(id);if(el&&el.value!==undefined)obj.filters[id]=el.value;}
   try{localStorage.setItem(KEY+activeUser,JSON.stringify(obj));}catch(_e){}
 }
 function value(id,v){const el=get(id);if(!el||v==null||![...el.options||[]].some(o=>o.value===v)&&el.tagName==='SELECT')return false;
   if(el.value===v)return true;el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));return true;}
 function restore(){
   const u=user();if(!u)return;ready=false;activeUser=u;restoring=true;
   const stored=read(u);
   // Na primeira entrada por conta, conservar a aba inicial definida pelo perfil.
   if(navReload()&&stored){
     const f=stored.filters||{};
     value('managementFactorySelect',f.managementFactorySelect);
     value('operationalFactorySelect',f.operationalFactorySelect);
     value('operationalLineSelect',f.operationalLineSelect);
     value('operationalShiftModeSelect',f.operationalShiftModeSelect);
     for(const id of ['customShiftStart','customShiftEnd','customDayShiftStart','customDayShiftEnd'])value(id,f[id]);
     value('managementMonthInput',f.managementMonthInput);
     value('managementDaySelect',f.managementDaySelect);
     value('forecastMonthSelect',f.forecastMonthSelect);
     if(window.FacchiniE013Auth?.canView?.('processes')){
       value('e028RoutingFactory',f.e028RoutingFactory);
       value('e028RoutingSearch',f.e028RoutingSearch);
       value('e028StaffFilterFactory',f.e028StaffFilterFactory);
       value('e029StaffFilterSector',f.e029StaffFilterSector);
       value('e028StaffSearch',f.e028StaffSearch);
       if(['routing','staff','access'].includes(stored.tab))window.FacchiniProcessMaster?.activateTab?.(stored.tab);
     }
     if(window.FacchiniE013Auth?.canView?.(stored.view))switchView(stored.view);
     window.FacchiniE011Month?.refresh?.();
   }
   restoring=false;ready=true;save();
 }
 document.addEventListener('change',e=>{if(IDS.includes(e.target?.id))setTimeout(save,0);},true);
 document.addEventListener('input',e=>{if(['e028RoutingSearch','e028StaffSearch'].includes(e.target?.id))setTimeout(save,100);},true);
 document.addEventListener('facchini:view-change',()=>setTimeout(save,0));
 document.addEventListener('click',e=>{if(e.target.closest('[data-master-tab]'))setTimeout(save,0);},true);
 window.addEventListener('pagehide',save);
 window.FacchiniE047Prefs={save,restore,readForUser:read};
})();
