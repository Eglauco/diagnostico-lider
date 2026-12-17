-- A Store do Portal do Líder: o líder troca os créditos que juntou estudando (10 pontos do ranking = 1
-- crédito) por itens do catálogo. Os créditos nunca vencem. O painel do administrador cadastra os itens,
-- aprova e acompanha cada pedido; o Portal do Gestor só acompanha.
--
-- O saldo de uma conta = os créditos dos pontos (a soma de portal_ponto dividida por 10, arredondada para
-- baixo) + a soma de loja_movimento (boas-vindas, trocas negativas, devoluções e ajustes da equipe).
--
-- loja_item: o catálogo. situacao: RASCUNHO (só o painel vê), PUBLICADO, EM_BREVE (aparece com "Em breve"
-- e a data de abre_em) e ARQUIVADO (sai da vitrine; os pedidos antigos continuam). recebe e etapas: um item
-- por linha. cancela_ate: até que etapa (índice) o líder pode cancelar (-1: não pode). estoque: nulo é sem
-- controle; com número, cada troca baixa um e cada cancelamento devolve. edicao_total e edicao_periodo: a
-- tiragem limitada (30 por trimestre, 200 por ano), contada pelos pedidos do período. link_de_entrega: o que
-- o item NA_HORA abre na troca (sem link, a equipe entrega e conclui o pedido à mão).
create table loja_item (
    id               bigint generated always as identity primary key,
    slug             varchar(80)  not null unique,
    nome             varchar(120) not null,
    resumo           varchar(240) not null,
    categoria        varchar(20)  not null check (categoria in ('MENTOR', 'ESTUDO', 'RECONHECIMENTO', 'DOAR')),
    preco            int          not null check (preco > 0),
    icone            varchar(30)  not null,
    entrega          varchar(20)  not null check (entrega in ('NA_HORA', 'AGENDADO', 'FISICO', 'DOACAO')),
    recebe           text         not null,
    quando           varchar(240) not null,
    quem             varchar(160) not null,
    limite_periodo   varchar(20)  check (limite_periodo in ('SEMPRE', 'TRIMESTRE', 'ANO', 'ABERTO')),
    limite_texto     varchar(120),
    cancelamento     varchar(240) not null,
    etapas           text         not null,
    cancela_ate      int          not null default 0 check (cancela_ate >= -1),
    aprovacao        boolean      not null default false,
    escolha          varchar(20)  check (escolha in ('PERGUNTA', 'CAUSA', 'TURMA', 'DESTINATARIO', 'DEDICATORIA')),
    estoque          int          check (estoque >= 0),
    edicao_total     int          check (edicao_total > 0),
    edicao_periodo   varchar(20)  check (edicao_periodo in ('TRIMESTRE', 'ANO')),
    situacao         varchar(20)  not null default 'RASCUNHO'
                     check (situacao in ('RASCUNHO', 'PUBLICADO', 'EM_BREVE', 'ARQUIVADO')),
    abre_em          date,
    novo_ate         date,
    link_de_entrega  varchar(500),
    criado_em        timestamptz  not null default now(),
    atualizado_em    timestamptz  not null default now(),
    check ((edicao_total is null) = (edicao_periodo is null))
);

-- As imagens do item, até 5, na ordem da galeria (a primeira vai para a miniatura). Uma foto enviada pelo
-- painel tem a chave dos arquivos (loja/itens/{item}/foto-{chave}-{largura}.jpg, 4:3); as ilustrações do
-- catálogo inicial têm só a vista (o desenho que o portal faz até a foto real chegar).
create table loja_foto (
    id       bigint generated always as identity primary key,
    item_id  bigint       not null references loja_item (id) on delete cascade,
    ordem    int          not null,
    legenda  varchar(160) not null,
    chave    varchar(16),
    vista    varchar(40),
    check ((chave is null) <> (vista is null))
);

create index ix_loja_foto_item on loja_foto (item_id, ordem);

