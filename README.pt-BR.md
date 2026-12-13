# Gestão de Eficiência

**Demonstração:** Simulação local com dados sintéticos; servidor local opcional. · **Baseline:** E102

**Validações:** [GitHub Actions](https://github.com/pedrodenadai29/production-efficiency-management/actions)

## Visão geral

Sistema web de apoio à gestão de eficiência e capacidade produtiva, com visões gerencial e operacional, cadastros industriais, importações, apontamentos e movimentações de colaboradores entre setores.

## Funcionalidades

- Acompanhamento de metas, produção, eficiência, capacidade e efetivo por fábrica, setor, produto e período.
- Consulta operacional por setor e turno.
- Cadastros de fábricas, setores, cargos, colaboradores, produtos/roteiros e usuários.
- Importação de produção diária, fábricas, setores, cargos, colaboradores e tempos de roteiro por CSV UTF-8/XLSX.
- Solicitações, ofertas, aceite/liberação e histórico de empréstimos entre setores, com restrições por perfil.
- Relatórios gerenciais em Excel/PDF e assistente local de consulta.
- Perfis Gerencial, Engenharia de Processos e Fábrica/setor; no modo compartilhado, o escopo é validado no servidor.

## Tecnologias e arquitetura

HTML5, CSS3 e JavaScript modular; Python 3.10+ com servidor HTTP e SQLite; CSV UTF-8/XLSX. A aplicação separa a simulação local da persistência compartilhada no servidor. Cookies de sessão HttpOnly e autorização no servidor são utilizados no modo compartilhado.

## Requisitos e execução

**Simulação local:** extraia o repositório e abra `index.html` no Chrome/Edge. A simulação utiliza dados sintéticos no armazenamento local do navegador.

**Servidor compartilhado no Windows:** configure as variáveis de ambiente `EFICIENCIA_GERENCIAL_SENHA` e `EFICIENCIA_PROCESSOS_SENHA` e execute `INICIAR_EFICIENCIA.bat`. Endereço padrão: `http://127.0.0.1:8003`.

Alternativamente, execute `python servidor.py --host 127.0.0.1 --port 8003`. O banco SQLite é criado em `dados/eficiencia.sqlite3`; a base de simulação não é copiada para o servidor.

## Configuração

A senha complementar da simulação pode ser definida em `config.js`, a partir de `config.example.js`. Essa proteção é exclusivamente local e não substitui autenticação/autorização do servidor. Não há senhas padrão embutidas no código versionado.

## Dados, segurança e privacidade

Bancos, backups, logs, importações operacionais e configurações locais ficam fora do Git. A importação de produção diária pode sincronizar a base completa e remover registros ausentes do arquivo; consulte `docs/IMPORTACOES.md` antes de utilizá-la. A integração TEEP/HCM está em modo mock nesta baseline. Não exponha o servidor à rede sem revisar TLS, autenticação, autorização, firewall e backup.

## Testes e documentação

Consulte `PROJECT_CONTEXT.md`, `CHANGELOG.md`, `docs/REQUISITOS_ATUAIS.json`, `docs/IMPORTACOES.md` e as evidências de `docs/`. As validações registradas correspondem à baseline indicada; uma publicação no GitHub não equivale a homologação de produção.

## Estrutura principal

- `index.html`: shell da aplicação.
- `script.js` e módulos JS: autenticação, empréstimos, operação manual, engenharia e interface.
- `compartilhamento.js` e `servidor.py`: comunicação e persistência compartilhada.
- `sistema.css`, `assets/`: interface e recursos visuais.
- `modelos/`: modelos de importação.
- `docs/`: requisitos, importações e evidências.
