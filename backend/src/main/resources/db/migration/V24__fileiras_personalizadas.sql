-- As fileiras personalizadas da home do portal: o nome (com {nome}, cada líder vê o próprio primeiro
-- nome), uma frase opcional embaixo, o estilo (numerada: o número grande ao lado do cartaz, como no
-- Top 10, até 10 conteúdos) e os conteúdos escolhidos, na ordem. Elas vivem dentro da home: entram na lista
-- de fileiras como FILEIRA:{id} e saem do banco quando a home é salva sem elas.
create table conteudo_fileira (
    id            bigserial    primary key,
    nome          varchar(80)  not null,
    frase         varchar(160) not null default '',
    numerada      boolean      not null default false,
    criado_em     timestamptz  not null,
    atualizado_em timestamptz  not null
);

-- A chave é a posição, como o Hibernate grava uma lista ordenada (ver V23); o conteúdo não se repete na
-- fileira, conferido no fim da transação.
create table conteudo_da_fileira (
    fileira_id bigint  not null references conteudo_fileira (id) on delete cascade,
    conteudo_id   bigint  not null references conteudo (id) on delete cascade,
    ordem      integer not null,
    primary key (fileira_id, ordem),
    constraint uq_conteudo_da_fileira unique (fileira_id, conteudo_id) deferrable initially deferred
);
