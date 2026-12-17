-- =====================================================================
-- A Comunidade, fase D: a "Pergunta de segunda" e a pergunta para começar de cada conteúdo.
--
-- Toda segunda às 8h (horário de Brasília), cada comunidade com ao menos um líder que aceitou os combinados ganha um
-- post RITUAL (sem autor), fixado no alto do mural, com a pergunta da semana; o ritual anterior da comunidade deixa de
-- ser fixado. As perguntas ativas se revezam pela semana, na ordem da lista, e todas as comunidades recebem a mesma na
-- mesma semana. Um ritual por comunidade e semana (a chave única abaixo): o servidor reiniciando ou duas instâncias ao
-- mesmo tempo não criam dois.
-- =====================================================================

-- As perguntas do rodízio, na ordem. Nunca se apagam: a que sai do rodízio fica desativada.
create table comunidade_pergunta_de_segunda (
    id     bigint        generated always as identity primary key,
    texto  varchar(300)  not null check (length(texto) > 0),
    ordem  int           not null,
    ativa  boolean       not null default true
);

-- A pergunta de cada semana (semana: a segunda-feira), escolhida uma vez só: a comunidade que ganha o ritual mais tarde
-- na mesma semana recebe a mesma pergunta, mesmo que a lista mude no meio da semana. texto: como saiu.
create table comunidade_semana_do_ritual (
    semana        date          primary key check (extract(isodow from semana) = 1),
    pergunta_id   bigint        not null references comunidade_pergunta_de_segunda (id),
    texto         varchar(300)  not null check (length(texto) > 0),
    escolhida_em  timestamptz   not null
);

-- O ritual no mural: semana (a segunda-feira) só no RITUAL, e um por comunidade e semana.
alter table comunidade_post
    add column semana date,
    add constraint comunidade_post_semana_check check ((tipo = 'RITUAL') = (semana is not null));

create unique index ux_comunidade_post_ritual on comunidade_post (comunidade, semana) where semana is not null;

-- A pergunta que abre as conversas sobre o conteúdo na comunidade (opcional), escrita no editor do conteúdo.
alter table conteudo
    add column pergunta_para_comecar varchar(300) check (pergunta_para_comecar is null or length(pergunta_para_comecar) > 0);

-- As 16 perguntas iniciais, todas no rodízio.
insert into comunidade_pergunta_de_segunda (texto, ordem) values
    ('Qual conversa difícil você adiou na semana passada? O que faria diferente se fosse hoje?', 1),
    ('Que tarefa você ainda faz sozinho e que alguém da sua equipe já poderia assumir?', 2),
    ('Qual feedback você deu na semana passada que fez diferença? E qual ficou por dar?', 3),
    ('Que reunião da sua semana poderia virar uma mensagem? E qual merecia mais tempo?', 4),
    ('Quem da sua equipe fez algo bem feito e ainda não ouviu isso de você?', 5),
    ('Qual decisão você tomou no impulso e hoje tomaria de outro jeito?', 6),
    ('O que sua equipe precisa saber esta semana e ainda não ouviu de você?', 7),
    ('Em que momento da semana passada você se sentiu mais líder? E menos?', 8),
    ('Qual pergunta você poderia fazer à sua equipe em vez de dar a resposta pronta?', 9),
    ('Que combinado da equipe anda esquecido? Como você vai retomar?', 10),
    ('Qual prioridade você vai proteger esta semana, mesmo com as urgências?', 11),
    ('Quem você está preparando para assumir parte do seu trabalho?', 12),
    ('Qual erro recente da equipe virou aprendizado? E qual ainda não virou?', 13),
    ('O que você aprendeu num conteúdo da plataforma e já testou com a equipe?', 14),
    ('Que conversa de alinhamento com o seu gestor você precisa ter esta semana?', 15),
    ('Como você está cuidando da sua energia para liderar bem esta semana?', 16);
