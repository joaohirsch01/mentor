-- Adiciona colunas de revisão ao mapa_360
ALTER TABLE mapa_360 ADD COLUMN IF NOT EXISTS revisado BOOLEAN DEFAULT FALSE;
ALTER TABLE mapa_360 ADD COLUMN IF NOT EXISTS aprovado BOOLEAN;

-- revisado = false → pendente de revisão
-- aprovado = null  → não revisado
-- aprovado = true  → aprovado pelo usuário
-- aprovado = false → rejeitado (oculto do perfil)
