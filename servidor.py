#!/usr/bin/env python3
"""Eficiência E102: servidor de dados compartilhados, apenas biblioteca padrão."""
from __future__ import annotations
import argparse
import copy
import datetime as dt
import hashlib
import hmac
import json
import math
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, unquote, parse_qs
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
LOCK = threading.RLock()
SESSIONS: dict[str, dict] = {}
ATTEMPTS: dict[str, list] = {}
DB: Path
EMPTY_MASTER = dict(version=1, routings={}, employees=[], factories=[], sectors=[], roles=[], users=[dict(user='gerencial',role='admin',factoryKey=None,sectorKey=None,enabled=True),dict(user='processos',role='processes',factoryKey=None,sectorKey=None,enabled=True)])
MAX_BYTES = 12 * 1024 * 1024

def today():
    try:
        return dt.datetime.now(ZoneInfo('America/Sao_Paulo')).date().isoformat()
    except Exception:
        return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date().isoformat()

def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def read_db():
    with sqlite3.connect(DB) as db:
        row = db.execute('SELECT body FROM state WHERE id=1').fetchone()
    return json.loads(row[0])

def write_db(data):
    with sqlite3.connect(DB) as db:
        db.execute('UPDATE state SET body=? WHERE id=1', (json.dumps(data, ensure_ascii=False),))

def initialize():
    DB.parent.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((ROOT / 'catalogo-inicial.json').read_text(encoding='utf-8'))
    with sqlite3.connect(DB) as db:
        db.execute('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT NOT NULL)')
        existing = db.execute('SELECT body FROM state WHERE id=1').fetchone()
        if existing and json.loads(existing[0]).get('simulation') is True:
            raise RuntimeError('Banco de simulação identificado. Selecione outro arquivo para o servidor.')
        if not existing:
            initial = dict(revision=1, master=EMPTY_MASTER, catalog=catalog, loans=[],
                           production={}, productionHistory=[], imported=[])
            db.execute('INSERT INTO state VALUES (1, ?)', (json.dumps(initial),))
    # E073: one-time, reversible migration of only the legacy built-in manager
    # and explicitly tagged sample staff. Business data must not be discarded.
    with sqlite3.connect(DB) as db:
        stored=db.execute('SELECT body FROM state WHERE id=1').fetchone()
        if stored:
            state=json.loads(stored[0]); master=state.get('master') or {}
            users=master.get('users',[])
            has_manager=any(u.get('user')=='gerencial' and u.get('role')=='admin' for u in users)
            changed=False
            if not has_manager:
                for user in users:
                    if user.get('user')=='admin' and user.get('role')=='admin':
                        user['user']='gerencial';changed=True
            # Legacy factory-wide accounts are retained for audit, but cannot authenticate.
            # Only Processos may assign a sector or create new real credentials.
            for a in users:
                if a.get('role')=='factory' and (not a.get('sectorKey') or not a.get('passwordHash')) and a.get('enabled',True):
                    a['enabled']=False;changed=True
            people=master.get('employees',[])
            filtered_people=[r for r in people if r.get('example') is not True and not str(r.get('id','')).startswith('e050-demo-')]
            if len(filtered_people)!=len(people):
                master['employees']=filtered_people;changed=True
            if changed:
                backup=DB.with_name(DB.name+'.backup-antes-E102')
                if not backup.exists():
                    with sqlite3.connect(backup) as destination:db.backup(destination)
                state['revision']=int(state.get('revision',0))+1
                db.execute('UPDATE state SET body=? WHERE id=1',(json.dumps(state,ensure_ascii=False),))






def clean(text, limit=120):
    if not isinstance(text, str) or not text.strip() or len(text) > limit:
        raise ValueError('Texto obrigatório ausente ou acima do limite.')
    if any(c in text for c in ['\x00', '\x01']) or text in ('__proto__', 'constructor', 'prototype'):
        raise ValueError('Identificador inválido.')
    return text.strip()

def number(value, maximum=100000, integer=False):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0 or value > maximum or (integer and int(value) != value):
        raise ValueError('Número inválido ou fora do limite.')
    return value

def factory_logins(data):
    result = {}
    for key in data['catalog']:
        if re.fullmatch(r'P[1-9]\d*', key):
            result['fabrica'+key[1:]] = key
    for f in data['master'].get('factories', []):
        for user,key in list(result.items()):
            if key==f['code']:del result[user]
        if f.get('accessEnabled',True):
            user=f.get('login') or ('fabrica'+f['code'][1:] if re.fullmatch(r'P[1-9]\d*',f['code']) else '')
            if user:result[user]=f['code']
    return result

def accounts(data):
    users=data['master'].get('users')
    if isinstance(users,list):return users
    return copy.deepcopy(EMPTY_MASTER['users'])

def account_available(data, a):
    if not a or not a.get('enabled',True):return False
    if a.get('role')!='factory':return True
    f,p=a.get('factoryKey'),a.get('sectorKey')
    factory=next((x for x in data['master'].get('factories',[]) if x['code']==f),None)
    return bool(a.get('passwordHash') and p and p in data['catalog'].get(f,{}).get('products',{}) and (factory is None or factory.get('accessEnabled',True)))

def login_options(data):
    groups={}
    for a in accounts(data):
        if a.get('role')!='factory' or not account_available(data,a):continue
        f,p=a['factoryKey'],a['sectorKey'];factory=data['catalog'][f];product=factory['products'][p]
        group=groups.setdefault(f,dict(key=f,label=factory['label'],sectors=[]))
        if not any(x['key']==p for x in group['sectors']):group['sectors'].append(dict(key=p,label=product.get('sector') or product['label']))
    return list(groups.values())

