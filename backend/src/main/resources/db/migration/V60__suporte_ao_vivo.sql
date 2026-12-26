-- =====================================================================
-- O Suporte ao vivo (23/12/2026).
--
-- O líder escreve no site ou no app, entra numa fila, e alguém da equipe assume a conversa no painel até resolver. Ao contrário das
-- mensagens entre líderes, aqui a equipe lê tudo e cada passo fica registrado: a tela diz isso a quem pede ajuda.
--
-- Cada pedido é um atendimento. NA_FILA -> EM_ATENDIMENTO -> ENCERRADO; por 7 dias o líder pode reabrir o mesmo. Um aberto por conta.
-- O texto das mensagens, das notas e do comentário da avaliação fica cifrado (a mesma chave das mensagens, MENSAGENS_CHAVE).
--
-- seq: a ordem das mensagens no atendimento (uma mensagem nunca muda nem some). versao: sobe a cada mudança que os dois lados veem.
-- As duas são dadas com a linha do atendimento travada.
-- =====================================================================

-- As escolhas da equipe para o Suporte inteiro (uma linha só).
create table suporte_geral (
    id                   smallint     primary key default 1 check (id = 1),
    ligado               boolean      not null default true,
    -- "Fechar por hoje" e "Ficar mais uma hora": valem por cima do horário até a hora marcada.
    fechado_ate          timestamptz,
    aberto_ate           timestamptz,
    -- O recado no alto do Suporte, para um problema que atinge todos ("Os vídeos estão lentos. Já estamos resolvendo.").
    aviso                varchar(240),
    fecha_nos_feriados   boolean      not null default true,
    -- A inatividade do líder, em minutos sem resposta depois da mensagem da equipe.
    lembrar_em           int          not null default 5    check (lembrar_em between 1 and 120),
    pode_encerrar_em     int          not null default 10   check (pode_encerrar_em between 1 and 1440),
    encerra_sozinho_em   int          not null default 2880 check (encerra_sozinho_em = 0 or encerra_sozinho_em between 60 and 20160),
    -- Quantas conversas cada pessoa cuida ao mesmo tempo: a conta da espera usa este número. Não impede de assumir mais.
    por_pessoa           int          not null default 3    check (por_pessoa between 1 and 10),
    email_ao_lider       boolean      not null default true,
    email_a_equipe       boolean      not null default true,
    equipe_avisada_em    timestamptz,
    -- Por quanto tempo guardar depois do encerramento (o advogado pode mudar): a conversa e o registro, e as imagens.
    guarda_da_conversa   int          not null default 60   check (guarda_da_conversa between 6 and 120),
    guarda_das_imagens   int          not null default 6    check (guarda_das_imagens between 1 and 120),
    alterado_em          timestamptz,
    alterado_por         varchar(120)
);
insert into suporte_geral (id) values (1);

-- O horário de cada dia da semana (1: segunda … 7: domingo), em minutos desde a meia-noite. Um dia pode ter mais de um intervalo.
create table suporte_horario (
    dia    smallint not null check (dia between 1 and 7),
    abre   smallint not null check (abre between 0 and 1439),
    fecha  smallint not null check (fecha between 1 and 1440),
    primary key (dia, abre),
    check (abre < fecha)
);
insert into suporte_horario (dia, abre, fecha) select dia, 540, 1080 from generate_series(1, 5) dia;

-- Um dia diferente dos outros: fechado (abre nulo) ou com outro horário.
create table suporte_dia (
    dia     date        primary key,
    abre    smallint    check (abre between 0 and 1439),
    fecha   smallint    check (fecha between 1 and 1440),
    motivo  varchar(80) not null,
    check ((abre is null) = (fecha is null)),
    check (abre < fecha)
);

-- Os assuntos que o líder escolhe num toque. icone: conta, video, certificado, loja, conversa, celular, aviso ou outro.
create table suporte_assunto (
    id     bigint      generated always as identity primary key,
    nome   varchar(40) not null,
    icone  varchar(20) not null default 'outro',
    ordem  int         not null default 0,
    ativo  boolean     not null default true
);