-- As opções que o líder escolhe na troca: as causas da doação (rótulo e detalhe) e as turmas ou horários
-- das experiências com mentor (início, vagas e o link da sala, que só a equipe e quem trocou veem). As vagas
-- que restam são as vagas menos os pedidos que não foram cancelados nem recusados.
create table loja_opcao (
    id            bigint generated always as identity primary key,
    item_id       bigint       not null references loja_item (id) on delete cascade,
    ordem         int          not null default 0,
    rotulo        varchar(120),
    detalhe       varchar(160),
    inicio        timestamptz,
    vagas         int          check (vagas >= 0),
    link_da_sala  varchar(500),
    ativa         boolean      not null default true,
    check (rotulo is not null or inicio is not null)
);

create index ix_loja_opcao_item on loja_opcao (item_id, ordem);

-- Um pedido (o número é o id, a partir de 2401). O nome, o preço e as etapas ficam como estavam no dia da
-- troca. situacao: ABERTO, CONCLUIDO (chegou à última etapa), CANCELADO (pelo líder ou pela equipe) ou
-- RECUSADO (a equipe não aprovou). aguarda_aprovacao: os créditos estão reservados até a equipe aprovar.
-- empresa_id: a empresa do líder no dia (o Portal do Gestor acompanha os pedidos dela). O endereço (só nos
-- físicos) é apagado 90 dias depois da entrega ou do cancelamento.
create table loja_pedido (
    id                   bigint generated always as identity (start with 2401) primary key,
    conta_id             bigint       not null references portal_conta (id) on delete cascade,
    item_id              bigint       not null references loja_item (id),
    empresa_id           bigint       references empresa (id) on delete set null,
    item_nome            varchar(120) not null,
    preco                int          not null,
    etapas               text         not null,
    etapa                int          not null default 0,
    situacao             varchar(20)  not null check (situacao in ('ABERTO', 'CONCLUIDO', 'CANCELADO', 'RECUSADO')),
    aguarda_aprovacao    boolean      not null default false,
    opcao_id             bigint       references loja_opcao (id) on delete set null,
    opcao_texto          varchar(200),
    escolha_texto        varchar(500),
    exemplar             int,
    endereco_nome        varchar(120),
    endereco_cep         varchar(9),
    endereco_rua         varchar(160),
    endereco_numero      varchar(20),
    endereco_complemento varchar(80),
    endereco_bairro      varchar(80),
    endereco_cidade      varchar(80),
    endereco_uf          varchar(2),
    endereco_apagado_em  timestamptz,
    rastreio             varchar(60),
    previsto_em          timestamptz,
    lembrete_em          timestamptz,
    feito_em             timestamptz  not null,
    concluido_em         timestamptz,
    cancelado_em         timestamptz,
    motivo               varchar(300)
);

create index ix_loja_pedido_conta on loja_pedido (conta_id, feito_em desc);
create index ix_loja_pedido_item on loja_pedido (item_id, feito_em);
create index ix_loja_pedido_empresa on loja_pedido (empresa_id, feito_em desc);
create index ix_loja_pedido_situacao on loja_pedido (situacao, aguarda_aprovacao, feito_em);

-- O histórico de cada pedido: a troca, a aprovação, cada etapa, o rastreio, as notas da equipe, a recusa e o
-- cancelamento. usuario: quem da equipe fez (nulo: o líder ou o sistema).
create table loja_evento (
    id            bigint generated always as identity primary key,
    pedido_id     bigint       not null references loja_pedido (id) on delete cascade,
    tipo          varchar(20)  not null
                  check (tipo in ('CRIADO', 'APROVADO', 'ETAPA', 'RASTREIO', 'PREVISAO', 'NOTA', 'CANCELADO', 'RECUSADO', 'ENDERECO_APAGADO')),
    etapa         int,
    texto         varchar(500),
    em            timestamptz  not null,
    usuario_id    bigint       references usuario (id) on delete set null,
    usuario_nome  varchar(120)
);

create index ix_loja_evento_pedido on loja_evento (pedido_id, em, id);

