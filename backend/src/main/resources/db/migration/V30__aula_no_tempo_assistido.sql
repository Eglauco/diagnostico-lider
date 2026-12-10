-- =====================================================================
-- O tempo assistido passa a guardar a aula: o player diz em que aula foi cada aviso, para a aba
-- Desenvolvimento mostrar o tempo em cada aula e as aulas que os líderes reveem. Vale daqui para
-- frente: o tempo de antes fica com a aula vazia ('') e continua contando por conteúdo.
-- =====================================================================

alter table portal_uso add column aula varchar(60) not null default '';
alter table portal_uso drop constraint portal_uso_pkey;
alter table portal_uso add primary key (conta_id, hora, conteudo, aula, aparelho);

-- O painel de um conteúdo lê o tempo de todos os líderes da empresa nele, aula por aula.
create index ix_portal_uso_conteudo on portal_uso (conteudo, conta_id);