def authenticate(data, payload):
    profile=payload.get('profile');user=str(payload.get('user','')).strip().lower();password=payload.get('password','')
    if not isinstance(password,str) or not 1<=len(password)<=256:return None
    if profile=='factory':
        f,p=payload.get('factory'),payload.get('sector')
        if not isinstance(f,str) or not isinstance(p,str) or not p:return None
        matches=[a for a in accounts(data) if a.get('role')=='factory' and a.get('factoryKey')==f and a.get('sectorKey')==p and account_available(data,a)]
    elif profile in ('admin','processes'):
        matches=[a for a in accounts(data) if a.get('role')==profile and a.get('user')==user and account_available(data,a)]
    else:return None
    if len(matches)!=1:return None
    account=matches[0]
    if account.get('passwordHash'):
        derived=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(account['salt']),120000).hex()
        return account if hmac.compare_digest(derived,account['passwordHash']) else None
    # No implicit password for real factory accounts; they must be configured by Processos.
    if profile=='factory':return None
    expected=(os.environ.get('EFICIENCIA_GERENCIAL_SENHA') or os.environ.get('EFICIENCIA_ADMIN_SENHA')) if user=='gerencial' and profile=='admin' else os.environ.get('EFICIENCIA_PROCESSOS_SENHA') if user=='processos' else None
    if not expected:return None
    return account if hmac.compare_digest(password.encode(),expected.encode()) else None

def account_signature(account):
    return hashlib.sha256(json.dumps(account,sort_keys=True).encode()).hexdigest()

def check_sector(session,factory,product):
    check_factory(session,factory)
    if session['role']=='factory' and (not session.get('sectorKey') or session['sectorKey']!=product):
        raise PermissionError('Seu acesso está restrito ao setor vinculado ao usuário.')

def check_loan_actor(session,factory,product):
    check_factory(session,factory)
    if session['role'] in ('admin','processes'):
        return  # Perfil global: atuar em qualquer setor da fábrica selecionada.
    if session['role']!='factory':
        raise PermissionError('A decisão exige um acesso Operacional vinculado à fábrica responsável.')
    sector_key=session.get('sectorKey')
    if not sector_key or sector_key!=product:
        raise PermissionError('Seu acesso está restrito ao setor vinculado ao usuário.')

def filtered(data, session):
    value = copy.deepcopy(data)
    if session['role'] != 'processes':value['master'].pop('users',None)
    if session['role'] != 'factory':
        return value
    f = session['factoryKey']
    value['catalog'] = {k:v for k,v in value['catalog'].items() if k == f}
    own=session.get('sectorKey')
    # Only the authenticated sector receives movement details. Anonymous balances
    # and availability preserve the efficiency of all sectors in the same factory.
    rows=[r for r in value['loans'] if r['factory']==f]
    balances={};reserved={};headcount=set();individual=set()
    for row in rows:
        if row['status']!='approved':continue
        day,shift=row['date'],row['shift'];qty=loan_quantity(row)
        origin=json.dumps([day,shift,row['from']],separators=(',',':'),ensure_ascii=False)
        destination=json.dumps([day,shift,row['to']],separators=(',',':'),ensure_ascii=False)
        balances[origin]=balances.get(origin,0)-qty;balances[destination]=balances.get(destination,0)+qty
        if row.get('allocationMode')=='headcount':headcount.add(origin)
        else:
            individual.add(origin)
            reserved.setdefault(json.dumps([day,shift],separators=(',',':')),[]).extend(row.get('employeeIds',[]))
    value['loanMetrics']=dict(balances=balances,reserved=reserved,headcountOrigins=sorted(headcount),individualOrigins=sorted(individual))
    value['loans'] = [r for r in rows if own and own in (r['from'],r['to'])]
    value['master']['employees'] = [e for e in value['master']['employees'] if e['factory'] == f]
    value['master']['factories'] = [e for e in value['master']['factories'] if e['code'] == f]
    value['master']['sectors'] = [e for e in value['master']['sectors'] if e['factory'] == f]
    value['master']['routings'] = {k:v for k,v in value['master']['routings'].items() if json.loads(k)[0] == f}
    value['production'] = {k:v for k,v in value['production'].items() if json.loads(k)[1] == f}
    value['productionHistory'] = [e for e in value['productionHistory'] if e['factory'] == f]
    value['imported'] = [e for e in value['imported'] if e['factoryKey'] == f]
    return value

def check_factory(session, factory):
    if session['role'] == 'factory' and session['factoryKey'] != factory:
        raise PermissionError('Seu acesso está restrito à fábrica vinculada ao usuário.')

def sector(data, f, code):
    return next((s for s in data['master']['sectors'] if s['factory'] == f and (s['code'] == code or s.get('lineKey') == code)), None)

def required_skill(data, f, product):
    p = data['catalog'][f]['products'][product]
    s = sector(data, f, p.get('e030SectorCode', product))
    if s:
        return s.get('requiredSkill', 'geral')
    name = str(p.get('sector', '')).lower()
    return 'pintura' if 'pint' in name else 'solda' if 'sold' in name else 'montagem' if 'mont' in name else 'geral'

def belongs(data, e, f, product):
    p = data['catalog'][f]['products'][product]
    s = sector(data, f, e['line'])
    return e['factory'] == f and (e['line'] == product or e['line'] == p.get('e030SectorCode') or s and s.get('lineKey') == product)

def active(row, date, shift):
    return row['status'] == 'approved' and row['date'] == date and row['shift'] == shift

def balance(data, f, product, date, shift):
    return sum((loan_quantity(r) if r['to'] == product else -loan_quantity(r) if r['from'] == product else 0) for r in data['loans'] if r['factory'] == f and active(r, date, shift))

def loan_quantity(row):
    return row['count'] if row.get('allocationMode') == 'headcount' else len(row.get('employeeIds', []))

def capacity(data, f, product, date, shift):
    p = data['catalog'][f]['products'][product]
    if p.get('e030SectorCode') and sum(x.get('e030SectorCode')==p['e030SectorCode'] for x in data['catalog'][f]['products'].values())>1:raise ValueError('Consolide a carga dos produtos que compartilham o setor antes de emprestar pessoas.')
    route = data['master']['routings'].get(json.dumps([f,product], separators=(',',':'), ensure_ascii=False), {})
    minutes = route.get('minutes', p.get('standardManMinutesPerUnit',0))
    present = p.get('presentEmployees', 0)
    if shift == 'night':
        staff = [e for e in data['master']['employees'] if belongs(data,e,f,product) and e['status']=='active' and e['shift']=='night' and e.get('presenceDate') == date]
        if not staff or any(type(e.get('present')) is not bool for e in staff):
            raise ValueError('O quadro noturno precisa ter a presença confirmada.')
        present = sum(e['present'] for e in staff)
    present += balance(data,f,product,date,shift)
    required = p.get('goal',0)*minutes/(p.get('shiftMinutes',468)*.85)
    return max(0,math.ceil(required-present-1e-8)), max(0,math.floor(present-required+1e-8))

