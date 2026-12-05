# Comunicação consolidada + WhatsApp Oficial pronto para uso — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Meta Oficial só com configuração, Comunicação agrupada, Conversas com filtro/cor por número, aniversariantes (manual e automático) e kit de modelos pelo oficial, agente atendendo as respostas do oficial, perfil do WhatsApp editável no sistema.

**Architecture:** Mudanças de tela em `MetaOficial.tsx`, `PastoralHub.tsx`, `WhatsAppInbox.tsx`, `PastoralMassSend.tsx`; funções puras novas em `src/lib/meta/` e `src/lib/whatsapp/` testadas por scripts `tsx` com `node:assert`; o automático reaproveita a fila oficial antiga (`servicoEnvio.ts` + cron `meta-envio`) e ganha uma tabela de configuração e um cron diário.

**Tech Stack:** Next.js (rotas `src/app/api`), React (telas em `src/app-ui`), Prisma + Postgres (Supabase self-hosted por igreja), Graph API da Meta v27.0 (`src/lib/meta/graph.ts`).

**Spec:** `docs/superpowers/specs/2026-12-05-comunicacao-consolidada-oficial-design.md`

## Global Constraints

- Sistema em produção em várias igrejas; mudança visual nunca altera lógica existente (CLAUDE.md).
- Schema novo → migration + `npx prisma migrate resolve --applied` + `cd ../painelchurch && npm run baseline:dump` + copiar baseline + commit nos dois repositórios; `manifest.json` muda de versão (AGENTS.md regra nº 1). Aplicar em **todos** os bancos de igreja nas VPS (Campinas 189.12.96.70, Ibirité 189.24.15.192, Vila Solange e demais do Coolify 179.198.117.28) — nunca BioLíder/outras empresas.
- Todo botão/aba/filtro novo: `<Permissao chave=... herda=...>`; ação de servidor: `exigirPermissao` na rota; depois `npm run permissoes:arvore` e commitar `arvore.generated.ts`.
- Campo ativo filtra tudo (`src/lib/campoAtivo.ts`), master inclusive.
- Cron novo = Scheduled Task no Coolify de **cada** igreja.
- Nenhum envio real à Meta em teste; E2E usam a Graph falsa como `scripts/e2e-campanha-oficial.mjs`.
- Com `next dev` rodando, cada alteração `.tsx` numa gravação só; um processo pesado por vez (sem `tsc` completo com o dev ligado; usar `npx tsc --noEmit -p . ` só com o dev parado ou `eslint` no arquivo).
- Push do saaschurch leva entrada nova em `public/novidades.json`.
- Ao fim de cada entrega: lint dos arquivos, E2E de escrita quando grava, skill `code-review`.
- Node: `export PATH=$HOME/.nvm/versions/node/v22.23.3/bin:$PATH`; banco local = Campinas pela VPS via `~/tunel-campinas.sh`.

## Review Focus

1. Aniversário em 29/02 em ano não bissexto → recebe em 28/02 (Task 4 e Task 7 testam).
2. "Esta semana" atravessando virada de mês/ano (28/12 → 03/01) → inclui os dois meses (Task 4).
3. Conversa cuja instância foi apagada ou não veio na lista (`instance_id` sem instância) → etiqueta "Z-API"? Não: etiqueta neutra "—" e aparece só em "Todos" (Task 2).
4. Cron do automático rodando duas vezes no mesmo dia (Coolify reinicia) → ninguém recebe duas vezes (Task 7, chave única).
5. Igreja sem número oficial → aba Aniversariantes e kit de modelos explicam "conecte o número oficial" em vez de quebrar (Tasks 5 e 8).

---

### Task 1: Meta Oficial só com configuração

**Files:**
- Modify: `src/app-ui/system/MetaOficial.tsx` (ABAS linhas ~29-37; painéis ~131-148; remover import de `Link`, `Send`, `MessagesSquare`, `Megaphone` e `EmBreve` se ficarem sem uso)

