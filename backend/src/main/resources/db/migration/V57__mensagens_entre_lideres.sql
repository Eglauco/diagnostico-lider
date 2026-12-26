-- =====================================================================
-- As mensagens entre líderes (23/12/2026).
--
-- Duas pessoas, uma conversa. A primeira mensagem é um pedido: a outra pessoa aceita ou recusa, e quem pediu nunca fica
-- sabendo da recusa. O texto das mensagens, dos combinados e das respostas fica cifrado (AES-256-GCM, com a chave em
-- MENSAGENS_CHAVE, fora do banco): uma cópia do banco não mostra conversa nenhuma. A equipe não lê as conversas; numa
-- denúncia, lê só as mensagens que a pessoa escolheu (a cópia em mensagem_denunciada), e cada leitura fica registrada.
--
-- seq: a ordem das mensagens na conversa. versao: sobe a cada mudança que os dois veem (mensagem, edição, reação, combinado);
-- quem ficou fora do ar pede "o que mudou desde a versão N". As duas são dadas com a linha da conversa travada: não pulam nem
-- trocam de ordem. Ler não sobe a versão.
-- =====================================================================

-- As escolhas de cada pessoa. Sem linha (ou com ligadas nulo): ainda não escolheu.
create table mensagem_ajuste (
    conta_id         bigint       primary key references portal_conta (id) on delete cascade,
    ligadas          boolean,
    escolheu_em      timestamptz,
    mostrar_leitura  boolean      not null default false,
    texto_no_aviso   boolean      not null default false,
    por_email        boolean      not null default true,
    email_em         timestamptz,
    -- A moderação: não começa conversa nova até a equipe decidir (contida_em) ou não troca mensagens (suspensa_ate).
    contida_em       timestamptz,
    suspensa_ate     timestamptz,
    atualizado_em    timestamptz  not null
);

create table conversa (
    id                bigint       generated always as identity primary key,
    -- O par numa ordem só: dois toques ao mesmo tempo não criam duas conversas. Nulo: a conta foi excluída.
    conta_a           bigint       references portal_conta (id) on delete set null,
    conta_b           bigint       references portal_conta (id) on delete set null,
    iniciada_por      bigint       references portal_conta (id) on delete set null,
    situacao          varchar(10)  not null check (situacao in ('PEDIDO', 'ACEITA', 'RECUSADA')),
    -- De onde veio o pedido: o tema do perfil que a pessoa tocou ("Conversas difíceis") ou a conversa do mural.
    tema              varchar(60),
    post_id           bigint       references comunidade_post (id) on delete set null,
    ultima_seq        bigint       not null default 0,
    versao            bigint       not null default 0,
    -- Quem está atrás desta versão precisa recarregar a conversa (uma conta foi excluída).
    recarregar_desde  bigint       not null default 0,
    criada_em         timestamptz  not null,
    respondida_em     timestamptz,
    -- Quem pediu apagou o próprio pedido: ele some para os dois, e um novo só no dia seguinte.
    pedido_apagado_em timestamptz,
    ultima_em         timestamptz  not null,
    -- O número da conta que foi excluída, sem ligação com ela: uma denúncia ainda vale por 30 dias.
    saiu_conta        bigint,
    check (conta_a < conta_b),
    unique (conta_a, conta_b)
);
create index ix_conversa_b on conversa (conta_b);
create index ix_conversa_iniciada on conversa (iniciada_por, criada_em);
create index ix_conversa_post on conversa (post_id) where post_id is not null;

-- A conversa vista por cada um dos dois.
create table conversa_pessoa (
    conversa_id   bigint       not null references conversa (id) on delete cascade,
    conta_id      bigint       not null references portal_conta (id) on delete cascade,
    -- O endereço da conversa para esta pessoa: o código do perfil da outra (que muda se a conta da outra for excluída).
    outro_codigo  varchar(60)  not null,
    lida_ate      bigint       not null default 0,
    limpa_ate     bigint       not null default 0,
    nao_lida      boolean      not null default false,
    -- O que aconteceu sem ser uma mensagem: aceitou o meu pedido, ou respondeu aos dois olhares. Some ao abrir a conversa.
    novidade      varchar(10)  check (novidade in ('ACEITOU', 'OLHARES')),
    silenciada    boolean      not null default false,
    fixada_em     timestamptz,
    arquivada     boolean      not null default false,
    rascunho      bytea,
    primary key (conversa_id, conta_id),
    unique (conta_id, outro_codigo)
) with (fillfactor = 80);

