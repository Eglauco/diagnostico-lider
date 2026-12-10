-- A página de cada mentor no portal (/portal-lider/mentores).
-- O perfil: a especialidade (a linha curta no cartão e embaixo do nome), a bio completa (o "Sobre";
-- a mini bio continua nos detalhes do conteúdo), a frase em destaque na capa e os links (LinkedIn,
-- Instagram e site), já conferidos e completos (https://…) pelo painel.
-- A capa: uma imagem larga enviada no painel, em três larguras como o fundo das coleções, com o ponto
-- de foco. Sem ela, o portal monta a capa com a foto. A versão entra no nome do arquivo (um endereço
-- nunca muda); negativa: a imagem foi tirada.
-- A posição: a ordem da página Mentores, escolhida no painel. Começa pela ordem alfabética.
alter table conteudo_mentor
    add column especialidade varchar(80)  not null default '',
    add column bio           varchar(2000) not null default '',
    add column frase         varchar(200) not null default '',
    add column linkedin      varchar(300) not null default '',
    add column instagram     varchar(300) not null default '',
    add column site          varchar(300) not null default '',
    add column posicao       integer      not null default 0,
    add column capa_versao   integer      not null default 0,
    add column capa_largura  integer,
    add column capa_altura   integer,
    add column capa_foco_x   integer      not null default 50 check (capa_foco_x between 0 and 100),
    add column capa_foco_y   integer      not null default 50 check (capa_foco_y between 0 and 100);

update conteudo_mentor m
   set posicao = o.n
  from (select id, row_number() over (order by lower(nome), id) as n from conteudo_mentor) o
 where o.id = m.id;
