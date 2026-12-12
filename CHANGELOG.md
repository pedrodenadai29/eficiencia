## 2026-12-12 — Importação no GitHub e saneamento de credenciais

- Importada a baseline E102 e os modelos CSV/XLSX, assets e documentação técnica.
- Removidos os fallbacks de senha Gerencial/Processos do servidor; agora são obrigatórias variáveis de ambiente.
- Removida a senha fixa `admin` do bloqueio complementar de edição e criada configuração local opcional via `config.js`.
- Adicionado `.gitignore` para impedir envio de configuração local, bancos, backups, logs e importações operacionais.
- Os arquivos `VALIDACAO_ORIGEM_E102.json` e `MANIFESTO_ORIGEM.json` preservam as evidências da baseline original; a validação sintática das alterações está registrada nesta importação.

## E102 — 05/12/2026 | Acesso por fábrica e setor e segregação dos empréstimos

- Login operacional exige fábrica, setor e senha; cada combinação tem cadastro independente, administrado exclusivamente por Engenharia de Processos em Cadastros > Acessos. Na simulação, a senha inicial é o nome exato do setor. Não há acesso genérico de fábrica.
- O setor autenticado não se altera com a seleção de outro setor no painel de eficiência. O painel mantém consulta entre setores da fábrica; apontamentos manuais exigem o próprio setor.
- Empréstimos: solicitações e ofertas entre setores preservadas, decisões restritas ao setor competente em cada etapa. Acompanhamento, recebimentos e histórico operacional exibem apenas registros que envolvam o setor autenticado; perfis globais mantêm a consulta gerencial. Resumos de capacidade de outros setores permanecem disponíveis sem expor seus registros de movimentação.
- Servidor Python: valida sessão, vínculo, ator e transições; filtra detalhes antes de responder; invalida sessões quando há alteração de credenciais. Migração com backup desativa acessos antigos sem vínculo ou credencial válida, sem excluir empréstimos. As credenciais iniciais Gerencial e Processos devem ser configuradas por variáveis de ambiente; não há fallback de senha embutido.
- Simulação: mantém namespace E101 e marcador v4, acrescenta versão 2 ao cadastro de acesso e 100 vínculos iniciais. Base operacional sintética e demais regras preservadas. O armazenamento local é apenas homologação, não uma fronteira de segurança.
- Validação: sintaxe JavaScript/Python; Chromium integrado com scripts e CSS reais e armazenamento em memória; 31 verificações HTTP no servidor SQLite temporário. Abertura direta no navegador Windows e implantação em produção não homologadas. Ver docs/VALIDACAO_ATUAL.json.

## E101 — 05/12/2026 | Painel vazio, modal e base fictícia ampliada

- Painel analítico: remove o limite de altura residual calculado para linhas reais; o estado vazio dimensiona-se pelo conteúdo, exibindo ícone, título e descrição integralmente. Mantém o limite original quando há produtos e a apresentação em tela cheia.
- Modal: três seções operacionais iniciam recolhidas; histórico mantém consulta por datas e estado inicial fechado. Cabeçalhos compartilham altura e alinhamento. Restabelece a caixa semântica de status E095; etapas numeradas com conectores SVG arrow-right e distribuição uniforme.
- Analisar com [setor] mantém a seleção do setor responsável e abertura de recebimentos, sujeita às permissões existentes. Remove o atalho para cadastros da validação. Recusar e Liberar ficam à direita do diagnóstico, com quebra responsiva; a liberação continua sujeita à seleção/aptidão.
- Simulação isolada E101: 10 fábricas e 100 setores/produtos/roteiros; últimos 12 meses para novos produtos e histórico desde 2024 para os 18 produtos originais (em 05/12/2026). Base recriada sinteticamente, sem migrar ou sobrescrever a simulação antiga. Sem datas futuras. Pedidos pendentes e ofertas do dia para testes, em pares válidos e disjuntos. Compactação reversível v3 das linhas e movimentações, restauração fictícia até 60.000 registros, importação manual inalterada.
- Execução integrada em Chromium por incorporação dos arquivos reais, com adaptador de armazenamento em memória limitado a 5 MiB UTF-16; abertura file:// bloqueada pela política do ambiente. Validação e quantitativos em docs/VALIDACAO_ATUAL.json. Servidor, autenticação, regras de capacidade e permissões permanecem inalterados.

## E100 — 05/12/2026 | Modal de empréstimos simplificado

- Elimina disclosures internos das etapas, registros, seleção, diagnóstico e validação; apenas as três seções operacionais principais podem recolher/expandir. Histórico diário e agrupamento por data preservam o comportamento anterior de consulta.
- Remove molduras e fundos redundantes; registros separados por divisórias, progresso por texto e círculos numerados, status em indicador compacto. Preserva paleta semântica, campos e ações.
- Transição CSS de altura intrínseca (Grid 0fr/1fr), opacidade e chevron SVG rotativo; duração de 280 ms e respeito a movimento reduzido. Conteúdo recolhido recebe inert e aria-hidden; estado é preservado nas atualizações.
- Mantém identificação nominal, filtros, regras, permissões, persistência e base fictícia. Testes em Chromium isolado com HTML, CSS e JS do modal e dados controlados; navegação integrada bloqueada pela política do ambiente.

## E099 — 05/12/2026 | Hierarquia expansível e identificação nominal dos empréstimos

- Blocos pais `Recebidos pelo seu setor`, `Nova movimentação` e `Acompanhamento das movimentações` agora podem expandir/recolher por cabeçalho; o `Histórico diário` mantém seu disclosure externo. O estado dos blocos é preservado durante rerenderizações da sessão do modal.
- Blocos filhos também podem expandir/recolher: cartões de fluxo da nova movimentação, cartões individuais de movimentação, seleção de colaboradores, diagnóstico de aptidão, confirmação por quantidade, validação, encerrados hoje e grupos/detalhes do histórico. Os resumos mantêm informações essenciais visíveis.
- Os cartões ORIGEM, TRANSFERÊNCIA e DESTINO do formulário usam a mesma estrutura de duas linhas e a mesma altura quando expandidos. A quantidade e a unidade são apresentadas na mesma linha; os campos de edição ficam no corpo recolhível de cada etapa.
- O acompanhamento passa a exibir a identificação nominal a partir de `employeeIds` e do cadastro atual de colaboradores. Quando a movimentação é por quantidade, ou ainda aguarda a liberação nominal, a interface informa isso sem inventar nomes.
- Os botões `Analisar com [setor]` foram movidos dos cartões individuais para o cabeçalho de `Acompanhamento das movimentações`, ao lado do resumo de pendências, agrupados por setor de decisão.
- Nenhuma regra de negócio, permissão, transição, quantidade, persistência ou registro foi alterada.