create table mensagem (
    conversa_id   bigint       not null references conversa (id) on delete cascade,
    seq           bigint       not null,
    -- O id que o aparelho deu: mandar de novo devolve a mesma mensagem.
    chave         uuid         not null,
    -- Nulo: a conta de quem escreveu foi excluída (a mensagem já saiu para os dois).
    autor_id      bigint       references portal_conta (id) on delete set null,
    tipo          varchar(10)  not null check (tipo in ('TEXTO', 'TRECHO', 'COMBINADO', 'COMO_FOI', 'OLHARES')),
    texto         bytea,
    responde_seq  bigint,
    conteudo      varchar(120),
    aula          varchar(40),
    segundos      int          check (segundos >= 0),
    ligada_a      bigint,      -- o combinado ou os dois olhares desta mensagem
    criada_em     timestamptz  not null,
    editada_em    timestamptz,
    apagada_em    timestamptz,
    -- O texto de uma mensagem apagada fica até aqui, só para uma denúncia, e depois sai de vez.
    guardada_ate  timestamptz,
    -- O "Como foi?" de um combinado quando os dois não podem mais se falar (um bloqueou o outro): só quem escreveu vê.
    so_autor      boolean      not null default false,
    versao        bigint       not null,
    primary key (conversa_id, seq),
    unique (autor_id, chave),
    check (guardada_ate is null or apagada_em is not null)
);
create index ix_mensagem_versao on mensagem (conversa_id, versao);
create index ix_mensagem_guardada on mensagem (guardada_ate) where guardada_ate is not null;

-- Uma reação por pessoa em cada mensagem (trocar é gravar por cima).
create table mensagem_reacao (
    conversa_id   bigint       not null,
    seq           bigint       not null,
    conta_id      bigint       not null references portal_conta (id) on delete cascade,
    reacao        varchar(16)  not null,
    criada_em     timestamptz  not null,
    primary key (conversa_id, seq, conta_id),
    foreign key (conversa_id, seq) references mensagem (conversa_id, seq) on delete cascade
);
create index ix_mensagem_reacao_conta on mensagem_reacao (conta_id);

-- O combinado: o que a pessoa vai fazer e até quando, dito a um colega. No dia, às 17h30 de onde ela está, vem a pergunta
-- "Como foi?". Não vale ponto e ninguém além dos dois vê. O texto e a aula ficam na mensagem COMBINADO (seq); o que a pessoa
-- contou depois, na mensagem COMO_FOI.
create table combinado (
    id             bigint       generated always as identity primary key,
    conversa_id    bigint       not null references conversa (id) on delete cascade,
    seq            bigint       not null,
    autor_id       bigint       not null references portal_conta (id) on delete cascade,
    dia            date         not null,
    fuso           varchar(60)  not null,
    situacao       varchar(10)  not null default 'ABERTO' check (situacao in ('ABERTO', 'FEITO', 'AINDA_NAO', 'DESFEITO')),
    -- "Tô junto": o colega viu e vai acompanhar.
    junto_em       timestamptz,
    remarcado      int          not null default 0 check (remarcado >= 0),
    respondido_em  timestamptz,
    -- Quando perguntar (17h30 do dia, no fuso da pessoa) e o que já foi perguntado e lembrado.
    perguntar_em   timestamptz  not null,
    perguntado_em  timestamptz,
    lembrado_em    timestamptz,
    criado_em      timestamptz  not null,
    check ((situacao = 'ABERTO') = (respondido_em is null)),
    unique (conversa_id, seq)
);
create index ix_combinado_autor on combinado (autor_id);
create index ix_combinado_perguntar on combinado (perguntar_em) where situacao = 'ABERTO';

