-- =====================================================================
-- As notificações push do app Liderança Adulta (22/12/2026).
--
-- O push não é outro aviso: é o aviso do sino (portal_aviso) entregue no aparelho. Por isso não há uma fila escrita por
-- quem cria o aviso: a cada poucos segundos, o servidor olha os avisos recentes de quem tem aparelho ligado e guarda aqui
-- o que decidiu para cada um. Assim, o que já foi lido, removido ou visto no sino não toca o celular, o "Lembrar amanhã"
-- toca na hora em que volta, e o que nasceu de madrugada espera a manhã.
--
-- portal_push_aparelho: o endereço do push (token) de cada aparelho. Vale enquanto o acesso daquele aparelho valer
--   (acesso_id): sair, trocar a senha ou excluir a conta para o push sem mais nenhum passo.
-- portal_push: a decisão sobre um aviso num aparelho (única por aviso, aparelho e hora do aviso: o adiado toca de novo).
-- portal_aviso.adiado_em: a pessoa pediu para lembrar depois (o push do lembrete sai mesmo dos avisos que só ficam no sino).
-- portal_preferencia.push_sem: os assuntos que a pessoa desligou no celular ("COMUNIDADE,LOJA").
-- =====================================================================

create table portal_push_aparelho (
    id           bigserial    primary key,
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    acesso_id    bigint       not null references portal_acesso (id) on delete cascade,
    token        varchar(200) not null unique,
    plataforma   varchar(10)  not null check (plataforma in ('ios', 'android')),
    -- O fuso do aparelho: o horário de silêncio é o de onde a pessoa está.
    fuso         varchar(60)  not null,
    versao       varchar(20),
    -- Só os avisos que chegam depois disto tocam o aparelho (entrar no app não despeja os antigos).
    ativado_em   timestamptz  not null,
    visto_em     timestamptz  not null,
    desligado_em timestamptz,
    motivo       varchar(40)
);

create index ix_portal_push_aparelho_conta on portal_push_aparelho (conta_id) where desligado_em is null;
create index ix_portal_push_aparelho_acesso on portal_push_aparelho (acesso_id);

create table portal_push (
    id           bigserial    primary key,
    aviso_id     bigint       not null references portal_aviso (id) on delete cascade,
    aparelho_id  bigint       not null references portal_push_aparelho (id) on delete cascade,
    quando       timestamptz  not null,
    -- ENVIADO: o serviço da Expo aceitou; ENTREGUE: a Apple ou o Google aceitou (o recibo); DISPENSADO: não era para tocar.
    situacao     varchar(12)  not null check (situacao in ('PENDENTE', 'ENVIADO', 'ENTREGUE', 'FALHOU', 'DISPENSADO')),
    motivo       varchar(200),
    canal        varchar(20),
    titulo       varchar(200),
    texto        varchar(600),
    url          varchar(500),
    -- Um push só no lugar de vários ("Você tem 5 avisos novos").
    resumo       boolean      not null default false,
    tentativas   integer      not null default 0,
    proxima_em   timestamptz  not null,
    ticket       varchar(80),
    criado_em    timestamptz  not null,
    enviado_em   timestamptz,
    conferido_em timestamptz,
    unique (aviso_id, aparelho_id, quando)
);

create index ix_portal_push_pendente on portal_push (proxima_em, id) where situacao = 'PENDENTE';
create index ix_portal_push_recibo on portal_push (enviado_em) where situacao = 'ENVIADO' and conferido_em is null;
create index ix_portal_push_aparelho on portal_push (aparelho_id, criado_em);

alter table portal_aviso add column adiado_em timestamptz;
alter table portal_preferencia add column push_sem varchar(200) not null default '';

comment on table portal_push_aparelho is
    'Os aparelhos que recebem push no app Liderança Adulta (o token do serviço da Expo). Valem enquanto o acesso deles valer.';
comment on table portal_push is
    'O que o push decidiu para cada aviso do sino em cada aparelho. A faxina apaga depois de 30 dias.';
comment on column portal_aviso.adiado_em is 'Quando a pessoa pediu "Lembrar amanhã" ou "na segunda" (nulo: nunca adiou).';
comment on column portal_preferencia.push_sem is 'Os assuntos que não tocam o celular, separados por vírgula ("COMUNIDADE,LOJA").';
