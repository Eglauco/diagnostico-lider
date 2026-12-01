-- =====================================================================
-- Modo Palco: a versão relâmpago do diagnóstico, para o meio da palestra. A plateia lê o QR Code
-- do telão e responde às perguntas pelo celular, sem se identificar; o telão mostra a sala
-- chegando, ao vivo, e o diagnóstico da sala no fim. Todo palco é de uma empresa cadastrada.
-- =====================================================================

-- O fecho do telão (o diagnóstico da sala) conta, em cada pergunta, quantas pessoas escolheram as
-- respostas que mais travam a carreira (as da metade de baixo da escala) e diz o que isso quer
-- dizer numa frase que vem depois do percentual: "41% não investem de forma estruturada...".
-- Fica na pergunta porque é conteúdo da versão: as perguntas definitivas do palco trazem as suas.
alter table pergunta add column alerta varchar(200);

-- O questionário relâmpago fica separado do diagnóstico completo, que pode crescer sem mudar o
-- palco. Começa com as mesmas 3 perguntas, dimensões e faixas da versão 1 do diagnóstico
-- (conteúdo provisório: as perguntas definitivas do palco entram numa versão 2).
insert into questionario (codigo, titulo) values ('palco-relampago', 'Diagnóstico relâmpago do palco');

insert into questionario_versao (questionario_id, numero, status, publicada_em)
select id, 1, 'PUBLICADA', now() from questionario where codigo = 'palco-relampago';

with base as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'carreira-lider' and v.numero = 1),
     nova as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'palco-relampago' and v.numero = 1)
insert into dimensao (versao_id, codigo, nome, descricao, ordem)
select nova.id, d.codigo, d.nome, d.descricao, d.ordem
from dimensao d join base on d.versao_id = base.id cross join nova;

with base as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'carreira-lider' and v.numero = 1),
     nova as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'palco-relampago' and v.numero = 1)
insert into pergunta (versao_id, dimensao_id, codigo, enunciado, ajuda, tipo, obrigatoria, ordem)
select nova.id, dn.id, p.codigo, p.enunciado, p.ajuda, p.tipo, p.obrigatoria, p.ordem
from pergunta p
join base on p.versao_id = base.id
cross join nova
left join dimensao db on db.id = p.dimensao_id
left join dimensao dn on dn.versao_id = nova.id and dn.codigo = db.codigo;

with base as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'carreira-lider' and v.numero = 1),
     nova as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'palco-relampago' and v.numero = 1)
insert into opcao (pergunta_id, texto, pontos, ordem)
select pn.id, o.texto, o.pontos, o.ordem
from opcao o
join pergunta pb on pb.id = o.pergunta_id
join base on pb.versao_id = base.id
cross join nova
join pergunta pn on pn.versao_id = nova.id and pn.codigo = pb.codigo;

with base as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'carreira-lider' and v.numero = 1),
     nova as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'palco-relampago' and v.numero = 1)
insert into faixa_resultado (versao_id, codigo, titulo, resumo, descricao, pontuacao_minima, pontuacao_maxima,
                             leitura_empresa)
select nova.id, f.codigo, f.titulo, f.resumo, f.descricao, f.pontuacao_minima, f.pontuacao_maxima, f.leitura_empresa
from faixa_resultado f join base on f.versao_id = base.id cross join nova;

with base as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'carreira-lider' and v.numero = 1),
     nova as (select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
              where q.codigo = 'palco-relampago' and v.numero = 1)
insert into faixa_recomendacao (faixa_id, ordem, texto)
select fn.id, r.ordem, r.texto
from faixa_recomendacao r
join faixa_resultado fb on fb.id = r.faixa_id
join base on fb.versao_id = base.id
cross join nova
join faixa_resultado fn on fn.versao_id = nova.id and fn.codigo = fb.codigo;

update pergunta p set alerta = a.texto
from questionario_versao v
join questionario q on q.id = v.questionario_id and q.codigo = 'palco-relampago'
cross join (values
    ('P01', 'não têm um plano concreto para os próximos dois anos da carreira'),
    ('P02', 'não investem de forma estruturada no próprio desenvolvimento há mais de um ano'),
    ('P03', 'se sentem invisíveis ou desvalorizados pela liderança acima deles')
) as a (codigo, texto)
where p.versao_id = v.id and v.numero = 1 and p.codigo = a.codigo;

-- Um palco: uma palestra numa empresa. O código curto vai no QR Code (/p/{codigo}); a chave abre o
-- telão em qualquer computador (/telao/{chave}), sem login no painel. A versão do questionário fica
-- presa ao palco: publicar uma versão nova não muda a conta de quem já respondeu.
create table palco (
    id           bigint generated always as identity primary key,
    empresa_id   bigint       not null references empresa (id),
    versao_id    bigint       not null references questionario_versao (id),
    codigo       varchar(12)  not null unique,
    chave_telao  varchar(40)  not null unique,
    titulo       varchar(120) not null,
    criado_em    timestamptz  not null,
    criado_por   varchar(160),
    encerrado_em timestamptz
);

create index palco_empresa_idx on palco (empresa_id, criado_em);

-- Uma resposta da plateia, sem nome nem contato. Responder de novo no mesmo celular troca a
-- resposta (o aparelho guarda o id dela): cada pessoa conta uma vez.
create table palco_resposta (
    id            uuid        primary key,
    palco_id      bigint      not null references palco (id),
    pontuacao     int         not null check (pontuacao between 0 and 100),
    faixa_id      bigint      not null references faixa_resultado (id),
    respondido_em timestamptz not null,
    vezes         int         not null default 1 check (vezes > 0)
);

create index palco_resposta_quando_idx on palco_resposta (palco_id, respondido_em);

create table palco_resposta_opcao (
    resposta_id uuid   not null references palco_resposta (id) on delete cascade,
    pergunta_id bigint not null references pergunta (id),
    opcao_id    bigint not null references opcao (id),
    primary key (resposta_id, pergunta_id)
);
