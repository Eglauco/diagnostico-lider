-- Cada lugar em que um conteúdo aparece tem a sua imagem, no tamanho exato dele: o cartão (a capa de antes, que continua nas colunas dela), o
-- pôster, o destaque do computador e o do celular. Como na capa, a versão vai no nome do arquivo na S3 e fica negativa quando a imagem é tirada.
alter table conteudo
    add column poster_versao          integer not null default 0,
    add column poster_largura         integer,
    add column poster_altura          integer,
    add column destaque_largo_versao  integer not null default 0,
    add column destaque_largo_largura integer,
    add column destaque_largo_altura  integer,
    add column destaque_em_pe_versao  integer not null default 0,
    add column destaque_em_pe_largura integer,
    add column destaque_em_pe_altura  integer;
