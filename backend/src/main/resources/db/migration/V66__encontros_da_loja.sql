-- Os encontros ao vivo da Loja (27/12/2026): nove temas da Liderança Adulta com o Alê, on-line, pedidos com créditos.
--
-- As datas não vêm daqui: a equipe abre cada turma no painel (Loja, no item, em Datas). Um tema sem data aparece com
-- "Avise-me", e o painel mostra quantas pessoas pediram cada um.

-- Quanto dura: a hora em que o encontro termina, na agenda da pessoa e na conta de quando o link da sala sai do ar.
alter table loja_item add column duracao_min integer check (duracao_min between 15 and 480);
comment on column loja_item.duracao_min is 'Quanto dura o encontro, em minutos (nulo: não é um encontro, ou a equipe não informou).';

-- Uma turma cancelada fica no histórico, com o motivo que os líderes receberam.
alter table loja_opcao add column cancelada_em timestamptz;
alter table loja_opcao add column motivo varchar(300);
comment on column loja_opcao.cancelada_em is 'Quando a equipe cancelou a turma: os pedidos foram desfeitos e os créditos voltaram.';

-- O pedido de um encontro: o endereço da agenda, o lembrete da hora e as mudanças de data.
alter table loja_pedido add column agenda uuid not null default gen_random_uuid();
alter table loja_pedido add column lembrete_da_hora_em timestamptz;
alter table loja_pedido add column opcao_antes varchar(200);
alter table loja_pedido add column remarcacoes integer not null default 0 check (remarcacoes >= 0);
create unique index ux_loja_pedido_agenda on loja_pedido (agenda);
comment on column loja_pedido.agenda is 'O código do arquivo de agenda (/api/public/loja/agenda/{codigo}.ics), que abre sem senha e não leva o link da sala.';
comment on column loja_pedido.opcao_antes is 'A data de antes, quando a equipe mudou a turma. O líder vê as duas e pode cancelar até a hora.';

alter table loja_evento drop constraint loja_evento_tipo_check;
alter table loja_evento add constraint loja_evento_tipo_check check (tipo in
    ('CRIADO', 'APROVADO', 'ETAPA', 'RASTREIO', 'PREVISAO', 'NOTA', 'CANCELADO', 'RECUSADO', 'ENDERECO_APAGADO', 'REMARCADO'));

-- As experiências que já existiam: quanto duram e, como nos temas novos, só a vaga e o dia (o pedido se conclui sozinho depois do
-- encontro). O texto de cancelar diz o que o sistema faz: não há remarcação, e quem cancela a tempo pede outra data.
update loja_item set duracao_min = 60 where slug = 'clube-do-livro';
update loja_item set duracao_min = 120 where slug = 'mentoria-grupo';
update loja_item set duracao_min = 45 where slug = 'sessao-individual';
update loja_item set etapas = E'Vaga reservada\nEncontro realizado', cancela_ate = 0
where slug in ('clube-do-livro', 'mentoria-grupo') and etapas = E'Vaga reservada\nConfirmada\nRealizada';
update loja_item set etapas = E'Horário reservado\nSessão realizada', cancela_ate = 0
where slug = 'sessao-individual' and etapas = E'Horário reservado\nConfirmado\nRealizada';
update loja_item set cancelamento = 'Dá para cancelar até 2 dias antes do encontro, e os créditos voltam na hora.'
where slug in ('clube-do-livro', 'mentoria-grupo') and cancelamento = 'Dá para cancelar até 2 dias antes do encontro.';
update loja_item set cancelamento = 'Dá para cancelar até 2 dias antes da sessão, e os créditos voltam na hora.'
where slug = 'sessao-individual' and cancelamento = 'Dá para remarcar uma vez, até 2 dias antes.';

-- Os nove temas.
insert into loja_item (slug, nome, resumo, preco, icone, entrega, recebe, quando, quem, limite_periodo, limite_texto, cancelamento, etapas,
    cancela_ate, aprovacao, escolha, situacao, duracao_min, criado_em, atualizado_em)
