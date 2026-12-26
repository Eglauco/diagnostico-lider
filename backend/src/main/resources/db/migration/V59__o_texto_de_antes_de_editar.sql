-- Mensagens entre líderes: o que faltava para uma denúncia ter prova, achado na revisão de 23/12/2026.
--
-- O texto de antes de uma edição. Uma mensagem pode ser corrigida por 15 minutos: sem isto, bastava trocar o texto depois de a
-- pessoa ler. Como o texto de uma mensagem apagada, ele fica 14 dias, cifrado, só para uma denúncia, e depois sai
-- (AgendadorDasMensagens). Ninguém o vê na conversa. Sai junto quando a conversa sai.
create table mensagem_antes (
    conversa_id   bigint       not null,
    seq           bigint       not null,
    numero        int          not null,
    texto         bytea        not null,
    trocada_em    timestamptz  not null,
    guardada_ate  timestamptz  not null,
    primary key (conversa_id, seq, numero),
    foreign key (conversa_id, seq) references mensagem (conversa_id, seq) on delete cascade
);
create index ix_mensagem_antes_guardada on mensagem_antes (guardada_ate);

comment on column mensagem_antes.texto is 'Cifrado como mensagem.texto (a mesma chave e o mesmo contexto). Sai em guardada_ate.';

-- Os números do painel contam as mensagens da semana e do mês pela data.
create index ix_mensagem_criada on mensagem (criada_em);