- [ ] **Step 1:** Antes de mexer, conferir em cada banco de igreja se há disparo da fila antiga pendente:
  `select campo_id, status, count(*) from meta_whatsapp_disparos where status in ('agendado','enviando','pausado') group by 1,2;`
  Expected: 0 linhas. Se houver, parar e avisar o dono.
- [ ] **Step 2:** `ABAS` fica `visao-geral, conexao, modelos, app` (Perfil entra na Task 9). Remover os painéis `envio`, `conversas`, `leads`. Manter as constantes `PERM_ENVIO_*` exportadas (são usadas pela árvore/rotas). `?aba=envio|conversas|leads` cai em `visao-geral` pela regra que já existe.
- [ ] **Step 3:** `npx eslint src/app-ui/system/MetaOficial.tsx` → sem erros. Abrir `http://localhost:3000/app-ui/system/meta-oficial?aba=conversas` → mostra Visão geral, 4 abas.
- [ ] **Step 4:** `npm run permissoes:arvore` (se a árvore mudar, commitar). Commit `feat(meta-oficial): central só com configuração`.

### Task 2: Conversas com filtro e cor por número

**Files:**
- Create: `src/lib/whatsapp/origemConversa.ts`
- Create: `scripts/teste-origem-conversa.mjs`
- Modify: `src/components/app-ui-screens/communication/WhatsAppInbox.tsx` (ConversationItem ~290-340, `filtered` ~683, barra de abas ~928)

**Interfaces:**
- Produces: `type OrigemConversa = 'zapi' | 'oficial' | 'desconhecida'`; `origemDaConversa(conv: { instance_id: string | null; instance?: { provider?: string | null } | null }, instancias: Array<{ id: string; provider?: string | null }>): OrigemConversa` — `provider === 'meta'` → `oficial`; instância encontrada com outro provider → `zapi`; não encontrada → `desconhecida`.

- [ ] **Step 1: teste** `scripts/teste-origem-conversa.mjs` com `node:assert`:
  `origemDaConversa({instance_id:'a'}, [{id:'a',provider:'meta'}]) === 'oficial'`;
  `({instance_id:'b'}, [{id:'b',provider:null}]) === 'zapi'`;
  `({instance_id:'x'}, []) === 'desconhecida'`;
  `({instance_id:'a', instance:{provider:'meta'}}, []) === 'oficial'` (instância embutida tem prioridade).
- [ ] **Step 2:** `npx tsx scripts/teste-origem-conversa.mjs` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `origemDaConversa`.
- [ ] **Step 4:** rodar de novo → PASS.
- [ ] **Step 5: tela.** Estado `filtroNumero: 'todos' | 'zapi' | 'oficial'` (padrão `todos`). Linha de botões `Todos · Z-API · Oficial Meta` acima das abas Abertas/Encerradas, dentro de `<Permissao chave="whatsapp_inbox.conversas.filtro_numero" rotulo="Filtro por número — Conversas" herda="whatsapp_inbox.view">`. `filtered` aplica o filtro (`desconhecida` só em `todos`); as contagens das abas seguem o filtro. No `ConversationItem`: borda esquerda 3px (`emerald-500` Z-API, `sky-500` oficial; nada para desconhecida — a borda azul de "ativa" continua por cima) e etiqueta pequena ao lado do horário ("Z-API" verde / "Oficial" azul). Os botões só aparecem se houver ao menos uma instância `provider === 'meta'` no campo.
- [ ] **Step 6:** eslint do arquivo; abrir `/app-ui/communication/whatsapp-inbox` → aba Conversas: "Francisco Lima" com etiqueta Oficial; filtro Oficial mostra só ela.
- [ ] **Step 7:** `npm run permissoes:arvore`; commit `feat(conversas): filtro e cor por número (Z-API/Oficial)`.

### Task 3: Gestão agrupada

