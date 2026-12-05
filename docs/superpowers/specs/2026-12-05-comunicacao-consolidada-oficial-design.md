# Comunicação consolidada + WhatsApp Oficial pronto para uso — desenho

Data: 05/12/2026. Pedido do dono no chat (sessão de conexão do número oficial).

## 1. Intenção

O número oficial da Meta (+55 19 97403-4573, portfólio "ZionByte Mensagens", conectado
ao campo de Campinas em 05/12) já recebe e envia. O dono quer **começar a trabalhar com
ele já**, sem confusão de telas:

- mandar **feliz aniversário** aos aniversariantes pelo oficial (não pela Z-API, para não
  travar/banir o celular);
- mandar mensagem para **listas importadas** (arquivo com vários números);
- ter os **modelos** prontos, porque o oficial só inicia conversa por modelo aprovado;
- telas **agrupadas e separadas**: o que é configuração do oficial num lugar, o trabalho do
  dia a dia em outro, sem abas "Em breve" nem atalhos que só mandam para outra tela;
- trazer para a central Meta Oficial o máximo do que hoje só se faz no site da Meta.

Palavras do dono: "Ao final eu quero bem agrupado, separado, e que eu já possa fazer tudo
que é possível." "Se não está feito e não vai ser por aqui, remove." "Ajuste tudo que for
mais adequado."

## 2. Como está hoje (verificado no código em 05/12)

Menu Comunicação tem três telas:

| Tela | Rota / arquivo | Abas |
|---|---|---|
| Gestão | `/app-ui/pastoral-kanban`, abas em `src/app-ui/pastoral/PastoralHub.tsx` | Pipeline · Envio em Massa · Envios · Importações · Distribuição · Cronograma · Dashboard |
| WhatsApp Geral | `/app-ui/communication/whatsapp-inbox` → `src/components/app-ui-screens/communication/WhatsAppInbox.tsx` | Relatórios · Conversas |
| Meta Oficial | `/app-ui/system/meta-oficial`, `src/app-ui/system/MetaOficial.tsx` (`?aba=`) | Visão geral · Conexão · Modelos · Envio (cartão-atalho) · Conversas (placeholder "Em breve · Etapa 4") · Leads (placeholder) · App |

Fatos que este desenho usa:

- **Envio em Massa** (`src/app-ui/pastoral/PastoralMassSend.tsx`) já aceita a instância
  oficial (`provider === 'meta'`): exige modelo aprovado, mapeia variáveis (nome da pessoa,
  nome da igreja, texto fixo), mostra custo estimado. Fontes de contatos: `members`,
  `pipeline`, `imports` (lotes de CSV/Excel, com `ImportCsvModal`). Ou seja, **lista
  importada pelo oficial já funciona** desde que exista modelo aprovado.
- A fonte `members` **não tem filtro de aniversário**. A busca vai a
  `/api/whatsapp/campaigns/contacts` com `regionalId`, `churchId`, `titleId`, `q`, datas.
- O serviço do envio oficial antigo (`src/lib/meta/servicoEnvio.ts`, `envioRepo.ts`) tem
  filtro `mesAniversario`, mas a tela que o usava virou cartão-atalho; hoje nada na tela
  usa esse filtro.
- `/api/whatsapp/send-birthday` envia parabéns em texto livre por instância Z-API, um por um.
  **Não existe envio automático no dia do aniversário pelo oficial.**
- Conversas (WhatsApp Geral) já misturam Z-API e oficial; cada conversa guarda
  `instance_id`, o cabeçalho mostra a instância, e o envio sai pela instância da conversa
  (`src/lib/meta/envioLivre.ts`, janela de 24 h no oficial). A lista **não** mostra de que
  número veio cada conversa nem tem filtro.
- A WABA nova (ZionByte Mensagens) tem **0 modelos**. Cartão ainda não cadastrado.
- Nome de exibição "ZionByte Mensagens" em revisão pela Meta; limite 250 pessoas/dia.

## 3. Objetivos

1. **Meta Oficial = só configuração do número oficial.** Abas finais: Visão geral ·
   Conexão · Perfil · Modelos · App (master). Saem Envio, Conversas e Leads (Leads volta
   quando a fase de potenciais membros for entregue, já funcionando).
2. **Gestão agrupada.** As abas viram grupos (rótulo de grupo + abas dentro):
   - **Atendimento:** Pipeline · Distribuição · Dashboard
   - **Disparos:** Envio em Massa · Aniversariantes · Cronograma · Envios · Importações
   Nada muda no que cada aba faz; muda só a arrumação.
3. **Conversas com filtro e cor** (WhatsApp Geral → Conversas): no topo da lista,
   `Todos · Z-API · Oficial Meta`; cada item com faixa colorida à esquerda e etiqueta
   (verde "Z-API", azul "Oficial"). Só exibição/filtragem no cliente pela instância da
   conversa.