-- Os créditos que não vêm dos pontos: as boas-vindas (30 no primeiro conteúdo concluído, uma vez por conta),
-- as trocas (negativas), as devoluções de um pedido cancelado ou recusado e os ajustes da equipe (com motivo).
create table loja_movimento (
    id            bigint generated always as identity primary key,
    conta_id      bigint       not null references portal_conta (id) on delete cascade,
    tipo          varchar(20)  not null check (tipo in ('BOAS_VINDAS', 'TROCA', 'DEVOLUCAO', 'AJUSTE')),
    valor         int          not null check (valor <> 0),
    titulo        varchar(160) not null,
    detalhe       varchar(300),
    pedido_id     bigint       references loja_pedido (id) on delete set null,
    em            timestamptz  not null,
    usuario_id    bigint       references usuario (id) on delete set null,
    usuario_nome  varchar(120)
);

create index ix_loja_movimento_conta on loja_movimento (conta_id, em);
create unique index ux_loja_boas_vindas on loja_movimento (conta_id) where tipo = 'BOAS_VINDAS';

-- O endereço que o líder pediu para guardar para as próximas trocas (só dele; apagado quando ele quiser).
create table loja_endereco (
    conta_id       bigint       primary key references portal_conta (id) on delete cascade,
    nome           varchar(120) not null,
    cep            varchar(9)   not null,
    rua            varchar(160) not null,
    numero         varchar(20)  not null,
    complemento    varchar(80),
    bairro         varchar(80)  not null,
    cidade         varchar(80)  not null,
    uf             varchar(2)   not null,
    atualizado_em  timestamptz  not null
);

-- "Avise-me": o líder quer saber quando um item esgotado ou em breve abrir (o sino avisa e o pedido some).
create table loja_aviso (
    conta_id   bigint      not null references portal_conta (id) on delete cascade,
    item_id    bigint      not null references loja_item (id) on delete cascade,
    criado_em  timestamptz not null,
    primary key (conta_id, item_id)
);

-- A meta do líder na Store: o item para o qual ele está juntando.
alter table portal_conta add column loja_meta_item_id bigint references loja_item (id) on delete set null;

-- As trocas abrem em duas chaves: a geral (a equipe liga depois de publicar o regulamento) e a de cada
-- empresa (ao lado da chave do ranking). Os líderes sem empresa seguem só a geral. Com a geral ligada e a da
-- empresa desligada, os líderes da empresa só consultam e doam. Tudo começa desligado.
alter table empresa add column trocas_ligadas boolean not null default false;

create table loja_configuracao (
    id                 int          primary key check (id = 1),
    trocas_ligadas     boolean      not null default false,
    alterada_em        timestamptz,
    alterada_por       varchar(120)
);

insert into loja_configuracao (id) values (1);

-- O catálogo inicial: os 13 itens da escada do estudo (reports/Store do Portal do Líder.md), já publicados.
insert into loja_item (slug, nome, resumo, categoria, preco, icone, entrega, recebe, quando, quem, limite_periodo,
                       limite_texto, cancelamento, etapas, cancela_ate, aprovacao, escolha, estoque, edicao_total,
                       edicao_periodo, situacao, novo_ate)
values
('doacao', 'Doação a uma causa', 'Seus créditos viram uma doação, em seu nome, a uma causa que você escolhe.',
 'DOAR', 50, 'coracao', 'DOACAO',
 E'A plataforma doa em seu nome a uma de três causas parceiras: educação de jovens, primeira infância ou inclusão no trabalho.\nVocê recebe por e-mail o comprovante do repasse.',
 'No repasse do fim do mês', 'A plataforma repassa à ONG parceira da causa', null, null,
 'Dá para cancelar até o repasse, no fim do mês.', E'Doação registrada\nRepassada à causa', 0, false, 'CAUSA',
 null, null, null, 'PUBLICADO', null),
('pergunta-na-live', 'Sua pergunta na próxima live', 'O mentor responde ao vivo a pergunta que você mandar.',
 'MENTOR', 60, 'microfone', 'AGENDADO',
 E'Sua pergunta entra na lista do mentor para a próxima live, com o seu primeiro nome (ou sem nome, se você preferir).\nSe não der tempo ao vivo, a resposta chega depois, num vídeo curto.',
 'Na próxima live do mentor, no portal', 'O mentor da live, ao vivo no portal', 'ABERTO', '1 pergunta por live',
 'Dá para cancelar até a véspera da live.', E'Pergunta enviada\nRespondida na live', 0, false, 'PERGUNTA',
 null, null, null, 'PUBLICADO', null),