## E098 — padronização fina dos blocos do modal

- Fundo interno azul-claro aplicado também aos blocos de Recebidos pelo seu setor e Acompanhamento das movimentações.
- Caixa de seleção de colaboradores padronizada visualmente entre Recebidos pelo seu setor e Nova movimentação.
- Cartões ORIGEM, TRANSFERÊNCIA e DESTINO do bloco Nova movimentação refinados para seguir o mesmo padrão visual do bloco Recebidos pelo seu setor.

## E097 — padronização definitiva dos blocos do modal

- Recebidos pelo seu setor, Nova movimentação e Acompanhamento das movimentações agora usam a mesma superfície azul-clara também no bloco interno.
- Nova movimentação foi alinhado ao padrão visual dos cartões de fluxo: 1 ORIGEM · SETOR CEDENTE, 2 TRANSFERÊNCIA e 3 DESTINO · SETOR RECEPTOR.
- Mantidas as demais regras e blocos do modal.

## E096 — correção exclusiva do bloco Nova movimentação

- Base: ZIP E095 anexado pelo usuário (`Sistema_Eficiencia_E095(1).zip`).
- Somente o bloco `.e086-loan-create` foi alterado visualmente: recebeu borda lateral azul, fundo compartilhado com os demais contêineres principais e sombra padronizada.
- O formulário interno deixou de usar uma superfície branca sem destaque e passou a usar uma superfície azul-clara coordenada com o bloco pai.
- Os cartões Setor cedente, Transferência e Setor receptor passaram a utilizar as mesmas paletas explícitas já aplicadas aos cartões de fluxo do bloco Recebidos pelo seu setor: verde-água, azul e violeta, respectivamente, com borda lateral, fundo e texto próprios.
- Inputs e selects mantêm fundo de controle claro para legibilidade. Nenhum outro bloco, regra de negócio, permissão, dado, histórico ou comportamento foi alterado.

## E095 — 05/12/2026

- Base: `Sistema_Eficiencia_E094.zip`.
- Modal de empréstimos: os contêineres principais `Recebidos pelo seu setor`, `Nova movimentação`, `Acompanhamento das movimentações` e `Histórico diário` agora compartilham a mesma superfície azul-acinzentada `#e4edf5` (tema claro) ou `#202d3b` (tema escuro), com bordas de acento próprias para identificar cada seção.
- Indicadores superiores: cores de fundo e bordas explícitas e mais distintas — necessidade âmbar, excedente verde e pedidos recebidos violeta; pedidos recebidos com pendência assumem âmbar para sinalizar ação.
- Fluxo: cartões com fundos claramente diferentes — origem/cedente em verde-água, transferência em azul e destino/receptor em violeta.
- Status: aguardando liberação em âmbar, aguardando aceite em violeta, em operação em verde, recusado em vermelho e devolvido/cancelado em cinza. Paletas equivalentes foram definidas para tema escuro.
- Nenhuma alteração em regras de empréstimo, permissões, cálculos, persistência, dados ou estados funcionais.
- Validação E095: regras CSS verificadas por parser; paletas, diferença entre fundos e contraste WCAG conferidos estaticamente; 22 módulos JS sem alteração e sintaxe validada; integridade dos modelos e referências locais verificada. O Chromium bloqueou a abertura do harness (`ERR_BLOCKED_BY_ADMINISTRATOR`), portanto não foi declarada inspeção visual automatizada nesta revisão.

## E094 — 05/12/2026

- Base: `Sistema_Eficiencia_E093.zip`.
- Mapa de calor: tooltips e rótulos de KPI agora aplicam concordância singular/plural: `1 colaborador cedido/recebido`, `N colaboradores cedidos/recebidos`, `1 movimentação` e `N movimentações`. Rótulos de KPI padronizados para `Colaboradores cedidos/recebidos`.
- Histórico do modal de empréstimos: substituído o marcador de expansão posicionado por pseudo-elemento por um elemento real de interface, com caixa 26 × 26 px, alinhamento por Grid e centralização horizontal/vertical. O estado aberto troca `+` por `−`.
- Modal de empréstimos: aplicadas superfícies cromáticas semânticas e de baixo contraste: necessidade em âmbar, excedente em verde, pedidos recebidos em azul (âmbar quando houver pedidos pendentes), setor cedente em verde, setor receptor em azul, transferência em azul e status aguardando liberação em âmbar. Aceite/andamento, recusa e encerramento usam estados próprios.
- Preservados dados, fórmulas, permissões, transições, histórico, modelos de importação e demais componentes.
- Validação E094: 22/22 módulos JS, 0 erros em 5.913 regras CSS, 4 JSON, 6 CSV, 6 XLSX e 28 referências locais aprovados. Sete casos de concordância singular/plural passaram. Harness Chromium com CSS real confirmou ícone do histórico 26 × 26 px centralizado (desvio 0 px) em 390, 768 e 1440 px, disclosure fechado por padrão, alternância `+`/`−`, cores semânticas no tema claro/escuro e ausência de overflow horizontal nas larguras testadas. Abertura integrada da aplicação completa no navegador não homologada por restrição do ambiente.

## E093 — 05/12/2026

