# Plano 09 — Segurança do Firestore e usuários (opcional, fazer por último)

## Regras (valem pra este plano)
- Alterar só o que este plano descreve.
- Texto de interface em pt-BR. Manter o visual atual.
- No fim, rodar `npm run lint` e `npm run build`.
- Este plano **pode trancar o app pra todo mundo** se as regras forem publicadas antes do login funcionar. Publicar as regras só depois de testar o login.

## Problema
`firestore.rules` tem `allow read, write: if true` em todas as coleções. Qualquer pessoa com o `projectId` (que está no código do site publicado) consegue ler, alterar e apagar todos os dados da fazenda, inclusive CPFs da Equipe e das Diárias.

## Passos
1. Ativar login no Firebase (Google ou e-mail/senha). Criar `src/lib/auth.ts` com `onAuthStateChanged` e tela de login simples antes do app.
2. Lista de quem pode entrar: documento `settings/access` com `{ emails: [...] }`, ou `request.auth.token.email in [...]` fixo nas regras.
3. Nas regras, trocar `if true` por `if request.auth != null && <e-mail autorizado>` em todas as coleções, incluindo as novas dos planos 03 e 05.
4. Configurações: seção "Usuários" listando quem tem acesso, com adicionar/remover e papel (**Administrador** pode tudo; **Operador** não apaga registros financeiros). Papel guardado em `settings/access`.
5. Mostrar o e-mail logado e botão **Sair** no painel lateral.
6. Testar em janela anônima: sem login, nada carrega e nada grava.

## Pronto quando
- [ ] Sem login, o Firestore recusa leitura e escrita.
- [ ] Logado com e-mail autorizado, tudo funciona como antes.
- [ ] Tela de Usuários em Configurações funcionando.