4. **Aniversariantes pelo oficial**, dois jeitos:
   - **Manual:** no Envio em Massa, fonte Membros ganha o filtro "Aniversariantes:
     hoje · esta semana · este mês" (dia/mês de `birth_date`, sem ano). Com a instância
     oficial e o modelo de aniversário, dispara como qualquer envio oficial.
   - **Automático:** aba nova "Aniversariantes" em Disparos: liga/desliga, escolhe a
     instância oficial do campo, o modelo aprovado, a hora do dia (padrão 09:00 BRT) e o
     escopo (igrejas/regionais, mesmo escopo de Membros). Um cron diário envia aos
     aniversariantes do dia com telefone válido, pela fila oficial existente (respeita teto
     mensal, SAIR/exclusões, limite diário, nunca reenviar o que pode ter saído). Mostra
     prévia "quem recebe hoje" e custo estimado do dia/mês. Histórico aparece em Envios.
5. **Modelos prontos (kit inicial).** Na aba Modelos, um botão "Criar modelos iniciais"
   que mostra a lista abaixo para o usuário revisar/editar e só então envia à Meta para
   aprovação (cada modelo é um envio externo — confirmação explícita na tela):
   - `aniversario` (MARKETING): parabéns com {{1}} = nome da pessoa, {{2}} = nome da igreja.
   - `comunicado_geral` (MARKETING): aviso livre com {{1}} = nome, {{2}} = texto do aviso.
   - `convite_evento` (MARKETING): {{1}} nome, {{2}} evento, {{3}} data/hora.
   - `boas_vindas_contato` (MARKETING): primeira mensagem para lista importada,
     {{1}} nome, {{2}} igreja, com instrução de SAIR.
   - `lembrete_utilidade` (UTILITY): lembrete de compromisso já combinado (consulta,
     reunião), {{1}} nome, {{2}} compromisso, {{3}} data — categoria mais barata, só quando
     a pessoa já tem relação/compromisso.
   Textos em português, padrão daqui (termos nossos). A Meta decide a categoria final; a
   tela mostra o estado (em análise, aprovado, recusado + motivo) como já faz.
6. **Trazer da Meta para a central** o que a API permite, sem levar o usuário ao site:
   - **Perfil do WhatsApp** (aba nova "Perfil"): foto, descrição, "sobre", endereço,
     e-mail, sites, categoria — lidos e gravados via API do perfil comercial do número.
   - **Estado do número** na Conexão/Visão geral: nome de exibição e situação da revisão
     do nome, qualidade, limite diário, estado da conta/pagamento quando a API informar.
   - **Checklist "Pronto para enviar"** na Visão geral: número conectado · nome aprovado ·
     forma de pagamento cadastrada · ao menos um modelo aprovado · modelo de aniversário
     aprovado. Cada item pendente explica o que fazer; o que só pode ser feito na Meta
     (cadastrar cartão, verificação de empresa) vira link direto para a página certa da
     Meta, já no portfólio/conta certos.
   - Atalhos que hoje existem (WhatsApp Manager, Pagamentos) continuam como links.

## 4. Não-objetivos

- **Não** mudar o fluxo Z-API (QR da recepção → agente → resumo ao responsável), nem as
  conversas existentes, nem o comportamento de cada aba de Gestão.
- **Não** cadastrar cartão pelo sistema (a Meta não permite; e o sistema nunca toca em
  dinheiro — regra do dono).
- **Não** criar número "geral" para várias igrejas nesta etapa (hoje 1 conexão por campo;
  fica para outro desenho).
- **Não** incluir leads de Instagram/Facebook nem mensagens diretas do Instagram aqui —
  é a Fase 5 (plano `docs/superpowers/plans/2026-11-28-fase5-potenciais-membros.md`), que
  vem depois deste.
- **Não** enviar mensagens reais em testes, exceto ao número do dono com autorização dele.

## 5. Anti-objetivos (falha mesmo se "funcionar")

- Parabéns automático mandando duas vezes para a mesma pessoa no mesmo dia, ou para quem
  pediu SAIR.
- Disparo pelo oficial sem o usuário ver o custo estimado antes de ligar.
- Alguma conversa ou envio da Z-API passar a sair pelo oficial (ou o contrário).
- Igreja que não tem número oficial ver opções do oficial que não consegue usar sem
  explicação.
- Sumir algum recurso que as igrejas usam hoje por causa do reagrupamento.

## 6. Restrições do projeto

- Sistema em produção em várias igrejas; um `git push` atualiza todas. Mudança visual
  nunca altera lógica (CLAUDE.md).
- Schema novo (config do aniversário automático, registro diário) → migration + **regerar
  baseline** (AGENTS.md, regra nº 1) e aplicar em **todas as VPS das igrejas** (memória
  "todos os bancos"); Campinas na VPS não recebe schema sozinho (sem MIGRATE_ON_BUILD) —
  aplicar explicitamente.
- Todo botão/aba novo entra na árvore de permissões (`<Permissao>` + `exigirPermissao` na
  rota; `npm run permissoes:arvore`). Chaves novas herdam de quem hoje decide a
  visibilidade.