- Base: `Sistema_Eficiencia_E092.zip`.
- Meta do Dia: portado o mecanismo de ajuste de `consistencia-interface.js` da E085, reforçando o cálculo para aplicar uma fonte comum aos dois valores, e removida a sobreposição CSS E092 que adicionava `container-type:inline-size` ao `.production-pair` e alterava a referência dos `cqw`. A regra base E085 permanece como fonte do tamanho, com observação de redimensionamento e mudanças dos valores.
- Mapa de calor: rótulos de pessoas alterados para “colaboradores cedidos/recebidos” e “Colaboradores (pessoas)”. A explicação da legenda foi reescrita para linguagem gerencial, sem percentil: “Cores mais escuras indicam maior volume de colaboradores movimentados. Use os números da legenda para comparar setores; entre anos, confira a legenda de cada ano.”
- Empréstimos: removida a borda laranja redundante do cartão interno de recebimento, mantendo o destaque no bloco pai. O cartão Transferência agora usa a mesma hierarquia de cabeçalho numerado e valor da Origem/Destino; quantidade e unidade ficam juntas na segunda linha.
- Preservados estados, regras de permissão, fluxo de aprovação, histórico, base fictícia trienal, modelos de importação e servidor.
- Validação E093: pendente de execução após o empacotamento; resultados serão registrados no `docs/VALIDACAO_ATUAL.json`.

## E092 — 05/12/2026

- Base: `Sistema_Eficiencia_E091.zip`.
- Produção / Meta: eliminada a medição de fonte circular que usava a largura intrínseca de `.e027-produced-inline` para Produzido e o contêiner inteiro para Meta. Os dois valores agora usam uma escala tipográfica CSS única baseada no contêiner `.production-pair`, sem depender de apontamento para igualar o tamanho. O JavaScript remove estilos inline legados.
- Mapa de calor: removido o texto inicial de orientação horizontal residual; a mensagem de orientação só aparece quando existe drill-down. Na visão de um único dia, o número da barra comparativa fica centralizado. A explicação da legenda foi reduzida para uma linha em desktop: `Faixas calculadas pelo percentil 95 do período; picos podem saturar. Compare anos pela legenda de cada ano.`
- Histórico de empréstimos: a seção `Histórico diário` agora é um disclosure externo fechado por padrão; filtros de data, grupos por dia e lista rolável só aparecem após expandir. Estado expandido é preservado em atualizações internas enquanto o modal permanece aberto; ao reabrir o modal, o histórico inicia contraído. Nenhum registro foi removido ou alterado.
- Fluxo de empréstimos: ampliada a coluna `2 · TRANSFERÊNCIA` para impedir quebra do rótulo; cartões de origem, quantidade, destino e status receberam alturas alinhadas. O bloco `Nova movimentação` ganhou hierarquia própria (fundo, borda superior e cabeçalho); `Acompanhamento das movimentações` recebeu superfície diferenciada e cartões internos destacados.
- Preservação: regras de cálculo, estados, permissões, validações, persistência, histórico, base trienal e modelos de importação mantidos.
- Validação: sintaxe JS/Python, parsing CSS, integridade dos modelos e referências locais conferidas; testes funcionais isolados para o estado recolhido do histórico, filtro e tipografia comum. Homologação visual final no Chrome/Edge do Windows permanece pendente se o navegador integrado não permitir abrir `file://`.

## E091 — 04/12/2026

- Base: `Sistema_Eficiencia_E090.zip`. Escopo restrito a apresentação do mapa de calor, identificação dos pontos do gráfico, igualdade tipográfica dos indicadores Produzido/Meta e experiência de consulta do histórico/fluxo de empréstimos.
- Mapa de calor: removida a orientação redundante `Todos os dias do período já estão exibidos`; explicação da escala reescrita em linguagem simples, mantendo a definição real do percentil 95 e a cautela de comparação entre anos.
- Desempenho e Projeção: tooltip dos pontos observados agora identifica `valor real`; pontos futuros continuam identificados como `valor projetado`.
- Operacional: Produzido no turno e Meta passam a compartilhar um único tamanho calculado pela menor largura útil entre os dois valores, descontando os botões de apontamento. A atualização continua vinculada ao render, ResizeObserver, resize e orientação da tela.
- Empréstimos: Histórico diário recebe filtros de data inicial/final, inicia com todos os grupos contraídos, limita a renderização inicial aos 60 registros mais recentes do intervalo e contém a rolagem em área própria de até 340 px (ou 42vh). Registros não são apagados nem alterados; filtros de data permitem localizar intervalos anteriores. A lista operacional continua limitada à data e turno correntes e a virada diária preserva os registros anteriores no histórico.
- Fluxo de empréstimos: removidas as setas pseudo-desenhadas; origem, quantidade transferida e destino passam a ser apresentados em três cartões semânticos ordenados da esquerda para a direita. Etapas de disponibilização/solicitação, aceite/liberação e operação são cartões numerados com estados concluído/atual. Regras de solicitação, validação, aprovação, aceite, recusa, cancelamento e devolução preservadas.
- Segurança/integridade: nenhuma exclusão, migração destrutiva ou alteração de autorização. O histórico continua na mesma fonte de registros; a mudança é de filtro e apresentação.
- Validação: sintaxe dos módulos JavaScript, parsing CSS, integridade JSON/CSV/XLSX e referências locais conferidas. A execução visual no Chromium foi tentada, mas o processo headless não concluiu devido à restrição do ambiente; não há homologação visual automatizada nesta entrega.

## E090 — 04/12/2026

- Base: `Sistema_Eficiencia_E089.zip`.
- Mapa de calor: removida a mensagem `Deslize horizontalmente para ver todos os dias`; células diárias agora são elementos não interativos, sem seleção nem drill-down. O aprofundamento permanece somente em ano → mês → dias. Tooltip ajustado para manter participações e movimentações lado a lado, com adaptação responsiva.
- Desempenho e Projeção de Eficiência: adicionada interação no canvas nativo para exibir valor percentual nos pontos de Diário, Média 7d, Atual e Projeção por mouse/toque, com marcador visual.
- Operacional: redimensionamento responsivo dos números principais (Eficiência, Produzido, Meta e quantidade de colaboradores) por ResizeObserver, medição separada de largura/altura útil e prioridade inline para prevalecer sobre regras CSS legadas.
- Empréstimos entre setores: acompanhamento limitado ao dia/turno ativo; registros anteriores ficam em `Histórico diário`, sem ações operacionais e identificados como histórico. Atualização programada na virada da data e revalidação ao retornar à aba. Reforçada a leitura do fluxo cedente → receptor e das etapas com conectores visuais.
- Versionamento: atualizados os marcadores de cache para E090, documentação atual, requisitos e manifesto de hashes. A base fictícia trienal da E089 foi preservada sem regeneração.
- Validação: 22 módulos JS passaram em `node --check`; `servidor.py` passou em `py_compile`; referências locais e arquivos conferidos. A homologação visual foi bloqueada por `ERR_BLOCKED_BY_ADMINISTRATOR` em `file://` e `http://127.0.0.1`; Chrome/Edge Windows e integração corporativa continuam pendentes.

