-- Só o servidor lê/grava (como as demais tabelas da Meta): RLS ligada, sem política.
ALTER TABLE "meta_aniversario_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "meta_aniversario_envio" ENABLE ROW LEVEL SECURITY;