-- Mesma aula, dois olhares: os dois respondem à mesma pergunta sobre uma aula, e as respostas abrem juntas. A pergunta e a aula
-- ficam na mensagem OLHARES (seq).
create table dois_olhares (
    id           bigint        generated always as identity primary key,
    conversa_id  bigint        not null references conversa (id) on delete cascade,
    seq          bigint        not null,
    criado_por   bigint        not null references portal_conta (id) on delete cascade,
    criado_em    timestamptz   not null,
    aberto_em    timestamptz,
    unique (conversa_id, seq)
);
create index ix_dois_olhares_conta on dois_olhares (criado_por);

create table dois_olhares_resposta (
    olhares_id   bigint       not null references dois_olhares (id) on delete cascade,
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    texto        bytea        not null,
    criada_em    timestamptz  not null,
    primary key (olhares_id, conta_id)
);
create index ix_dois_olhares_resposta_conta on dois_olhares_resposta (conta_id);

-- As chaves gerais da equipe (uma linha): pausar tudo, os pedidos novos ou os links se aparecer um golpe em massa, e quem pode
-- começar uma conversa (qualquer líder ou só quem já se falou no mural).
create table mensagem_geral (
    id            int           primary key check (id = 1),
    ligadas       boolean       not null default true,
    pedidos       boolean       not null default true,
    links         boolean       not null default true,
    quem_comeca   varchar(14)   not null default 'TODOS' check (quem_comeca in ('TODOS', 'JA_SE_FALARAM')),
    alterado_em   timestamptz,
    alterado_por  varchar(120)
);
insert into mensagem_geral (id) values (1);

-- ---------------------------------------------------------------------
-- A denúncia de mensagens entra na mesma fila das outras (comunidade_denuncia), com o alvo MENSAGENS e alvo_id = a conta
-- denunciada: pessoas diferentes somam no mesmo caso. O trecho não leva texto de mensagem nenhuma. Ela fica mesmo que a conta
-- denunciada seja excluída (autor_id nulo); as dos posts, das respostas e do perfil saem com a conta, como antes
-- (ComunidadeAoExcluirConta).
--
-- Dois motivos novos, na comunidade e nas mensagens: a cantada ("investida") e o que envolve criança ou adolescente ("menor").
-- ---------------------------------------------------------------------
alter table comunidade_denuncia alter column autor_id drop not null;
alter table comunidade_denuncia drop constraint comunidade_denuncia_autor_id_fkey;
alter table comunidade_denuncia add constraint comunidade_denuncia_autor_id_fkey
    foreign key (autor_id) references portal_conta (id) on delete set null;
-- Por quanto tempo a equipe pausou as mensagens da pessoa (só nas decisões "remover" de MENSAGENS).
alter table comunidade_denuncia add column pausa varchar(9) check (pausa in ('7', '30', 'sem-prazo'));
alter table comunidade_denuncia drop constraint comunidade_denuncia_alvo_check;
alter table comunidade_denuncia add constraint comunidade_denuncia_alvo_check
    check (alvo in ('POST', 'RESPOSTA', 'PERFIL', 'MENSAGENS'));
alter table comunidade_denuncia drop constraint comunidade_denuncia_motivo_check;
alter table comunidade_denuncia add constraint comunidade_denuncia_motivo_check
    check (motivo in ('menor', 'intimo', 'vida', 'mulher', 'investida', 'assedio', 'discriminacao', 'falso', 'venda', 'confidencial',
                      'outro'));
alter table comunidade_denuncia_pessoa drop constraint comunidade_denuncia_pessoa_motivo_check;
alter table comunidade_denuncia_pessoa add constraint comunidade_denuncia_pessoa_motivo_check
    check (motivo in ('menor', 'intimo', 'vida', 'mulher', 'investida', 'assedio', 'discriminacao', 'falso', 'venda', 'confidencial',
                      'outro'));