## E089 — 04/12/2026

- Base: `Sistema_Eficiencia_E088.zip`. Nome Gestão de Eficiência sem sufixo de simulação; manutenção da indicação de procedência fictícia no acesso e na documentação.
- Corrigidos o limite de restauração de 6.000 registros e a redundância de armazenamento que impediam a base trienal de carregar. Compactação reversível restrita à demonstração local. Geração de metas, efetivo e movimentações variáveis; histórico de todos os setores nos três anos, alocação fictícia sem reutilização diária de uma mesma pessoa. Nenhuma regra real de empréstimo/capacidade alterada.
- Seletor de mês: lista vertical com aparência da seleção de fábrica, ancoragem ao campo a 6 px acima, rolagem automática da página se o campo estiver perto do topo, texto completo e fechamento por Escape.
- Mapa de calor: superfície única contendo os cinco filtros; um ícone de metodologia, modal com cabeçalho fixo e rolagem interna, explicação da intensidade abaixo da linha de cores, pico mensal sem ano duplicado. Corrigida também a área rolável do modal da Inferência Executiva. Drill-down, ranking, filtros e fundo preservados.
- Validação: 32 verificações aprovadas em Chromium isolado, incluindo reabertura com armazenamento persistido no harness. Limite de armazenamento de teste conservador, 5 MiB UTF-16. Sintaxe JS/Python conferida. Execução file:// e servidor Windows não homologados nesta revisão.

## E088 — 04/12/2026 (baseline recebida)

- Primeira ampliação de dados fictícios para três anos, unificação de ajuda e filtros do mapa de calor e aumento do campo mensal. Problemas de restauração, ancoragem e agrupamento corrigidos na E089.

## E087 — 03/12/2026

- Base: `Sistema_Eficiencia_E086.zip`. Seletor Mês analisado: estrutura de seleção da E082 preservada; ancoragem pelos limites reais da caixa inteira, distância de 8 px, abertura prioritária acima e camada superior nativa (com fallback compatível). Abaixo apenas quando o espaço acima for insuficiente. Reposicionamento no scroll/resize, escolha de mês, navegação e Escape pelo teclado.
- Mapa de calor: rolagem vertical encadeada nativamente à página quando não houver excesso de linhas ou quando o limite interno for atingido; contenção horizontal mantida. Removida a ampliação geométrica das células; destaque interno sem alterar os limites das barras, totais ou nomes. Rankings, alturas, filtros e drill-down da E086 preservados.
- Ajuda contextual: cinco ícones ao fim das respectivas linhas, com geometria, cores e SVG do botão de Inferência Executiva; tooltip nativo via title no mouse, sem fixação por clique. Texto integral dinâmico e alternativa por foco de teclado. Tooltip dos dados da matriz preserva fluxo, contagens e consulta dos períodos.
- Operacional: aplicada opção 1, gradiente industrial minimalista, sem grade ou imagem, exclusivo da aba, com variantes claro/escuro. Imagem de Gerencial e Cadastros mantida.
- Validação: 57 verificações aprovadas no Chromium isolado, incluindo 36 setores temporários e quatro larguras de tela (390/768/1440/1795 px). Sintaxe JS e Python conferida. A renderização do tooltip nativo no Windows e a homologação via file:// e servidor real permanecem pendentes. Motor de capacidade, base anual, módulos de empréstimos, permissões, servidor e modelos de importação mantidos sem alterações.

## E086 — 03/12/2026

- Base: `Sistema_Eficiencia_E085_Correcoes.zip`. Referência do seletor de mês: E082. Corrigida a ancoragem do menu pelo tamanho efetivamente renderizado, com alinhamento à direita, margem de 8 px e ajuste conforme o espaço acima/abaixo.
- Mapa de calor: cinco ícones de ajuda, informações exibidas exclusivamente em tooltip, período e escopo metodológico dinâmicos; removido o bloco de detalhamento. Clique em ano/mês abre o recorte correspondente. Rankings com cinco posições cada, sem dados inventados; altura da matriz acompanha a altura integral da lateral por ResizeObserver, com rolagem interna conforme o volume.
- Empréstimos: reconstruídos o HTML do diálogo e o estilo isolado, com seções de largura integral, altura ajustada ao conteúdo, cabeçalho e rodapé fixos, campos alinhados e ações agrupadas. Eliminadas regras específicas conflitantes do modal antigo. Preservadas validações, seleção de colaboradores, estados, aceite, devolução e persistência. Perfil de fábrica sem setor fixo pode selecionar setores da sua unidade; vínculo individual continua restrito. Sem mudança nas regras do motor de capacidade ou no servidor recebido.
- Background Operacional, imagem industrial e gerador anual mantidos. Sugestões de fundo são somente propostas, não implementadas.
- Verificação: interface integrada em Chromium por HTML/CSS/JS injetados em ambiente isolado (simulação e armazenamento em memória apenas no teste); seis verificações de ancoragem, cinco tooltips, rankings, 36 setores de teste, fluxos locais de empréstimo, perfil de fábrica, temas claro/escuro e telas 390/900/1440/1795 px. A execução direta file:// e a homologação do servidor/Windows não foram realizadas nesta versão.

## E085 — 03/12/2026 (baseline recebida)

- Filtros operacionais; primeira tentativa de correção do seletor de mês, tooltips, rankings, altura da matriz e compactação do modal; autorização por fábrica no cliente e no servidor. Ajustes visuais pendentes corrigidos na E086.

## E084 Definitiva — 03/12/2026

- Base: E083 Definitiva do chat BRANCH (ZIP original recuperado, 667.550 bytes).
- Removida a película sobre a imagem industrial original de Gerencial e Cadastros nos dois temas. Cabeçalhos usam contraste localizado escuro, sem camada branca; superfícies de dados e Operacional permanecem inalterados.
- Mapa de calor: detalhamento com dimensões de referência 251 × 234 px, independentes de seleção e período; em telas extremamente estreitas a largura pode se adaptar, com rolagem interna se necessária. Consolidado de todos os anos preenche a largura disponível e preserva a altura das linhas, com rolagem horizontal quando necessário. Cabeçalho corrigido para SETOR / ANO.
- Mantidos o gerador anual, a segregação de dados, o servidor e os modelos de importação. Teste isolado Chromium em 1795, 1440, 768 e 390 px; navegação integrada file:// bloqueada pela política do ambiente.

