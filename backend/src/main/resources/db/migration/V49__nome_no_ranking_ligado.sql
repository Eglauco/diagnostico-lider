-- =====================================================================
-- O nome no ranking vem ligado para todos (decisão do dono em 20/12/2026, "vamos criar essa competitividade"). A
-- chave continua em Ranking › Sua participação: quem desligar aparece só com as iniciais ("J. R."), não mais como
-- "Líder". Com o nome ligado, o Top 10 leva ao perfil do líder na comunidade. O portal avisa a mudança uma vez.
-- =====================================================================

alter table portal_conta alter column nome_no_ranking set default true;
update portal_conta set nome_no_ranking = true where not nome_no_ranking;