def eligible(data, f, origin, destination, date, shift):
    if any(r['factory']==f and r['from']==origin and active(r,date,shift) and r.get('allocationMode')=='headcount' for r in data['loans']):return []
    reserved = {i for r in data['loans'] if r['factory']==f and active(r,date,shift) for i in r['employeeIds']}
    skill = required_skill(data,f,destination)
    return [e for e in data['master']['employees'] if belongs(data,e,f,origin) and e['status']=='active' and e['shift']==shift and e.get('present') is True and e.get('presenceDate')==date and skill in e.get('skills',[]) and e.get('qualification') in ('qualified','multi','reference') and e['id'] not in reserved]

def headcount_available(data, factory, origin, destination, date, shift):
    return (shift=='day' and required_skill(data,factory,destination)=='geral'
        and not any(belongs(data,e,factory,origin) and e['shift']==shift for e in data['master']['employees'])
        and not any(r['factory']==factory and r['from']==origin and active(r,date,shift) and r.get('allocationMode')!='headcount' for r in data['loans']))

def validate_release(data, factory, origin, destination, count, date, shift, payload, actor, previous=None):
    offered=previous is not None and previous['status']=='offered'
    mode=(previous.get('allocationMode','individual') if offered else payload.get('allocationMode','individual'))
    if mode not in ('individual','headcount'):raise ValueError('Modo de liberação inválido.')
    if mode=='headcount':
        if not headcount_available(data,factory,origin,destination,date,shift):raise ValueError('Este apoio exige seleção de colaboradores com presença e habilitação confirmadas.')
        confirmed=previous.get('releaseConfirmed') if offered else payload.get('releaseConfirmed')
        if confirmed is not True:raise ValueError('Confirme a presença e a aptidão da equipe antes de liberar a quantidade.')
        return dict(allocationMode=mode,employeeIds=[],releaseConfirmed=True,confirmedBy=previous.get('confirmedBy',actor) if offered else actor,confirmedAt=previous.get('confirmedAt',stamp()) if offered else stamp())
    ids=previous.get('employeeIds',[]) if offered else payload.get('employeeIds',[])
    if not isinstance(ids,list) or len(ids)!=count or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids):raise ValueError('Selecione exatamente a quantidade solicitada de colaboradores.')
    candidates={e['id'] for e in eligible(data,factory,origin,destination,date,shift)}
    if any(i not in candidates for i in ids):raise ValueError('Colaborador indisponível, ausente ou sem habilidade confirmada.')
    return dict(allocationMode=mode,employeeIds=ids)

def validate_master(master, catalog):
    if not isinstance(master,dict) or master.get('version')!=1 or not isinstance(master.get('routings'),dict):
        raise ValueError('Formato de cadastros inválido.')
    for kind in ['employees','factories','sectors','roles']:
        if not isinstance(master.get(kind),list) or len(master[kind])>6000:
            raise ValueError('Quantidade ou formato de cadastros inválido.')
    factories=set(catalog) | {f['code'] for f in master['factories']}
    seen=set();logins={}
    for f in master['factories']:
        clean(f['code'],40);clean(f['name'])
        if f['code'] in seen:raise ValueError('Fábrica duplicada.')
        seen.add(f['code'])
        if type(f.get('accessEnabled',True)) is not bool:raise ValueError('Liberação de acesso inválida.')
        login=f.get('login','')
        if login:
            if not re.fullmatch(r'fabrica[1-9]\d*',login):raise ValueError('Usuário operacional inválido.')
            if login in logins and logins[login]!=f['code']:raise ValueError('Usuário operacional duplicado.')
            # Não deixar um cadastro substituir implicitamente o login de outra fábrica Pn.
            default='P'+login[7:]
            if default in catalog and default!=f['code']:raise ValueError('Usuário já vinculado a outra fábrica.')
            logins[login]=f['code']
    users=master.get('users')
    if users is not None:
        if not isinstance(users,list) or len(users)>1000:raise ValueError('Lista de usuários inválida.')
        names=set();scopes=set()
        for a in users:
            user=a.get('user','')
            if not re.fullmatch(r'[a-z0-9_.-]{3,40}',user) or user in names:raise ValueError('Usuário inválido ou duplicado.')
            names.add(user)
            if a.get('role') not in ('processes','admin','factory') or type(a.get('enabled')) is not bool:raise ValueError('Área ou liberação inválida.')
            if a['role']=='factory':
                f=a.get('factoryKey');line=a.get('sectorKey')
                if f not in factories or (line is not None and line not in catalog.get(f,{}).get('products',{})):raise ValueError('Fábrica ou setor do acesso inválido.')
                if not line and a['enabled']:raise ValueError('O acesso à fábrica exige um setor vinculado.')
                if line:
                    scope=(f,line)
                    if scope in scopes:raise ValueError('Já existe acesso para esta fábrica e setor.')
                    scopes.add(scope)
                    if a['enabled'] and not a.get('passwordHash'):raise ValueError('Configure a senha do setor antes de liberar o acesso.')
            elif a.get('factoryKey') or a.get('sectorKey'):raise ValueError('Área gerencial ou Processos não utiliza vínculo operacional.')
            if 'passwordHash' in a or 'salt' in a:
                if not re.fullmatch(r'[0-9a-f]{64}',a.get('passwordHash','')) or not re.fullmatch(r'[0-9a-f]{32}',a.get('salt','')):raise ValueError('Credencial inválida.')
        if not any(a['role']=='processes' and a['enabled'] for a in users):raise ValueError('Mantenha ao menos um usuário de Processos ativo.')
    roles=set();
    for r in master['roles']:
        code=clean(r['code'],40);clean(r['name'])
        if code in roles:raise ValueError('Cargo duplicado.')
        roles.add(code)
    sectors=set()
    for s in master['sectors']:
        clean(s['code'],40);clean(s['name']);clean(s.get('lineKey',s['code']),80)
        if s['factory'] not in factories:raise ValueError('Setor com fábrica inexistente.')
        if s.get('requiredSkill') not in ['geral','pintura','solda','montagem']:raise ValueError('Habilidade exigida inválida.')
        key=(s['factory'],s['code'])
        if key in sectors:raise ValueError('Setor duplicado.')
        sectors.add(key)
    seen=set();ids=set()
    for e in master['employees']:
        clean(e['id'],100);clean(e['code'],40);clean(e['name']);clean(e['line'],80)
        if e['factory'] not in factories:raise ValueError('Colaborador com fábrica inexistente.')
        if e.get('roleCode') and e['roleCode'] not in roles:raise ValueError('Cargo do colaborador inexistente.')
        if (e['factory'],e['line']) not in sectors and e['line'] not in catalog.get(e['factory'],{}).get('products',{}):raise ValueError('Setor do colaborador inexistente.')
        key=(e['factory'],e['code'].casefold())
        if key in seen or e['id'] in ids:raise ValueError('Matrícula ou identificador duplicado.')
        seen.add(key);ids.add(e['id'])
        if e['shift'] not in ('day','night') or e['status'] not in ('active','inactive'):raise ValueError('Turno ou situação inválidos.')
        if e.get('qualification','unspecified') not in ('unspecified','training','qualified','multi','reference'):raise ValueError('Qualificação inválida.')
        if not isinstance(e.get('skills',[]),list) or any(s not in ['geral','pintura','solda','montagem'] for s in e.get('skills',[])):raise ValueError('Habilidade inválida.')
        if e.get('present') is not None and type(e['present']) is not bool:raise ValueError('Presença inválida.')
    if len(master['routings'])>6000:raise ValueError('Limite de tempos excedido.')
    for key,r in master['routings'].items():
        f,p=json.loads(key);clean(p,80)
        if f not in factories or number(r['minutes'])<0.01:raise ValueError('Tempo ou fábrica inválidos.')
        for prop in ['goal','present','registered']:
            if prop in r:number(r[prop],999,True)
        if r.get('e057MetaEdited') is True:
            if not isinstance(r.get('label'),str) or not r['label'].strip() or len(r['label'])>140:
                raise ValueError('Descricao de roteiro invalida.')
            if not isinstance(r.get('sector'),str) or not r['sector'].strip() or len(r['sector'])>70:
                raise ValueError('Setor de roteiro invalido.')
            if not all(prop in r for prop in ('goal','present','registered')):
                raise ValueError('Dados de planejamento incompletos no roteiro.')
            if r['present']>r['registered']:
                raise ValueError('Presentes excedem cadastrados no roteiro.')