## E083 Definitiva — 03/12/2026

- Consolidada a abertura direta pelo `index.html` com a base fictícia anual e o acesso pelo servidor com SQLite. O servidor usa sessão própria e inicia sem dados operacionais quando recebe um banco novo.
- Aplicado fundo industrial original em WebP nos temas claro e escuro de Gerencial e Cadastros. Mantida a grade técnica da área Operacional.
- Retirados seis fundos antigos e o renderizador WebGL/Canvas desativado. Preservados os doze modelos de importação, as abas, o Assistente e os módulos funcionais.
- Documentados o acesso, a futura limpeza da base fictícia e a inicialização da base real. Conferidos o gerador anual, a segregação de dados e a API do servidor.
 
## E083-SIM-ANUAL — 2026-12-02
- Abertura direta pelo index.html, sem servidor, BAT ou Python. Perfil Processos inicial automático; perfis de teste mantidos.
- Base fictícia determinística de janeiro a dezembro do ano de primeira execução; três fábricas, 18 setores/produtos, 358 colaboradores, quatro cargos. Em 2026: 4.698 registros diários e 260 movimentações. Cenários posteriores à data inicial são fictícios.
- Chaves de armazenamento exclusivas; reutilização do modo local de cadastro, importação, apontamento e empréstimos. Apontamento noturno separado do diurno e consolidado no total diário.
- Carregamento do catálogo otimizado por produto e data; seleção inicial no dia atual; renderização nativa do gráfico sem CDN.
- Verificação isolada de três abas, 12 meses, unicidade/consistência, classes de capacidade, inclusão/retirada diurna e noturna. Abertura file:// bloqueada no ambiente de testes; homologação real pendente.

## E083-SIM — Cópia exclusiva de simulação (02/12/2026)
- E083 reconstruída sobre o ZIP E082, reaplicando a alteração final documentada da largura do balão inicial (100%). O ZIP original E083 não pôde ser materializado.
- Base sintética gerada uma vez no servidor: 3 fábricas, 15 setores e produtos, 291 colaboradores, 90 dias de histórico, registros diários e empréstimos fictícios.
- Banco, porta, cookie e armazenamento segregados; execução local, sem credenciais reais. Identificação de simulação na interface.
- Preservados cálculos, modelos, demais componentes e fundo original.

## E082 — 19/11/2026 | Ajustes finais do Assistente de Gestão

**Baseline:** E081 refeita. Escopo limitado à apresentação do ditado e à largura do balão de boas-vindas; preservadas a lógica de transcrição, os indicadores, as importações, a autenticação e a persistência.

- O indicador **Ouvindo...** passou a aparecer no lado esquerdo **dentro do campo de digitação**, sem contorno, fundo, chip ou sombra. Quando ativo, a digitação/transcrição continua disponível sem sobreposição; ao encerrar, o campo retorna ao estado original.
- O primeiro balão (boas-vindas) usa agora a mesma largura máxima de **95% da área de mensagens** usada pelo terceiro balão de resposta, com alinhamento à esquerda e espaçamento lateral coerente.
- Inspecionados os estados com e sem escuta e a conversa de três balões em telas desktop e mobile; nenhum outro componente foi intencionalmente alterado.

## E081 — 19/11/2026 | Correções revisadas e validadas de margens, indicadores e voz

**Baseline:** `Sistema_Eficiencia_E080.zip` extraído do pacote oficial. A E081 foi refeita a partir dessa baseline, sem utilizar os arquivos da tentativa E081 anterior.

- **Gerencial:** equalizados os recuos internos de Monitoramento Executivo e Leitura Gerencial somente na condição de ausência de dados; os estados vazios passam a ter a mesma altura e a mesma margem inferior. Em celular estreito, ambos permanecem com 180 px internos, com cartões externos adaptativos.
- **Estados vazios:** padronizado o padding interno do componente `e073-empty-state`; ajustada a borda interna da previsão sem alterar o gráfico com dados; no Painel Analítico, ajustado apenas o recuo da célula vazia, preservando altura normal e fullscreen.
- **Mapa de Calor:** a matriz vazia utiliza preenchimento flexível até a altura disponível do painel, eliminando a faixa em branco. A matriz de dados reais continua com seu layout de tabela habitual.
- **Operacional:** Eficiência do Turno e Ritmo são indicadores **independentes**, porém suas condições SEM DADOS agora compartilham exatamente o mesmo tom neutro e a mesma geometria. Preservadas as cores verde (adequado), amarelo (atenção), vermelho (crítico) e azul (superávit) quando calculadas.
- **Controles:** reduzidos para 30 px no desktop (28 px no celular) os indicadores/botões dos cabeçalhos de Eficiência, Produção e Ação Recomendada, com alinhamento central em Flexbox e sem deslocar as colunas.
- **Importação:** botão Voltar às opções padronizado como ação secundária de tonalidade neutra, com hover e foco; permanece ao lado da confirmação, sem alteração no processamento das cargas.
- **Chatbot:** o indicador de voz foi movido para dentro do campo de entrada, exibindo somente **Ouvindo...**. `ui-enhancements.js` inicia o reconhecimento no clique, controla início/parada/erro e preserva texto transcrito sem notificações adicionais. A eventual autorização do navegador continua sendo obrigatória; não houve implementação de captura de áudio em segundo plano.
- **Sem alterações de negócio:** fórmulas, horários, status calculados, armazenamento, controle de acesso, endpoints, contratos CSV/XLSX, modelos e bancos mantidos.

**Verificação:** comparação visual antes/depois; testes automatizados em Chromium 360, 390, 768 e 1440 px, incluindo alturas, margens, preenchimento da matriz, cores neutras e estados calculados, botão Voltar e simulações das transições de voz, conforme `docs/VALIDACAO_ATUAL.json`. Sem homologação de áudio real ou Windows corporativo.

---

## E080 - 19/11/2026 | Estados vazios, indicadores e modais padronizados

