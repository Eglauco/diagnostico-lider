-- A ordem dos conteúdos de uma coleção. O Hibernate grava uma lista ordenada posição por posição
-- ("update conteudo_da_colecao set conteudo_id = ? where colecao_id = ? and ordem = ?"); com a chave
-- (coleção, conteúdo), trocar dois conteúdos de lugar ou tirar um do começo batia na chave e o painel dava
-- erro. A chave passa a ser a posição, e o conteúdo continua único na coleção, conferido no fim da
-- transação (no meio de uma troca, o mesmo conteúdo fica em duas posições por um instante).
alter table conteudo_da_colecao drop constraint conteudo_da_colecao_pkey;
alter table conteudo_da_colecao add primary key (colecao_id, ordem);
alter table conteudo_da_colecao
    add constraint uq_conteudo_da_colecao unique (colecao_id, conteudo_id) deferrable initially deferred;