def apply_master(data, master):
    old=data['master'];catalog=data['catalog']
    for key in old['routings']:
        if key not in master['routings']:
            f,p=json.loads(key);product=catalog.get(f,{}).get('products',{}).get(p)
            if product and 'e030ReferenceMinutes' in product:product['standardManMinutesPerUnit']=product['e030ReferenceMinutes']
    for f in master['factories']:
        catalog.setdefault(f['code'],dict(label=f['name'],products={}))['label']=f['name']
    data['master']=master
    for key,r in master['routings'].items():
        f,p=json.loads(key)
        product=catalog[f]['products'].setdefault(p,dict(label=r.get('label',p),sector=r.get('sector',p),standardManMinutesPerUnit=r['minutes'],goal=r.get('goal',0),presentEmployees=r.get('present',0),registeredEmployees=r.get('registered',0),monthProduction=0,yearProduction=0,productiveDaysYTD=0,shiftStart='07:00',shiftMinutes=468,availableDaysOverride=None))
        product.setdefault('e030ReferenceMinutes',product['standardManMinutesPerUnit'])
        product['standardManMinutesPerUnit']=r['minutes']
        if r.get('sector'):
            product['e030SectorCode']=r['sector'];s=sector(data,f,r['sector']);product['sector']=s['name'] if s else r['sector']
        # E057: atualizar metadados gerais somente em edições explícitas do sidebar completo.
        # Roteiros antigos sem essa marca não sobrescrevem controles operacionais vigentes.
        if r.get('e057MetaEdited') is True:
            product['label']=r.get('label',p)
            for source,target in [('goal','goal'),('present','presentEmployees'),('registered','registeredEmployees')]:
                if source in r:product[target]=r[source]

