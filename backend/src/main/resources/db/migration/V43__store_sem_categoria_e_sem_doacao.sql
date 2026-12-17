-- A Store sem categorias e sem doação (decisão do dono, 16/12/2026). O catálogo não se divide mais por
-- categoria (Mentor, Estudo, Reconhecimento, Doar): nem no cadastro, nem no filtro, nem nos números da
-- empresa. E os créditos nunca viram dinheiro para doação: saem a entrega DOACAO, a escolha CAUSA (que só
-- a doação usava) e o item "Doação a uma causa". Com a chave da empresa desligada, ninguém troca nada: os
-- líderes seguem juntando créditos e vendo o catálogo até a empresa liberar.

-- Os pedidos de doação saem com os movimentos deles (a troca e a devolução somem juntas, e quem tinha uma
-- doação em aberto recebe os créditos de volta), os avisos do sino que apontam para eles e os "Avise-me" do
-- item. Os eventos dos pedidos saem em cascata.
delete from portal_aviso a
using loja_pedido p
join loja_item i on i.id = p.item_id
where i.entrega = 'DOACAO'
  and a.chave like 'loja:pedido:' || p.id || ':%';

delete from portal_aviso a
using loja_item i
where i.entrega = 'DOACAO'
  and a.chave like 'loja:item:' || i.id || ':%';

delete from loja_movimento
where pedido_id in (select p.id from loja_pedido p join loja_item i on i.id = p.item_id where i.entrega = 'DOACAO');

delete from loja_pedido
where item_id in (select id from loja_item where entrega = 'DOACAO');

-- O item sai com as fotos, as causas (loja_opcao) e os "Avise-me" em cascata; a meta de quem juntava para
-- ele fica vazia (on delete set null).
delete from loja_item where entrega = 'DOACAO';

-- Nenhum outro item usa a causa; por garantia, um que usasse fica sem escolha.
update loja_item set escolha = null where escolha = 'CAUSA';

alter table loja_item drop column categoria;

alter table loja_item drop constraint loja_item_entrega_check;
alter table loja_item add constraint loja_item_entrega_check
    check (entrega in ('NA_HORA', 'AGENDADO', 'FISICO'));

alter table loja_item drop constraint loja_item_escolha_check;
alter table loja_item add constraint loja_item_escolha_check
    check (escolha in ('PERGUNTA', 'TURMA', 'DESTINATARIO', 'DEDICATORIA'));

comment on table loja_opcao is 'As turmas e os horários das experiências com mentor (início, vagas e o link da sala, que só a equipe e quem trocou veem).';
comment on column loja_item.entrega is 'Como chega: NA_HORA (digital), AGENDADO (com data marcada) ou FISICO (pelo correio).';
comment on column empresa.trocas_ligadas is 'A chave das trocas da empresa, junto com a geral. Desligada, os líderes da empresa só juntam créditos e consultam o catálogo.';