('acesso-antecipado', 'Acesso antecipado a um conteúdo novo',
 'Assista ao próximo conteúdo do catálogo 7 dias antes de ele abrir para todos.',
 'ESTUDO', 80, 'relogio', 'AGENDADO',
 E'O próximo conteúdo do catálogo abre para você 7 dias antes do lançamento.\nEle aparece no início do portal com o selo Antecipado.',
 '7 dias antes do lançamento do próximo conteúdo', 'A plataforma', 'ABERTO', '1 por conteúdo novo',
 'Dá para cancelar até o conteúdo abrir para você.', E'Troca feita\nConteúdo liberado', 0, false, null,
 null, null, null, 'PUBLICADO', (now() at time zone 'America/Sao_Paulo')::date + 60),
('aula-bonus', 'Aula bônus', 'Uma aula extra de um mentor, que não está no catálogo.',
 'ESTUDO', 100, 'aulas', 'NA_HORA',
 E'Uma aula exclusiva, de 15 a 20 minutos: "Como dar um feedback difícil em 10 minutos".\nEla fica no seu portal para você rever quando quiser.',
 'Na hora: a aula abre assim que você troca', 'A plataforma', 'SEMPRE', 'Cada aula bônus, uma vez',
 'Itens que abrem na hora não têm cancelamento.', E'Troca feita\nAula liberada', -1, false, null,
 null, null, null, 'PUBLICADO', null),
('kit-planejamento', 'Kit de planejamento do líder', 'Modelos para planejar o 1:1, o feedback e o trimestre do seu time.',
 'ESTUDO', 150, 'arquivo', 'NA_HORA',
 E'Um PDF com 6 modelos para imprimir ou preencher na tela: 1:1, feedback, metas do trimestre, delegação, reunião de time e plano de desenvolvimento.\nO link também vai para o seu e-mail.',
 'Na hora: o kit abre assim que você troca', 'A plataforma', 'SEMPRE', '1 por pessoa',
 'Itens que abrem na hora não têm cancelamento.', E'Troca feita\nKit liberado', -1, false, null,
 null, null, null, 'PUBLICADO', null),
('carta', 'Carta de reconhecimento', 'Uma carta da plataforma que reconhece a sua constância nos estudos.',
 'RECONHECIMENTO', 200, 'envelope', 'AGENDADO',
 E'Uma carta assinada pela equipe da plataforma, com os conteúdos que você concluiu e as suas semanas no ritmo.\nEla vai para o seu e-mail e, se você quiser, para mais uma pessoa que você indicar, como o seu gestor ou o RH.',
 'Em até 2 dias úteis', 'A equipe da plataforma, por e-mail', 'TRIMESTRE', '1 por trimestre',
 'Dá para cancelar até a carta sair.', E'Troca feita\nCarta enviada', 0, false, 'DESTINATARIO',
 null, null, null, 'PUBLICADO', null),
('caderneta', 'Caderneta da curva', 'Caderneta de capa dura com a curva da carreira, para as anotações das aulas.',
 'ESTUDO', 400, 'caderno', 'FISICO',
 E'Caderneta A5 de capa dura, com 120 páginas pontilhadas.\nNa capa, a curva da carreira em relevo.',
 'No lote do fim do mês; chega em até 10 dias úteis depois do envio', 'Um fornecedor parceiro, no seu endereço',
 'SEMPRE', '1 por pessoa', 'Dá para cancelar até o pedido entrar em separação.',
 E'Troca feita\nEm separação\nA caminho\nEntregue', 0, true, null, 100, null, null, 'PUBLICADO', null),
('livro', 'Livro do mentor do trimestre', 'O livro que o mentor do trimestre escolheu, entregue na sua casa.',
 'ESTUDO', 600, 'livro', 'FISICO',
 E'O livro impresso escolhido pelo mentor do trimestre.\nUm guia de leitura de 4 páginas, com as perguntas que o mentor faria a você.',
 'Em até 10 dias úteis', 'Uma livraria parceira, direto no seu endereço', 'TRIMESTRE', '1 por trimestre',
 'Dá para cancelar até a livraria separar o livro.', E'Troca feita\nEm separação\nA caminho\nEntregue', 0, true, null,
 null, null, null, 'PUBLICADO', null),
