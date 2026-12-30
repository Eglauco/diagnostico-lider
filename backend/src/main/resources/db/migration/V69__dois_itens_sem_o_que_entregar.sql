-- Mais dois itens saem da Loja (decisão do dono, 30/12/2026): "Aula bônus" e "Kit de planejamento do líder".
-- Eles prometem entrega na hora, mas a aula e o PDF ainda não existem. Quando existirem, voltam pelo painel, com o link de entrega.
-- Arquivados, somem da Loja e da lista do painel. O pedido que já existia continua no histórico de quem pediu, e a equipe ainda o
-- conclui ou devolve os créditos.
update loja_item
   set situacao = 'ARQUIVADO', atualizado_em = now()
 where slug in ('aula-bonus', 'kit-planejamento')
   and situacao <> 'ARQUIVADO';