-- As respostas rápidas de cada assunto, para quem quer resolver sem esperar (até 3 aparecem).
create table suporte_dica (
    id          bigint       generated always as identity primary key,
    assunto_id  bigint       not null references suporte_assunto (id) on delete cascade,
    pergunta    varchar(90)  not null,
    resposta    varchar(600) not null,
    -- Para onde o botão leva: um caminho do portal (o app traduz para a tela dele). O nome do botão vem junto.
    link        varchar(200),
    link_texto  varchar(40),
    ordem       int          not null default 0,
    check ((link is null) = (link_texto is null))
);
create index ix_suporte_dica_assunto on suporte_dica (assunto_id, ordem);

-- As respostas prontas de quem atende. {nome}, {atendente} e {protocolo} são trocados ao usar.
create table suporte_resposta (
    id           bigint        generated always as identity primary key,
    atalho       varchar(30)   not null,
    titulo       varchar(60)   not null,
    texto        varchar(1500) not null,
    usos         int           not null default 0,
    alterada_em  timestamptz   not null,
    alterada_por varchar(120)  not null
);
create unique index ux_suporte_resposta_atalho on suporte_resposta (lower(atalho));

-- Quem atende: um usuário do painel com o nome e a foto que o líder vê. Sem linha: ainda não atende.
create table suporte_atendente (
    usuario_id   bigint       primary key references usuario (id) on delete cascade,
    atende       boolean      not null default true,
    nome         varchar(40)  not null,
    foto         varchar(16),
    saudacao     varchar(400),
    situacao     varchar(12)  not null default 'FORA' check (situacao in ('DISPONIVEL', 'PAUSA', 'FORA')),
    situacao_em  timestamptz  not null
);