('clube-do-livro', 'Clube do livro com o mentor',
 'Uma hora on-line com o mentor e outros líderes para conversar sobre o livro do trimestre.',
 'MENTOR', 900, 'pessoas', 'AGENDADO',
 E'Uma vaga no encontro on-line do clube, com até 20 líderes e 1 hora de duração.\nO link da sala chega por e-mail um dia antes.',
 'Na data da turma que você escolher', 'O mentor do trimestre, on-line', 'TRIMESTRE', '1 por trimestre',
 'Dá para cancelar até 2 dias antes do encontro.', E'Vaga reservada\nConfirmada\nRealizada', 1, false, 'TURMA',
 null, null, null, 'PUBLICADO', null),
('mentoria-grupo', 'Mentoria em grupo',
 'Duas horas com um mentor e um grupo de 8 a 15 líderes, sobre um desafio real do seu time.',
 'MENTOR', 1200, 'conversa', 'AGENDADO',
 E'Uma vaga numa turma de 8 a 15 líderes, on-line, com 2 horas de duração.\nAntes do encontro, você manda o desafio que quer levar, e o mentor prepara a conversa.',
 'Na data da turma que você escolher', 'Um mentor da plataforma, on-line', 'TRIMESTRE', '1 por trimestre',
 'Dá para cancelar até 2 dias antes do encontro.', E'Vaga reservada\nConfirmada\nRealizada', 1, true, 'TURMA',
 null, null, null, 'PUBLICADO', null),
('livro-autografado', 'Livro autografado pelo mentor',
 'O livro do mentor do trimestre, autografado à mão e com uma dedicatória para você. Edição limitada.',
 'RECONHECIMENTO', 1500, 'livro', 'FISICO',
 E'O livro impresso escolhido pelo mentor do trimestre, autografado à mão.\nUma dedicatória com o seu nome, se você quiser. Se preferir, vem só o autógrafo.\nNuma caixa com o número do seu exemplar, de uma edição de 30 por trimestre.',
 'No lote autografado do trimestre; chega em até 10 dias úteis depois do envio', 'Um fornecedor parceiro, no seu endereço',
 'TRIMESTRE', '1 por trimestre', 'Dá para cancelar até o mentor autografar o seu exemplar.',
 E'Troca feita\nAutografado\nA caminho\nEntregue', 0, true, 'DEDICATORIA', null, 30, 'TRIMESTRE', 'PUBLICADO',
 (now() at time zone 'America/Sao_Paulo')::date + 60),
('edicao-numerada', 'Gravura numerada do seu ano',
 'A curva do seu ano de estudos impressa em papel de algodão, numerada e com o seu nome.',
 'RECONHECIMENTO', 2000, 'curva', 'FISICO',
 E'Uma impressão A4 em papel de algodão com a curva do seu ano de estudos e o seu nome.\nNumerada, numa tiragem de 200 por ano.',
 'Envio em janeiro; chega em até 15 dias úteis depois do envio', 'Um fornecedor parceiro, no seu endereço',
 'ANO', '1 por ano', 'Dá para cancelar até a impressão começar.', E'Troca feita\nEm impressão\nA caminho\nEntregue', 0, true,
 null, null, 200, 'ANO', 'PUBLICADO', (now() at time zone 'America/Sao_Paulo')::date + 60),
('sessao-individual', 'Sessão individual com um mentor',
 '45 minutos a sós com um mentor, on-line, sobre o desafio que você escolher.',
 'MENTOR', 4000, 'pessoa', 'AGENDADO',
 E'Uma conversa de 45 minutos, on-line, com um mentor da plataforma.\nVocê escolhe o horário entre os que os mentores abriram neste mês.',
 'No horário que você escolher', 'Um mentor da plataforma, on-line', 'ANO', '1 por ano',
 'Dá para remarcar uma vez, até 2 dias antes.', E'Horário reservado\nConfirmado\nRealizada', 1, true, 'TURMA',
 null, null, null, 'PUBLICADO', null);

