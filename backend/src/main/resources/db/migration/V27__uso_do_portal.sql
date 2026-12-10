-- =====================================================================
-- O uso do Portal do Líder, para a aba Desenvolvimento (Portal do Gestor e painel): o tempo
-- realmente assistido, as visitas e os conteúdos que o gestor indica a cada líder.
-- =====================================================================

-- O tempo assistido: enquanto o vídeo toca, o player avisa a cada 30 segundos (pular para a frente
-- não conta). Uma linha por conta, hora (o começo dela), conteúdo e aparelho; cada aviso soma.
create table portal_uso (
    conta_id bigint       not null references portal_conta (id) on delete cascade,
    hora     timestamptz  not null,
    conteudo    varchar(120) not null,
    aparelho varchar(10)  not null check (aparelho in ('CELULAR', 'COMPUTADOR')),
    segundos integer      not null check (segundos between 0 and 3600),
    primary key (conta_id, hora, conteudo, aparelho)
);

-- As visitas: do primeiro sinal (abrir o portal) ao último; 30 minutos sem sinal começam outra.
-- segundos: o tempo assistido dentro da visita.
create table portal_visita (
    id       bigserial   primary key,
    conta_id bigint      not null references portal_conta (id) on delete cascade,
    inicio   timestamptz not null,
    fim      timestamptz not null,
    aparelho varchar(10) not null check (aparelho in ('CELULAR', 'COMPUTADOR')),
    segundos integer     not null default 0 check (segundos >= 0)
);
create index ix_portal_visita_conta on portal_visita (conta_id, fim desc);

-- Os conteúdos que o gestor indicou a um líder da empresa. Pelo e-mail de quem respondeu o
-- diagnóstico: a indicação espera o líder criar a conta no portal.
create table portal_indicacao (
    id           bigserial    primary key,
    empresa_id   bigint       not null references empresa (id) on delete cascade,
    email        varchar(254) not null,
    conteudo        varchar(120) not null,
    indicada_por varchar(254) not null,
    indicada_em  timestamptz  not null,
    unique (empresa_id, email, conteudo)
);
create index ix_portal_indicacao_email on portal_indicacao (email);
