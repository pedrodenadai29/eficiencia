/* A abertura por arquivo prepara a base fictícia. O servidor usa seu próprio banco. */
(() => {
  'use strict';
  const simulated = location.protocol === 'file:';
  function storageKey(name) {
    if (!simulated) return name;
    return name.replace(/^facchini([._])/, (prefix, separator) =>
      ['facchini', 'simulacao', 'e101', ''].join(separator));
  }
  // Tuples preserve every original field and its type while eliminating repeated keys.
  // Only the fictitious file:// environment uses this representation.
  // Column dictionaries and unsigned varints keep the expanded fixture within
  // the Web Storage budget, without changing a field value or the record order.
  // The shared/server environment continues to use arrays.
  function packRows(rows) {
    if(!simulated)return rows;
    const shapes=[],shapeIds=new Map(),bytes=[];
    const emit=n=>{while(n>=128){bytes.push((n&127)|128);n=Math.floor(n/128);}bytes.push(n);};
    for(const row of rows){
      const fields=Object.keys(row),signature=JSON.stringify(fields);
      if(!shapeIds.has(signature)){shapeIds.set(signature,shapes.length);shapes.push({fields,values:fields.map(()=>[]),maps:fields.map(()=>new Map())});}
      const id=shapeIds.get(signature),shape=shapes[id];emit(id);
      fields.forEach((field,i)=>{
        const value=row[field]===undefined?null:row[field],key=JSON.stringify(value),dict=shape.values[i],map=shape.maps[i];
        if(!map.has(key)){map.set(key,dict.length);dict.push(value);}
        emit(map.get(key));
      });
    }
    let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.slice(i,i+16384));
    return {encoding:'row-tuples-v3',count:rows.length,shapes:shapes.map(({fields,values})=>({fields,values})),data:btoa(binary)};
  }
  function unpackRows(value) {
    if(Array.isArray(value))return value;
    if(!simulated||!Array.isArray(value?.shapes))return [];
    if(value.encoding==='row-tuples-v3'){
      if(!Number.isSafeInteger(value.count)||value.count<0||value.count>200000||typeof value.data!=='string')throw Error('Base local incompatível.');
      const binary=atob(value.data),rows=[];let offset=0;
      const next=()=>{let n=0,factor=1;for(let i=0;i<5;i++){if(offset>=binary.length)throw Error('Base local incompleta.');const b=binary.charCodeAt(offset++);n+=(b&127)*factor;if(!(b&128))return n;factor*=128;}throw Error('Índice local inválido.');};
      for(let i=0;i<value.count;i++){
        const shape=value.shapes[next()];if(!shape||!Array.isArray(shape.fields)||!Array.isArray(shape.values)||shape.fields.length!==shape.values.length)throw Error('Estrutura local inválida.');
        rows.push(Object.fromEntries(shape.fields.map((field,j)=>{const dict=shape.values[j],id=next();if(!Array.isArray(dict)||id>=dict.length)throw Error('Índice local inválido.');const v=dict[id];return [field,v!==null&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v];})));
      }
      if(offset!==binary.length)throw Error('Base local incompatível.');return rows;
    }
    if(!['row-tuples-v1','row-tuples-v2'].includes(value.encoding)||!Array.isArray(value.tuples))return [];
    const v2=value.encoding==='row-tuples-v2';
    return value.tuples.map(tuple=>{
      const fields=value.shapes[tuple[0]];
      if(!Array.isArray(fields)||tuple.length!==fields.length+1)throw Error('Registro local incompatível.');
      return Object.fromEntries(fields.map((field,i)=>v2?[field[0],field[1]?value.strings[tuple[i+1]]:tuple[i+1]]:[field,tuple[i+1]]));
    });
  }
  window.FacchiniRuntime = Object.freeze({simulated, storageKey, packRows, unpackRows});
  if (!simulated) return;

  document.title = 'Gestão de Eficiência';
  document.querySelectorAll('[data-simulation-label]').forEach(label => {
    label.textContent = label.dataset.simulationLabel;
  });

  const key = name => storageKey('facchini.eficiencia.' + name + '.v1');
  const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const now=new Date(), today=dateKey(now), year=now.getFullYear(), simulationVersion=4;
  const recentStart=new Date(year-1,now.getMonth(),now.getDate()+1,12);
  let seed=8302026+year;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const randint=(a,b)=>a+Math.floor(random()*(b-a+1));
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const user=(name,role,factoryKey=null)=>({user:name,role,factoryKey,sectorKey:null,enabled:true});
  function generate(){
    const master={version:1,factories:[],sectors:[],roles:[],users:[user('gerencial','admin'),user('processos','processes')],routings:{},employees:[],deletedFactories:[],deletedRoutings:[]};
    master.roles=[['OP01','Operador industrial'],['OP02','Operador multifuncional'],['OP03','Líder de setor'],['OP04','Auxiliar de produção']].map(([code,name])=>({code,name}));
    const specs=[['CT','Corte','geral',190,34,34],['DB','Dobra','geral',275,28,27],['SL','Soldagem','solda',430,46,36],['PT','Pintura','pintura',250,31,31],['MT','Montagem','montagem',575,24,39],['AC','Acabamento','geral',215,36,28],['PR','Preparação','geral',155,19,17],['US','Usinagem','geral',310,17,16],['TR','Tratamento de superfície','geral',205,20,14],['EX','Expedição','geral',140,23,18]];
    const season=[.81,.9,1.02,1.08,1.16,1.12,.94,1.01,1.18,1.24,1.08,.92];
    const years=[year-2,year-1,year];
    const days=[];
    for(const currentYear of years){
      for(let d=new Date(currentYear,0,1,12);d.getFullYear()===currentYear;d.setDate(d.getDate()+1)){
        if(dateKey(d)<=today&&((d.getDay()!==0&&d.getDay()!==6)||dateKey(d)===today))days.push(new Date(d));
      }
    }
    const rows=[],loans=[],entries={},history=[],reference=[];let empNo=0;
    const elapsed=clamp((now.getHours()*60+now.getMinutes()-420)/588,0,1);
    for(let i=0;i<10;i++){
      const f=`P${i+1}`,label=['Alfa','Beta','Gama','Delta','Épsilon','Zeta','Eta','Teta','Iota','Kappa'][i],factoryName=`Fábrica ${label}`;
      master.factories.push({code:f,name:factoryName,login:`fabrica${i+1}`,accessEnabled:true});
      const products=[];
      for(let j=0;j<specs.length;j++){
        const [prefix,sector,skill,baseStandard,,baseStaff]=specs[j],p=`000${i+1}${String(j+1).padStart(3,'0')}`,s=prefix+'01',productName=`${sector} ${label}`;
        const original=i<3&&j<6;
        const standard=original?baseStandard+i*20:Math.max(60,Math.round(baseStandard*(.78+random()*.45)+i*8)),registered=original?baseStaff+i:randint(12,29);
        const employees=[];
        master.sectors.push({factory:f,code:s,name:sector,lineKey:p,requiredSkill:skill});
        let todayRow;
        for(const d of days){
          if(!original&&d<recentStart)continue;
          const date=dateKey(d),y=d.getFullYear(),m=d.getMonth(),dom=d.getDate(),isToday=date===today;
          const yearOffset=year-y;
          const peak=(m===4||m===8||m===9),shutdown=(m===6&&dom>=12&&dom<=18&&j===2&&y!==year-1),recovery=(m===7&&j===2),holiday=(m===0&&dom===1)||(m===11&&dom===25);
          const structural=[.76,.96,1.19,.84,1.07,.94,1.12,.93,1.04,.86][j]*(1+(i%4)*.035)*(1-yearOffset*.015);
          const volatility=.87+random()*.26;
          let goal=Math.max(1,Math.round((registered*468*.85/standard)*season[m]*structural*volatility));
          let absence=randint(0,3)+(peak&&j===2?randint(1,3):0)+(m===1&&i===1?2:0)+(m===6&&i===2?1:0)+(y===year-2&&j===4?1:0);
          const present=holiday?0:Math.max(1,registered-absence);
          let rate=([.95,.87,.78,.91,.84,.88,.83,.92,.81,.94][j]+(i===0?.03:i===1?-.01:.015)+Math.sin((m+1)*.9+j)*.06+(recovery?.11:0)+(m===8&&j===4?-.12:0)+(random()-.5)*.14-(yearOffset*.01));
          if(shutdown)rate=.32+random()*.16;
          if(holiday)goal=0;
          const progress=isToday?elapsed:1;
          const produced=present?Math.max(0,Math.round(present*468*clamp(rate,.25,1.18)*progress/standard)):0;
          const measured=isToday||!present?null:Math.round(produced*standard/(present*468)*1000)/10;
          const row={date,factoryKey:f,factoryName,productKey:p,productName,sector,goal,produced,standard,present,registered,shiftMinutes:468,measured:measured===null?null:Math.min(120,measured),source:date>today?'SIMULAÇÃO FUTURA':'SIMULAÇÃO'};
          rows.push(row);if(isToday)todayRow=row;
        }
        const tr=todayRow||rows[rows.length-1];
        master.routings[JSON.stringify([f,p])]={label:productName,sector:s,minutes:standard,goal:tr.goal,present:tr.present,registered,e057MetaEdited:false};
        for(const [shift,count,active] of [['day',registered,tr.present],['night',Math.max(3,Math.floor(registered/3)),Math.max(2,Math.floor(registered/3)-1)]]){
          for(let k=0;k<count;k++){
            const n=++empNo,id=`SIM-${String(n).padStart(5,'0')}`;
            master.employees.push({id,code:String(n).padStart(6,'0'),name:`Colaborador fictício ${String(n).padStart(3,'0')}`,factory:f,line:s,roleCode:k===0?'OP03':k<5?'OP02':k===count-1?'OP04':'OP01',shift,status:'active',skills:k<5?['geral','solda','pintura','montagem']:[...new Set(['geral',skill])],qualification:k===0?'reference':k<5?'multi':k===count-1?'training':'qualified',present:k<active,presenceDate:today,simulation:true});
            if(shift==='day')employees.push(id);
          }
        }
        products.push({p,employees,skill,current:tr});
        if(tr.date===today){
          const at=now.toISOString();entries[JSON.stringify([today,f,p,'day'])]={quantity:tr.produced,changedAt:at};
          if(tr.produced>0)history.push({date:today,factory:f,product:p,shift:'day',mode:'add',quantity:tr.produced,total:tr.produced,at,actor:'Simulação',source:'simulacao'});
        }
      }
      // Today's controlled fictitious queue: at most two disjoint pairs, with
      // current capacity and confirmed, qualified staff. No active transfers
      // are invented; acceptance/release remains an action for the tester.
      const busySectors=new Set();
      for(const mode of ['pending','offered']){
        let pair=null;
        for(const from of products){
          if(pair||busySectors.has(from.p)||from.current.goal<=0)continue;
          const surplus=Math.floor(from.current.present-from.current.goal*from.current.standard/(468*.85));
          if(surplus<1)continue;
          for(const to of products){
            if(from===to||busySectors.has(to.p)||to.current.goal<=0)continue;
            const need=Math.ceil(to.current.goal*to.current.standard/(468*.85)-to.current.present);
            if(need<1)continue;
            const eligible=master.employees.filter(e=>e.factory===f&&e.shift==='day'&&from.employees.includes(e.id)&&e.present===true&&e.skills.includes(to.skill)&&e.qualification!=='training');
            const count=Math.min(2,surplus,need,eligible.length);
            if(count<1)continue;
            pair={from,to,count,ids:eligible.slice(0,count).map(e=>e.id)};break;
          }
        }
        if(!pair)continue;
        busySectors.add(pair.from.p);busySectors.add(pair.to.p);
        loans.push({id:`SIM-L-${i+1}-${today}-${mode}`,factory:f,from:pair.from.p,to:pair.to.p,count:pair.count,date:today,shift:'day',status:mode,allocationMode:'individual',employeeIds:mode==='offered'?pair.ids:[],requestedBy:'Responsável fictício',requestedUser:'processos',createdAt:now.toISOString(),updatedAt:now.toISOString(),initiator:mode==='offered'?'donor':'receiver',note:'Movimentação fictícia',simulation:true});
      }
      // A shared seeded generator gives each sector a varied history in every year.
      // The same person cannot be ceded twice on the same date in this fixture.
      for(const d of days){
        const date=dateKey(d);if(date===today||(i>=3&&d<recentStart)||random()>(i<3?.55:.42))continue;
        const movements=random()<.30?2:1;
        const used=new Map();
        const allowedCount=i<3&&d<recentStart?6:specs.length;
        const donors=Array.from({length:allowedCount},(_,j)=>j),receivers=donors;
        for(let move=0;move<movements;move++){
          const fromIndex=donors[randint(0,donors.length-1)];
          const targets=receivers.filter(index=>index!==fromIndex),toIndex=targets[randint(0,targets.length-1)];
          const from=products[fromIndex],to=products[toIndex],offset=used.get(fromIndex)||0;
          const max=Math.min(to.skill==='geral'?9:5, (to.skill==='geral'||from.skill===to.skill?from.employees.length:5)-offset);if(max<2)continue;
          const count=randint(2,max),statusChance=random(),status=statusChance<.07?'rejected':statusChance<.12?'cancelled':'returned';
          const ids=status==='returned'?from.employees.slice(offset,offset+count):[];
          if(status==='returned')used.set(fromIndex,offset+count);
          loans.push({id:`SIM-L-${i+1}-${date}-${move+1}`,factory:f,from:from.p,to:to.p,count,date,shift:'day',status,allocationMode:'individual',employeeIds:ids,requestedBy:'Responsável fictício',requestedUser:'processos',validatedBy:'Responsável fictício',validatedUser:'processos',createdAt:date+'T08:00:00-03:00',updatedAt:date+'T16:30:00-03:00',initiator:'receiver',note:'Movimentação fictícia',simulation:true});
        }
      }
    }
    rows.sort((a,b)=>a.date.localeCompare(b.date)||a.factoryKey.localeCompare(b.factoryKey)||a.productKey.localeCompare(b.productKey));loans.sort((a,b)=>b.date.localeCompare(a.date));
    return {master,rows,loans,manual:{version:1,entries,history},today,year};
  }
  // E102: migrate only credentials; do not regenerate/reset the existing fictitious data.
  function upgradeSectorAccounts(master){
    const users=master.users||[];
    for(const a of users)if(a.role==='factory'&&!a.sectorKey)a.enabled=false;
    for(const sector of master.sectors||[]){
      const f=master.factories.find(r=>r.code===sector.factory);
      if(!f||!sector.lineKey||users.some(a=>a.role==='factory'&&a.factoryKey===sector.factory&&a.sectorKey===sector.lineKey))continue;
      const stem=`${f.login||f.code}.${sector.code}`.toLowerCase().replace(/[^a-z0-9_.-]/g,'-').slice(0,34);
      let login=stem,n=1;while(users.some(a=>a.user===login))login=`${stem}.${n++}`;
      users.push({...user(login,'factory',sector.factory),sectorKey:sector.lineKey,initialSectorPassword:true});
    }
    master.users=users;return master;
  }
  const marker=key('base-anual');
  try{
    const savedMarker=JSON.parse(localStorage.getItem(marker)||'null');
    if(!savedMarker||savedMarker.version!==simulationVersion){
      const data=generate();
      const values=[['mestres-processos',upgradeSectorAccounts(data.master)],['importacao-diaria',{version:1,rows:packRows(data.rows),updatedAt:now.toISOString()}],['emprestimos',packRows(data.loans)],['producao-manual',data.manual],['historico-local-e079-reconciliado',today]];
      const saved=new Map();
      const write=(k,v)=>{if(!saved.has(k))saved.set(k,localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));};
      try{
        for(const [name,value] of values)write(key(name),value);
        write(key('perfil'),{user:'processos',role:'processes',factoryKey:null,sectorKey:null,issued:Date.now()});
        write(marker,{version:simulationVersion,accessVersion:2,year,today,years:[year-2,year-1,year],recentStart:dateKey(recentStart),factories:data.master.factories.length,sectors:data.master.sectors.length,routings:Object.keys(data.master.routings).length,rows:data.rows.length,employees:data.master.employees.length,loans:data.loans.length});
      }catch(error){for(const k of saved.keys())localStorage.removeItem(k);for(const [k,old] of saved)if(old!==null)localStorage.setItem(k,old);throw error;}
    }
    const currentMarker=JSON.parse(localStorage.getItem(marker));
    if(currentMarker.accessVersion!==2){
      const masterKey=key('mestres-processos'),old=localStorage.getItem(masterKey);
      if(old){
        const upgraded=upgradeSectorAccounts(JSON.parse(old));
        try{localStorage.setItem(masterKey,JSON.stringify(upgraded));localStorage.setItem(marker,JSON.stringify({...currentMarker,accessVersion:2}));}
        catch(error){localStorage.setItem(masterKey,old);throw error;}
      }
    }
    window.FacchiniAnnualSimulation=JSON.parse(localStorage.getItem(marker));
  }catch(error){
    window.addEventListener('DOMContentLoaded',()=>{const notice=document.createElement('div');notice.setAttribute('role','alert');notice.style.cssText='position:fixed;z-index:999999;bottom:12px;left:12px;right:12px;padding:16px;background:#fff;color:#a21d2b;border:2px solid #a21d2b;border-radius:10px';notice.textContent='Não foi possível preparar a base fictícia. Permita o armazenamento local no navegador e libere espaço antes de recarregar.';document.body.append(notice);});console.error('Base anual:',error);
  }
})();
