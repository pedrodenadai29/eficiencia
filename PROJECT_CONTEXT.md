## E102 — Versão atual

Baseline recebida: `Sistema_Eficiencia_E101(1).zip`. A identidade operacional é a combinação de `factoryKey` e `sectorKey` da sessão, separada do seletor de consulta do painel. `autenticacao.js` e `index.html` controlam o login; `engenharia-processos.js` administra os vínculos e credenciais. `emprestimos.js` filtra registros e ações por identidade; `operacao-manual.js` restringe apontamentos. `compartilhamento.js` e `servidor.py` aplicam autenticação e autorização no servidor; `/api/login-options` fornece somente opções públicas de login. O servidor retorna registros de empréstimos pertinentes ao setor e totais agregados necessários à consulta de eficiência/capacidade. Gerencial e Processos preservam o alcance global conforme o perfil; apenas Processos gerencia acessos. Contas de fábrica não vinculadas a setor são desativadas na migração, com backup do banco. Senhas iniciais de homologação correspondem ao nome exato do setor; contas reais precisam ser configuradas em Cadastros > Acessos. A senha inicial Gerencial deve ser definida por EFICIENCIA_GERENCIAL_SENHA ou EFICIENCIA_ADMIN_SENHA; não há senha padrão embutida no servidor.

A simulação local mantém o namespace E101 e os dados operacionais existentes quando o armazenamento é compartilhado com a versão anterior; o cadastro migra para `accessVersion:2`. O navegador pode isolar arquivos de caminhos diferentes. A base fictícia não integra o banco real. O controle local não substitui a autorização no servidor. Testes e limites registrados na entrega de origem E102 estão em `docs/VALIDACAO_ORIGEM_E102.json`; não constituem evidência automática de execução na versão Git atual.

## E101 — Baseline histórica

Baseline: `Sistema_Eficiencia_E100_Modal_Simplificado.zip`. A correção do estado vazio ocorre em `script.js` e `sistema.css`. O modal em `emprestimos.js` preserva o fluxo e a autorização, inicia os pais recolhidos, uniformiza os cabeçalhos incluindo Histórico diário, restaura os cartões de status e centraliza três etapas com dois conectores SVG. O diagnóstico não navega para Cadastros; ações de recusa e liberação aparecem ao seu lado. O atalho Analisar com permanece restrito aos setores que o perfil pode assumir.

A demonstração `file://` usa namespace `facchini.simulacao.e101` (ou equivalente com underscores) e marcador v4. A geração reproduzível amplia a estrutura para 10 fábricas, 10 setores por fábrica e 100 roteiros. Novos setores têm os últimos 12 meses de dados; os 18 produtos originais mantêm a janela histórica desde o início do ano corrente menos dois, sem registros futuros. Registros anteriores de outras versões não são migrados nem apagados. A codificação reversível `row-tuples-v3` usa dicionários por coluna, índices varint e Base64, somente para produção e empréstimos fictícios; aceita arrays e tuplas v1/v2. O limite de restauração fictícia é 60.000, não muda os limites de importação manual nem o banco do servidor. A geração em 05/12/2026 resultou em 35.190 linhas, 2.925 colaboradores e 2.618 empréstimos (20 do dia), com 10.866 participações efetivadas. O tamanho inicial foi 3.738.314 bytes UTF-16, incluindo as chaves. A quantidade varia com a data de abertura. Os dados são fictícios. Servidor e autenticação permanecem idênticos à E100.

As versões abaixo são registros históricos; para comportamento vigente prevalece a E101. Na cópia pública, consulte `docs/REQUISITOS_ATUAIS.json`, `docs/VALIDACAO_ORIGEM_E102.json` e `docs/MANIFESTO_ORIGEM.json`. Os dois últimos registram a entrega de origem E102 e não substituem a validação do SHA atual no GitHub.

## E100 — Modal de empréstimos simplificado (histórico)

Baseline: `Sistema_Eficiencia_E099_Empréstimos_Expansíveis.zip`. O módulo `emprestimos.js` mantém as três seções principais expansíveis via botões `aria-expanded` e `aria-controls`. Apenas Histórico diário e grupos por data mantêm o disclosure de consulta já existente; registros individuais e demais elementos internos não são recolhíveis. O conteúdo das três seções usa Grid com transição de 280 ms, clip interno e atributos inert/aria-hidden, sem medir altura em JavaScript. O estado das seções permanece durante renderizações da sessão. Os modos de solicitação e disponibilização abrem Nova movimentação, e a análise de pedidos reabre Recebidos quando aplicável.

A superfície comum das seções preserva a paleta semântica E095. As molduras internas foram substituídas por espaçamento e divisórias; os cartões de origem, transferência e destino continuam numerados, de mesma altura no formulário, e o status aparece como indicador compacto. Nomes de colaboradores continuam vinculados a employeeIds e ao cadastro mestre. Sem alteração das regras de empréstimo, permissões, capacidade, filtros, armazenamento ou geração fictícia.

## E096 — Nova movimentação alinhada ao padrão de recebimentos

