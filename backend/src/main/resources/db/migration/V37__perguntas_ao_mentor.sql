-- =====================================================================
-- Perguntas ao mentor (fase B da Comunidade). A pergunta é de uma aula (o conteúdo pelo endereço e a aula pelo id
-- que o portal usa, "a" + id) e fica na aula, sem nome e sem empresa: todos que assistem a aula veem, de qualquer
-- comunidade. Quem pergunta é um líder que aceitou os combinados da comunidade (comunidade: a dele na hora, para a
-- equipe saber de onde veio). A equipe do painel responde em nome do mentor do conteúdo; uma resposta pode cobrir
-- várias perguntas parecidas da mesma aula. Sem prazo de resposta prometido.
-- =====================================================================

-- A resposta do mentor: o texto, quando saiu e quem da equipe respondeu (o id e o nome, como no histórico da Store;
-- o id vira nulo se o usuário sair do painel). conteudo e aula: a aula das perguntas que ela responde.
create table comunidade_resposta_do_mentor (
    id                 bigint         generated always as identity primary key,
    conteudo           varchar(120)   not null,
    aula               varchar(40)    not null,
    texto              varchar(4000)  not null check (length(texto) > 0),
    respondida_em      timestamptz    not null,
    respondida_por_id  bigint         references usuario (id) on delete set null,
    respondida_por     varchar(120),
    editada_em         timestamptz,
    editada_por        varchar(120)
);

create index ix_comunidade_resposta_do_mentor_quando on comunidade_resposta_do_mentor (respondida_em desc, id desc);

-- A pergunta: até 600 caracteres e, se a pessoa quis, o ponto do vídeo em segundos. eu_tambem: quantos marcaram
-- "Eu também" (recontado a cada mudança). resposta_id: a resposta do mentor (nula: ainda sem resposta).
-- apagada_em: quem perguntou apagou (só sem resposta). busca: o texto normalizado (sem acentos, minúsculas).
create table comunidade_pergunta (
    id           bigint        generated always as identity primary key,
    conta_id     bigint        not null references portal_conta (id) on delete cascade,
    comunidade   varchar(24)   not null check (comunidade = 'aberta' or comunidade ~ '^empresa-[0-9]+$'),
    conteudo     varchar(120)  not null,
    aula         varchar(40)   not null,
    texto        varchar(600)  not null check (length(texto) > 0),
    no_video     int           check (no_video >= 0),
    criado_em    timestamptz   not null,
    eu_tambem    int           not null default 0 check (eu_tambem >= 0),
    resposta_id  bigint        references comunidade_resposta_do_mentor (id) on delete set null,
    apagada_em   timestamptz,
    busca        text          not null default ''
);

create index ix_comunidade_pergunta_aula on comunidade_pergunta (conteudo, aula, criado_em desc) where apagada_em is null;
create index ix_comunidade_pergunta_conta on comunidade_pergunta (conta_id, criado_em desc);
create index ix_comunidade_pergunta_aberta on comunidade_pergunta (criado_em) where resposta_id is null and apagada_em is null;
create index ix_comunidade_pergunta_resposta on comunidade_pergunta (resposta_id) where resposta_id is not null;

-- "Eu também": um por conta e pergunta (nunca na sua). Quem marcou recebe o aviso quando o mentor responder.
create table comunidade_pergunta_eu_tambem (
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    pergunta_id  bigint       not null references comunidade_pergunta (id) on delete cascade,
    criado_em    timestamptz  not null,
    primary key (conta_id, pergunta_id)
);

create index ix_comunidade_pergunta_eu_tambem on comunidade_pergunta_eu_tambem (pergunta_id);
