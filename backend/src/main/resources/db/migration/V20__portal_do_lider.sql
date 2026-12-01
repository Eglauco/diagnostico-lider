-- =====================================================================
-- Portal do Líder: a conta de quem fez o diagnóstico, dos gestores das empresas e da equipe do
-- painel, com e-mail e senha. Uma conta por e-mail (a mesma senha entra na página do RH). O primeiro
-- acesso e o "esqueci a senha" pedem um código de 6 dígitos que chega no e-mail.
-- =====================================================================

create table portal_conta (
    id             bigserial    primary key,
    email          varchar(254) not null unique,
    nome           varchar(120) not null,
    senha_hash     varchar(100) not null,
    criada_em      timestamptz  not null,
    -- Trocar a senha encerra os aparelhos conectados antes dela.
    credenciais_em timestamptz  not null,
    ultimo_acesso  timestamptz,
    ativa          boolean      not null default true
);

-- Códigos de 6 dígitos (vale 10 minutos, 5 tentativas, uma vez). Só o hash fica no banco.
create table portal_codigo (
    id          bigserial    primary key,
    email       varchar(254) not null,
    finalidade  varchar(10)  not null check (finalidade in ('CADASTRO', 'SENHA')),
    codigo_hash varchar(64)  not null,
    criado_em   timestamptz  not null,
    expira_em   timestamptz  not null,
    tentativas  integer      not null default 0,
    usado_em    timestamptz
);
create index ix_portal_codigo_email on portal_codigo (email, finalidade, criado_em desc);

-- Aparelhos conectados (30 dias desde o último uso). Fica no banco: publicar uma versão nova não
-- desconecta ninguém.
create table portal_acesso (
    id           bigserial    primary key,
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    token_hash   varchar(64)  not null unique,
    criado_em    timestamptz  not null,
    usado_em     timestamptz  not null,
    expira_em    timestamptz  not null,
    encerrado_em timestamptz,
    aparelho     varchar(120)
);
create index ix_portal_acesso_conta on portal_acesso (conta_id);

-- O que a pessoa faz no portal (Minha lista, avaliações, onde parou e lembretes), no formato do
-- front. Acompanha a pessoa em qualquer aparelho.
create table portal_estado (
    conta_id      bigint         primary key references portal_conta (id) on delete cascade,
    dados         varchar(65536) not null,
    atualizado_em timestamptz    not null
);

-- O e-mail do código entra no histórico de e-mails como os outros.
alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in (
    'CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL'));
