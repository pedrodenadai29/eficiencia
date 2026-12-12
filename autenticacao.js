/* E031 | Acesso por fábrica. No servidor a sessão é validada por cookie HttpOnly. */
(()=>{
  'use strict';
  const KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.perfil.v1');
  const LINE_KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.ultima-linha-por-fabrica.v1');
  const FACTORY_KEY=window.FacchiniRuntime.storageKey('facchini.eficiencia.ultima-fabrica-operacional.v1');
  const $=id=>document.getElementById(id);
  const {simulated} = window.FacchiniRuntime;
  let current=null;
  const role=()=>current?.role||null;
  const factoryKey=()=>role()==='factory'?(current?.factoryKey||null):null;
  const canView=mode=>{
    if(role()==='processes')return ['management','operational','processes'].includes(mode);
    if(role()==='admin')return ['management','operational'].includes(mode);
    return role()==='factory'&&mode==='operational';
  };
  const canManage=()=>role()==='admin'||role()==='processes';
  function savedLine(factory){try{return JSON.parse(localStorage.getItem(LINE_KEY)||'{}')[factory]||null;}catch{return null;}}
  function saveLine(factory,product){if(!factory||!product)return;try{const state=JSON.parse(localStorage.getItem(LINE_KEY)||'{}');state[factory]=product;localStorage.setItem(LINE_KEY,JSON.stringify(state));}catch(_e){}}
  function saveFactory(factory){try{if(factory)localStorage.setItem(FACTORY_KEY,factory);}catch(_e){}}
  function availableFactories(){return Object.keys(MOCK_DATA||{}).sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));}
  function accounts(){
    const master=window.FacchiniProcessMaster?.snapshot?.();
    if(Array.isArray(master?.users))return master.users;
    return [{user:'gerencial',role:'admin',factoryKey:null,sectorKey:null,enabled:true},{user:'processos',role:'processes',factoryKey:null,sectorKey:null,enabled:true}];
  }
  function validAccount(a){
    if(!a||a.enabled===false)return false;
    if(a.role!=='factory')return true;
    const master=window.FacchiniProcessMaster?.snapshot?.();
    return !!(a.passwordHash||a.initialSectorPassword===true)&&!!a.sectorKey&&!!MOCK_DATA[a.factoryKey]?.products?.[a.sectorKey]&&master?.factories?.find(f=>f.code===a.factoryKey)?.accessEnabled!==false;
  }
  function loginChoices(){
    const map=new Map();
    for(const a of accounts().filter(a=>a.role==='factory'&&validAccount(a))){
      const f=MOCK_DATA[a.factoryKey],p=f.products[a.sectorKey];
      if(!map.has(a.factoryKey))map.set(a.factoryKey,{key:a.factoryKey,label:f.label,sectors:[]});
      const group=map.get(a.factoryKey);if(!group.sectors.some(s=>s.key===a.sectorKey))group.sectors.push({key:a.sectorKey,label:p.sector||p.label});
    }
    return [...map.values()];
  }
  let choices=[];
  function options(el,rows,placeholder,selected=''){
    el.replaceChildren(new Option(placeholder,''),...rows.map(r=>new Option(r.label,r.key)));
    if(rows.some(r=>r.key===selected))el.value=selected;
  }
  function fillLoginSectors(){
    const f=$('e102LoginFactory'),s=$('e102LoginSector');
    options(s,choices.find(x=>x.key===f.value)?.sectors||[],'Selecione o setor');
    s.disabled=$('e102LoginProfile').value!=='factory'||!f.value;
  }
  async function loadLoginChoices(){
    choices=simulated?loginChoices():await window.FacchiniShared?.loginChoices?.()||[];
    const f=$('e102LoginFactory');options(f,choices,'Selecione a fábrica',f.value);fillLoginSectors();
  }
  function syncLoginFields(resetUser=false){
    const profile=$('e102LoginProfile').value,isFactory=profile==='factory',global=['admin','processes'].includes(profile);
    for(const [id,label,show] of [['e013LoginUser','e102LoginUserLabel',global],['e102LoginFactory','e102LoginFactoryLabel',isFactory],['e102LoginSector','e102LoginSectorLabel',isFactory]]){
      const el=$(id);el.hidden=!show;$(label).hidden=!show;el.disabled=!show;el.required=show;
    }
    if(resetUser){$('e013LoginPassword').value='';$('e013LoginUser').value=profile==='admin'?'gerencial':profile==='processes'?'processos':'';}
    $('e102LoginSector').disabled=!isFactory||!$('e102LoginFactory').value;
    $('e013LoginError').hidden=true;
  }
  function resetLogin(){
    $('e013LoginForm')?.reset();syncLoginFields();
  }
  async function passwordRecord(password,salt,temporarySector=null){
    if(typeof password!=='string'||password.length>256)throw Error('A senha deve conter até 256 caracteres.');
    if(!crypto.subtle){
      if(!salt&&window.FacchiniShared?.authenticated())return window.FacchiniShared.passwordRecord(password,temporarySector);
      throw Error('Abra pelo servidor local ou em uma conexão segura para utilizar este acesso.');
    }
    const bytes=salt?Uint8Array.from(salt.match(/../g),x=>parseInt(x,16)):crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes,iterations:120000,hash:'SHA-256'},key,256);
    const hex=x=>[...new Uint8Array(x)].map(b=>b.toString(16).padStart(2,'0')).join('');
    return {salt:hex(bytes),passwordHash:hex(bits)};
  }
  async function credentials(user,password,profile,factory,sector){
    const u=String(user||'').trim().toLowerCase();
    const matches=accounts().filter(a=>validAccount(a)&&a.role===profile&&(profile==='factory'?a.factoryKey===factory&&a.sectorKey===sector:a.user===u));
    if(matches.length!==1)return null;const account=matches[0];
    const p=MOCK_DATA[account.factoryKey]?.products?.[account.sectorKey];
    const fallback=account.role==='factory'?(account.initialSectorPassword===true?p?.sector||p?.label:null):account.user;
    const valid=account.passwordHash?(await passwordRecord(password,account.salt)).passwordHash===account.passwordHash:(!!fallback&&password===fallback);
    if(!valid)return null;
    return {user:account.user,role:account.role,factoryKey:account.factoryKey||null,sectorKey:account.sectorKey||null};
  }
  const sectorKey=()=>role()==='factory'?(current?.sectorKey||null):null;
  function syncSectorAccess(){
    // The operational dashboard is a read-only consultation of any sector in the factory.
    // The immutable authenticated sector is used separately for writes and loans.
    const source=$('operationalLineSelect');if(source)source.disabled=false;
    const picker=document.querySelector('[data-picker-id="operationalLineSelect"] button');if(picker)picker.disabled=false;
  }
  function setScreen(show){
    const modal=$('e013LoginScreen'),app=$('app');
    if(modal)modal.hidden=!show;
    if(app){app.inert=show;app.classList.remove('app-shell--loading');app.classList.add('app-shell--ready');}
    document.body.classList.toggle('e013-auth-pending',show);
    document.body.classList.toggle('e013-authenticated',!show);
  }
  function setNavAccess(){
    const manager=canManage();
    $('e010OpenImport')?.toggleAttribute('hidden',!manager);
    $('chatbotToggleButton')?.toggleAttribute('hidden',!manager);
    document.querySelectorAll('.view-switcher .view-button').forEach(button=>{
      button.hidden=!canView(button.dataset.view);
    });
    const selection=$('operationalFactorySelect');
    if(selection){selection.disabled=role()==='factory';selection.setAttribute('aria-label',role()==='factory'?'Fábrica vinculada ao seu acesso':'Selecionar fábrica para a visão operacional');}
    const picker=document.querySelector('[data-picker-id="operationalFactorySelect"]');if(picker){picker.hidden=false;const trigger=picker.querySelector('button');if(trigger){trigger.disabled=role()==='factory';trigger.title=role()==='factory'?'Fábrica vinculada ao seu acesso':'Selecionar fábrica';}}
    syncSectorAccess();
  }
  function applySession(record){
    current=record;document.body.dataset.e013Role=record.role;
    setScreen(false);setNavAccess();
    if(canManage()){
      setEditAccessUnlocked(true);
      const stored=(()=>{try{return localStorage.getItem(FACTORY_KEY);}catch{return null;}})();
      const factories=availableFactories();
      const preferred=factories.includes(stored)?stored:(factories.includes(state.operationalFactoryKey)?state.operationalFactoryKey:factories[0]);
      if(preferred&&MOCK_DATA[preferred]){
        state.operationalFactoryKey=preferred;
        state.managementFactoryKey=preferred;
        const last=savedLine(preferred);
        const validLines=Object.keys(MOCK_DATA[preferred]?.products||{});
        if(last&&validLines.includes(last))state.operationalProductKey=last;
        else if(!validLines.includes(state.operationalProductKey)&&validLines[0])state.operationalProductKey=validLines[0];
      }
      renderOperationalSelectors(false);
      renderOperationalDashboard();
      try{renderManagementDashboard();}catch(_e){}
      switchView('management');
      if(record.role==='processes')window.FacchiniProcessMaster?.render?.();
    }else{
      setEditAccessUnlocked(false);
      const stored=(()=>{try{return localStorage.getItem(FACTORY_KEY);}catch{return null;}})();
      const chosen=record.factoryKey;
      if(chosen&&MOCK_DATA[chosen]){
        state.operationalFactoryKey=chosen;state.managementFactoryKey=chosen;
        const last=savedLine(chosen);
        if(last&&MOCK_DATA[chosen].products?.[last])state.operationalProductKey=last;
        if(record.sectorKey)state.operationalProductKey=record.sectorKey;
        renderOperationalSelectors(false);syncSectorAccess();
        const select=$('operationalFactorySelect');if(select)select.value=chosen;
      }
      renderOperationalDashboard();
      switchView('operational');
      if(typeof window.closeChatbot==='function')window.closeChatbot();
    }
    window.FacchiniE047Prefs?.restore?.();
  }
  function persist(record){
    try{localStorage.setItem(KEY,JSON.stringify(record));sessionStorage.removeItem(KEY);return true;}
    catch(error){try{sessionStorage.setItem(KEY,JSON.stringify(record));}catch(_e){}console.warn('Sessão não persistida.',error);return false;}
  }
  function forget(){try{localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);}catch(_e){}}
  async function logout(){
    try{await window.FacchiniShared?.logout?.();}catch(e){showToast(e.message);return;}
    current=null;forget();setEditAccessUnlocked(false);document.body.dataset.e013Role='guest';
    resetLogin();const error=$('e013LoginError');if(error)error.hidden=true;loadLoginChoices().catch(()=>{});
    setNavAccess();setScreen(true);
    if(document.body.classList.contains('e016-splash-complete'))$('e102LoginProfile')?.focus({preventScroll:true});
  }
  function lock(){current=null;forget();setEditAccessUnlocked(false);document.body.dataset.e013Role='guest';resetLogin();setNavAccess();setScreen(true);}
  function refreshFactoryAccess(){
    if(role()==='factory'){
      const target=factoryKey();
      if(!MOCK_DATA[target]?.products?.[sectorKey()]){lock();return;}
      state.operationalFactoryKey=target;setNavAccess();syncSectorAccess();
    }
  }
  function refreshAccountAccess(){
    if(!current||window.FacchiniShared?.authenticated())return;
    const a=accounts().find(a=>a.user===current.user&&validAccount(a));
    if(!a||a.role!==role()||(role()==='factory'&&((a.factoryKey||null)!==factoryKey()||(a.sectorKey||null)!==sectorKey())))lock();
  }
  function revealAfterSplash(){if(role()===null){setScreen(true);$('e102LoginProfile')?.focus({preventScroll:true});}}
  async function init(){
    // Deferred scripts can run while readyState is interactive, before core cacheDom().
    // Local session restoration resolves immediately; HTTP restoration naturally waits for I/O.
    if(!dom.operationalLineContext&&document.readyState!=='complete'){
      await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
    }
    const form=$('e013LoginForm'),error=$('e013LoginError');
    $('e102LoginProfile').addEventListener('change',()=>{syncLoginFields(true);if($('e102LoginProfile').value==='factory')loadLoginChoices().catch(e=>{error.textContent=e.message;error.hidden=false;});});
    $('e102LoginFactory').addEventListener('change',()=>{fillLoginSectors();$('e013LoginPassword').value='';error.hidden=true;});
    $('e102LoginSector').addEventListener('change',()=>{$('e013LoginPassword').value='';error.hidden=true;});
    syncLoginFields();
    form?.addEventListener('submit',async event=>{
      event.preventDefault();const user=$('e013LoginUser')?.value||'',password=$('e013LoginPassword')?.value||'';
      const profileType=$('e102LoginProfile').value,factory=$('e102LoginFactory').value,sector=$('e102LoginSector').value;
      if(!profileType||!password||(profileType==='factory'?(!factory||!sector):!user.trim())){error.textContent='Preencha o perfil, os campos de acesso e a senha.';error.hidden=false;return;}
      const submit=$('e013LoginSubmit');submit.disabled=true;
      let profile;
      try {
        if (simulated) {
          profile = await credentials(user,password,profileType,factory,sector);
        } else {
          profile = await window.FacchiniShared.login(user,password,profileType,factory,sector);
          if (!window.FacchiniShared.available()) {
            throw Error('Inicie o servidor do Sistema de Eficiência e abra o endereço indicado.');
          }
        }
      } catch (e) {
        if (error) {error.textContent=e.message;error.hidden=false;}
        submit.disabled=false;
        return;
      }
      submit.disabled=false;
      if(!profile){if(error){error.textContent='Usuário, setor ou senha inválidos.';error.hidden=false;}$('e013LoginPassword')?.focus();return;}
      const record={...profile,issued:Date.now()};
      if(error)error.hidden=true;
      if(simulated)persist(record);
      applySession(record);
    });
    $('e013Logout')?.addEventListener('click',logout);
    window.addEventListener('storage',()=>refreshAccountAccess());
    $('operationalLineSelect')?.addEventListener('change',()=>saveLine(state.operationalFactoryKey,state.operationalProductKey));
    $('operationalFactorySelect')?.addEventListener('change',()=>{
      saveFactory(state.operationalFactoryKey);
      const last=savedLine(state.operationalFactoryKey);
      if(last && MOCK_DATA[state.operationalFactoryKey]?.products?.[last]){
        state.operationalProductKey=last;renderOperationalSelectors(false);renderOperationalDashboard();
      }
    });
    $('e013TogglePassword')?.addEventListener('click',()=>{
      const password=$('e013LoginPassword');if(!password)return;
      password.type=password.type==='password'?'text':'password';
      $('e013TogglePassword')?.setAttribute('aria-label',password.type==='password'?'Mostrar senha':'Ocultar senha');
    });
    let saved=null;
    if (simulated) {
      try{saved=JSON.parse(localStorage.getItem(KEY)||sessionStorage.getItem(KEY)||'null');}catch(_e){}
    }
    const remote=await window.FacchiniShared?.restore?.();
    if(remote){applySession(remote);return;}
    const account=accounts().find(a=>a.user===saved?.user&&validAccount(a));
    const valid=saved&&account&&account.role===saved.role&&(account.factoryKey||null)===(saved.factoryKey||null)&&(account.sectorKey||null)===(saved.sectorKey||null);
    if(valid){persist(saved);applySession(saved);return;}
    if(saved)forget();document.body.dataset.e013Role='guest';setNavAccess();setScreen(true);
  }
  window.FacchiniE013Auth={accounts,passwordRecord,refreshAccountAccess,sectorKey,syncSectorAccess,role,factoryKey,canView,canManage,logout,refreshFactoryAccess,revealAfterSplash,lock,current:()=>current};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