select t.slug, t.nome, t.resumo, t.preco, t.icone, 'AGENDADO', t.recebe, 'Na data que você escolher, ao vivo e on-line', 'Alê Prates, ao vivo', 'ABERTO',
    '1 vaga por vez', 'Dá para cancelar até 2 dias antes do encontro, e os créditos voltam na hora.', E'Vaga reservada\nEncontro realizado', 0, false, 'TURMA',
    'PUBLICADO', t.duracao, now(), now()
from (values
    ('exigir-com-respeito', 'Exigir com respeito', 120, 60, 'conversa',
     'Verdade, cobrança e confiança: os três pilares de quem cobra sem diminuir ninguém.',
     E'Os três pilares da liderança adulta: verdade, cobrança e confiança\nComo cobrar com critério, sem gritar e sem deixar passar\nUm exercício para a sua próxima conversa com o time\nPerguntas ao vivo no final'),
    ('adulto-da-sala', 'Quem é o adulto da sala?', 120, 60, 'pessoas',
     'Os nove comportamentos que travam um time, como reconhecer cada um e o que fazer no lugar.',
     E'Os nove comportamentos, um a um, com cenas do dia a dia\nComo notar cada um, a começar por você\nO que o adulto da sala faz no lugar\nPerguntas ao vivo no final'),
    ('conversa-sem-sanduiche', 'A conversa sem sanduíche', 180, 60, 'conversa',
     'Fato, impacto e o que você espera, nessa ordem: como dizer o que é difícil sem esconder o recado entre dois elogios.',
     E'A ordem que deixa o recado claro: o fato, o impacto e o que você espera\nO que se perde quando a crítica fica escondida entre dois elogios\nA sua próxima conversa, escrita durante o encontro\nPerguntas ao vivo no final'),
    ('combinado-e-combinado', 'Combinado é combinado', 180, 60, 'arquivo',
     'Cobrar começa antes do prazo: como combinar o que precisa ser feito, por quem e até quando.',
     E'Como combinar antes: o que precisa ser feito, por quem e até quando\nO que dizer quando o prazo passa e ninguém fala nada\nUm combinado seu, escrito durante o encontro\nPerguntas ao vivo no final'),
    ('chega-de-deixa-que-eu-faco', 'Chega de “deixa que eu faço”', 180, 60, 'pessoa',
     'Como parar de refazer o trabalho do time e devolver a responsabilidade a quem é dela.',
     E'Quanto custa fazer no lugar do time, para você e para ele\nO que passar adiante, a quem e com que acompanhamento\nUma tarefa sua, passada adiante durante o encontro\nPerguntas ao vivo no final'),
    ('problema-na-mesa', 'Problema na mesa', 180, 60, 'pessoas',
     'Como falar do que todo mundo sabe e ninguém diz: o problema na mesa, com dono e com data, sem procurar culpado.',
     E'Como abrir o assunto que todo mundo evita\nO problema com dono e com data, sem procurar culpado\nComo conduzir a reunião quando a conversa esquenta\nPerguntas ao vivo no final'),
    ('lider-de-quem-era-colega', 'Líder de quem era colega', 180, 60, 'pessoa',
     'Ontem vocês dividiam a mesa, hoje você cobra a entrega. Como mudar de papel sem perder a relação nem a autoridade.',
     E'O que muda entre vocês quando você assume a liderança\nA primeira conversa: o que dizer ao time e a cada pessoa\nComo cobrar um amigo com o mesmo critério dos outros\nPerguntas ao vivo no final'),
    ('pergunte-ao-ale', 'Pergunte ao Alê', 250, 60, 'microfone',
     'Uma hora só de perguntas. Mande a sua situação antes ou pergunte ao vivo.',
     E'Uma hora de perguntas e respostas, sem apresentação\nA sua situação já vai no pedido, se você quiser\nAs perguntas dos outros líderes, que costumam ser as suas também'),
    ('oficina-conversa-dificil', 'Oficina: ensaie a conversa difícil', 500, 120, 'conversa',
     'Duas horas de prática em turma pequena: você leva a conversa que está adiando e ensaia antes de ter.',
     E'Uma turma pequena, para todo mundo praticar\nVocê leva a conversa que está adiando e ensaia em trio\nO Alê acompanha os ensaios e ajusta com você\nA sua conversa escrita, com o dia marcado para acontecer')
) as t (slug, nome, preco, duracao, icone, resumo, recebe)
where not exists (select 1 from loja_item i where i.slug = t.slug);