create table suporte_atendimento (
    id                   bigint       generated always as identity primary key,
    -- Nulo: a conta foi excluída (sobra o esqueleto, sem a pessoa).
    conta_id             bigint       references portal_conta (id) on delete set null,
    nome                 varchar(120),
    -- O id que o aparelho deu: abrir de novo com a mesma chave devolve o mesmo atendimento.
    chave                uuid         not null,
    situacao             varchar(15)  not null check (situacao in ('NA_FILA', 'EM_ATENDIMENTO', 'ENCERRADO')),
    -- Escrito fora do horário, por quem não está esperando na tela: alguém responde quando abrir.
    recado               boolean      not null default false,
    -- Volta para o começo da fila: o líder reabriu, ou quem atendia caiu.
    voltou               boolean      not null default false,
    -- Aberto por alguém da equipe, para testar: fica fora dos números.
    teste                boolean      not null default false,
    assunto_id           bigint       references suporte_assunto (id) on delete set null,
    assunto              varchar(40),
    origem               varchar(4)   not null check (origem in ('SITE', 'APP')),
    aparelho             varchar(120),
    versao_do_app        varchar(20),
    -- Onde o líder estava quando pediu ajuda.
    onde                 varchar(120),
    conteudo             varchar(120),
    aula                 varchar(40),
    segundos             int          check (segundos >= 0),
    aberto_em            timestamptz  not null,
    na_fila_desde        timestamptz  not null,
    -- Até quando a tela disse que costumava levar (nulo: não mostrou tempo).
    prometido_ate        timestamptz,
    atendente_id         bigint       references usuario (id),
    -- Quem atendia antes de voltar para a fila: o primeiro a saber.
    preferido_id         bigint       references usuario (id),
    assumido_em          timestamptz,
    com_atendente_desde  timestamptz,
    primeira_resposta_em timestamptz,
    ultima_do_lider_em   timestamptz,
    ultima_da_equipe_em  timestamptz,
    -- Desde quando o líder espera uma resposta (nulo: a última palavra foi da equipe).
    esperando_desde      timestamptz,
    ultima_seq           bigint       not null default 0,
    versao               bigint       not null default 0,
    lida_pelo_lider      bigint       not null default 0,
    lida_pela_equipe     bigint       not null default 0,
    -- A inatividade: o celular tocou de novo; encerra sozinho nesta hora. A pergunta "Resolveu?" espera a resposta.
    lembrado_em          timestamptz,
    encerra_em           timestamptz,
    perguntou_em         timestamptz,
    encerrado_em         timestamptz,
    encerrado_por        varchar(8)   check (encerrado_por in ('LIDER', 'EQUIPE', 'SISTEMA')),
    encerrado_por_id     bigint       references usuario (id),
    fim                  varchar(14)  check (fim in ('RESOLVIDO', 'NAO_RESOLVIDO', 'INATIVIDADE', 'DESISTENCIA')),
    reaberturas          int          not null default 0,
    reaberto_em          timestamptz,
    -- Para os números, em segundos: a espera e a primeira resposta contam só o tempo de expediente; a conversa soma as reaberturas.
    espera               int          check (espera >= 0),
    resposta             int          check (resposta >= 0),
    conversa             int          not null default 0 check (conversa >= 0),
    -- O e-mail "você tem uma resposta" já saiu para o que está sem ler.
    email_em             timestamptz,
    -- A chave da marca de cada mensagem no registro. Sai com a conta: sem ela, a marca não diz nada sobre o texto.
    sal                  bytea,
    -- A última linha do registro deste atendimento: apagar o fim da corrente aparece na conferência.
    registro_seq         int          not null default 0,
    registro_marca       bytea,
    textos_apagados_em   timestamptz,
    imagens_apagadas_em  timestamptz,
    unique (conta_id, chave),
    check ((situacao = 'ENCERRADO') = (encerrado_em is not null)),
    check ((situacao = 'ENCERRADO') = (fim is not null)),
    check (situacao <> 'EM_ATENDIMENTO' or atendente_id is not null),
    check (situacao <> 'NA_FILA' or atendente_id is null)
) with (fillfactor = 80);
create unique index ux_suporte_um_aberto on suporte_atendimento (conta_id) where situacao <> 'ENCERRADO' and conta_id is not null;
create index ix_suporte_fila on suporte_atendimento (na_fila_desde) where situacao = 'NA_FILA';
create index ix_suporte_conversando on suporte_atendimento (atendente_id) where situacao = 'EM_ATENDIMENTO';
create index ix_suporte_conta on suporte_atendimento (conta_id, id desc);
create index ix_suporte_aberto_em on suporte_atendimento (aberto_em);
create index ix_suporte_encerrado_em on suporte_atendimento (encerrado_em) where encerrado_em is not null;
comment on column suporte_atendimento.fim is 'INATIVIDADE nunca conta como resolvido; DESISTENCIA: o líder saiu da fila antes de alguém assumir';

create table suporte_mensagem (
    atendimento_id  bigint       not null references suporte_atendimento (id) on delete cascade,
    seq             bigint       not null,
    chave           uuid         not null,
    autor           varchar(8)   not null check (autor in ('LIDER', 'EQUIPE', 'SISTEMA')),
    usuario_id      bigint       references usuario (id),
    -- O nome que o líder viu ("Ana"), como era na hora.
    autor_nome      varchar(40),
    tipo            varchar(8)   not null check (tipo in ('TEXTO', 'IMAGEM', 'AVISO')),
    texto           bytea,
    -- A chave do arquivo na S3 (nunca a imagem). Nula: o prazo de guarda acabou, ou a conta saiu.
    imagem          varchar(32),
    largura         int,
    altura          int,
    -- O que aconteceu, para uma linha no meio da conversa ("Ana entrou na conversa").
    aviso           varchar(20),
    criada_em       timestamptz  not null,
    primary key (atendimento_id, seq),
    unique (atendimento_id, chave),
    check ((tipo = 'AVISO') = (aviso is not null)),
    check ((autor = 'EQUIPE') = (usuario_id is not null))
);