-- As ilustrações dos itens físicos, até as fotos reais chegarem.
insert into loja_foto (item_id, ordem, legenda, vista)
select i.id, f.ordem, f.legenda, f.vista
from loja_item i
join (values
    ('caderneta', 0, 'A capa dura, com a curva da carreira em relevo', 'caderneta-capa'),
    ('caderneta', 1, 'As páginas pontilhadas, abertas', 'caderneta-miolo'),
    ('caderneta', 2, 'A embalagem de envio, com a etiqueta', 'pacote'),
    ('livro', 0, 'O livro do trimestre (a capa muda a cada trimestre)', 'livro-capa'),
    ('livro', 1, 'O guia de leitura de 4 páginas, com as perguntas do mentor', 'livro-guia'),
    ('livro', 2, 'A embalagem da livraria, com a etiqueta', 'pacote'),
    ('livro-autografado', 0, 'O livro do trimestre, com o selo de autografado', 'livro-capa-autografado'),
    ('livro-autografado', 1, 'A dedicatória com o seu nome, escrita à mão pelo mentor', 'livro-dedicatoria'),
    ('livro-autografado', 2, 'A caixa numerada da edição autografada', 'livro-caixa'),
    ('edicao-numerada', 0, 'A gravura em papel de algodão, com a curva do seu ano', 'gravura'),
    ('edicao-numerada', 1, 'O detalhe: o seu nome e o número do exemplar', 'gravura-detalhe'),
    ('edicao-numerada', 2, 'O envelope rígido de envio, para não dobrar', 'gravura-envio')
) as f (slug, ordem, legenda, vista) on f.slug = i.slug;

-- As causas da doação (as ONGs parceiras ainda serão escolhidas).
insert into loja_opcao (item_id, ordem, rotulo, detalhe)
select i.id, c.ordem, c.rotulo, c.detalhe
from loja_item i
join (values
    (0, 'Educação de jovens', 'Reforço escolar e primeiro emprego'),
    (1, 'Primeira infância', 'Leitura e cuidado de 0 a 6 anos'),
    (2, 'Inclusão no trabalho', 'Capacitação de pessoas com deficiência')
) as c (ordem, rotulo, detalhe) on i.slug = 'doacao';

-- As primeiras turmas e horários, em datas a partir de hoje (a equipe revisa antes de ligar as trocas):
-- o próximo dia da semana pedido (1 = segunda) a pelo menos N dias, na hora dada, em Brasília.
insert into loja_opcao (item_id, ordem, inicio, vagas)
select i.id, t.ordem,
       ((d.base + t.minimo + ((t.dia - extract(isodow from d.base + t.minimo)::int + 7) % 7)) + make_time(t.hora, 0, 0))
           at time zone 'America/Sao_Paulo',
       t.vagas
from loja_item i
cross join (select (now() at time zone 'America/Sao_Paulo')::date as base) d
join (values
    ('clube-do-livro', 0, 3, 18, 19, 20),
    ('clube-do-livro', 1, 3, 46, 19, 20),
    ('mentoria-grupo', 0, 2, 25, 19, 15),
    ('mentoria-grupo', 1, 4, 39, 8, 15),
    ('sessao-individual', 0, 1, 9, 9, 1),
    ('sessao-individual', 1, 5, 12, 14, 1),
    ('sessao-individual', 2, 2, 20, 18, 1)
) as t (slug, ordem, dia, minimo, hora, vagas) on t.slug = i.slug;

-- O sino avisa cada mudança de um pedido (e o "Avise-me"), e os e-mails da Store entram no histórico.
alter table portal_aviso drop constraint portal_aviso_tipo_check;
alter table portal_aviso add constraint portal_aviso_tipo_check check (tipo in ('CERTIFICADO', 'INDICACAO', 'ESTREIA',
    'REVISAO', 'CHECK_IN', 'MEDIR', 'MARCO', 'SEMANA', 'NOVIDADE', 'NOVO_MODULO', 'EM_BREVE', 'LOJA'));

alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in (
    'CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA', 'LOJA'));
