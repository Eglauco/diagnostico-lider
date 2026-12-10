-- =====================================================================
-- As tentativas das avaliações dos módulos no Portal do Líder, para a aba Avaliações do painel de
-- cada líder (Portal do Gestor e painel). Cada vez que o líder termina uma avaliação, o servidor
-- corrige com o gabarito do conteúdo e guarda a tentativa inteira: a nota, o tempo, o aparelho e a
-- resposta de cada pergunta. Refazer cria outra tentativa; nenhuma é apagada (só com a conta).
-- =====================================================================

create table portal_tentativa (
    id           bigserial    primary key,
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    -- O id que o portal gera para a tentativa: mandar de novo (a rede caiu antes da resposta) não duplica.
    chave        uuid         not null,
    conteudo     varchar(120) not null,
    modulo       integer      not null check (modulo >= 1),
    iniciada_em  timestamptz  not null,
    terminada_em timestamptz  not null,
    acertos      integer      not null check (acertos >= 0),
    total        integer      not null check (total >= 1 and acertos <= total),
    aparelho     varchar(10)  not null check (aparelho in ('CELULAR', 'COMPUTADOR')),
    -- As respostas na ordem das perguntas, em JSON:
    -- [{"pergunta":"p12","alternativa":"q40","certa":true,"segundos":14}, ...]
    respostas    text         not null,
    unique (conta_id, chave)
);
create index ix_portal_tentativa_conta on portal_tentativa (conta_id, terminada_em);