-- Três fotos por tema (scripts/fotos-da-loja/encontros.mjs), que o servidor leva para a S3 na primeira vez que roda.
insert into loja_foto (item_id, ordem, legenda, vista)
select i.id, f.ordem, f.legenda, f.vista
from loja_item i
join (values
    ('exigir-com-respeito', 0, 'Alê Prates sentado numa cadeira, olhando para você', 'encontro-exigir-capa'),
    ('exigir-com-respeito', 1, 'Os três pilares: verdade, cobrança e confiança', 'encontro-exigir-ideia'),
    ('exigir-com-respeito', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-exigir-sala'),
    ('adulto-da-sala', 0, 'Alê Prates de pé, de braços cruzados, diante de uma turma', 'encontro-adulto-capa'),
    ('adulto-da-sala', 1, 'Os nove comportamentos, cada um com o seu objeto', 'encontro-adulto-ideia'),
    ('adulto-da-sala', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-adulto-sala'),
    ('conversa-sem-sanduiche', 0, 'Alê Prates no meio de uma conversa, falando com as mãos', 'encontro-sanduiche-capa'),
    ('conversa-sem-sanduiche', 1, 'A ordem da conversa: o fato, o impacto e o que você espera', 'encontro-sanduiche-ideia'),
    ('conversa-sem-sanduiche', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-sanduiche-sala'),
    ('combinado-e-combinado', 0, 'Alê Prates apontando para o que escreveu num quadro', 'encontro-combinado-capa'),
    ('combinado-e-combinado', 1, 'Um combinado completo: o que, quem e até quando', 'encontro-combinado-ideia'),
    ('combinado-e-combinado', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-combinado-sala'),
    ('chega-de-deixa-que-eu-faco', 0, 'Alê Prates rindo durante um treinamento', 'encontro-deixa-capa'),
    ('chega-de-deixa-que-eu-faco', 1, 'Uma lista de tarefas em que cada uma ganha um dono', 'encontro-deixa-ideia'),
    ('chega-de-deixa-que-eu-faco', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-deixa-sala'),
    ('problema-na-mesa', 0, 'Alê Prates sentado, de pernas cruzadas, pronto para ouvir', 'encontro-mesa-capa'),
    ('problema-na-mesa', 1, 'O problema na mesa, com dono e com data', 'encontro-mesa-ideia'),
    ('problema-na-mesa', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-mesa-sala'),
    ('lider-de-quem-era-colega', 0, 'Alê Prates ao ar livre, olhando para o lado', 'encontro-colega-capa'),
    ('lider-de-quem-era-colega', 1, 'A primeira conversa, em três partes', 'encontro-colega-ideia'),
    ('lider-de-quem-era-colega', 2, 'A sala on-line: o Alê ao vivo e a turma de líderes', 'encontro-colega-sala'),
    ('pergunte-ao-ale', 0, 'Alê Prates sorrindo, de braços cruzados', 'encontro-pergunte-capa'),
    ('pergunte-ao-ale', 1, 'A sua situação vai no pedido, em poucas linhas', 'encontro-pergunte-ideia'),
    ('pergunte-ao-ale', 2, 'A sala on-line: o Alê responde a uma pergunta por vez', 'encontro-pergunte-sala'),
    ('oficina-conversa-dificil', 0, 'Alê Prates sorrindo, com as mãos juntas, diante de três círculos de luz', 'encontro-oficina-capa'),
    ('oficina-conversa-dificil', 1, 'O ensaio em trio: quem fala, quem ouve e quem observa', 'encontro-oficina-ideia'),
    ('oficina-conversa-dificil', 2, 'As salas pequenas: cada trio ensaia, e o Alê passa em todas', 'encontro-oficina-sala')
) as f (slug, ordem, legenda, vista) on f.slug = i.slug
where not exists (select 1 from loja_foto x where x.item_id = i.id);