def loan_action(data, session, action, payload):
    actor=clean(payload.get('actor',''),100);current_date=today();shift=payload.get('shift')
    if shift not in ('day','night') or payload.get('date')!=current_date:raise ValueError('Data ou turno inválido.')
    if action in ('request','offer'):
        factory=payload.get('factory');check_factory(session,factory)
        origin,destination=payload.get('from'),payload.get('to');products=data['catalog'].get(factory,{}).get('products',{})
        if origin not in products or destination not in products or origin==destination:raise ValueError('Selecione setores diferentes da mesma fábrica.')
        acting=origin if action=='offer' else destination
        check_loan_actor(session,factory,acting)
        if payload.get('actorSector')!=acting:raise PermissionError('Realize a ação a partir do seu setor.')
        a,b=products[origin],products[destination]
        if a.get('shiftStart','07:00')!=b.get('shiftStart','07:00') or a.get('shiftMinutes',468)!=b.get('shiftMinutes',468):raise ValueError('Horários dos setores incompatíveis.')
        count=number(payload.get('count'),999,True)
        needed=capacity(data,factory,destination,current_date,shift)[0];spare=capacity(data,factory,origin,current_date,shift)[1]
        if count<1 or count>needed or count>spare:raise ValueError('Quantidade excede a necessidade ou disponibilidade atual.')
        if any(r['factory']==factory and r['from']==origin and r['to']==destination and r['date']==current_date and r['shift']==shift and r['status'] in ('pending','offered') for r in data['loans']):raise ValueError('Já existe um pedido em aberto entre estes setores.')
        release=validate_release(data,factory,origin,destination,count,current_date,shift,payload,actor) if action=='offer' else dict(employeeIds=[])
        data['loans'].insert(0,dict(id=secrets.token_hex(16),factory=factory,**{'from':origin,'to':destination},count=count,date=current_date,shift=shift,status='offered' if action=='offer' else 'pending',**release,requestedBy=actor,requestedUser=session['user'],createdAt=stamp(),initiator='donor' if action=='offer' else 'receiver',note=str(payload.get('note',''))[:500]))
        return
    row=next((r for r in data['loans'] if r['id']==payload.get('id')),None)
    if not row:raise ValueError('Solicitação não encontrada.')
    check_factory(session,row['factory'])
    if row['date']!=current_date or row['shift']!=shift:raise ValueError('Solicitação de outro dia ou turno.')
    status=row['status'];actor_sector=payload.get('actorSector')
    check_loan_actor(session,row['factory'],actor_sector)
    valid=(status=='pending' and action in ('approve','reject','cancel')) or (status=='offered' and action in ('accept','reject','cancel')) or (status=='approved' and action=='return')
    if not valid:raise ValueError('A situação do pedido mudou. Atualize o painel.')
    approver=row['to'] if status=='offered' else row['from'];sender=row['from'] if status=='offered' else row['to']
    if action in ('approve','accept','reject') and actor_sector!=approver:raise PermissionError('Selecione o setor responsável por esta decisão.')
    if action=='cancel' and actor_sector!=sender:raise PermissionError('Somente o setor que criou o pedido pode cancelar.')
    if action=='return' and actor_sector not in (row['from'],row['to']):raise PermissionError('Selecione um dos setores envolvidos.')
    if action in ('approve','accept'):
        release=validate_release(data,row['factory'],row['from'],row['to'],row['count'],current_date,shift,payload,actor,row)
        products=data['catalog'][row['factory']]['products'];a,b=products[row['from']],products[row['to']]
        if a.get('shiftStart','07:00')!=b.get('shiftStart','07:00') or a.get('shiftMinutes',468)!=b.get('shiftMinutes',468):raise ValueError('Horários dos setores incompatíveis.')
        needed=capacity(data,row['factory'],row['to'],current_date,shift)[0];spare=capacity(data,row['factory'],row['from'],current_date,shift)[1]
        if row['count']>needed or row['count']>spare:raise ValueError('A capacidade mudou. Revise o pedido.')
        row.update(release)
    row.update(status={'approve':'approved','accept':'approved','reject':'rejected','cancel':'cancelled','return':'returned'}[action],validatedBy=actor,validatedUser=session['user'],updatedAt=stamp())

def validate_catalog(catalog):
    if not isinstance(catalog,dict) or not 1<=len(catalog)<=200:raise ValueError('Catálogo inválido.')
    total=0
    for f,value in catalog.items():
        clean(f,40);clean(value.get('label',''));products=value.get('products')
        if not isinstance(products,dict):raise ValueError('Produtos inválidos.')
        total+=len(products)
        for p,item in products.items():
            clean(p,80);clean(item.get('label',''));clean(item.get('sector',''))
            for field in ['goal','presentEmployees','registeredEmployees']:number(item.get(field,0),999,True)
            number(item.get('standardManMinutesPerUnit',0));number(item.get('shiftMinutes',468),1440)
            if item.get('presentEmployees',0)>item.get('registeredEmployees',0):raise ValueError('Presentes excedem registrados.')
    if total>6000:raise ValueError('Limite de produtos excedido.')

