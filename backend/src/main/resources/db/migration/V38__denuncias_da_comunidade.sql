-- =====================================================================
-- Denúncias e moderação da Comunidade (fase C). Denuncia-se um post, uma resposta ou um perfil, com um motivo:
-- intimo (2h), vida (2h) e mulher (6h) escondem o alvo de todos na hora e avisam o plantão por e-mail; assedio,
-- discriminacao, falso (só perfil), venda, confidencial e outro têm 24h. Quem denunciou deixa de ver o alvo na hora
-- (comunidade_oculto_para). Várias pessoas no mesmo alvo somam numa denúncia só ("pessoas"), com o motivo e o prazo
-- do mais grave. A equipe decide (manter ou remover); o autor do que foi removido pode contestar até 24h depois.
-- =====================================================================

-- Posts e respostas: oculto_por passa a dizer SISTEMA (escondido na hora por uma denúncia grave, até a decisão) ou
-- MODERACAO (removido pela equipe). Os dois somem para todos.
alter table comunidade_post drop constraint comunidade_post_oculto_por_check;
update comunidade_post set oculto_por = 'SISTEMA' where oculto_por = 'DENUNCIA';
update comunidade_post set oculto_por = 'MODERACAO' where oculto_por = 'EQUIPE';
alter table comunidade_post add constraint comunidade_post_oculto_por_check check (oculto_por in ('SISTEMA', 'MODERACAO'));

alter table comunidade_resposta drop constraint comunidade_resposta_oculto_por_check;
update comunidade_resposta set oculto_por = 'SISTEMA' where oculto_por = 'DENUNCIA';
update comunidade_resposta set oculto_por = 'MODERACAO' where oculto_por = 'EQUIPE';
alter table comunidade_resposta add constraint comunidade_resposta_oculto_por_check check (oculto_por in ('SISTEMA', 'MODERACAO'));

-- O perfil escondido ou removido: some da busca, dos rostos, dos sugeridos e da página do perfil (as conversas e as
-- respostas da pessoa continuam).
alter table comunidade_membro
    add column oculto_em timestamptz,
    add column oculto_por varchar(20) check (oculto_por in ('SISTEMA', 'MODERACAO')),
    add constraint comunidade_membro_oculto_check check ((oculto_em is null) = (oculto_por is null));

-- Uma denúncia por alvo aberto. autor_id: quem escreveu (no perfil, o próprio líder). motivo: o mais grave entre os
-- de quem denunciou; prazo_em: até quando a equipe revê (o prazo do motivo mais grave, contado de quando ele chegou).
-- trecho: uma cópia curta do texto na hora da primeira denúncia (o painel lê mesmo depois de apagado). decidida_por:
-- quem da equipe decidiu (o id e o nome). contestavel_ate: removido, o autor pode contestar até aqui (decisão + 24h).
create table comunidade_denuncia (
    id               bigint        generated always as identity primary key,
    alvo             varchar(10)   not null check (alvo in ('POST', 'RESPOSTA', 'PERFIL')),
    alvo_id          bigint        not null,
    comunidade       varchar(24)   not null check (comunidade = 'aberta' or comunidade ~ '^empresa-[0-9]+$'),
    autor_id         bigint        not null references portal_conta (id) on delete cascade,
    motivo           varchar(20)   not null check (motivo in ('intimo', 'vida', 'mulher', 'assedio', 'discriminacao', 'falso',
                                                             'venda', 'confidencial', 'outro')),
    prazo_em         timestamptz   not null,
    criada_em        timestamptz   not null,
    pessoas          int           not null default 0 check (pessoas >= 0),
    situacao         varchar(10)   not null default 'ABERTA' check (situacao in ('ABERTA', 'MANTIDO', 'REMOVIDO')),
    decidida_em      timestamptz,
    decidida_por_id  bigint        references usuario (id) on delete set null,
    decidida_por     varchar(120),
    nota_da_decisao  varchar(500),
    trecho           varchar(300)  not null,
    contestavel_ate  timestamptz,
    check ((situacao = 'ABERTA') = (decidida_em is null)),
    check ((situacao = 'REMOVIDO') = (contestavel_ate is not null))
);

-- Uma denúncia aberta por alvo: quem denuncia depois soma nela.
create unique index ux_comunidade_denuncia_aberta on comunidade_denuncia (alvo, alvo_id) where situacao = 'ABERTA';
create index ix_comunidade_denuncia_fila on comunidade_denuncia (situacao, prazo_em);
create index ix_comunidade_denuncia_autor on comunidade_denuncia (autor_id);

-- Quem denunciou (ninguém fica sabendo quem foi): o motivo e a nota de cada um.
create table comunidade_denuncia_pessoa (
    denuncia_id  bigint        not null references comunidade_denuncia (id) on delete cascade,
    conta_id     bigint        not null references portal_conta (id) on delete cascade,
    motivo       varchar(20)   not null check (motivo in ('intimo', 'vida', 'mulher', 'assedio', 'discriminacao', 'falso',
                                                         'venda', 'confidencial', 'outro')),
    nota         varchar(500),
    criada_em    timestamptz   not null,
    primary key (denuncia_id, conta_id)
);

-- O que cada pessoa denunciou e não vê mais (o mural, a conversa, a busca, o perfil e os avisos respeitam).
create table comunidade_oculto_para (
    conta_id   bigint       not null references portal_conta (id) on delete cascade,
    alvo       varchar(10)  not null check (alvo in ('POST', 'RESPOSTA', 'PERFIL')),
    alvo_id    bigint       not null,
    criado_em  timestamptz  not null,
    primary key (conta_id, alvo, alvo_id)
);

-- A contestação do autor de uma remoção (uma por denúncia), decidida pela equipe em até 24h.
create table comunidade_contestacao (
    id               bigint         generated always as identity primary key,
    denuncia_id      bigint         not null unique references comunidade_denuncia (id) on delete cascade,
    argumento        varchar(1000)  not null check (length(argumento) > 0),
    criada_em        timestamptz    not null,
    situacao         varchar(10)    not null default 'ABERTA' check (situacao in ('ABERTA', 'RESTAURADO', 'MANTIDO')),
    decidida_em      timestamptz,
    decidida_por_id  bigint         references usuario (id) on delete set null,
    decidida_por     varchar(120),
    check ((situacao = 'ABERTA') = (decidida_em is null))
);

create index ix_comunidade_contestacao_aberta on comunidade_contestacao (criada_em) where situacao = 'ABERTA';

-- O plantão das denúncias graves: os e-mails (de usuários do painel) que recebem o aviso na hora.
create table comunidade_plantao (
    id                int           primary key check (id = 1),
    titular_email     varchar(254),
    substituta_email  varchar(254),
    alterado_em       timestamptz,
    alterado_por      varchar(120)
);

insert into comunidade_plantao (id) values (1);

-- O e-mail ao plantão entra no histórico de e-mails.
alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in (
    'CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA', 'LOJA',
    'COMUNIDADE'));
