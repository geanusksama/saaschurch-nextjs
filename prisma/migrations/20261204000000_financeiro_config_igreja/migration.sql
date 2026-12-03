-- Financeiro (04/12/2026): a igreja escolhe se o caixa acumula o saldo dos
-- meses anteriores. Padrão (sem linha ou false): cada mês começa ZERADO —
-- pedido do dono, porque várias igrejas não trabalham com saldo anterior.
CREATE TABLE IF NOT EXISTS "financeiro_config_igreja" (
  "church_id" UUID NOT NULL,
  "acumular_saldo" BOOLEAN NOT NULL DEFAULT false,
  "updated_by" UUID,
  "updated_by_nome" VARCHAR(255),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "financeiro_config_igreja_pkey" PRIMARY KEY ("church_id")
);
DO $$ BEGIN
  ALTER TABLE "financeiro_config_igreja" ADD CONSTRAINT "financeiro_config_igreja_church_id_fkey"
    FOREIGN KEY ("church_id") REFERENCES "churches"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE "financeiro_config_igreja" ENABLE ROW LEVEL SECURITY;