**Files:**
- Modify: `src/app-ui/pastoral/PastoralHub.tsx`

- [ ] **Step 1:** Substituir a barra única por dois níveis: grupos `Atendimento` (pipeline, distribuicao, dashboard) e `Disparos` (mass-send, aniversariantes*, cronograma, sends, imports); abaixo, as abas do grupo ativo. *`aniversariantes` entra na Task 8. Mesmas `<Permissao>` e chaves de hoje em cada aba; grupo sem nenhuma aba visível não aparece; `canMassSend` continua decidindo o que decide hoje. Montagem/desmontagem dos painéis igual (mass-send e sends ficam montados).
- [ ] **Step 2:** eslint; abrir `/app-ui/pastoral-kanban` → grupo Atendimento abre em Pipeline; Disparos mostra 4 abas; trocar de grupo não perde o envio em andamento (painel montado).
- [ ] **Step 3:** commit `feat(gestao): abas agrupadas em Atendimento e Disparos`.

### Task 4: Filtro "Aniversariantes" no Envio em Massa

**Files:**
- Create: `src/lib/aniversario.ts`, `scripts/teste-aniversario.mjs`
- Modify: `src/app/api/whatsapp/campaigns/contacts/route.ts` (fonte `members`), `src/app-ui/pastoral/PastoralMassSend.tsx` (filtros ~240-262, `searchContacts` ~359-388)

**Interfaces:**
- Produces: `type PeriodoAniversario = 'hoje' | 'semana' | 'mes'`; `diasDeAniversario(periodo: PeriodoAniversario, hoje: Date /* já em America/Sao_Paulo */): Array<{ mes: number; dia: number }>` — `hoje` = [hoje]; `semana` = hoje + 6 dias seguintes; `mes` = todos os dias do mês corrente. Regra 29/02: em ano não bissexto, se 28/02 estiver na lista, acrescenta `{mes:2, dia:29}`.
- Produces: `hojeEmSaoPaulo(agora?: Date): Date`.

- [ ] **Step 1: teste** em `scripts/teste-aniversario.mjs`: `diasDeAniversario('semana', 2026-12-28)` contém `{12,28}`…`{12,31}`,`{1,1}`…`{1,3}` (7 itens); `('hoje', 2027-02-28)` → `[{2,28},{2,29}]`; `('hoje', 2028-02-28)` → `[{2,28}]`; `('mes', 2026-12-05).length === 31`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS.
- [ ] **Step 5: rota.** Parâmetro `aniversario=hoje|semana|mes` (só com `source=members`; valor inválido → 400). Condição SQL: `(EXTRACT(MONTH FROM birth_date), EXTRACT(DAY FROM birth_date)) IN (...)` com os pares de `diasDeAniversario`, parametrizado com `Prisma.sql`; com o filtro ligado, também `situação = ATIVO` (mesmo campo/valor que Membros usa — ler o filtro de situação já existente em `src/lib/meta/envioRepo.ts` antes). Demais filtros e o escopo do usuário inalterados.
- [ ] **Step 6: tela.** Com fonte Membros, select "Aniversariantes" (Todos / Hoje / Esta semana / Este mês) dentro de `<Permissao chave="whatsapp_campaigns.envio_massa.filtro_aniversario" rotulo="Filtro de aniversariantes — Envio em Massa" herda="whatsapp_campaigns.view">`; vai na URL de busca. Só busca no botão Buscar (padrão das telas de consulta).
- [ ] **Step 7:** com o dev ligado, `curl` autenticado não é simples — conferir pela tela: Membros + "Este mês" lista só aniversariantes de dezembro ATIVO. Eslint dos arquivos.
- [ ] **Step 8:** `npm run permissoes:arvore`; commit `feat(envio-massa): filtro de aniversariantes`.

### Task 5: Kit de modelos iniciais