A correção parte exclusivamente do ZIP E095 anexado pelo usuário. O escopo visual limita-se a `.e086-loan-create` e seus descendentes: contêiner principal com fundo comum `--e095-section-bg` e borda lateral azul; formulário interno com superfície azul suave; cartões de cedente/origem verde-água, transferência azul e receptor/destino violeta, reutilizando as variáveis cromáticas E095. Nenhum seletor de outros contêineres foi alterado e nenhuma lógica JavaScript, regra de empréstimo, permissão ou dado foi modificada.

# Sistema de Eficiência E095

Baseline recebida: `Sistema_Eficiencia_E089.zip`. Versão destinada à avaliação visual com dados fictícios por abertura de `index.html`, e futura utilização via servidor. A aplicação mantém a identidade Gestão de Eficiência.

## Inicialização e persistência

- `base-anual.js` identifica `file://`, gera o ano corrente e os dois anteriores, disponibiliza o perfil Processos e mantém os prefixos de armazenamento de simulação anteriores. O marcador versão 3 evita nova geração a cada abertura. As bases completas existentes da E088 (marcador 2, acima de 6.000 linhas) são preservadas mediante compactação; bases anteriores de um ano são atualizadas para a nova demonstração. Recomenda-se extrair o ZIP em pasta nova; exportar dados de teste que se queira guardar antes de substituir uma base antiga.
- Produção diária e histórico setorial usam tuplas e dicionário de strings (`row-tuples-v2`) apenas no modo fictício; a reconstrução preserva campos e valores JSON e aceita arrays legados. O limite de restauração fictícia é 18.000 registros, separado do limite de importação manual de 6.000 linhas, que não foi alterado. As gravações iniciais dispõem de rollback em caso de erro de quota.
- A base gerada em 04/12/2026 apresenta 14.112 linhas de produção, 3 fábricas, 18 setores e produtos, 798 colaboradores e 1.858 registros de empréstimo (1.630 efetivados, 10.471 participações). Datas posteriores à abertura representam cenários fictícios. Metas e efetivos variados foram ajustados somente na geração sintética, para representar situações de déficit, adequação e superávit. Não são dados operacionais reais.
- Pelo servidor, `autenticacao.js`, `compartilhamento.js` e `servidor.py` permanecem idênticos aos da baseline. O servidor utiliza SQLite próprio; o simulador e a compactação ficam restritos à execução por arquivo. O catálogo inicial distribuído é vazio. As contas reais e o banco devem ser configurados antes de utilização corporativa.

## Módulos e apresentação

`script.js`: motor de capacidade e painéis. `ui-enhancements.js`: importação diária, restauração e histórico setorial; alterado apenas para suportar a compactação fictícia e a restauração trienal. `engenharia-processos.js`: estrutura, usuários, colaboradores e roteiros. `operacao-manual.js`: apontamentos. `emprestimos.js`: movimentações. `seletor-meses.js`: lista mensal vertical com o padrão do seletor de fábrica, ancorada ao campo, abertura superior e reposicionamento automático. `modulos-gerenciais.js`: filtros, matriz de calor, legenda e modal único de metodologia. `index.html` e `sistema.css`: estrutura e estilos dos componentes revisados. Fundo operacional minimalista e imagem industrial de Gerencial/Cadastros mantidos.

## E091 — regras de apresentação e consulta

- **Mapa de calor:** a orientação textual redundante do estado diário foi removida. A explicação da escala descreve o percentil 95 em linguagem simples: as cores representam faixas de volume, os maiores valores podem se concentrar na última faixa e a comparação entre anos exige consultar os valores da legenda de cada recorte.
- **Gráfico de eficiência:** pontos de séries observadas (Diário, Média 7d e Atual) exibem o complemento `valor real`; pontos futuros continuam com `valor projetado`.
- **Indicadores de produção:** Produzido no turno e Meta compartilham um tamanho de fonte calculado pela menor largura útil entre o texto de produção (descontados os botões de apontamento) e o campo de meta. O cálculo é refeito após atualização dos dados e redimensionamento.
- **Histórico de empréstimos:** a lista ativa permanece limitada à data/turno atuais. Registros de outros dias/turnos são consultados por `Histórico diário`, agrupados por data/turno e contraídos por padrão. Filtros de data inicial/final são inclusivos. Cada renderização mostra até 60 registros mais recentes do intervalo; a área possui altura máxima de `min(340px, 42vh)` e rolagem interna. Para intervalos maiores, o usuário refina as datas. Os registros permanecem na mesma fonte de dados, sem exclusão ou migração.
- **Fluxo visual:** o resumo de cada movimento é composto por cartões semânticos de origem/cedente, quantidade transferida e destino/receptor, nessa ordem. As três etapas de processo são cartões numerados com estados concluído/atual; não há setas pseudo-desenhadas.

## Validação e limites

