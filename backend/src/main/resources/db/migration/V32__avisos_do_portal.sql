-- =====================================================================
-- Os avisos do Portal do Líder: o sino de cada conta, as preferências de avisos e e-mails e o
-- registro do resumo semanal por e-mail ("Sua semana").
--
-- Um aviso nasce do que aconteceu de verdade (o certificado ficou pronto, a empresa indicou um
-- conteúdo, estreou o que a pessoa pediu para lembrar…) e some sozinho quando perde o sentido (o
-- certificado foi aberto, o conteúdo começou). "Visto" e "lido" são coisas diferentes: abrir o sino
-- zera o contador (vistos_em, nas preferências); o aviso só fica lido quando a pessoa toca nele ou
-- marca como lido.
-- =====================================================================

create table portal_aviso (
    id          bigserial    primary key,
    conta_id    bigint       not null references portal_conta (id) on delete cascade,
    tipo        varchar(20)  not null check (tipo in ('CERTIFICADO', 'INDICACAO', 'ESTREIA', 'REVISAO', 'CHECK_IN',
                                                      'MEDIR', 'MARCO', 'SEMANA', 'NOVIDADE', 'NOVO_MODULO', 'EM_BREVE')),
    -- O assunto ("certificado:lideranca-situacional"): o mesmo aviso não aparece duas vezes, e o que a
    -- pessoa removeu não volta.
    chave       varchar(200) not null,
    titulo      varchar(200) not null,
    texto       varchar(600) not null default '',
    -- Para onde o toque leva (um caminho do portal). Nulo: abre os detalhes do conteúdo.
    link        varchar(500),
    -- O conteúdo do aviso (o endereço), para a capa no sino.
    conteudo    varchar(120),
    -- Quando aconteceu: a ordem no sino e o "há 2 dias". No futuro, o aviso espera a hora dele
    -- (a revisão, o adiado para amanhã).
    quando      timestamptz  not null,
    -- Quando entrou no sino (o "novo" do contador vale a partir do maior entre os dois).
    criado_em   timestamptz  not null,
    lido_em     timestamptz,
    -- Saiu do sino: a pessoa removeu (PESSOA) ou o aviso perdeu o sentido (SISTEMA).
    oculto_em   timestamptz,
    oculto_por  varchar(10)  check (oculto_por in ('PESSOA', 'SISTEMA')),
    expira_em   timestamptz,
    unique (conta_id, chave)
);

create index ix_portal_aviso_conta on portal_aviso (conta_id, quando desc);

-- As escolhas de cada conta. Sem linha, vale o padrão (resumo semanal ligado, tudo no sino).
create table portal_preferencia (
    conta_id          bigint       primary key references portal_conta (id) on delete cascade,
    -- O resumo semanal por e-mail ("Sua semana").
    resumo_semanal    boolean      not null default true,
    -- Quando e por onde o resumo foi ligado ou desligado (o suporte e a LGPD perguntam).
    resumo_mudou_em   timestamptz,
    resumo_mudou_por  varchar(20)  check (resumo_mudou_por in ('PREFERENCIAS', 'LINK', 'UM_CLIQUE', 'SPAM', 'DEVOLUCAO')),
    -- A última vez que a pessoa disse "quero continuar recebendo" (conta como sinal de vida, como entrar
    -- no portal: sem nenhum dos dois há 12 semanas, o resumo para de sair até ela voltar).
    resumo_confirmado_em timestamptz,
    -- As categorias que não aparecem no sino, separadas por vírgula ("NOVIDADES,RITMO").
    sino_sem          varchar(200) not null default '',
    -- A chave dos links de descadastro do e-mail (aleatória, sem prazo; trocar invalida os links antigos).
    token             varchar(64)  not null unique,
    -- Até quando o contador do sino já foi visto (abrir o sino zera o contador).
    vistos_em         timestamptz,
    criada_em         timestamptz  not null
);

-- Um resumo semanal por conta e semana: a linha é reservada antes do envio, para o mesmo resumo não
-- sair duas vezes (nem com o servidor caindo no meio). semana: a segunda-feira da semana resumida.
create table portal_resumo_semanal (
    id             bigserial    primary key,
    conta_id       bigint       not null references portal_conta (id) on delete cascade,
    semana         date         not null,
    situacao       varchar(10)  not null check (situacao in ('ENVIANDO', 'ENVIADO', 'PULADO', 'FALHOU')),
    -- Por que não saiu: PAUSA, DESLIGADO, BLOQUEADO, SEM_ATIVIDADE, CONTA_INATIVA, ERRO.
    motivo         varchar(20),
    tentativas     smallint     not null default 0,
    email_id       bigint       references email_enviado (id) on delete set null,
    criado_em      timestamptz  not null,
    atualizado_em  timestamptz  not null,
    unique (conta_id, semana)
);

create index ix_portal_resumo_semanal_semana on portal_resumo_semanal (semana, situacao);

alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in (
    'CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA'));