**Files:**
- Create: `src/lib/meta/modelosIniciais.ts`
- Modify: aba Modelos (`src/app-ui/system/metaOficial/` — o componente `Modelos`), usando a rota de criação que já existe (`POST /api/meta/whatsapp/modelos`; ler o corpo que ela aceita antes)

**Interfaces:**
- Produces: `MODELOS_INICIAIS: Array<{ nome: string; categoria: 'MARKETING' | 'UTILITY'; idioma: 'pt_BR'; corpo: string; exemplos: string[]; rodape?: string }>` com `aniversario`, `comunicado_geral`, `convite_evento`, `boas_vindas_contato`, `lembrete_utilidade` (variáveis como no spec §3.5; `boas_vindas_contato` e os de MARKETING com rodapé "Responda SAIR para não receber mais").

- [ ] **Step 1:** escrever os textos (padrão daqui: "igreja", "irmão/irmã", sem gírias); conferir que cada `{{n}}` tem exemplo e que `nome` é minúsculo com `_` (regra da Meta).
- [ ] **Step 2: tela.** Botão "Criar modelos iniciais" (`<Permissao chave="whatsapp_oficial.modelos.kit_inicial" rotulo="Criar modelos iniciais" herda=<chave de criar modelo existente>>`). Abre modal com a lista editável (marcar/desmarcar, editar texto). "Enviar para aprovação da Meta" pede confirmação ("X modelos serão enviados à Meta para análise. Não há cobrança.") e chama a rota existente um por um; modelo com nome já existente é pulado com aviso. Sem número oficial conectado: botão desabilitado com explicação.
- [ ] **Step 3:** testar com a Graph falsa ou sem enviar: abrir o modal, editar, cancelar. O envio real ao vivo só com o dono, depois de ele revisar os textos.
- [ ] **Step 4:** `npm run permissoes:arvore`; commit `feat(modelos): kit de modelos iniciais`.

### Task 6: Agente responde no número oficial

**Files:**
- Modify: `src/lib/contextoRecepcao.ts` (contexto enviado ao agente), possivelmente `src/lib/aiReplyService.ts` (onde decide responder)
- Config (sem código): `whatsapp_instances.metadata.recepcao` da instância oficial de Campinas = `{ ativo: true, agentId: <mesmo agente da Z-API>, todasNovas: true }` — feito pela tela de configuração da instância se ela permitir instância Meta; senão por SQL com backup da linha.

- [ ] **Step 1:** ler `recepcaoWhatsapp.ts`, `contextoRecepcao.ts` e `envioLivre.ts` e anotar: onde entra texto extra no prompt; como saber o provider da instância da conversa; o que acontece hoje quando o agente tenta responder fora das 24 h no oficial (`fora_da_janela_24h`).
- [ ] **Step 2: teste** (script `scripts/teste-contexto-oficial.mjs`): `contextoNumeroOficial({ provider: 'meta', telefoneSecretaria: '5519…' })` devolve texto que contém o telefone da secretaria e a instrução "se pedir algo, indique a secretaria"; `provider: null` → `''`.
- [ ] **Step 3:** implementar `contextoNumeroOficial(i: { provider?: string | null; telefoneSecretaria: string | null }): string` e incluir no contexto do agente. `telefoneSecretaria` = `phone_number` da instância Z-API principal do campo (a que tem `metadata.recepcao.ativo`; se houver várias, a mais antiga).
- [ ] **Step 4:** fora das 24 h no oficial: o agente não envia; a conversa recebe a marcação de transferência para a secretaria já usada pelo fluxo de repasse (ler `encaminharLider.ts`) — sem mensagem cobrada.
- [ ] **Step 5:** rodar o teste → PASS; E2E: `scripts/e2e-meta-whatsapp.mjs` continua passando.
- [ ] **Step 6:** configurar a instância oficial de Campinas (backup antes) e testar ao vivo com o número do dono (resposta grátis dentro das 24 h). Commit `feat(agente): atende respostas do número oficial`.

