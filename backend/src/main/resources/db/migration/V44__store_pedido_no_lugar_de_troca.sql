-- Na Loja (antiga Store), "troca" virou "pedido" em tudo o que as pessoas leem (decisão de 18/12/2026): "troca" parecia
-- devolução de produto. Aqui só os textos já gravados no banco; os nomes de colunas e tipos (TROCA,
-- trocas_ligadas) continuam.

-- A primeira etapa dos itens e a cópia dela em cada pedido.
update loja_item   set etapas = regexp_replace(etapas, '^Troca feita', 'Pedido feito') where etapas like 'Troca feita%';
update loja_pedido set etapas = regexp_replace(etapas, '^Troca feita', 'Pedido feito') where etapas like 'Troca feita%';

-- O "quando" dos itens que abrem na hora.
update loja_item set quando = replace(quando, 'assim que você troca', 'assim que você faz o pedido')
 where quando like '%assim que você troca%';

-- A linha do tempo dos pedidos.
update loja_evento set texto = 'Pedido feito; créditos reservados até a equipe confirmar'
 where tipo = 'CRIADO' and texto = 'Troca feita; créditos reservados até a equipe confirmar';
update loja_evento set texto = 'Pedido feito'    where tipo = 'CRIADO'   and texto = 'Troca feita';
update loja_evento set texto = 'Pedido aprovado' where tipo = 'APROVADO' and texto = 'Troca aprovada';

comment on table loja_opcao is 'As turmas e os horários das experiências com mentor (início, vagas e o link da sala, que só a equipe e quem pediu veem).';
comment on column empresa.trocas_ligadas is 'A chave dos pedidos da Loja na empresa, junto com a geral. Desligada, os líderes da empresa só juntam créditos e consultam o catálogo.';

-- Os avisos do sino que a Loja já deixou.
update portal_aviso set titulo = regexp_replace(titulo, '^Troca feita: ', 'Pedido feito: ')
 where chave like 'loja:%' and titulo like 'Troca feita: %';
update portal_aviso set titulo = regexp_replace(titulo, '^Troca confirmada: ', 'Pedido confirmado: ')
 where chave like 'loja:%' and titulo like 'Troca confirmada: %';
update portal_aviso set titulo = regexp_replace(titulo, '^Já dá para trocar: ', 'Já dá para pedir: ')
 where chave like 'loja:%' and titulo like 'Já dá para trocar: %';
