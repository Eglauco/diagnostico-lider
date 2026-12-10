-- Os temas do portal, antes fixos no código: o painel cria, renomeia e apaga.
--   dimensao: o código da dimensão do diagnóstico que o tema trabalha (DIRECAO, DESENVOLVIMENTO,
--     VISIBILIDADE) ou nulo. Os conteúdos dos temas da dimensão mais fraca do líder vão para a fileira
--     "Porque o seu diagnóstico mostrou".
--   nome_na_home: o título da fileira do tema na home (vazio: o nome do tema).
-- Os conteúdos guardam os nomes (conteudo.temas, um por linha) e a home guarda TEMA:{nome}: renomear e
-- apagar um tema atualizam os dois na mesma transação.
create table conteudo_tema (
    id            bigserial   primary key,
    nome          varchar(40) not null,
    nome_na_home  varchar(80) not null default '',
    dimensao      varchar(30),
    criado_em     timestamptz not null,
    atualizado_em timestamptz not null
);

create unique index uq_conteudo_tema_nome on conteudo_tema (lower(nome));

-- Os oito que eram fixos, com a dimensão e os títulos de fileira que o portal usava.
insert into conteudo_tema (nome, nome_na_home, dimensao, criado_em, atualizado_em) values
    ('Carreira', 'Carreira: as próximas cadeiras', 'DIRECAO', now(), now()),
    ('Estratégia', '', 'DIRECAO', now(), now()),
    ('Autoconhecimento', '', 'DESENVOLVIMENTO', now(), now()),
    ('Gestão de pessoas', '', 'DESENVOLVIMENTO', now(), now()),
    ('Produtividade', '', 'DESENVOLVIMENTO', now(), now()),
    ('Comunicação', 'Conversas que todo líder precisa ter', 'VISIBILIDADE', now(), now()),
    ('Influência', '', 'VISIBILIDADE', now(), now()),
    ('Visibilidade', '', 'VISIBILIDADE', now(), now());

-- Outro nome já usado num conteúdo entra também, sem dimensão: nada some do portal.
insert into conteudo_tema (nome, criado_em, atualizado_em)
select distinct on (lower(t.nome)) t.nome, now(), now()
from (select left(btrim(x), 40) as nome from conteudo, regexp_split_to_table(conteudo.temas, E'\n') as x) t
where t.nome <> '' and not exists (select 1 from conteudo_tema e where lower(e.nome) = lower(t.nome))
order by lower(t.nome), t.nome;
