-- O Desenvolvimento dos líderes sem empresa no painel do administrador (aba do Diagnóstico Geral).

-- Cada líder sem empresa ganha um número preso ao e-mail: o papel do id do convite numa empresa (o ?lider= da
-- tela e as rotas de um líder). Quem chega depois ganha o seu na primeira vez que o painel lê a lista
-- (LideresSemEmpresa); os de hoje entram aqui, na ordem do primeiro diagnóstico.
create table lider_sem_empresa (
    id bigint generated always as identity primary key,
    email varchar(254) not null,
    criado_em timestamptz not null default now()
);

create unique index ux_lider_sem_empresa_email on lider_sem_empresa (lower(email));

insert into lider_sem_empresa (email, criado_em)
select lower(email), min(concluido_em)
from diagnostico
where status = 'CONCLUIDO' and empresa_id is null
group by lower(email)
order by min(concluido_em), lower(email);

-- O painel indica conteúdos aos líderes sem empresa: a indicação sem empresa. Sem empresa também vale uma
-- indicação por e-mail e conteúdo (nulls not distinct).
alter table portal_indicacao alter column empresa_id drop not null;

alter table portal_indicacao drop constraint portal_indicacao_empresa_id_email_conteudo_key;

alter table portal_indicacao add constraint portal_indicacao_empresa_id_email_conteudo_key
    unique nulls not distinct (empresa_id, email, conteudo);