E091 preserva a base fictícia trienal e introduz igualdade tipográfica dinâmica em Produzido/Meta, identificação de valor real/projetado no gráfico, explicação simplificada do percentil 95 e histórico de empréstimos filtrável por intervalo, com 60 registros por renderização e rolagem interna limitada. A apresentação do fluxo usa cartões semânticos origem/transferência/destino e etapas numeradas, sem conectores pseudo-desenhados. A lista ativa continua restrita à data/turno atuais; os registros antigos não são excluídos nem migrados. Ver `docs/VALIDACAO_ATUAL.json` para testes e limitações da E091. A inspeção visual automatizada não foi concluída: a execução Chromium headless excedeu o limite de tempo do ambiente e não produziu screenshot. A homologação no Chrome/Edge do Windows e no servidor real permanece pendente. `docs/MANIFESTO.json` lista o pacote e seus hashes.


## E092 — correções tipográficas e de hierarquia no modal de empréstimos

- **Meta do Dia:** os números Produzido e Meta passam a usar uma escala CSS única vinculada ao contêiner `.production-pair` (container query units). O script não calcula tamanhos distintos por caixas de medição incompatíveis e remove estilos inline anteriores; o tamanho não depende de registrar um apontamento.
- **Mapa de calor:** orientação horizontal residual removida; número da barra no recorte de um único dia centralizado; legenda concisa em uma linha no desktop.
- **Empréstimos:** o histórico completo inicia recolhido em um `<details>` externo; filtros e lista interna aparecem somente ao expandir. O limite de 60 registros, o filtro inclusivo, a rolagem interna e os grupos por dia permanecem. A seção é fechada ao abrir novamente o modal e preserva seu estado durante atualizações enquanto o modal permanece aberto.
- **Fluxo:** coluna central ampliada para manter `2 · TRANSFERÊNCIA` em uma linha. `Nova movimentação` e `Acompanhamento das movimentações` têm superfícies e hierarquia visual distintas.
- **Integridade:** nenhuma regra de cálculo, autorização, validação, persistência ou registro histórico foi alterada.


## E092 — correção da Meta, histórico fechado e fluxo de empréstimos

- **Meta do Dia:** escala de fonte comum para Produzido e Meta via container query no contêiner `.production-pair`. Removida a medição anterior baseada em largura `max-content` do texto e botões, eliminando a diferença de tamanho antes/depois do apontamento.
- **Mapa de calor:** hint horizontal inicial removido; legenda reduzida para uma linha no desktop; número da barra de um único dia centralizado.
- **Histórico diário:** disclosure externo fechado por padrão. Filtros e grupos por dia só aparecem ao expandir. O estado aberto é mantido em rerenderizações internas e o modal reabre com o histórico recolhido. Limite de 60 registros, filtro inclusivo e scroll interno preservados.
- **Fluxo de empréstimos:** cartão central ampliado para manter `2 · TRANSFERÊNCIA` em uma linha. Nova movimentação e acompanhamento recebem fundos, bordas e hierarquia distintos. Nenhuma regra ou registro foi alterado.


## E093 — ajuste de tipografia e fluxo de empréstimos
- A fonte da tipografia dos indicadores operacionais foi restaurada a partir do `consistencia-interface.js` da E085. A regra CSS posterior da E092 que introduzia um contêiner local e alterava a referência de `cqw` foi removida.
- Mapa de calor: linguagem gerencial “colaboradores cedidos/recebidos”; legenda sem jargão estatístico.
- Modal de empréstimos: somente o bloco pai de recebimentos mantém a borda laranja; Origem, Transferência e Destino usam a mesma hierarquia de título numerado e valor.


## E094 — ajustes de concordância e semântica visual
- Mapa de calor: rótulos de colaboradores e eventos usam singular/plural conforme a quantidade.
- Modal de empréstimos: marcador de expansão do histórico é um elemento real centralizado por CSS Grid; cores semânticas para necessidade (âmbar), excedente (verde), recebimentos (azul/âmbar quando pendentes), origem (verde), destino (azul), transferência (azul) e status de liberação (âmbar).
- Não houve mudança nas regras de negócio, dados, permissões ou persistência.


## E095 — reforço cromático do modal de empréstimos
- Os quatro contêineres principais (Recebidos pelo seu setor, Nova movimentação, Acompanhamento das movimentações e Histórico diário) compartilham o mesmo fundo azul-acinzentado (#e4edf5 no tema claro e #202d3b no escuro), mantendo bordas laterais/superiores de acento por função.
- Indicadores: necessidade âmbar, excedente verde, pedidos recebidos violeta (âmbar quando pendentes). Fluxo: origem verde-água, transferência azul, destino violeta, com fundos explicitamente distintos. Status: liberação pendente âmbar, aceite pendente violeta, operação verde, recusa vermelha e encerrados cinza.
- Paletas equivalentes definidas para tema escuro. Nenhuma regra funcional ou dado foi alterado.


## Publicação no GitHub — 2026-12-12

Na importação para o repositório, as credenciais padrão foram removidas do servidor e do bloqueio complementar de edição no navegador. As senhas do servidor passaram a ser obrigatoriamente configuradas por variáveis de ambiente. O bloqueio local de edição lê a configuração opcional de `config.js`, arquivo ignorado pelo Git. A validação funcional registrada em `docs/VALIDACAO_ORIGEM_E102.json` corresponde à baseline recebida antes desse saneamento; a compilação sintática dos arquivos alterados foi verificada separadamente.
