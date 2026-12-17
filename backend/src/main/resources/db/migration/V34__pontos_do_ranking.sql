-- O ranking do Portal do Líder.
--
-- portal_ponto: um registro por conquista do líder (uma aula, um conteúdo, a 1ª aprovação de um módulo,
-- um certificado, uma semana no ritmo, um marco). O servidor calcula a partir do que já guarda (o tempo
-- assistido de cada aula, as tentativas corrigidas, os certificados emitidos e as semanas da Minha
-- jornada) e nunca apaga: ponto ganho não se perde. A referência diz qual conquista é ("feedback/a12",
-- "semana:2026-11-30"), e a chave única garante que a mesma conquista não conta duas vezes. O título e o
-- detalhe ficam como estavam no dia, como no certificado. O mês do ranking é o do ganho_em, em Brasília.
--
-- portal_conta.nome_no_ranking: o líder escolheu mostrar o nome no Top 10 (começa desligado: até ligar,
-- aparece como "Líder da <empresa>"). pontos_conferidos_em: a última vez que o servidor conferiu os
-- pontos da conta (o agendador confere de novo quem teve atividade depois disso).
--
-- empresa.ranking_ligado: os líderes da empresa veem o Top 10 e a posição. Começa desligado: a equipe do
-- painel liga quando o cliente aceitar. Desligado, eles veem só os próprios pontos e créditos.
create table portal_ponto (
    id                 bigint generated always as identity primary key,
    conta_id           bigint       not null references portal_conta (id) on delete cascade,
    tipo               varchar(20)  not null
                       check (tipo in ('SEMANA', 'MARCO', 'CERTIFICADO', 'CONTEUDO', 'AVALIACAO', 'AULA')),
    referencia         varchar(200) not null,
    pontos             int          not null check (pontos >= 0),
    ganho_em           timestamptz  not null,
    registrado_em      timestamptz  not null,
    titulo             varchar(200) not null,
    detalhe            varchar(200),
    aula_numero        int,
    aulas_no_conteudo  int,
    unique (conta_id, tipo, referencia)
);

create index ix_portal_ponto_mes on portal_ponto (ganho_em, conta_id);

alter table portal_conta
    add column nome_no_ranking boolean not null default false,
    add column pontos_conferidos_em timestamptz;

alter table empresa add column ranking_ligado boolean not null default false;
