# Central de Importacoes | E082

Seis categorias no mesmo modal: **Producao diaria, Fabricas, Setores, Cargos, Colaboradores, Tempos de roteiro**. Todas disponibilizam **Modelo CSV** e **Modelo Excel**. Modelos vazios e sem registros ficticios.

## Navegacao

- Na tela de uma categoria, inclusive apos multiplas alternancias, `ESC` ou **Voltar as opcoes** retorna ao seletor sem fechar o modal.
- No seletor principal, `ESC` fecha o modal. O `X` fecha o modal em qualquer etapa.
- Ao voltar, a selecao ainda nao confirmada e descartada para evitar uso de pre-visualizacao desatualizada.
- Acesso a cargas de cadastro: perfil Engenharia de Processos. Importacao de Producao Diaria: perfis gerenciais autorizados.

## Formatos e limites

| Categoria | Formatos | Modelo | Limite | Regra de atualizacao |
|---|---|---|---|---|
| Producao diaria | CSV UTF-8 ou XLSX | `MODELO_IMPORTACAO_DIARIA.csv` / `.xlsx` | 12 MB, 6.000 registros | **Sincronizacao completa**: compara inclusoes, alteracoes e exclusoes; ausentes podem ser removidos apos confirmacao |
| Fabricas | CSV UTF-8 ou XLSX | `modelos/MODELO_FABRICAS.*` | 10 MB, 6.000 | Inclusao/atualizacao por codigo, sem exclusao dos ausentes |
| Setores | CSV UTF-8 ou XLSX | `modelos/MODELO_SETORES.*` | 10 MB, 6.000 | Inclusao/atualizacao por fabrica+setor |
| Cargos | CSV UTF-8 ou XLSX | `modelos/MODELO_CARGOS.*` | 10 MB, 6.000 | Inclusao/atualizacao por codigo |
| Colaboradores | CSV UTF-8 ou XLSX | `modelos/MODELO_COLABORADORES.*` | 10 MB, 6.000 | Inclusao/atualizacao por fabrica+matricula |
| Tempos de roteiro | CSV UTF-8 ou XLSX | `modelos/MODELO_TEMPOS_ROTEIRO.*` | 10 MB, 6.000 | Inclusao/atualizacao por fabrica+produto |

CSV pode usar `;` ou `,` como delimitador, suporta aspas e quebra de linha em campos entre aspas; UTF-8 (com ou sem BOM). Um CSV separado por virgulas precisa usar aspas quando o campo contiver virgula, por exemplo `"84,1"` se o contrato numerico usar virgula decimal. O XLSX usa a primeira aba **DADOS**. Em ambos os formatos, codigos e matriculas devem ser textuais para manter zeros a esquerda.

**Cuidado:** o Excel pode converter automaticamente codigos, datas ou numericos ao abrir um CSV. Confira os formatos antes de salvar. CSV nao armazena formatos de celula, macros ou multiplas abas. Para cargas manuais, preferir XLSX; para integracoes tabulares de alto volume, CSV UTF-8 com exportacao controlada.

## Campos: Producao diaria

`DATA;FABRICA_CODIGO;FABRICA_NOME;PRODUTO_CODIGO;PRODUTO_NOME;SETOR;META_DIARIA;PRODUZIDO_DIA;TEMPO_PADRAO_MIN_HOMEM;PRESENTES;REGISTRADOS;MINUTOS_LIQUIDOS;EFICIENCIA_MEDIDA_PCT;FONTE`

As primeiras 12 colunas sao obrigatorias, as duas ultimas sao opcionais. Data civil AAAA-MM-DD; quantidade meta/produzido e pessoas inteiras; tempo padrao em minutos-homem por unidade; minutos liquidos entre 1 e 1440. `EFICIENCIA_MEDIDA_PCT` opcional de 0 a 120. Produtos/fabricas identificados pelo codigo textual. Para uma mesma data+fabrica+produto, duplicatas identicas sao ignoradas com aviso e divergentes bloqueiam o arquivo.

**Comportamento destrutivo de producao diaria:** o arquivo confirmado passa a ser a referencia completa. Registros ausentes nao sao mantidos; exclusoes de registros existentes requerem confirmacao explicita adicional. Nunca usar apenas um recorte se a intencao for preservar o restante da base.

## Orientacao visual em cada categoria

Todas as seis importacoes exibem uma tabela consultavel **Coluna / Exemplo / O que informar**. Para os cinco cadastros mestre, a lista de colunas e a obrigatoriedade compartilham o esquema efetivamente validado na rotina de importacao; campos opcionais e dependencias sao identificados. A Producao Diaria preserva a tabela de 14 colunas ja aprovada. Estes guias nao substituem as validacoes na leitura do arquivo.

## Campos de cadastros

| Categoria | Campos necessarios | Observacoes |
|---|---|---|
| Fabricas | FABRICA_CODIGO, FABRICA_NOME | `USUARIO_OPERACIONAL` opcional |
| Setores | FABRICA_CODIGO, SETOR_CODIGO, SETOR_NOME | `HABILIDADE_EXIGIDA`, `LINHA_CODIGO` opcionais |
| Cargos | CARGO_CODIGO, CARGO_NOME | Nao atribui habilidades sozinho |
| Colaboradores | MATRICULA, NOME, FABRICA_CODIGO, SETOR_CODIGO, TURNO | Cargo, situacao, habilidades, qualificacao e presenca opcionais |
| Tempos | FABRICA_CODIGO, PRODUTO_CODIGO, TEMPO_MIN_HOMEM | Nome obrigatorio se produto novo; setor e quadro de referencia opcionais |

Habilidades: `geral|pintura|solda|montagem`; qualificacao: Habilitado/Multifuncional/Referencia/Treinamento; turno Diurno/Noturno; presenca `PRESENTE_HOJE` Sim/Nao ou vazio. Habilidades nao sao inferidas do cargo. Tempo roteiro (min-h/un.) minimo 0,01 e maximo 100.000. Registro ausente em carga mestre NAO aciona exclusao. Erros de referencia, duplicidade e validacao impedem a confirmacao completa.

## Integridade e limitacoes

- Um arquivo com somente o cabecalho do modelo nao gera importacao valida.
- Nas cargas mestres, previa desatualizada invalida confirmacao se o cadastro mudou depois da leitura.
- Carregamentos de producao podem substituir registros manuais da base importada. Confirme a comparacao antes de prosseguir.
- Nenhuma planilha de producao ou cadastros real foi fornecida nesta entrega; validações funcionais finais na empresa seguem pendentes.
