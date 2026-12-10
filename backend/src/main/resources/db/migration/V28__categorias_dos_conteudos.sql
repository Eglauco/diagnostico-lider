-- =====================================================================
-- As categorias dos conteúdos, antes o tipo fixo (trilha ou palestra): o painel cria, renomeia, ordena
-- e apaga. Todo conteúdo passa a ter a estrutura completa (módulos, aulas, materiais, avaliação no fim
-- de cada módulo e desafio prático); a categoria só agrupa.
--   nome:     um item ("Trilha"), na capa e nos detalhes do conteúdo.
--   plural:   o grupo ("Trilhas"), no menu, na página da categoria e na fileira da home.
--   slug:     o endereço da página no portal (/portal-lider/{slug}); não muda depois de criado.
--   pontos:   quanto vale, nas conquistas do líder, concluir um conteúdo da categoria.
--   no_menu:  se a categoria aparece no menu do portal (quando tem conteúdo à mostra).
--   posicao:  a ordem no menu, nas páginas e no painel.
-- A home guarda a fileira de uma categoria como CATEGORIA:{slug}.
-- =====================================================================

create table conteudo_categoria (
    id            bigserial    primary key,
    slug          varchar(40)  not null unique,
    nome          varchar(40)  not null,
    plural        varchar(40)  not null,
    descricao     varchar(240) not null default '',
    pontos        integer      not null default 100 check (pontos between 0 and 1000),
    no_menu       boolean      not null default true,
    posicao       integer      not null default 0,
    criado_em     timestamptz  not null,
    atualizado_em timestamptz  not null
);

create unique index uq_conteudo_categoria_nome on conteudo_categoria (lower(nome));
create unique index uq_conteudo_categoria_plural on conteudo_categoria (lower(plural));

-- As duas de antes, com os pontos que o portal já contava (trilha concluída 200, palestra vista até o fim 30).
insert into conteudo_categoria (slug, nome, plural, descricao, pontos, posicao, criado_em, atualizado_em) values
    ('trilhas', 'Trilha', 'Trilhas',
     'Módulos com aulas curtas, materiais de apoio, uma avaliação no fim de cada módulo e um desafio prático para fazer com o time.',
     200, 1, now(), now()),
    ('palestras', 'Palestra', 'Palestras',
     'Para assistir de uma vez, entre uma reunião e outra.',
     30, 2, now(), now());

alter table conteudo add column categoria_id bigint references conteudo_categoria (id) on delete restrict;

update conteudo
set categoria_id = (select k.id from conteudo_categoria k where k.slug = case when conteudo.tipo = 'PALESTRA' then 'palestras' else 'trilhas' end);

alter table conteudo alter column categoria_id set not null;
create index ix_conteudo_categoria on conteudo (categoria_id);
alter table conteudo drop column tipo;

-- A home: as fileiras fixas Trilhas e Palestras viram as fileiras dessas categorias, no mesmo lugar.
update conteudo_vitrine
set fileiras = (
    select string_agg(case f when 'TRILHAS' then 'CATEGORIA:trilhas' when 'PALESTRAS' then 'CATEGORIA:palestras' else f end, E'\n' order by n)
    from regexp_split_to_table(conteudo_vitrine.fileiras, E'\n') with ordinality as t(f, n)
);
