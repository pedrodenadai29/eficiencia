/* Canal compartilhado opcional. Escritas confirmadas pelo servidor precedem a interface. */
(()=>{
  'use strict';
  if (window.FacchiniRuntime.simulated) return;
  let online=false,session=null,revision=0,polling=false,publishTimer=0;
  let shared={catalog:null,master:null,loans:[],production:{}};
  const ready=fetch('/api/health',{cache:'no-store'})
    .then(r=>r.ok?r.json():null)
    .then(x=>online=x?.simulation!==true && /^facchini-eficiencia-E\d+$/.test(x?.application||''))
    .catch(()=>false);
  async function request(path,body,method='POST'){
    let r;try{r=await fetch('/api/'+path,{method:body===undefined?'GET':method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('Sem conexão com o servidor. A alteração não foi confirmada.');}
    const x=await r.json().catch(()=>({error:'Resposta inválida do servidor.'}));
    if(!r.ok){if(path!=='login'&&(r.status===401||String(x.error||'').includes('O acesso foi alterado')||String(x.error||'').includes('Sessão expirada'))){session=null;window.FacchiniE013Auth?.lock?.();}throw Error(x.error||'Não foi possível concluir a operação.');}return x;
  }
  function apply(data){
    if(!data)return;shared=data;revision=data.revision||0;
    if(data.catalog){
      for(const k of Object.keys(MOCK_DATA))delete MOCK_DATA[k];
      Object.assign(MOCK_DATA,structuredClone(data.catalog));
      const keys=Object.keys(MOCK_DATA);
      const fixed=window.FacchiniE013Auth?.factoryKey?.();
      if(!MOCK_DATA[state.operationalFactoryKey])state.operationalFactoryKey=fixed||keys[0];
      if(!MOCK_DATA[state.managementFactoryKey])state.managementFactoryKey=keys[0];
      if(!MOCK_DATA[state.operationalFactoryKey]?.products?.[state.operationalProductKey])state.operationalProductKey=Object.keys(MOCK_DATA[state.operationalFactoryKey]?.products||{})[0];
    }
    window.FacchiniE010?.acceptSharedRows?.(data.imported||[]);
    if(data.imported?.length&&!data.imported.some(r=>r.date===state.managementDateKey)){state.managementDateKey=data.imported.map(r=>r.date).sort().at(-1);state.forecastMonthKey=state.managementDateKey.slice(0,7);}
    if(data.master)window.FacchiniProcessMaster?.replaceFromShared?.(data.master);
    window.FacchiniLoans?.replaceFromShared?.(data.loans||[],data.loanMetrics||null);
    document.dispatchEvent(new CustomEvent('facchini:shared',{detail:data}));
  }
  function refreshUI(){
    if(!window.FacchiniE013Auth?.role?.())return;
    populateManagementFactorySelect();renderOperationalSelectors(false);
    window.FacchiniE013Auth.refreshFactoryAccess();
    renderManagementDashboard();renderOperationalDashboard();
    window.FacchiniProcessMaster?.render?.();
    window.FacchiniManualProduction?.refreshHistory?.();
  }
  async function loginChoices(){await ready;if(!online)throw Error('Inicie o servidor do Sistema de Eficiência.');return (await request('login-options')).factories||[];}
  async function login(user,password,profile,factory,sector){
    await ready;if(!online)return null;
    const x=await request('login',{user,password,profile,factory,sector});session=x.session;
    apply(x.state);document.body.dataset.sharedStatus='online';return session;
  }
  async function restore(){
    await ready;if(!online)return null;
    try{const x=await request('session');session=x.session;apply(x.state);document.body.dataset.sharedStatus='online';return session;}catch{return null;}
  }
  async function poll(){
    if(!online||!session||polling||document.hidden)return;polling=true;
    try{const x=await request('state?revision='+revision);if(x.revision!==revision){apply(x);refreshUI();}document.body.dataset.sharedStatus='online';}
    catch(e){document.body.dataset.sharedStatus='offline';document.dispatchEvent(new CustomEvent('facchini:sync-error',{detail:e.message}));}
    finally{polling=false;}
  }
  async function passwordRecord(password,temporarySector){return request('password-record',{password,temporarySector});}
  async function saveMaster(master){
    const x=await request('master',{master,revision});apply(x);refreshUI();return x.master;
  }
  async function renameFactory(oldCode,newCode,name){
    const result=await request('factories/rename',{oldCode,newCode,name,revision});
    apply(result);refreshUI();return result;
  }
  async function deleteFactory(factory){
    const result=await request('factories/delete',{factory,confirmation:factory,revision});
    apply(result);refreshUI();return result;
  }
  async function deleteRouting(factory,product){
    const result=await request('routings/delete',{factory,product,confirmation:product,revision});
    apply(result);refreshUI();return result;
  }
  async function loan(action,payload){
    const x=await request('loans/'+action,payload);apply(x);refreshUI();return x;
  }
  async function postProduction(payload){const x=await request('production',payload);apply(x);refreshUI();return x;}
  async function publishNow(){
    if(!online||!session||!['admin','processes'].includes(session.role))return;
    try{
      const x=await request('catalog',{catalog:MOCK_DATA,imported:window.FacchiniE010?.exportRows?.()||[],revision});apply(x);refreshUI();
    }catch(e){showToast(e.message);try{apply(await request('state'));refreshUI();}catch{}}
  }
  function publishCatalog(){clearTimeout(publishTimer);publishTimer=setTimeout(publishNow,180);}
  function production(factory,product,date,shift){return shared.production?.[JSON.stringify([date,factory,product,shift])]||null;}
  async function logout(){if(online)await request('logout',{});session=null;}
  setInterval(poll,4000);
  window.addEventListener('focus',poll);
  window.FacchiniShared={ready,available:()=>online,authenticated:()=>!!session,loginChoices,login,restore,logout,poll,passwordRecord,saveMaster,renameFactory,deleteFactory,deleteRouting,loan,postProduction,publishCatalog,publishNow,production,state:()=>structuredClone(shared),revision:()=>revision,refreshUI};
})();
