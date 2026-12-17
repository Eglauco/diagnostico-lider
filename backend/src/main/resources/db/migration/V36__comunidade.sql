-- =====================================================================
-- A Comunidade do Portal do Líder (fase A): o mural de conversas, as respostas em dois níveis, o "Ajudou"
-- e o "Apoio", seguir conversas e conteúdos e o perfil de cada líder. Uma comunidade por empresa
-- ("empresa-<id>") e a aberta ("aberta"), para os líderes sem empresa: as conversas nunca se misturam. A
-- empresa do líder é a do diagnóstico mais recente que vale (como no ranking); o líder muda de comunidade
-- quando muda de empresa, e cada post fica na comunidade em que foi escrito.
--
-- busca: o texto sem acentos, em minúsculas e só com letras, números e espaços, para achar com LIKE (o
-- nome de quem escreveu entra junto). Denúncias, perguntas ao mentor e o ritual semanal vêm nas próximas fases.
-- =====================================================================

-- O líder na comunidade: nasce no primeiro acesso. codigo: o endereço do perfil (o nome sem acento e 4
-- letras ao acaso, "juliana-rocha-k3f9"). aceitou_regras_em: antes disso, só lê. temas: o "Pergunte-me
-- sobre" (JSON, até 5); trajetoria: os cargos (JSON: cargo, inicio, fim, detalhe). momento: o momento de
-- liderança que o próprio líder declara (nunca a faixa do diagnóstico).
create table comunidade_membro (
    conta_id              bigint        primary key references portal_conta (id) on delete cascade,
    codigo                varchar(60)   not null unique check (codigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    comunidade            varchar(24)   not null check (comunidade = 'aberta' or comunidade ~ '^empresa-[0-9]+$'),
    aceitou_regras_em     timestamptz,
    linha                 varchar(120)  not null default '',
    sobre                 varchar(1000) not null default '',
    temas                 text          not null default '[]',
    trajetoria            text          not null default '[]',
    momento               varchar(12)   check (momento in ('primeira', 'lideres', 'gerencia', 'transicao')),
    mostrar_certificados  boolean       not null default false,
    busca                 text          not null default '',
    criado_em             timestamptz   not null,
    atualizado_em         timestamptz   not null
);

create index ix_comunidade_membro_comunidade on comunidade_membro (comunidade, aceitou_regras_em);

-- Um post do mural. tipo: CONVERSA (de um líder) ou RITUAL (da própria comunidade, sem autor). conteudo:
-- o endereço do conteúdo de que o post fala (opcional). respostas, ajudou e apoio: as contagens que o mural
-- mostra (recontadas a cada mudança). ultima_atividade_em: a última resposta (ou a criação). oculto_em: a
-- moderação tirou o post do ar; apagado_em: o autor apagou. Os dois somem para todos.
create table comunidade_post (
    id                   bigint        generated always as identity primary key,
    comunidade           varchar(24)   not null check (comunidade = 'aberta' or comunidade ~ '^empresa-[0-9]+$'),
    autor_id             bigint        references portal_conta (id) on delete cascade,
    tipo                 varchar(10)   not null check (tipo in ('CONVERSA', 'RITUAL')),
    texto                varchar(3000) not null check (length(texto) > 0),
    conteudo             varchar(120),
    fixado               boolean       not null default false,
    criado_em            timestamptz   not null,
    editado_em           timestamptz,
    ultima_atividade_em  timestamptz   not null,
    respostas            int           not null default 0 check (respostas >= 0),
    ajudou               int           not null default 0 check (ajudou >= 0),
    apoio                int           not null default 0 check (apoio >= 0),
    oculto_em            timestamptz,
    oculto_por           varchar(20)   check (oculto_por in ('DENUNCIA', 'EQUIPE')),
    apagado_em           timestamptz,
    busca                text          not null default '',
    check ((tipo = 'RITUAL') = (autor_id is null)),
    check ((oculto_em is null) = (oculto_por is null))
);

create index ix_comunidade_post_mural on comunidade_post (comunidade, criado_em desc, id desc);
create index ix_comunidade_post_autor on comunidade_post (autor_id, criado_em desc);
create index ix_comunidade_post_conteudo on comunidade_post (comunidade, conteudo, criado_em desc) where conteudo is not null;
create index ix_comunidade_post_fixado on comunidade_post (comunidade) where fixado;

-- Uma resposta: no post (pai_id nulo) ou numa resposta do primeiro nível (só dois níveis: responder a uma
-- resposta do segundo nível entra no mesmo fio). Apagar a resposta de cima tira o fio inteiro.
create table comunidade_resposta (
    id          bigint        generated always as identity primary key,
    post_id     bigint        not null references comunidade_post (id) on delete cascade,
    pai_id      bigint        references comunidade_resposta (id) on delete cascade,
    autor_id    bigint        not null references portal_conta (id) on delete cascade,
    texto       varchar(2000) not null check (length(texto) > 0),
    criado_em   timestamptz   not null,
    ajudou      int           not null default 0 check (ajudou >= 0),
    oculto_em   timestamptz,
    oculto_por  varchar(20)   check (oculto_por in ('DENUNCIA', 'EQUIPE')),
    apagado_em  timestamptz,
    busca       text          not null default '',
    check (pai_id is null or pai_id <> id),
    check ((oculto_em is null) = (oculto_por is null))
);

create index ix_comunidade_resposta_post on comunidade_resposta (post_id, criado_em, id);
create index ix_comunidade_resposta_autor on comunidade_resposta (autor_id, criado_em desc);
create index ix_comunidade_resposta_pai on comunidade_resposta (pai_id) where pai_id is not null;

-- As reações: uma por pessoa e alvo. "Apoio" no ritual da comunidade; "Ajudou" nas conversas e nas respostas.
create table comunidade_reacao (
    conta_id   bigint       not null references portal_conta (id) on delete cascade,
    alvo       varchar(10)  not null check (alvo in ('POST', 'RESPOSTA')),
    alvo_id    bigint       not null,
    tipo       varchar(10)  not null check (tipo in ('AJUDOU', 'APOIO')),
    criado_em  timestamptz  not null,
    primary key (conta_id, alvo, alvo_id),
    check (alvo = 'POST' or tipo = 'AJUDOU')
);

create index ix_comunidade_reacao_alvo on comunidade_reacao (alvo, alvo_id);
create index ix_comunidade_reacao_quando on comunidade_reacao (conta_id, criado_em desc);

-- As conversas que cada um segue (quem escreve e quem responde seguem sozinhos): o sino avisa as respostas.
create table comunidade_seguindo (
    conta_id  bigint       not null references portal_conta (id) on delete cascade,
    post_id   bigint       not null references comunidade_post (id) on delete cascade,
    desde     timestamptz  not null,
    primary key (conta_id, post_id)
);

create index ix_comunidade_seguindo_post on comunidade_seguindo (post_id);

-- Os conteúdos que cada um segue: o sino avisa as conversas novas sobre eles, na comunidade da pessoa.
create table comunidade_conteudo_seguido (
    conta_id  bigint        not null references portal_conta (id) on delete cascade,
    conteudo  varchar(120)  not null,
    desde     timestamptz   not null,
    primary key (conta_id, conteudo)
);

create index ix_comunidade_conteudo_seguido on comunidade_conteudo_seguido (conteudo);

-- As sugestões de conteúdo do mural que a pessoa pediu para não ver mais ("Não sugerir").
create table comunidade_sugestao_dispensada (
    conta_id  bigint        not null references portal_conta (id) on delete cascade,
    conteudo  varchar(120)  not null,
    em        timestamptz   not null,
    primary key (conta_id, conteudo)
);

-- O sino avisa as respostas nas conversas da pessoa e nas que ela segue, e as conversas novas nos conteúdos que ela segue.
alter table portal_aviso drop constraint portal_aviso_tipo_check;
alter table portal_aviso add constraint portal_aviso_tipo_check check (tipo in ('CERTIFICADO', 'INDICACAO', 'ESTREIA',
    'REVISAO', 'CHECK_IN', 'MEDIR', 'MARCO', 'SEMANA', 'NOVIDADE', 'NOVO_MODULO', 'EM_BREVE', 'LOJA', 'COMUNIDADE'));
