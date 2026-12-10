-- =====================================================================
-- Os conteúdos do Portal do Líder, cadastrados no painel: trilhas (módulos com aulas) e palestras (um
-- vídeo só), com mentores, materiais de apoio, perguntas no fim de cada módulo e a missão prática
-- da trilha. As imagens e os materiais ficam no armazenamento (S3) com nome versionado; os vídeos,
-- no Vimeo (o id e, no vídeo não listado, o hash do link). O portal só mostra o que foi publicado
-- (e o que está "em breve", sem os vídeos).
--
-- Listas curtas (temas, clima, faixas, prêmios) ficam num texto com um item por linha.
-- =====================================================================

create table conteudo_mentor (
    id            bigserial    primary key,
    nome          varchar(120) not null,
    mini_bio      varchar(400) not null default '',
    foto_versao   integer      not null default 0,
    foto_largura  integer,
    foto_altura   integer,
    foto_foco_x   integer      not null default 50,
    foto_foco_y   integer      not null default 50,
    criado_em     timestamptz  not null,
    atualizado_em timestamptz  not null
);

create table conteudo (
    id              bigserial    primary key,
    -- O endereço no portal (/portal-lider?t=slug): não muda depois de publicado.
    slug            varchar(80)  not null unique,
    tipo            varchar(10)  not null check (tipo in ('TRILHA', 'PALESTRA')),
    nome            varchar(120) not null,
    resumo          varchar(600) not null default '',
    estado          varchar(10)  not null default 'RASCUNHO' check (estado in ('RASCUNHO', 'PUBLICADO', 'EM_BREVE')),
    -- "Em breve": a data de estreia que o portal mostra.
    estreia         date,
    publicado_em    timestamptz,
    ano             integer      not null,
    nivel           integer      not null default 1 check (nivel between 1 and 3),
    temas           varchar(2000) not null default '',
    clima           varchar(2000) not null default '',
    faixas          varchar(2000) not null default '',
    premios         varchar(2000) not null default '',
    selo            varchar(12)  check (selo in ('NOVIDADE', 'NOVO_MODULO')),
    original        boolean      not null default false,
    -- De 0 a 100: ordena o Top 10 enquanto o portal não mede quem assiste.
    popularidade    integer      not null default 50 check (popularidade between 0 and 100),
    -- O desafio prático da trilha: o líder faz com o time e conta como foi.
    missao          varchar(600) not null default '',
    capa_versao     integer      not null default 0,
    capa_largura    integer,
    capa_altura     integer,
    capa_foco_x     integer      not null default 50,
    capa_foco_y     integer      not null default 50,
    -- O trailer: alguns segundos que tocam sem som no destaque e na prévia.
    trailer_vimeo   varchar(20),
    trailer_hash    varchar(20),
    -- Do catálogo de exemplo (a foto do Unsplash e o vídeo do Pexels), até trocar pelos de vocês.
    capa_exemplo    varchar(80),
    trailer_exemplo varchar(120),
    criado_em       timestamptz  not null,
    atualizado_em   timestamptz  not null,
    atualizado_por  varchar(254)
);
create index ix_conteudo_estado on conteudo (estado);

create table conteudo_do_mentor (
    conteudo_id  bigint   not null references conteudo (id) on delete cascade,
    mentor_id bigint   not null references conteudo_mentor (id) on delete restrict,
    ordem     integer  not null,
    primary key (conteudo_id, mentor_id)
);

create table conteudo_modulo (
    id       bigserial    primary key,
    conteudo_id bigint       not null references conteudo (id) on delete cascade,
    ordem    integer      not null,
    nome     varchar(120) not null
);
create index ix_conteudo_modulo on conteudo_modulo (conteudo_id, ordem);

create table conteudo_aula (
    id         bigserial    primary key,
    modulo_id  bigint       not null references conteudo_modulo (id) on delete cascade,
    ordem      integer      not null,
    nome       varchar(120) not null,
    resumo     varchar(400) not null default '',
    vimeo_id   varchar(20),
    vimeo_hash varchar(20),
    segundos   integer      not null default 0 check (segundos >= 0),
    -- A imagem do vídeo que o Vimeo devolve (vale até a aula ter uma foto própria).
    miniatura  varchar(500)
);
create index ix_conteudo_aula on conteudo_aula (modulo_id, ordem);

create table conteudo_material (
    id        bigserial    primary key,
    aula_id   bigint       not null references conteudo_aula (id) on delete cascade,
    ordem     integer      not null,
    nome      varchar(120) not null,
    arquivo   varchar(200) not null,
    tipo      varchar(120) not null,
    bytes     integer      not null,
    criado_em timestamptz  not null
);
create index ix_conteudo_material on conteudo_material (aula_id, ordem);

create table conteudo_pergunta (
    id         bigserial    primary key,
    modulo_id  bigint       not null references conteudo_modulo (id) on delete cascade,
    ordem      integer      not null,
    enunciado  varchar(400) not null,
    explicacao varchar(600) not null default ''
);
create index ix_conteudo_pergunta on conteudo_pergunta (modulo_id, ordem);

create table conteudo_alternativa (
    id          bigserial    primary key,
    pergunta_id bigint       not null references conteudo_pergunta (id) on delete cascade,
    ordem       integer      not null,
    texto       varchar(240) not null,
    correta     boolean      not null default false
);
create index ix_conteudo_alternativa on conteudo_alternativa (pergunta_id, ordem);

-- As coleções da home ("Rota da Ascensão"): uma seleção de conteúdos, na ordem escolhida.
create table conteudo_colecao (
    id            bigserial    primary key,
    slug          varchar(80)  not null unique,
    nome          varchar(80)  not null,
    nome_de_cima  varchar(40)  not null default '',
    nome_de_baixo varchar(40)  not null default '',
    descricao     varchar(400) not null default '',
    publicada     boolean      not null default false,
    criado_em     timestamptz  not null,
    atualizado_em timestamptz  not null
);

create table conteudo_da_colecao (
    colecao_id bigint   not null references conteudo_colecao (id) on delete cascade,
    conteudo_id   bigint   not null references conteudo (id) on delete cascade,
    ordem      integer  not null,
    primary key (colecao_id, conteudo_id)
);

-- A home do portal (uma linha só): o destaque do topo e as fileiras, na ordem, uma por linha
-- (CONTINUAR, INDICADOS, TOP10, NOVIDADES, MINHA_LISTA, TRILHAS, PALESTRAS, COLECAO:slug, TEMA:nome).
create table conteudo_vitrine (
    id             integer      primary key check (id = 1),
    destaque_id    bigint       references conteudo (id) on delete set null,
    destaque_frase varchar(200) not null default '',
    fileiras       varchar(2000) not null,
    atualizado_em  timestamptz  not null
);
insert into conteudo_vitrine (id, fileiras, atualizado_em)
values (1, E'CONTINUAR\nINDICADOS\nTOP10\nNOVIDADES\nMINHA_LISTA\nTRILHAS\nPALESTRAS', now());