### Task 7: Aniversariantes automático — dados e cron

**Files:**
- Create: migration `prisma/migrations/<ts>_meta_aniversario/` + model em `prisma/schema.prisma`
- Create: `src/lib/meta/aniversarioAutomatico.ts`, `src/app/api/cron/meta-aniversario/route.ts`, `scripts/e2e-aniversario-oficial.mjs`

**Interfaces:**
- Produces (tabela `meta_aniversario_config`): `campo_id uuid pk`, `ativo bool default false`, `instancia_id uuid`, `modelo_id uuid`, `hora smallint default 9`, `igreja_ids uuid[]`, `regional_ids uuid[]`, `variaveis jsonb`, `atualizado_por uuid`, `atualizado_em timestamptz`.
- Produces (tabela `meta_aniversario_envio`): `campo_id`, `membro_id`, `data date`, `disparo_id uuid null`, `resultado text` (`enfileirado` | `sem_telefone` | `excluido` | `limite_do_dia`); **unique (campo_id, membro_id, data)**.
- Produces: `prepararAniversariosDoDia(deps, campoId: string, hoje: Date): Promise<{ enfileirados: number; pulados: number }>` — lê config ativa; elegíveis = membros ATIVO das igrejas/regionais gravadas, com aniversário em `diasDeAniversario('hoje', hoje)`, telefone válido, fora de `telefonesExcluidos`, sem linha em `meta_aniversario_envio` para hoje e sem envio oficial com o modelo de aniversário hoje; cria um disparo na fila antiga (`servicoEnvio.ts`) com esses destinatários; grava uma linha por membro (insert com `on conflict do nothing`, e só enfileira os que inseriram).
- Consumes: `diasDeAniversario`, `hojeEmSaoPaulo` (Task 4).

- [ ] **Step 1:** migration + baseline (passos da AGENTS.md); `grep -c meta_aniversario ../saaschurch-nextjs/baseline/05_tables.sql` ≥ 2.
- [ ] **Step 2: E2E** `scripts/e2e-aniversario-oficial.mjs` (Graph falsa, linhas com prefixo E2E, apaga no finally): 3 membros E2E — ATIVO com telefone e aniversário hoje, DESLIGADO com aniversário hoje, ATIVO sem telefone. Espera `enfileirados === 1`; chamar de novo no mesmo dia → `enfileirados === 0`; o DESLIGADO não aparece.
- [ ] **Step 3:** rodar → FAIL. **Step 4:** implementar. **Step 5:** rodar → PASS.
- [ ] **Step 6:** rota cron `GET /api/cron/meta-aniversario` (mesmo esquema de autenticação de `/api/cron/meta-envio`): para cada campo com config ativa e `hora` ≤ hora atual em São Paulo, chama `prepararAniversariosDoDia`. O envio em si segue pelo cron `meta-envio` existente, que já respeita limite diário e teto; quem a fila recusar por limite vira `limite_do_dia`.
- [ ] **Step 7:** commit nos dois repositórios `feat(meta): parabéns automático pelo número oficial (dados e cron)`.

### Task 8: Aba "Aniversariantes" em Disparos + Envios mostra a fila oficial

**Files:**
- Create: `src/app-ui/pastoral/PastoralAniversariantes.tsx`, `src/app/api/meta/aniversario/route.ts` (GET config + prévia de hoje; PUT config)
- Modify: `src/app-ui/pastoral/PastoralHub.tsx` (aba no grupo Disparos), `src/app-ui/pastoral/PastoralSendHistory.tsx` + rota que o alimenta (`/api/whatsapp/sends`) para listar também `meta_whatsapp_disparos` com etiqueta "Oficial · automático" (só leitura)