-- As notas da equipe ficam numa tabela à parte: nenhuma consulta do líder passa por aqui.
create table suporte_nota (
    id              bigint       generated always as identity primary key,
    atendimento_id  bigint       not null references suporte_atendimento (id) on delete cascade,
    usuario_id      bigint       not null references usuario (id),
    autor_nome      varchar(120) not null,
    texto           bytea,
    criada_em       timestamptz  not null
);
create index ix_suporte_nota_atendimento on suporte_nota (atendimento_id, id);

-- A avaliação de cada fim (numero: 0 é a primeira; reabrir pede outra). A última é a que conta.
create table suporte_avaliacao (
    atendimento_id  bigint       not null references suporte_atendimento (id) on delete cascade,
    numero          int          not null,
    atendente_id    bigint       references usuario (id),
    nota            smallint     check (nota between 0 and 10),
    resolveu        varchar(10)  check (resolveu in ('SIM', 'EM_PARTE', 'NAO')),
    comentario      bytea,
    criada_em       timestamptz  not null,
    mudada_em       timestamptz  not null,
    -- "Pede atenção": nota até 6 ou problema não resolvido, até alguém da equipe marcar como visto.
    vista_em        timestamptz,
    vista_por       varchar(120),
    primary key (atendimento_id, numero),
    check (nota is not null or resolveu is not null)
);
create index ix_suporte_avaliacao_quando on suporte_avaliacao (criada_em);

-- O registro para auditoria: quem fez o quê e quando. Nunca o texto, o nome, o e-mail nem o IP de alguém, só a marca de cada mensagem.
-- Cada linha leva a marca da anterior da mesma corrente (o atendimento; 0: o que é do Suporte inteiro, como um horário que mudou):
-- mudar ou tirar uma linha aparece na conferência.
create table suporte_registro (
    id            bigint       generated always as identity primary key,
    corrente      bigint       not null,
    seq           int          not null,
    quando        timestamptz  not null,
    tipo          varchar(20)  not null,
    quem          varchar(8)   not null check (quem in ('LIDER', 'EQUIPE', 'SISTEMA')),
    usuario_id    bigint       references usuario (id),
    mensagem_seq  bigint,
    marca         bytea,
    detalhe       varchar(400),
    anterior      bytea,
    esta          bytea        not null,
    unique (corrente, seq)
);
create index ix_suporte_registro_quando on suporte_registro (quando);

create function suporte_registro_so_acrescenta() returns trigger language plpgsql as $$
begin
    -- Só a limpeza do prazo de guarda apaga, e dizendo que é ela. Mudar uma linha, nunca.
    if tg_op = 'DELETE' and current_setting('suporte.limpeza', true) = 'sim' then
        return old;
    end if;
    raise exception 'O registro do Suporte só recebe linhas novas';
end $$;
create trigger suporte_registro_linha before update or delete on suporte_registro
    for each row execute function suporte_registro_so_acrescenta();
create trigger suporte_registro_tabela before truncate on suporte_registro
    for each statement execute function suporte_registro_so_acrescenta();

-- O push de um atendimento usa a fila do push dos avisos e das conversas.
alter table portal_push add column atendimento_id bigint references suporte_atendimento (id) on delete cascade;
alter table portal_push drop constraint portal_push_origem_check;
alter table portal_push add constraint portal_push_origem_check check (num_nonnulls(aviso_id, conversa_id, atendimento_id) = 1);
create unique index ux_portal_push_suporte_esperando on portal_push (atendimento_id, aparelho_id)
    where atendimento_id is not null and situacao = 'PENDENTE';
create index ix_portal_push_suporte on portal_push (atendimento_id) where atendimento_id is not null;

alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in ('CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO',
    'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA', 'LOJA', 'COMUNIDADE', 'MENTOR', 'MENSAGENS', 'SUPORTE'));

-- ---------------------------------------------------------------------
-- O começo: os assuntos, as dicas e algumas respostas prontas. A equipe muda tudo em Suporte, Ajustes.
-- ---------------------------------------------------------------------
insert into suporte_assunto (nome, icone, ordem) values
    ('Aulas e vídeos', 'video', 1),
    ('Acesso e conta', 'conta', 2),
    ('Certificados', 'certificado', 3),
    ('Loja e créditos', 'loja', 4),
    ('Comunidade e mensagens', 'conversa', 5),
    ('Outro assunto', 'outro', 6);

