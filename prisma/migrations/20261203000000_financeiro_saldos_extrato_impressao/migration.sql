-- Financeiro (03/12/2026): saldo que passa de um mês para o outro, fechamento
-- mensal com saldo registrado, importação de extrato bancário (OFX/CSV) e
-- configuração de impressão (recibo, carteirinha, etiqueta). Tudo aditivo.

-- 1) Saldo de implantação: o saldo que a igreja tinha numa conta (banco ou
--    caixa) numa data. Daí em diante o saldo é acumulado pelos lançamentos.
--    Serve para quem começou a usar o sistema sem trazer o histórico.
CREATE TABLE IF NOT EXISTS "financeiro_saldos_iniciais" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "church_id" UUID NOT NULL,
  "banco_id" UUID,
  "data_saldo" DATE NOT NULL,
  "valor" NUMERIC(15,2) NOT NULL,
  "observacao" TEXT,
  "created_by" UUID,
  "created_by_nome" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "financeiro_saldos_iniciais_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "financeiro_saldos_iniciais_church_id_idx" ON "financeiro_saldos_iniciais"("church_id");
DO $$ BEGIN
  ALTER TABLE "financeiro_saldos_iniciais" ADD CONSTRAINT "financeiro_saldos_iniciais_church_id_fkey"
    FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "financeiro_saldos_iniciais" ADD CONSTRAINT "financeiro_saldos_iniciais_banco_id_fkey"
    FOREIGN KEY ("banco_id") REFERENCES "bancos"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) Fechamento mensal: retrato do mês no momento em que foi fechado
--    (saldo anterior + entradas - saídas = saldo final). O saldo final de um
--    mês é o saldo anterior do mês seguinte. Estornar reabre o mês.
CREATE TABLE IF NOT EXISTS "financeiro_fechamentos" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "church_id" UUID NOT NULL,
  "ano" INTEGER NOT NULL,
  "mes" INTEGER NOT NULL,
  "saldo_anterior" NUMERIC(15,2) NOT NULL,
  "receitas" NUMERIC(15,2) NOT NULL,
  "despesas" NUMERIC(15,2) NOT NULL,
  "saldo_final" NUMERIC(15,2) NOT NULL,
  "saldos_contas" JSONB,
  "situacao" VARCHAR(20) NOT NULL DEFAULT 'FECHADO',
  "observacao" TEXT,
  "fechado_por" UUID,
  "fechado_por_nome" VARCHAR(255),
  "fechado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "estornado_por" UUID,
  "estornado_por_nome" VARCHAR(255),
  "estornado_em" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "financeiro_fechamentos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "financeiro_fechamentos_mes_check" CHECK ("mes" BETWEEN 1 AND 12)
);
CREATE UNIQUE INDEX IF NOT EXISTS "financeiro_fechamentos_church_ano_mes_key" ON "financeiro_fechamentos"("church_id", "ano", "mes");
DO $$ BEGIN
  ALTER TABLE "financeiro_fechamentos" ADD CONSTRAINT "financeiro_fechamentos_church_id_fkey"
    FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3) Importação de extrato bancário. Cada arquivo enviado é uma importação;
--    cada linha do extrato é um item, que fica PENDENTE até ser conciliado
--    com um lançamento existente, virar lançamento novo ou ser removido.
CREATE TABLE IF NOT EXISTS "extrato_importacoes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "church_id" UUID NOT NULL,
  "banco_id" UUID,
  "arquivo_nome" VARCHAR(255),
  "formato" VARCHAR(10) NOT NULL,
  "data_inicial" DATE,
  "data_final" DATE,
  "saldo_final" NUMERIC(15,2),
  "qtd_itens" INTEGER NOT NULL DEFAULT 0,
  "qtd_duplicados" INTEGER NOT NULL DEFAULT 0,
  "total_creditos" NUMERIC(15,2) NOT NULL DEFAULT 0,
  "total_debitos" NUMERIC(15,2) NOT NULL DEFAULT 0,
  "importado_por" UUID,
  "importado_por_nome" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "extrato_importacoes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "extrato_importacoes_church_id_idx" ON "extrato_importacoes"("church_id");