**Baseline:** E079. Alterações localizadas no HTML, CSS e renderização dos estados vazios. Sem alterações de dados, cálculos ou integração.

- Mapa de Calor sem fábricas: estado vazio reutiliza `e073-empty-state`, com ícone de matriz, título, texto e moldura correspondente a Monitoramento Executivo.
- Motor Analítico Preditivo sem medições: o espaço do gráfico usa o mesmo estado visual, com ícone e explicação. Para 1–4 medições, continua a mensagem de histórico insuficiente; a partir de 5, os cálculos e o gráfico existentes permanecem intactos.
- Operacional: estados SEM DADOS diferenciados por contexto (azul informativo e âmbar de espera), altura menor, centralização e contorno leve. Histórico do Dia mantém comportamento e recebe botão azul-claro com hover. As cores de estados calculados continuam preservadas.
- Monitoramento Executivo e Leitura Gerencial: descrições adicionadas abaixo dos títulos, seguindo o mesmo ritmo vertical das demais seções, sem alterar grids.
- Importação: removido o botão redundante do cabeçalho; os botões de rodapé Voltar às opções permanecem à esquerda das confirmações, inclusive no celular. Mesmos estados e navegação ESC.
- Importação: títulos expansíveis Consultar colunas com `12.5px`, peso 500 e espaçamento idêntico para Produção Diária e os cinco cadastros.
- Atualizados versionamento, documentação atual e manifesto; preservados todos os 12 modelos CSV/XLSX da E079.

**Validação E080:** revisão de sintaxe JS (22 scripts), Python, parser CSS; execução de navegador Chromium por injeção de HTML/CSS/JS com armazenamento e fetch simulados; inspeção em 1440×900 e 390×844; renderização dos estados vazios, cabeçalhos, indicadores, importação e retorno à lista; ver `docs/VALIDACAO_ATUAL.json`. Navegação pela URL e integração corporativa não homologadas neste ambiente.

---

## E079 - 19/11/2026 | Consolidação de estilos, ajustes gerenciais e operacionais

**Baseline:** E078. Sem alteração das fórmulas de capacidade, dos validadores das seis importações, das contas ou das permissões.

- Removidos os três textos autorizados: frase redundante do Mapa de Calor, a observação sobre medições passadas na Estabilidade Operacional e o complemento desnecessário no cabeçalho de Estrutura Organizacional.
- Inferência Executiva: barra gradiente confinada no interior do cartão, sem ultrapassar o contorno arredondado.
- Gerencial: normalizados apenas margens e alturas de linha dos títulos/subtítulos de Mapa de Calor, Projeção, Painel Analítico, Alertas e Prioridade, respeitando dimensões e grids existentes.
- **20 arquivos CSS ativos** consolidados em `sistema.css` na ordem original da cascata; **3 scripts versionados** de fullscreen, mapa de calor e seletor de dia consolidados em `modulos-gerenciais.js`. Todos os nomes com sufixos E0xx saíram do runtime, sem descarte de regras ativas.
- Operacional: status SEM DADOS uniformizados em geometria e cor neutra; Histórico do Dia segue o padrão visual do botão Critério de Decisão; ícones e tipografia interna das duas ações rápidas ampliados sem alterar caixas ou colunas.
- Histórico manual legado no navegador: se não houver produtos cadastrados e não houver servidor compartilhado disponível, limpeza local **uma única vez**, com backup no armazenamento do próprio navegador (`facchini.eficiencia.historico-local-anterior-e079.v1`). Bancos SQLite compartilhados e apontamentos de produtos existentes nunca são apagados por essa reconciliação.
- Importação: descrição de CSV/XLSX de Produção Diária ajustada ao texto aprovado; tabelas de colunas dos demais cadastros aumentadas para leitura equivalente.
- Critérios de Capacidade: cabeçalho fixo no layout e rolagem apenas na área de conteúdo; botão Voltar às opções com tipografia e hover/foco visíveis.
- Atualizada identificação E079 no HTML, no servidor e na documentação; eliminados `REQUISITOS_E078.json` e `VALIDACAO_E078.json`, substituídos por documentos atuais sem sufixos históricos.

**Testes E079:** sintaxe JS/Python; parsing CSS; Chromium com HTML/CSS/JS locais injetados (navegação por URL bloqueada pelo ambiente); validação de UI e estados em 1440px e 390px; modal de critérios com cabeçalho não rolável; importação, ESC, preservação das condições de acesso; reconciliação do histórico sintético sem cadastro com backup. Ver `docs/VALIDACAO_ATUAL.json`. Sem homologação de dados reais ou do Windows corporativo.

---

## E078 - 19/11/2026 | Esc repetido, guias de importacao e estados operacionais sem dados

**Baseline:** E077. Alteracoes incrementais apenas, sem novas regras numericas, migracoes de dados ou modificacao de permissoes.

- Corrigida a navegacao por ESC apos multiplas alternancias. Captura preventiva de teclado no subfluxo para impedir o fechamento nativo acidental; ESC no seletor principal continua fechando normalmente. Botao Voltar permanece funcional.
- Telas das seis importacoes alinhadas em cartoes de modelos, zona de upload e quadro detalhado das colunas. Cadastros agora exibem as colunas, exemplos, preenchimento e obrigatoriedade, reutilizando a lista de campos obrigatorios do validador real. O guia de 14 colunas da Producao Diaria foi preservado.
- Modelo CSV com cor azul e modelo Excel verde, inclusive em celular. Persistem contratos CSV/XLSX, limites, controles e confirmacao da sincronizacao completa da Producao Diaria.
- Cadastro/Tempos por produto: reduzido o espaco entre cabecalho e caixa de filtros para ficar mais proximo de Colaboradores.
- Operacional: interface inicia como SEM DADOS, nao ADEQUADO. Quando nao ha fabrica/produto, o renderizador limpa eficiencias, ritmo, quadro, prioridade e recomendacao anteriores, sem produzir calculos falsos. Quando ha produto e nao ha apontamento manual, mantem SEM APONTAMENTO neutro.
- Producao Meta do Dia: Historico do dia azul e situacao do ritmo com cor semantica (cinza neutro sem dados, verde adequado, vermelho em atraso), ambas as caixas com 35px de altura.
- Retirado apenas o controle redundante Parametros de referencia da faixa de filtros operacionais; os botoes Detalhes do turno e Emprestimos entre setores foram expandidos. Parametros continuam no modal de criterios existente.
- Botao Critério (Operacional) renomeado para Critério de decisão. Ambos os pontos de consulta continuam abrindo o mesmo modal e a mesma metodologia.
- Revisao de microtextos realizada **sem remocao**: candidato Nenhum evento e criado automaticamente (Mapa de Calor), Nenhuma medicao passada foi inventada (Estabilidade), e mencao a menor ocupacao vertical (Estrutura organizacional). Aguardar aprovacao do usuario antes de qualquer exclusao.