insert into suporte_dica (assunto_id, pergunta, resposta, link, link_texto, ordem)
select a.id, d.pergunta, d.resposta, d.link, d.link_texto, d.ordem
  from suporte_assunto a join (values
    ('Aulas e vídeos', 'O vídeo trava ou não abre',
     'Quase sempre é a internet. Saia da aula, confira a conexão e abra de novo: ela continua de onde parou.', null, null, 1),
    ('Aulas e vídeos', 'Onde continuo a aula em que parei?',
     'No Início, na fileira Continuar assistindo.', '/portal-lider', 'Ir para o Início', 2),
    ('Aulas e vídeos', 'Tenho uma dúvida sobre o que o mentor explicou',
     'Pergunte ao mentor na própria aula. As respostas ficam em Minhas perguntas.', '/portal-lider/minhas-perguntas', 'Ver Minhas perguntas', 3),
    ('Acesso e conta', 'Quero mudar o meu nome, a foto ou a senha',
     'Você muda os três em Meu perfil.', '/portal-lider/meu-perfil', 'Abrir Meu perfil', 1),
    ('Acesso e conta', 'Quero receber menos avisos',
     'Em Avisos e e-mails, você escolhe o que quer receber.', '/portal-lider/avisos/preferencias', 'Escolher os avisos', 2),
    ('Certificados', 'Quando o certificado sai?',
     'Quando você termina o conteúdo e tira 7,0 ou mais na avaliação de cada módulo. Sem avaliação, basta terminar.',
     '/portal-lider/minha-jornada/certificados', 'Ver os meus certificados', 1),
    ('Certificados', 'Posso refazer uma avaliação?',
     'Pode, quando quiser. Vale a sua melhor nota.', '/portal-lider/minha-jornada/avaliacoes', 'Ver as minhas avaliações', 2),
    ('Certificados', 'O meu nome saiu errado',
     'Corrija em Certificados: o nome muda em todos os que você já tem.', '/portal-lider/minha-jornada/certificados', 'Corrigir o nome', 3),
    ('Loja e créditos', 'Como ganho créditos?',
     'Cada 10 pontos do ranking viram 1 crédito, e eles não vencem.', '/portal-lider/ranking', 'Ver os meus pontos', 1),
    ('Loja e créditos', 'Onde está o meu pedido?',
     'Em Meus pedidos, com a situação de cada um.', '/portal-lider/loja/pedidos', 'Ver os meus pedidos', 2),
    ('Comunidade e mensagens', 'Não quero receber mensagens de outros líderes',
     'Desligue quando quiser nos ajustes das Mensagens.', '/portal-lider/mensagens/ajustes', 'Abrir os ajustes', 1),
    ('Comunidade e mensagens', 'Alguém passou do limite comigo',
     'Toque em Denunciar na publicação ou na conversa. A pessoa não fica sabendo que foi você.', null, null, 2)
  ) as d (assunto, pergunta, resposta, link, link_texto, ordem) on d.assunto = a.nome;

insert into suporte_resposta (atalho, titulo, texto, alterada_em, alterada_por) values
    ('print', 'Pedir um print', '{nome}, você consegue me mandar um print da tela? Toque no ícone da imagem, ao lado do campo de escrever.', now(), 'Sistema'),
    ('verificar', 'Vou verificar', 'Obrigado por contar, {nome}. Vou verificar e já volto aqui com você.', now(), 'Sistema'),
    ('sair', 'Pedir para sair e entrar', 'Um teste rápido: saia da sua conta, entre de novo e me conte se funcionou. O seu progresso fica salvo.', now(), 'Sistema'),
    ('senha', 'Nunca pedimos a senha', 'Por segurança, nunca pedimos a sua senha. Se alguém pedir, não envie.', now(), 'Sistema'),
    ('mais', 'Mais alguma coisa?', 'Pronto, {nome}! Posso ajudar em mais alguma coisa?', now(), 'Sistema');
