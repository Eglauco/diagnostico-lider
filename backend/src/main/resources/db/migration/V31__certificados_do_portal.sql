-- =====================================================================
-- Os certificados do Portal do Líder: um por conta e conteúdo. A pessoa ganha o certificado quando
-- conclui o conteúdo e tira 7,0 ou mais na melhor tentativa de cada módulo com avaliação; ele é
-- emitido (ganha o código) na primeira vez que ela abre. O código é a chave da verificação pública
-- (/certificado/{código}, sem login). O resto é o retrato da emissão: o certificado continua igual
-- mesmo se o conteúdo mudar ou sair do ar. Some só com a conta.
-- =====================================================================

create table portal_certificado (
    id            bigserial     primary key,
    codigo        varchar(16)   not null unique,
    conta_id      bigint        not null references portal_conta (id) on delete cascade,
    conteudo      varchar(120)  not null,
    -- O nome que sai no certificado (o da conta na emissão; a pessoa pode corrigir).
    nome          varchar(120)  not null,
    conteudo_nome varchar(200)  not null,
    categoria     varchar(80)   not null,
    -- Um mentor por linha.
    mentores      varchar(1000) not null default '',
    -- A carga horária: a duração somada das aulas, em segundos (0: o conteúdo não tinha a duração).
    segundos      integer       not null check (segundos >= 0),
    -- Se o conteúdo tinha avaliação: o certificado diz que a pessoa foi aprovada nelas.
    avaliado      boolean       not null,
    -- Quando cumpriu tudo: a conclusão do conteúdo ou a primeira nota 7,0 do último módulo, o que veio depois.
    concluido_em  timestamptz   not null,
    emitido_em    timestamptz   not null,
    unique (conta_id, conteudo)
);

-- O nome que a pessoa escolheu para os certificados (nulo: o nome da conta). Fica na conta, e não só
-- nos certificados, para valer também quando ela corrige antes de abrir o primeiro.
alter table portal_conta add column nome_no_certificado varchar(120);
