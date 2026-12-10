-- O fundo da faixa de cada coleção na home do portal: uma imagem enviada no painel, em três larguras
-- como a capa dos conteúdos, com o ponto de foco. Sem ela, a faixa usa o fundo desenhado da marca.
-- A versão entra no nome do arquivo (um endereço nunca muda); negativa: a imagem foi tirada.
alter table conteudo_colecao
    add column fundo_versao  integer not null default 0,
    add column fundo_largura integer,
    add column fundo_altura  integer,
    add column fundo_foco_x  integer not null default 50 check (fundo_foco_x between 0 and 100),
    add column fundo_foco_y  integer not null default 50 check (fundo_foco_y between 0 and 100);
