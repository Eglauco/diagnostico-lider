-- =====================================================================
-- Os clipes dos conteúdos (22/12/2026): vídeos curtos em pé (9:16) que passam na tela Clipes do app Liderança Adulta,
-- um atrás do outro, para a pessoa descobrir o que assistir. Cada conteúdo tem os seus (nenhum, um ou vários), na ordem
-- do painel.
--
-- Como nas aulas, o vídeo é um link do Vimeo (o id e, no não listado, o hash) e a imagem dele é copiada para a S3: aqui
-- fica só a chave. A frase é opcional: sem ela, o app mostra o resumo do conteúdo.
-- =====================================================================

create table conteudo_clipe (
    id          bigserial    primary key,
    conteudo_id bigint       not null references conteudo (id) on delete cascade,
    ordem       integer      not null,
    vimeo_id    varchar(20)  not null,
    vimeo_hash  varchar(20),
    segundos    integer      not null check (segundos > 0),
    frase       varchar(200) not null default '',
    miniatura   varchar(16),
    criado_em   timestamptz  not null default now()
);
create index ix_conteudo_clipe on conteudo_clipe (conteudo_id, ordem);