**Validacao:** `docs/VALIDACAO_E078.json`. Execucao de testes isolados com Chromium; validacao integral em ambiente Windows corporativo com dados reais permanece pendente.

---

## E077 - 19/11/2026 | ESC hierarquico, modelos CSV/XLSX e limpeza da entrega

**Baseline E076 intacta; implementacao sobre copia verificada.**

- ESC em submodal de importacao retorna as seis opcoes sem fechar o modal; ESC no seletor fecha. O botao Voltar retorna da mesma forma. Selecoes/pre-visualizacoes nao confirmadas sao descartadas para nao reaplicar dados desatualizados.
- Removido o bloco estatico de Previa e validacao e Sincronizacao completa do Excel, sem remover a validacao efetiva nem o alerta de substituicao da base inteira.
- Produção diária passa a aceitar CSV UTF-8 (delimitadores ponto e virgula ou virgula, aspas, BOM) alem de XLSX. Os dois usam o mesmo normalizador, chaves e confirmacao adicional caso haja exclusoes.
- Adicionados botões lado a lado Modelo CSV / Modelo Excel para todas as seis categorias. Incluidos cinco novos modelos XLSX com campos texto e instrucoes, mais o modelo CSV da producao diaria. Modelo Excel de producao existente foi mantido.
- Filtros de Colaboradores igualados ao bloco de Tempos de Roteiros em contorno, espacamento e altura de campos/botao. Ajustada responsividade do modal para celular.
- Limpeza de documentos/versionamentos nao utilizados na entrega: docs/REQUISITOS_E075.json, docs/REQUISITOS_E074.json, docs/REQUISITOS_E076.json, docs/REQUISITOS_E072.json, docs/REQUISITOS_E073.json, docs/VALIDACAO_E074.json, docs/VALIDACAO_E075.json, docs/VALIDACAO_E076.json, docs/VALIDACAO_E072.json, docs/VALIDACAO_E073.json, docs/AUDITORIA_CRITERIOS_E075.md, tests/test_regras_e075.js. Preservados os nomes CSS/JS E0xx que seguem ativos no runtime e o historico cumulativo do CHANGELOG.
- Nenhuma migracao ou exclusao de dados corporativos, contas, integrações ou regras de calculo foi realizada.

**Validacao:** ver `docs/VALIDACAO_E077.json`. Homologacao corporativa continua pendente.

---

## E076 - 19/11/2026 | Ajustes de alinhamento, contraste e importação

**Baseline:** ZIP E075; contratos, cadastros, permissões, cálculos e persistência preservados.

- Cadastros/Tempos por Produto: controle **Limpar filtros** alinhado em 44 px com os campos da linha; mantida a responsividade do bloco.
- Cadastros/Colaboradores/Fábricas, Setores e Cargos: os três campos e o botão **Limpar filtros** passam a possuir a mesma altura renderizada (44 px), corrigindo as diferenças decorrentes dos paddings e estilos legados.
- Mapa de colaboradores por fábrica e setor: borda mais perceptível, adaptada à paleta do sistema, e sombra equivalente às caixas vizinhas de lista e estrutura.
- Central de importação: retirada a classe que destacava permanentemente o cartão Produção Diária. Os seis cartões ficam neutros até a interação (hover/foco).
- Substituídos caracteres tipográficos por ícones SVG vetoriais específicos: linha de produção, fábrica, organograma de setores, crachá/cargo, pessoas e cronômetro.
- Modal Produção Diária reorganizado com os mesmos padrões dos importadores de dados mestres (título, modelo, área de upload, colunas, validação e rodapé). Mantida importação exclusiva XLSX, 14 campos, limite de 12 MB, validação e sincronização completa sem alterar a lógica de dados.
- O material `MODELO_IMPORTACAO_DIARIA.xlsx` não foi alterado; os cinco modelos CSV também permanecem inalterados.
- Identificação de versão atualizada no servidor e no favicon para E076.

**Validação:** Chromium isolado 1440x900 e 390x844 com inspeção visual, mesma altura de filtros, seis cartões sem destaque fixo, navegação de fluxo, XLSX vazio com erro e confirmação desabilitada, controles de perfil, tema escuro, cinco cargas CSV sintéticas e regressão de 18 grupos + 300 verificações numéricas. Não houve carga corporativa real, UAT no Windows ou acesso ao banco de produção.

---

## E075 - 19/11/2026 | Apontamentos, auditoria de capacidade e central de importação

**Baseline:** E074. Mantidos temas, componentes, armazenamento existente, autenticação e visual aprovado.

- Operacional: botões de adicionar/remover produção ficam desabilitados sem fábrica **e produto** cadastrados; a confirmação e o próprio método de gravação também verificam a referência antes de qualquer persistência local ou chamada ao servidor. O endpoint do servidor já validava a existência do produto; sua regra foi preservada.
- Critérios de decisão: revisão matemática e testes de capacidade, absenteísmo, déficit/excedente inteiro, empréstimos, compatibilidade de turno e horas extras. Planejamento sem meta ou tempo de roteiro positivos não recebe classificação de capacidade nem orientação de quadro. Sem colaboradores registrados, o absenteísmo passa a ser indefinido, não zero.
- Equipes compartilhadas: quando produtos partilham código/nome do setor **e o mesmo turno**, a capacidade individual e os ajustes ficam indicados como pendentes de **consolidação setorial**; não são sugeridos automaticamente empréstimos nem horas extras sobre efetivo duplicado. Turnos distintos são tratados separadamente. Absentismo e balanço total não somam duas vezes o mesmo quadro.
- Cadastros/Importações: um só botão no cabeçalho e um só modal, com seis opções (produção diária, fábricas, setores, cargos, colaboradores e tempos de roteiro). Mantidos, por tipo, modelo, prévia, validação, limitações e permissões anteriores. Removidos botões de importação dispersos nos painéis de cadastro. Importação diária continua sincronizando a planilha completa; importação de cadastros continua incluindo/atualizando sem excluir ausentes.
- Cadastros/Estrutura: seletor Visualizar alinhado aos filtros em uma linha no desktop; Adicionar fábrica na linha de Estrutura organizacional. Em celular os filtros quebram verticalmente para preservar legibilidade.
- Identificação da versão no servidor e favicon atualizada. Nenhuma limpeza ou migração de bancos/arquivos corporativos aplicada.

