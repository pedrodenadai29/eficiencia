# Configuração local e credenciais

## Servidor compartilhado

A versão publicada no GitHub não contém senhas padrão. Antes de iniciar o servidor, configure as duas variáveis de ambiente obrigatórias.

PowerShell:

```powershell
$env:EFICIENCIA_GERENCIAL_SENHA = Read-Host "Senha Gerencial"
$env:EFICIENCIA_PROCESSOS_SENHA = Read-Host "Senha Engenharia de Processos"
.\INICIAR_EFICIENCIA.bat
```

As variáveis são herdadas pelo processo Python iniciado no mesmo terminal. Para iniciar por duplo clique no BAT, configure as variáveis no ambiente do Windows antes de executar. Se as variáveis não estiverem configuradas, o servidor não autentica os usuários iniciais Gerencial/Processos.

Não armazene senhas em scripts BAT, no Git, em planilhas ou em arquivos de configuração versionados.

## Bloqueio complementar de edição na simulação

1. Copie `config.example.js` para `config.js`.
2. Defina `editAccessPassword` com uma senha local.
3. Mantenha `config.js` fora do Git; o arquivo já está no `.gitignore`.

Esse bloqueio é executado no navegador e não é uma fronteira de segurança. Qualquer pessoa com acesso aos arquivos do frontend pode inspecionar ou alterar a lógica cliente. A autorização real do modo compartilhado permanece no servidor.
