-- =====================================================================
-- A equipe do painel escolhe, ao entrar no Portal do Líder, qual empresa quer ver (ou os líderes sem empresa): a
-- Comunidade, o Ranking e a Store passam a mostrar o que os líderes dela veem. A escolha fica no acesso (o aparelho
-- conectado): quem sai do portal escolhe de novo na próxima entrada.
--
-- visao_em: quando escolheu (nulo: ainda não escolheu). visao_empresa_id: a empresa escolhida (nula com visao_em
-- preenchido: os líderes sem empresa). Sem chave estrangeira: se a empresa sumir, o servidor pede a escolha de novo.
-- =====================================================================

alter table portal_acesso add column visao_em         timestamptz;
alter table portal_acesso add column visao_empresa_id bigint;