**Evidências:** `tests/test_regras_e075.js` (18 grupos, 300 propriedades numéricas); navegador Chromium isolado desktop 1440 e mobile 390 (filtros, modais, permissões, estado vazio, ausência de erros JS); carga sequencial de cinco CSVs sintéticos (fábrica→setor→cargo→roteiro→colaborador), preservando matrícula e produto como texto. Relatório técnico: `docs/AUDITORIA_CRITERIOS_E075.md`. **Não executados:** homologação Windows real, carga XLSX corporativa real e testes com banco de produção.

---

## E074 - 19/11/2026 | Filtros, painel analitico e restauracao do Mapa de Calor

**Baseline:** E073, preservando os dados vazios da E072 e a identidade visual validada anteriormente.

- Bloco de filtros Gerencial: botao HOJE posicionado a direita do periodo, na mesma linha; removido o botao de Parametros.
- Informativo completo do antigo botao Parametros transferido para o primeiro bloco do modal CRITERIOS DE CAPACIDADE, em destaque, sem modificar as regras de calculo.
- Painel Analitico: estado vazio com altura reduzida e adaptativa no modo normal, limitada ao teto anterior; em tela cheia, estado vazio preenchendo a area util, inclusive no fallback e em telas estreitas.
- Mapa de Calor: nao desaparece mais quando nao existem fabricas; exibe estado vazio e nao cria valores ou movimentacoes ficticias; volta a consultar registros disponiveis quando uma fabrica aparece.
- Cadastros/Perfil de Acesso: rotulo visual Gerencial substitui Administrador; chave interna role=admin e permissoes originais inalteradas.
- Cadastros/Tempos por Produto: icone do estado vazio substituido por SVG vetorial centralizado, sem alterar icones das outras listas.
- Identificacao de versao atualizada na API de saude e no banner do servidor; dados operacionais e esquema de banco nao alterados.

**Validacoes:** sintaxe JS/Python, integridade HTML/CSS/JSON e ZIP; inspecao visual com Chromium isolado de filtros, modal, tabela normal/tela cheia e estados do Mapa de Calor, inclusive layout mobile. Nao equivale a homologacao corporativa em Windows ou a teste com dados reais.

**Manifesto:** `docs/MANIFESTO.json`. **Requisitos:** `docs/REQUISITOS_E074.json`. **Testes:** `docs/VALIDACAO_E074.json`.

## E073 - 18/11/2026 | Ajustes de estado vazio, turnos e acesso gerencial

- Corrigido acesso a `factory.label` quando nao existe fabrica; os modais de indicadores exibem um estado vazio seguro.
- Padronizadas mensagens vazias em Monitoramento, Leitura Gerencial, Painel Analitico, Mapa de colaboradores, Listas de colaboradores, estrutura e roteiros.
- Ajustado filtro de periodo gerencial para exibir a fabrica completa em linha independente dos botoes.
- Corrigido acompanhamento do turno no Operacional mesmo sem produto; diurno ajustavel sem horarios predefinidos; turnos continuam independentes do cadastro de produto.
- Alterado nome do usuario gerencial integrado de `admin` para `gerencial` e rotulo da area de `Administrador` para `Gerencial`; chave interna `role=admin` preservada para compatibilidade. A senha legada e preservada por compatibilidade e deve ser trocada antes de uso real.
- Migrados somente usuarios padrao legados e colaboradores claramente identificados como exemplos, com copia de seguranca antes de alteracoes em SQLite e localStorage.
- Mensagem inicial do assistente alinhada ao restante da conversa.
- Sem alteracoes em bancos operacionais, formularios e calculos, exceto a migracao seletiva especificada.

# CHANGELOG - Sistema de Eficiencia

## E072 - 18/11/2026 | Saneamento para futura carga de dados reais

**Baseline:** E071. Nenhuma alteracao intencional em CSS, ondas, posicionamentos, telas ou calculos de capacidade.

- Catálogo de fábrica/produto inicia vazio (`catalogo-inicial.json` contendo `{}`).
- Removidos os arquivos `dados-demonstrativos.js` e `dados-demonstrativos.json`.
- Removidos os dados ilustrativos codificados em `script.js`; estado inicial vazio e comportamentos de ausencia de dados ajustados.
- Removidos os geradores de empréstimos fictícios do Mapa de Calor, que passa a ler apenas movimentações efetivadas existentes.
- Removidos históricos de eficiência sintéticos e projeções fabricadas quando nao existem medições reais. A projeção aguarda cinco datas medidas.
- Desativadas e retiradas migrações automáticas do servidor que acrescentavam exemplos E039-E051.
- Cadastros locais deixam de semear dados de exemplo; registros antigos marcados como exemplos são filtrados seletivamente, com backup de armazenamento.
- Retirada a conta fabril de demonstração que apontava para `P1/FURGAO_ALUMINIO`; preservados os perfis básicos globais para configurar acesso.
- Modelo Excel: retirada a aba EXEMPLOS, preservadas DADOS (vazia) e DICIONARIO e seu formato.
- Excluídos do pacote os manifestos, requisitos, artefatos de QA e relatórios antigos, disponíveis na E071 histórica; os módulos JS/CSS ainda ativos foram conservados.
- Metadados e identificação do servidor atualizados para E072.

**Não executado:** adaptação do novo layout de planilha empresarial, migração de banco corporativo, limpeza de dados reais preexistentes e homologação no Windows corporativo.

**Validação:** conforme `docs/VALIDACAO_E072.json`. A integridade do ZIP está em `docs/MANIFESTO.json`.