-- A cópia das mensagens que a pessoa marcou ao denunciar (cifrada): só isto a equipe lê. Sai 6 meses depois da decisão.
create table mensagem_denunciada (
    id              bigint       generated always as identity primary key,
    denuncia_id     bigint       not null references comunidade_denuncia (id) on delete cascade,
    denunciada_por  bigint       references portal_conta (id) on delete set null,
    conversa_id     bigint       not null,
    seq             bigint       not null,
    do_denunciado   boolean      not null,
    texto           bytea        not null,
    escrita_em      timestamptz  not null,
    unique (denuncia_id, conversa_id, seq)
);

-- Quem da equipe abriu a cópia, e quando.
create table mensagem_denuncia_leitura (
    id           bigint        generated always as identity primary key,
    denuncia_id  bigint        not null references comunidade_denuncia (id) on delete cascade,
    usuario_id   bigint        references usuario (id) on delete set null,
    usuario      varchar(120)  not null,
    lida_em      timestamptz   not null
);
create index ix_mensagem_denuncia_leitura on mensagem_denuncia_leitura (denuncia_id, lida_em);

-- ---------------------------------------------------------------------
-- O push de uma mensagem usa a mesma fila do push dos avisos (os mesmos aparelhos, recibos e tentativas), sem passar pelo sino:
-- as Mensagens têm o contador delas.
-- ---------------------------------------------------------------------
alter table portal_push alter column aviso_id drop not null;
alter table portal_push add column conversa_id bigint references conversa (id) on delete cascade;
alter table portal_push add column mensagem_seq bigint;
alter table portal_push add constraint portal_push_origem_check check ((aviso_id is null) <> (conversa_id is null));
-- Uma espera de cada vez por conversa e aparelho: a mensagem seguinte entra na mesma.
create unique index ux_portal_push_conversa_esperando on portal_push (conversa_id, aparelho_id)
    where conversa_id is not null and situacao = 'PENDENTE';
create index ix_portal_push_conversa on portal_push (conversa_id, aparelho_id, mensagem_seq) where conversa_id is not null;

-- O sino do combinado: "Como foi?", no dia, e um lembrete.
alter table portal_aviso drop constraint portal_aviso_tipo_check;
alter table portal_aviso add constraint portal_aviso_tipo_check
    check (tipo in ('CERTIFICADO', 'INDICACAO', 'ESTREIA', 'REVISAO', 'CHECK_IN', 'MEDIR', 'MARCO', 'SEMANA', 'NOVIDADE', 'NOVO_MODULO',
                    'EM_BREVE', 'LOJA', 'COMUNIDADE', 'MENTOR', 'COMBINADO'));

-- O e-mail de quem ficou horas sem abrir uma mensagem (no máximo um por dia, só com os nomes).
alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check
    check (tipo in ('CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA', 'LOJA',
                    'COMUNIDADE', 'MENTOR', 'MENSAGENS'));

-- ---------------------------------------------------------------------
-- O registro de acesso ao portal que o Marco Civil da Internet pede (Lei 12.965/2014, art. 15): data, hora e IP, por 6 meses, e
-- depois sai. No máximo uma linha por hora de cada conta em cada endereço. Sem ligação com a conta: ele fica o prazo da lei mesmo
-- que ela seja excluída. Nunca leva o que a pessoa fez, só que entrou.
-- ---------------------------------------------------------------------
create table portal_registro (
    id        bigint       generated always as identity primary key,
    conta_id  bigint       not null,
    quando    timestamptz  not null,
    ip        varchar(45)  not null,
    pelo_app  boolean      not null
);
create index ix_portal_registro_quando on portal_registro (quando);
create index ix_portal_registro_conta on portal_registro (conta_id, quando);

comment on table conversa is 'Uma conversa entre duas pessoas. Só as duas leem; a equipe lê apenas as cópias de mensagem_denunciada.';
comment on column mensagem.texto is 'Cifrado (AES-256-GCM, chave em MENSAGENS_CHAVE). Apagada: o texto sai em guardada_ate.';