- Cron novo precisa de Scheduled Task no Coolify de cada igreja (como meta-envio/modelos).
- Campo ativo filtra tudo (`src/lib/campoAtivo.ts`), master inclusive.
- Listagens no padrão Membros (25 por página, multisseleção, PrintModal).
- Push do saaschurch leva entrada em `public/novidades.json`.
- Ao terminar código: typecheck, lint, E2E de escrita e skill code-review.
- RAM: um processo pesado por vez; com `next dev` rodando, alteração `.tsx` numa gravação só.

## 7. Abordagens consideradas

- **A) Meta Oficial só configuração; operação em Comunicação** — escolhida (dono: "se quiser
  começar pela A, ok").
- **B) A + agrupar abas da Gestão** — escolhida em seguida (dono: "ao final eu quero bem
  agrupado, separado").
- **C) Tudo do oficial dentro da Meta Oficial (envio e conversas próprios)** — descartada:
  duplica telas e desfaz a unificação de 28/11.

## 8. Ordem de entrega (cada uma publicável sozinha)

1. Limpeza da Meta Oficial (tirar Envio/Conversas/Leads) + filtro e cores nas Conversas.
2. Gestão agrupada (Atendimento / Disparos).
3. Filtro "Aniversariantes" no Envio em Massa (manual).
4. Kit de modelos iniciais na aba Modelos.
5. Aniversariantes automático (schema + cron + aba).
6. Perfil do WhatsApp + checklist "Pronto para enviar".

## 9. Decisões deixadas ao construtor

- Componente visual dos grupos de abas (seguir o Guia de Estilo Silas).
- Cores exatas das etiquetas (verde/azul do tema).
- Nomes de tabelas/colunas do aniversário automático e chaves de permissão.
- Como o cron evita duplicidade (chave única por campo+membro+data é o esperado).
- Quais campos do perfil comercial a API de fato aceita — ler a doc da Meta antes.

## 9.1 Decisões tomadas após a revisão (minhas — o dono pode corrigir)

- **Fila do automático:** usa a fila oficial antiga (`meta_whatsapp_disparos`/`envios`,
  `servicoEnvio.ts`, cron `/api/cron/meta-envio`), que já roda no servidor, não reenvia e
  respeita limite. A fila de campanhas do Envio em Massa continua como está (laço na tela).
  Para cumprir "histórico em Envios", a aba Envios passa a **listar também** os disparos da
  fila antiga (só leitura, etiqueta "Oficial · automático").
- **Aba Envio da Meta Oficial / `NovoDisparo`:** só some a aba; código, cron e disparos
  pendentes continuam (o automático usa essa fila). Antes de esconder, conferir em cada
  banco se há disparos agendados/pendentes e avisar o dono se houver.
- **Elegível ao parabéns:** só membros do rol com situação ATIVO e telefone válido; nunca
  DESLIGADO, falecido ou transferido; sem contatos de pipeline/importação.
- **Nunca duas vezes no dia:** o automático pula quem já recebeu parabéns no mesmo dia pelo
  automático ou por envio oficial manual (campanha com o modelo de aniversário). Parabéns
  manuais pela Z-API (`send-birthday`) ficam fora da trava se não houver registro
  consultável — conferir no código; se houver, entram também.
- **Limite diário:** o automático roda primeiro no dia (hora configurada) e tem prioridade.
  Quem ficar de fora por limite não é reenviado no dia seguinte; aparece em Envios como
  "não enviado — limite do dia".
- **Escopo do automático:** seleção fixa de igrejas/regionais gravada na configuração,
  validada contra o escopo de quem salva; o cron usa a seleção gravada.

## 9.2 Respostas no número oficial (decidido pelo dono em 05/12)

- **Toda resposta ao oficial (parabéns, lista importada, envio em massa) é atendida pelo
  agente de IA** — o mesmo agente que atende na Z-API, ligado à instância oficial do campo.
  Responder dentro de 24 h da mensagem da pessoa não é cobrado; o agente só responde
  dentro dessa janela.
- **Parabéns:** o agente agradece. Se a pessoa pedir qualquer coisa (oração, visita,
  informação), o agente **indica o número da secretaria** (a instância Z-API do campo)
  para ela falar por lá.
- **Lista importada:** o agente conversa normalmente. Se continuar a conversa exigiria
  mensagem cobrada (fora das 24 h), em vez disso ele **transfere para a secretaria**
  (número da Z-API).
- Nada vira card no Pipeline automaticamente (o dono escolheu o agente para as duas).

## 9.3 Fora deste projeto, feito à parte (pedido do dono em 05/12)

- **EBOM** (Escola de Obreiros e Membros, em dezembro): o agente da Z-API não conhece.
  Quando alguém perguntar sobre a EBOM, o agente repassa a pergunta a um responsável para
  responder. Ajuste no prompt/configuração do agente no banco de Campinas, com backup do
  prompt antes.

## 10. Itens que dependem do dono (fora do código)

- Cadastrar o cartão no portfólio ZionByte Mensagens (BRL).
- Revisar e aprovar os textos do kit de modelos antes de irem à Meta.
- Escolher a hora do parabéns automático e ligar.