DO $$ BEGIN
  ALTER TABLE "extrato_importacoes" ADD CONSTRAINT "extrato_importacoes_church_id_fkey"
    FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "extrato_importacoes" ADD CONSTRAINT "extrato_importacoes_banco_id_fkey"
    FOREIGN KEY ("banco_id") REFERENCES "bancos"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "extrato_itens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "importacao_id" UUID NOT NULL,
  "church_id" UUID NOT NULL,
  "banco_id" UUID,
  "data" DATE NOT NULL,
  "valor" NUMERIC(15,2) NOT NULL,
  "tipo" VARCHAR(1) NOT NULL,
  "documento" VARCHAR(100),
  "historico" TEXT,
  "identificador" VARCHAR(255),
  "chave" VARCHAR(64) NOT NULL,
  "situacao" VARCHAR(20) NOT NULL DEFAULT 'PENDENTE',
  "livro_caixa_id" UUID,
  "tratado_por" UUID,
  "tratado_por_nome" VARCHAR(255),
  "tratado_em" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "extrato_itens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "extrato_itens_tipo_check" CHECK ("tipo" IN ('C', 'D')),
  CONSTRAINT "extrato_itens_situacao_check" CHECK ("situacao" IN ('PENDENTE', 'CONCILIADO', 'LANCADO', 'REMOVIDO'))
);
-- Mesma linha do mesmo extrato importada duas vezes não entra de novo.
CREATE UNIQUE INDEX IF NOT EXISTS "extrato_itens_church_chave_key" ON "extrato_itens"("church_id", "chave");
CREATE INDEX IF NOT EXISTS "extrato_itens_importacao_id_idx" ON "extrato_itens"("importacao_id");
CREATE INDEX IF NOT EXISTS "extrato_itens_church_situacao_data_idx" ON "extrato_itens"("church_id", "situacao", "data");
-- Um lançamento só pode estar ligado a um movimento do extrato.
CREATE UNIQUE INDEX IF NOT EXISTS "extrato_itens_livro_caixa_id_key" ON "extrato_itens"("livro_caixa_id") WHERE "livro_caixa_id" IS NOT NULL;
DO $$ BEGIN
  ALTER TABLE "extrato_itens" ADD CONSTRAINT "extrato_itens_importacao_id_fkey"
    FOREIGN KEY ("importacao_id") REFERENCES "extrato_importacoes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "extrato_itens" ADD CONSTRAINT "extrato_itens_church_id_fkey"
    FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "extrato_itens" ADD CONSTRAINT "extrato_itens_livro_caixa_id_fkey"
    FOREIGN KEY ("livro_caixa_id") REFERENCES "livro_caixa"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4) Configuração de impressão por campo: tamanho do papel, margens,
--    calibração (deslocamento) e grade de cópias por folha. Um perfil por
--    tipo de documento pode ser o padrão.
CREATE TABLE IF NOT EXISTS "config_impressao" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "campo_id" UUID,
  "tipo" VARCHAR(20) NOT NULL,
  "nome" VARCHAR(120) NOT NULL,
  "papel" VARCHAR(20) NOT NULL DEFAULT 'A4',
  "papel_largura_mm" NUMERIC(7,2) NOT NULL DEFAULT 210,
  "papel_altura_mm" NUMERIC(7,2),
  "orientacao" VARCHAR(10) NOT NULL DEFAULT 'portrait',
  "margem_superior_mm" NUMERIC(6,2) NOT NULL DEFAULT 10,
  "margem_inferior_mm" NUMERIC(6,2) NOT NULL DEFAULT 10,
  "margem_esquerda_mm" NUMERIC(6,2) NOT NULL DEFAULT 10,
  "margem_direita_mm" NUMERIC(6,2) NOT NULL DEFAULT 10,
  "deslocamento_x_mm" NUMERIC(6,2) NOT NULL DEFAULT 0,
  "deslocamento_y_mm" NUMERIC(6,2) NOT NULL DEFAULT 0,
  "escala" INTEGER NOT NULL DEFAULT 100,
  "fonte_tamanho_pt" NUMERIC(5,2) NOT NULL DEFAULT 10,
  "item_largura_mm" NUMERIC(7,2),
  "item_altura_mm" NUMERIC(7,2),
  "colunas" INTEGER NOT NULL DEFAULT 1,
  "linhas" INTEGER NOT NULL DEFAULT 1,
  "espaco_horizontal_mm" NUMERIC(6,2) NOT NULL DEFAULT 0,
  "espaco_vertical_mm" NUMERIC(6,2) NOT NULL DEFAULT 0,
  "frente_verso" VARCHAR(20) NOT NULL DEFAULT 'MESMA_FOLHA',
  "vias" INTEGER NOT NULL DEFAULT 1,
  "mostrar_bordas_corte" BOOLEAN NOT NULL DEFAULT false,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "updated_by_nome" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "config_impressao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "config_impressao_tipo_check" CHECK ("tipo" IN ('RECIBO', 'CARTEIRINHA', 'ETIQUETA', 'RELATORIO')),
  CONSTRAINT "config_impressao_orientacao_check" CHECK ("orientacao" IN ('portrait', 'landscape')),
  CONSTRAINT "config_impressao_frente_verso_check" CHECK ("frente_verso" IN ('MESMA_FOLHA', 'FOLHAS_SEPARADAS', 'SO_FRENTE'))
);
CREATE INDEX IF NOT EXISTS "config_impressao_campo_tipo_idx" ON "config_impressao"("campo_id", "tipo");
DO $$ BEGIN
  ALTER TABLE "config_impressao" ADD CONSTRAINT "config_impressao_campo_id_fkey"
    FOREIGN KEY ("campo_id") REFERENCES "campos"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5) Carteirinha desenhada: posição, fonte e tamanho de cada campo sobre a
--    imagem de fundo (frente e verso), em mm a partir do canto superior
--    esquerdo do cartão. O modelo já tem largura/altura do cartão e da folha.
ALTER TABLE "tbcarteirinha" ADD COLUMN IF NOT EXISTS "layout_frente" JSONB;
ALTER TABLE "tbcarteirinha" ADD COLUMN IF NOT EXISTS "layout_verso" JSONB;
ALTER TABLE "tbcarteirinha" ADD COLUMN IF NOT EXISTS "config_impressao_id" UUID;

-- RLS sem política: só o servidor (service role / prisma) acessa.
ALTER TABLE "financeiro_saldos_iniciais" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "financeiro_fechamentos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "extrato_importacoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "extrato_itens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "config_impressao" ENABLE ROW LEVEL SECURITY;
