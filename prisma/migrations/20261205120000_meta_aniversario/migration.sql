-- Parabéns automático pelo número oficial (spec 2026-12-05). Aditivo.
-- Configuração por campo (desligada por padrão) e registro diário de quem já entrou no parabéns:
-- a chave única (campo, membro, data) impede mandar duas vezes no mesmo dia.
CREATE TABLE IF NOT EXISTS "meta_aniversario_config" (
  "campo_id" UUID NOT NULL,
  "ativo" BOOLEAN NOT NULL DEFAULT false,
  "modelo_id" UUID,
  "hora" SMALLINT NOT NULL DEFAULT 9,
  "igreja_ids" UUID[] NOT NULL DEFAULT '{}',
  "valores" JSONB NOT NULL DEFAULT '{}',
  "atualizado_por" UUID,
  "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "meta_aniversario_config_pkey" PRIMARY KEY ("campo_id"),
  CONSTRAINT "meta_aniversario_config_hora_check" CHECK ("hora" BETWEEN 0 AND 23)
);

CREATE TABLE IF NOT EXISTS "meta_aniversario_envio" (
  "campo_id" UUID NOT NULL,
  "membro_id" UUID NOT NULL,
  "data" DATE NOT NULL,
  "disparo_id" UUID,
  "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "meta_aniversario_envio_pkey" PRIMARY KEY ("campo_id", "membro_id", "data")
);
CREATE INDEX IF NOT EXISTS "meta_aniversario_envio_campo_id_data_idx" ON "meta_aniversario_envio"("campo_id", "data");
