# Gestão de Eficiência — E102

Sistema web de apoio à gestão de eficiência e capacidade produtiva, com visões gerencial e operacional, cadastros industriais, importações, apontamentos e movimentações de colaboradores entre setores.

## Escopo funcional

- **Gestão gerencial:** acompanhamento de metas, produção, eficiência, capacidade e efetivo por fábrica, setor, produto e período.
- **Visão operacional:** consulta de produtos e apontamentos por setor e turno.
- **Cadastros mestres:** fábricas, setores, cargos, colaboradores, produtos/roteiros e usuários.
- **Importações:** seis categorias com modelos CSV UTF-8 e XLSX — produção diária, fábricas, setores, cargos, colaboradores e tempos de roteiro.
- **Empréstimos entre setores:** solicitação, disponibilização, aceite/liberação, acompanhamento e histórico, com restrições por perfil e setor.
- **Relatórios:** exportação gerencial em Excel e PDF.
- **Assistente local:** consulta orientada ao conteúdo e às regras documentadas do sistema.
- **Acesso por perfil:** Gerencial, Engenharia de Processos e Fábrica/setor, com escopo aplicado no servidor no modo compartilhado.

## Versão e baseline

- **Versão da aplicação:** E102.
- **Fonte:** pasta `facchini-eficiencia` de PROJETOS DIGITAIS.
- **Persistência compartilhada:** SQLite no servidor local.
- **Simulação:** dados sintéticos no navegador, isolados da base do servidor.

## Tecnologias

- HTML5, CSS3 e JavaScript modular.
- Python 3.10+ com biblioteca padrão para o servidor HTTP e SQLite.
- CSV UTF-8 e XLSX para importação/exportação.
- Cookies de sessão HttpOnly e validação de perfil no servidor no modo compartilhado.

## Executar a simulação local

Para visualizar o cenário sintético sem iniciar o servidor:

1. Extraia o repositório completo.
2. Abra `index.html` no Chrome ou Edge.
3. A simulação utiliza armazenamento local do navegador e dados fictícios.

A simulação não é a base compartilhada do servidor e não deve ser confundida com dados operacionais reais.

## Executar o servidor compartilhado no Windows

### Requisitos

- Windows.
- Python 3.10 ou superior.
- Variáveis de ambiente de acesso configuradas antes da inicialização.

### Configurar credenciais do servidor

O código não mantém mais senhas padrão. Configure as variáveis no ambiente do Windows ou na sessão do PowerShell:

```powershell
$env:EFICIENCIA_GERENCIAL_SENHA = Read-Host "Senha Gerencial"
$env:EFICIENCIA_PROCESSOS_SENHA = Read-Host "Senha Engenharia de Processos"
.\INICIAR_EFICIENCIA.bat
```

As senhas são mantidas no ambiente do processo e não devem ser gravadas no Git, no README, em planilhas ou em arquivos compartilhados. Para execução por duplo clique, configure as variáveis no ambiente de usuário/servidor antes de abrir o inicializador.

### Inicializar

Execute `INICIAR_EFICIENCIA.bat`. O sistema será servido em:

`http://127.0.0.1:8003`

Alternativamente:

```bash
python servidor.py --host 127.0.0.1 --port 8003
```

O banco SQLite é criado em `dados/eficiencia.sqlite3` na primeira execução. A base de simulação do navegador não é copiada para o banco do servidor.

## Acesso de edição local

A senha complementar de edição da simulação é configurada em `config.js`. Copie `config.example.js` para `config.js` e informe uma senha local. O arquivo `config.js` é ignorado pelo Git.

Esse bloqueio é executado no navegador e não substitui autenticação/autorização no servidor. Não utilize uma senha cliente como proteção de dados reais.

## Modelos de importação

Os diretórios `modelos/` e a raiz contêm modelos vazios em CSV/XLSX. Consulte [docs/IMPORTACOES.md](docs/IMPORTACOES.md) antes de importar.

**Atenção:** a importação de produção diária é uma sincronização completa. Registros ausentes no arquivo podem ser removidos após as confirmações previstas no sistema. Não utilize um recorte parcial quando a intenção for preservar a base completa.

## Integrações e limites

- O código contém pontos de integração preparados para TEEP/HCM, mas a configuração recebida está em modo `mock`; não há integração real homologada nesta baseline.
- O servidor está configurado para escuta local em `127.0.0.1`. Não o exponha à rede sem revisar TLS, autenticação, autorização, firewall, backup e configuração de produção.
- O sistema é uma ferramenta de apoio ao planejamento. Recomendações de capacidade, efetivo, horas extras e empréstimos não substituem aprovação gerencial ou regras formais de RH.

## Estrutura principal

- `index.html`: shell e estrutura da aplicação.
- `script.js`, `emprestimos.js`, `engenharia-processos.js`, `autenticacao.js`, `operacao-manual.js`: regras e fluxos.
- `compartilhamento.js` e `servidor.py`: comunicação e persistência compartilhada.
- `sistema.css` e módulos de interface: apresentação visual.
- `assets/`: imagem de fundo e favicon.
- `modelos/`: modelos de importação.
- `docs/`: requisitos, importações e evidências da baseline de origem.

## Segurança e dados

Bancos SQLite, backups, logs, importações operacionais e configurações locais não são distribuídos neste repositório. O `.gitignore` protege esses caminhos para evitar inclusão acidental. Antes de executar em um ambiente corporativo, configure credenciais exclusivas, backup, acesso mínimo e controles de rede.