class Handler(SimpleHTTPRequestHandler):
    server_version='FacchiniEfficiency/47'
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,format,*args):
        # Sem corpos, senhas, cookies ou nomes de colaboradores nos logs.
        if '/api/health' not in self.path and '/api/state' not in self.path:super().log_message(format,*args)
    def end_headers(self):
        if not urlsplit(self.path).path.startswith('/api/'):
            self.send_header('Cache-Control','no-cache, must-revalidate')
            self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()
    def json_response(self,body,status=200,cookie=None):
        raw=json.dumps(body,ensure_ascii=False).encode();self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
        if cookie:self.send_header('Set-Cookie',cookie)
        self.end_headers();self.wfile.write(raw)
    def session(self):
        cookies=SimpleCookie();cookies.load(self.headers.get('Cookie',''));token=cookies.get('eficiencia_session');value=SESSIONS.get(token.value if token else '')
        if not value or time.time()-value['_last']>1800:raise PermissionError('Sessão expirada. Entre novamente.')
        raw=read_db();account=next((a for a in accounts(raw) if a['user']==value['user'] and account_available(raw,a)),None)
        if not account or account_signature(account)!=value.get('_account'):raise PermissionError('O acesso foi alterado. Entre novamente.')
        value['_last']=time.time();return value
    def do_HEAD(self):
        path=unquote(urlsplit(self.path).path).lstrip('/') or 'index.html';target=(ROOT/path).resolve()
        if ROOT not in target.parents or not target.is_file() or target.suffix.lower() not in ['.html','.js','.css','.svg','.png','.webp','.xlsx','.csv','.ico'] or any(x in ['dados','docs','tests'] for x in Path(path).parts):return self.send_error(404)
        return super().do_HEAD()
    def do_GET(self):
        path=urlsplit(self.path).path
        try:
            if path=='/api/health':return self.json_response(dict(application='facchini-eficiencia-E102'))
            if path=='/api/login-options':
                with LOCK:return self.json_response(dict(factories=login_options(read_db())))
            if path in ['/api/state','/api/session']:
                with LOCK:
                    session=self.session();raw=read_db()
                    if path=='/api/state' and parse_qs(urlsplit(self.path).query).get('revision')==[str(raw['revision'])]:return self.json_response(dict(revision=raw['revision'],unchanged=True))
                    data=filtered(raw,session)
                if path.endswith('session'):return self.json_response(dict(session={k:v for k,v in session.items() if not k.startswith('_')},state=data))
                return self.json_response(data)
            if path.startswith('/api/'):return self.json_response(dict(error='Recurso inexistente.'),404)
            relative=unquote(path).lstrip('/') or 'index.html';target=(ROOT/relative).resolve()
            if ROOT not in target.parents or not target.is_file() or target.suffix.lower() not in ['.html','.js','.css','.svg','.png','.webp','.xlsx','.csv','.ico'] or any(x in ['dados','docs','tests'] for x in Path(relative).parts):return self.send_error(404)
            return super().do_GET()
        except PermissionError as e:self.json_response(dict(error=str(e)),401)
    def do_POST(self):
        try:
            origin=self.headers.get('Origin')
            if origin and urlsplit(origin).netloc!=self.headers.get('Host'):raise PermissionError('Origem da requisição inválida.')
            if self.headers.get_content_type()!='application/json':raise ValueError('Formato da requisição inválido.')
            size=int(self.headers.get('Content-Length','0'))
            if size<1 or size>MAX_BYTES:raise ValueError('Tamanho de requisição inválido.')
            payload=json.loads(self.rfile.read(size));path=urlsplit(self.path).path
            if not isinstance(payload,dict):raise ValueError('Requisição inválida.')
            with LOCK:
                data=read_db()
                if path=='/api/login':
                    address=self.client_address[0];history=[t for t in ATTEMPTS.get(address,[]) if time.time()-t<60];ATTEMPTS[address]=history
                    if len(history)>=12:return self.json_response(dict(error='Aguarde um minuto antes de tentar novamente.'),429)
                    history.append(time.time());account=authenticate(data,payload)
                    if not account:return self.json_response(dict(error='Usuário, setor ou senha inválidos.'),401)
                    session=dict(user=account['user'],role=account['role'],factoryKey=account.get('factoryKey'),sectorKey=account.get('sectorKey'),issued=int(time.time()*1000),_last=time.time(),_account=account_signature(account));token=secrets.token_urlsafe(32);SESSIONS[token]=session
                    return self.json_response(dict(session={k:v for k,v in session.items() if not k.startswith('_')},state=filtered(data,session)),cookie='eficiencia_session='+token+'; HttpOnly; SameSite=Strict; Path=/')
                session=self.session()
                if path=='/api/logout':
                    for k,v in list(SESSIONS.items()):
                        if v is session:del SESSIONS[k]
                    return self.json_response(dict(ok=True),cookie='eficiencia_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/')
                if path=='/api/password-record':
                    if session['role']!='processes':raise PermissionError('Somente Processos pode configurar credenciais.')
                    password=payload.get('password')
                    temporary=payload.get('temporarySector');valid_temporary=False
                    if isinstance(temporary,dict):
                        f,p=temporary.get('factory'),temporary.get('sector')
                        product=data['catalog'].get(f,{}).get('products',{}).get(p,{}) if isinstance(f,str) and isinstance(p,str) else {}
                        valid_temporary=bool(product and password==(product.get('sector') or product.get('label')))
                    if not isinstance(password,str) or not (1 if valid_temporary else 6)<=len(password)<=256:raise ValueError('A senha deve conter entre 6 e 256 caracteres, exceto a senha inicial de homologação do setor.')
                    salt=secrets.token_bytes(16)
                    return self.json_response(dict(salt=salt.hex(),passwordHash=hashlib.pbkdf2_hmac('sha256',password.encode(),salt,120000).hex()))
                if path=='/api/factories/rename':
                    if session['role']!='processes':raise PermissionError('Somente Engenharia de Processos pode modificar códigos de fábricas.')
                    if payload.get('revision')!=data['revision']:return self.json_response(dict(error='O cadastro mudou. Atualize e repita a alteração.'),409)
                    old=clean(payload.get('oldCode',''),40)
                    new=clean(payload.get('newCode',''),40).upper()
                    name=clean(payload.get('name',''))
                    if not re.fullmatch(r'[A-Z0-9][A-Z0-9_-]{1,39}',new):raise ValueError('Código inválido; utilize letras, números, hífen ou sublinhado.')
                    if old==new:raise ValueError('Informe um código diferente para esta operação.')
                    if old not in data['catalog']:raise ValueError('Fábrica original inexistente.')
                    if new in data['catalog'] or new in data['master'].get('deletedFactories',[]):raise ValueError('O novo código já existe ou está reservado.')
                    previous=copy.deepcopy(data)
                    catalog=data['catalog'];catalog[new]=catalog.pop(old);catalog[new]['label']=name
                    master=data['master']
                    for f in master['factories']:
                        if f['code']==old:f.update(code=new,name=name)
                    if not any(f['code']==new for f in master['factories']):master['factories'].append(dict(code=new,name=name))
                    for k in ['sectors','employees']:
                        for row in master.get(k,[]):
                            if row.get('factory')==old:row['factory']=new
                    for row in master.get('users',[]):
                        if row.get('factoryKey')==old:row['factoryKey']=new
                    master['routings']={json.dumps([new if json.loads(k)[0]==old else json.loads(k)[0],json.loads(k)[1]],separators=(',',':'),ensure_ascii=False):v for k,v in master['routings'].items()}
                    master['deletedFactories']=list(dict.fromkeys([*master.get('deletedFactories',[]),old]))
                    for row in data.get('loans',[]):
                        if row.get('factory')==old:row['factory']=new
                    data['production']={json.dumps([items[0],new if items[1]==old else items[1],*items[2:]],ensure_ascii=False,separators=(',',':')):v for k,v in data['production'].items() for items in [json.loads(k)]}
                    for row in data.get('productionHistory',[]):
                        if row.get('factory')==old:row['factory']=new
                    for row in data.get('imported',[]):
                        if row.get('factoryKey')==old:row['factoryKey']=new
                    validate_catalog(catalog);validate_master(master,catalog)
                    backup=DB.parent/('backup-codigo-fabrica-E047-'+str(time.time_ns())+'.json')
                    with backup.open('x',encoding='utf-8') as out:json.dump(previous,out,ensure_ascii=False)
                    backup.chmod(0o600)
                elif path=='/api/factories/delete':
                    if session['role']!='processes':raise PermissionError('Somente Engenharia de Processos pode excluir fábricas.')
                    if payload.get('revision')!=data['revision']:return self.json_response(dict(error='O cadastro foi atualizado por outra pessoa. Recarregue e tente novamente.'),409)
                    code=clean(payload.get('factory',''),40)
                    if payload.get('confirmation')!=code:raise ValueError('Confirme o código exato da fábrica.')
                    if code not in data['catalog']:raise ValueError('Fábrica inexistente ou já excluída.')
                    if len(data['catalog'])<=1:raise ValueError('Mantenha pelo menos uma fábrica cadastrada.')
                    if any(e.get('factory')==code for e in data['master']['employees']):raise ValueError('Existem colaboradores vinculados. Realize a movimentação antes de excluir a fábrica.')
                    if any(r.get('factory')==code for r in data['loans']):raise ValueError('Existem empréstimos vinculados à fábrica; preserve o histórico e não exclua a unidade.')
                    if any(r.get('factoryKey')==code for r in data['imported']):raise ValueError('Existem importações registradas nesta fábrica; exclusão bloqueada para preservar dados.')
                    if any(r.get('factory')==code for r in data['productionHistory']):raise ValueError('Existem apontamentos de produção no histórico; exclusão bloqueada.')
                    if any(json.loads(key)[1]==code for key in data['production']):raise ValueError('Existem lançamentos de produção vinculados; exclusão bloqueada.')
                    if any(float(p.get('monthProduction',0) or 0)>0 or float(p.get('yearProduction',0) or 0)>0 for p in data['catalog'][code]['products'].values()):raise ValueError('A fábrica possui produção acumulada; exclusão bloqueada.')
                    previous=copy.deepcopy(data)
                    master=data['master']
                    data['catalog'].pop(code)
                    master['factories']=[r for r in master['factories'] if r['code']!=code]
                    master['sectors']=[r for r in master['sectors'] if r['factory']!=code]
                    master['users']=[r for r in master.get('users',[]) if r.get('factoryKey')!=code]
                    master['routings']={k:v for k,v in master['routings'].items() if json.loads(k)[0]!=code}
                    master['deletedFactories']=list(dict.fromkeys([*master.get('deletedFactories',[]),code]))
                    validate_master(master,data['catalog'])
                    backup=DB.parent/('backup-exclusao-fabrica-E046-'+str(time.time_ns())+'.json')
                    with backup.open('x',encoding='utf-8') as out:json.dump(previous,out,ensure_ascii=False)
                    backup.chmod(0o600)
                elif path=='/api/routings/delete':
                    if session['role']!='processes':raise PermissionError('Somente Processos pode excluir tempos de roteiro.')
                    if payload.get('revision')!=data['revision']:
                        return self.json_response(dict(error='A base foi atualizada. Recarregue e tente novamente.'),409)
                    factory=clean(payload.get('factory',''),40)
                    product=clean(payload.get('product',''),80)
                    if payload.get('confirmation')!=product:raise ValueError('Confirmacao de exclusao invalida.')
                    record=data['catalog'].get(factory,{}).get('products',{}).get(product)
                    if not record:raise ValueError('Produto inexistente ou ja excluido.')
                    if any(float(record.get(k,0) or 0)>0 for k in ('monthProduction','yearProduction','productiveDaysYTD')):
                        raise ValueError('Este produto possui producao acumulada; exclusao bloqueada.')
                    master=data['master']
                    if any(e.get('factory')==factory and (e.get('line')==product or
                        any(sc.get('factory')==factory and sc.get('code')==e.get('line') and sc.get('lineKey')==product for sc in master['sectors']))
                        for e in master['employees']):
                        raise ValueError('Existem colaboradores vinculados a este produto. Realize a movimentacao antes de excluir.')
                    if any(a.get('factoryKey')==factory and a.get('sectorKey')==product for a in master.get('users',[])):
                        raise ValueError('Existe um usuario operacional vinculado. Reconfigure o acesso antes de excluir.')
                    if any(sc.get('factory')==factory and (sc.get('lineKey')==product or sc.get('code')==product) for sc in master['sectors']):
                        raise ValueError('Existe um setor cadastrado vinculado ao produto. Remapeie-o antes de excluir.')
                    if any(p!=product and v.get('e030SectorCode')==product for p,v in data['catalog'][factory]['products'].items()):
                        raise ValueError('Outros roteiros utilizam este setor. Remapeie-os antes de excluir.')
                    if any(r.get('factory')==factory and (r.get('from')==product or r.get('to')==product) for r in data['loans']):
                        raise ValueError('Existem emprestimos vinculados. Exclusao bloqueada.')
                    if any(r.get('factory')==factory and r.get('product')==product for r in data['productionHistory']):
                        raise ValueError('Existem apontamentos historicos. Exclusao bloqueada.')
                    if any(r.get('factoryKey')==factory and r.get('productKey')==product for r in data['imported']):
                        raise ValueError('Existem importacoes vinculadas. Exclusao bloqueada.')
                    if any(json.loads(k)[1:3]==[factory,product] for k in data['production']):
                        raise ValueError('Existem apontamentos vinculados. Exclusao bloqueada.')
                    previous=copy.deepcopy(data)
                    del data['catalog'][factory]['products'][product]
                    route_key=json.dumps([factory,product],ensure_ascii=False,separators=(',',':'))
                    master['routings'].pop(route_key,None)
                    master['deletedRoutings']=list(dict.fromkeys([*master.get('deletedRoutings',[]),route_key]))
                    validate_catalog(data['catalog']);validate_master(master,data['catalog'])
                    backup=DB.parent/('backup-exclusao-roteiro-E050-'+str(time.time_ns())+'.json')
                    with backup.open('x',encoding='utf-8') as out:json.dump(previous,out,ensure_ascii=False)
                    backup.chmod(0o600)
                elif path in ['/api/master','/api/catalog']:
                    if session['role'] not in ('admin','processes') or (path=='/api/master' and session['role']!='processes'):raise PermissionError('Seu perfil não permite alterar estes dados.')
                    if payload.get('revision')!=data['revision']:return self.json_response(dict(error='A base foi atualizada por outro responsável. Atualize e repita a alteração.'),409)
                    if path=='/api/master':
                        master=payload.get('master');validate_master(master,data['catalog'])
                        if 'users' in data['master'] and 'users' not in master:raise ValueError('A alteração não pode remover o cadastro de acessos.')
                        if 'users' in master:
                            me=next((a for a in master['users'] if a['user']==session['user']),None)
                            if not me or me['role']!='processes' or not me['enabled']:raise ValueError('Utilize outro acesso de Processos para restringir seu próprio usuário.')
                        # Aprovações ativas mantêm a identidade do colaborador até a devolução.
                        ids={e['id'] for e in master['employees']}
                        if any(i not in ids for r in data['loans'] if active(r,today(),r['shift']) for i in r['employeeIds']):raise ValueError('Devolva os empréstimos ativos antes de excluir colaboradores envolvidos.')
                        old_employees={e['id']:e for e in data['master']['employees']};new_employees={e['id']:e for e in master['employees']}
                        for r in data['loans']:
                            if not active(r,today(),r['shift']):continue
                            for identifier in r['employeeIds']:
                                if any(old_employees[identifier].get(k)!=new_employees[identifier].get(k) for k in ['factory','line','shift','status','qualification','present','presenceDate','skills']):raise ValueError('Registre a devolução antes de alterar a disponibilidade de um colaborador emprestado.')
                        apply_master(data,master)
                    else:
                        catalog=payload.get('catalog');validate_catalog(catalog)
                        if any(r['factory'] not in catalog or r['from'] not in catalog[r['factory']]['products'] or r['to'] not in catalog[r['factory']]['products'] for r in data['loans'] if r['date']==today() and r['status'] in ['pending','offered','approved']):raise ValueError('Conclua os empréstimos antes de remover setores envolvidos.')
                        data['catalog']=catalog
                        imported=payload.get('imported',[])
                        if not isinstance(imported,list) or len(imported)>6000:raise ValueError('Base importada inválida.')
                        seen=set()
                        old_rows={(r['date'],r['factoryKey'],r['productKey']):r for r in data['imported']}
                        for row in imported:
                            day,f,p=row['date'],row['factoryKey'],row['productKey']
                            dt.date.fromisoformat(day)
                            if f not in catalog or p not in catalog[f]['products']:raise ValueError('Registro importado sem produto no catálogo.')
                            key=(day,f,p)
                            if key in seen:raise ValueError('Registro diário duplicado.')
                            seen.add(key)
                            for field in ['goal','produced','standard','present','registered','shiftMinutes']:number(row[field],10000000)
                            old_row=old_rows.get(key)
                            if old_row is None or old_row['produced']!=row['produced']:
                                other=sum(v['quantity'] for k,v in data['production'].items() if json.loads(k)[:3]==[day,f,p] and json.loads(k)[3]!='day')
                                if row['produced']<other:raise ValueError('O total importado é inferior aos apontamentos dos outros turnos. Concilie os dados antes de importar.')
                                production_key=json.dumps([day,f,p,'day'],ensure_ascii=False,separators=(',',':'))
                                data['production'][production_key]=dict(quantity=row['produced']-other,changedAt=stamp(),source='importado')
                        data['imported']=imported
                        apply_master(data,data['master'])
                elif path.startswith('/api/loans/'):
                    loan_action(data,session,path.rsplit('/',1)[1],payload)
                elif path=='/api/production':
                    f=payload.get('factory');p=payload.get('product');check_sector(session,f,p)
                    if p not in data['catalog'].get(f,{}).get('products',{}):raise ValueError('Produto inválido.')
                    day=today();shift=payload.get('shift')
                    if shift not in ['day','day_custom','custom']:raise ValueError('Turno inválido.')
                    amount=number(payload.get('quantity'),1000000,True);mode=payload.get('mode')
                    if amount<1 or mode not in ['add','remove']:raise ValueError('Movimentação inválida.')
                    key=json.dumps([day,f,p,shift],ensure_ascii=False,separators=(',',':'));record=data['production'].get(key,{});old=record.get('quantity',0);value=old+(amount if mode=='add' else -amount)
                    if value<0:raise ValueError('A retirada excede o saldo registrado.')
                    data['production'][key]=dict(quantity=value,changedAt=stamp());data['productionHistory'].insert(0,dict(date=day,factory=f,product=p,shift=shift,mode=mode,quantity=amount,total=value,at=stamp(),actor=session['user'],source='compartilhado'))
                    # A visão mensal importada recebe o total do dia, somando turnos.
                    if data['imported']:
                        total=sum(v['quantity'] for k,v in data['production'].items() if json.loads(k)[:3]==[day,f,p])
                        row=next((r for r in data['imported'] if r['date']==day and r['factoryKey']==f and r['productKey']==p),None)
                        if not row:
                            previous=[r for r in data['imported'] if r['factoryKey']==f and r['productKey']==p]
                            if previous:row={**previous[-1],'date':day};data['imported'].append(row)
                        if row:row.update(produced=total,measured=None,source='MANUAL_COMPARTILHADO')
                else:return self.json_response(dict(error='Ação inexistente.'),404)
                data['revision']+=1;write_db(data);return self.json_response(filtered(data,session))
        except PermissionError as e:self.json_response(dict(error=str(e)),403)
        except (ValueError,KeyError,TypeError,OverflowError,IndexError) as e:self.json_response(dict(error=str(e) if isinstance(e,ValueError) else 'Requisição incompleta ou inválida.'),400)
        except Exception:
            self.json_response(dict(error='Não foi possível gravar. Os dados anteriores foram preservados.'),500)

def main():
    global DB
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--host',default='127.0.0.1');parser.add_argument('--port',type=int,default=8003);parser.add_argument('--database',type=Path,default=ROOT/'dados'/'eficiencia.sqlite3');args=parser.parse_args();DB=args.database.resolve();initialize()
    print(f'Eficiência E102 · http://{args.host}:{args.port} · Ctrl+C para encerrar',flush=True)
    with ThreadingHTTPServer((args.host,args.port),Handler) as server:
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=='__main__':main()
