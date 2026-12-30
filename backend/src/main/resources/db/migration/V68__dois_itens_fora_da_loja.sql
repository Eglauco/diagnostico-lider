-- Dois itens saem da Loja (decisão do dono, 29/12/2026): "Sua pergunta na próxima live" e "Acesso antecipado a um conteúdo novo".
-- Eles prometiam o que a plataforma não tem: não há live no portal, e um conteúdo novo abre para todos no mesmo dia.
-- Arquivados, somem da Loja e da lista do painel. O pedido que já existia continua no histórico de quem pediu, e a equipe ainda o
-- conclui ou devolve os créditos.
update loja_item
   set situacao = 'ARQUIVADO', atualizado_em = now()
 where slug in ('pergunta-na-live', 'acesso-antecipado')
   and situacao <> 'ARQUIVADO';