- [ ] **Step 1:** rota com `exigirPermissao(user, 'whatsapp_oficial.aniversario.configurar')` no PUT; valida instância (`provider='meta'` do campo ativo), modelo aprovado da instância, `hora` 0-23, igrejas/regionais dentro do escopo de quem salva. GET devolve config + lista "quem recebe hoje" (25 por página, padrão Membros) + custo estimado do dia e do mês (preço da categoria do modelo × quantidade, `custo.ts`).
- [ ] **Step 2:** tela: liga/desliga, instância oficial, modelo (só aprovados), hora, igrejas/regionais, variáveis (nome da pessoa, nome da igreja), prévia de hoje e custo. Ligar pede confirmação com o custo estimado do mês. Sem número oficial: aviso "Conecte o número oficial em Meta Oficial → Conexão". Sem modelo aprovado: aviso com link para Modelos.
- [ ] **Step 3:** Envios lista também os disparos da fila antiga, ordenados por data junto com as campanhas.
- [ ] **Step 4:** E2E de escrita do PUT (grava e restaura config E2E). Eslint.
- [ ] **Step 5:** `npm run permissoes:arvore`; commit `feat(disparos): aba Aniversariantes e histórico da fila oficial em Envios`.

### Task 9: Perfil do WhatsApp e checklist "Pronto para enviar"

**Files:**
- Create: `src/lib/meta/perfilComercial.ts`, `src/app/api/meta/whatsapp/perfil/route.ts`, `src/app-ui/system/metaOficial/Perfil.tsx`
- Modify: `MetaOficial.tsx` (aba `perfil` entre Conexão e Modelos), componente `VisaoGeral` (checklist)

**Interfaces:**
- Produces: `lerPerfil(deps, campoId): Promise<PerfilComercial>`, `gravarPerfil(deps, campoId, p: Partial<PerfilComercial>): Promise<void>`; `type PerfilComercial = { about: string; description: string; address: string; email: string; websites: string[]; vertical: string; fotoUrl: string | null }`.

- [ ] **Step 1:** ler a doc da Meta (WhatsApp Business Profile: `GET/POST /{phone-number-id}/whatsapp_business_profile`, limites de tamanho de cada campo, foto por upload retomável) e anotar no topo de `perfilComercial.ts` os limites confirmados.
- [ ] **Step 2: teste** de `validarPerfil(p)` (limites da doc: textos longos rejeitados, até 2 sites, e-mail válido).
- [ ] **Step 3:** implementar validação + leitura/gravação pela `graph.ts`; rota GET (permissão de ver a central) e POST (`exigirPermissao(user, 'whatsapp_oficial.perfil.editar')`).
- [ ] **Step 4:** tela Perfil com os campos e a foto; salvar mostra o resultado da Meta.
- [ ] **Step 5:** checklist na Visão geral: número conectado · nome de exibição aprovado (campo de status do nome do número na Graph) · forma de pagamento (se a Graph informar na WABA; senão item manual com link "Pagamentos da Meta" do portfólio certo) · ≥1 modelo aprovado · modelo `aniversario` aprovado. Item pendente com o que fazer e link direto.
- [ ] **Step 6:** eslint; `npm run permissoes:arvore`; commit `feat(meta-oficial): perfil do WhatsApp e checklist pronto para enviar`.

### Task 10: Publicação em todas as igrejas

- [ ] **Step 1:** skill `code-review` no conjunto; corrigir.
- [ ] **Step 2:** entrada em `public/novidades.json` (texto para o aviso de versão).
- [ ] **Step 3:** com o dono de acordo: push do main (todos os apps Coolify fazem deploy do main); aplicar o baseline novo em **cada** banco de igreja nas VPS e conferir `public._painelchurch_baseline`; criar a Scheduled Task `meta-aniversario` (a cada 15 min) em cada app de igreja no Coolify, ao lado de `meta-envio`/`meta-modelos`.
- [ ] **Step 4:** conferir em cada igreja: `/app-ui/system/meta-oficial` com 5 abas; Gestão agrupada; tabela `meta_aniversario_config` existe.
