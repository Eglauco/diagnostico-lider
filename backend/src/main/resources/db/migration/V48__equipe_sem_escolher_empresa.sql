-- =====================================================================
-- A equipe do painel entra no Portal do Líder sem escolher empresa (20/12/2026). Desde a V46 a comunidade, o
-- ranking e a Loja são um só para todos os líderes, então a escolha da V40 ("Qual empresa você quer ver?") não
-- mudava mais nada. Saem as colunas da escolha, guardada em cada acesso.
-- =====================================================================

alter table portal_acesso drop column visao_em;
alter table portal_acesso drop column visao_empresa_id;
