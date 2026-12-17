-- Todo item da Store com 3 fotos, no mesmo layout (16/12/2026). Os itens que só tinham o ícone ganham as fotos
-- iniciais, como os itens físicos já tinham. A coluna vista passa a ser a foto inicial que ainda vai para a S3: o
-- servidor sobe o JPEG de resources/loja/fotos-iniciais (FotosIniciaisDaLoja), grava a chave e limpa a vista. Até
-- lá, a foto não aparece. Nenhum item que já tenha fotos ganha mais.
insert into loja_foto (item_id, ordem, legenda, vista)
select i.id, f.ordem, f.legenda, f.vista
from loja_item i
join (values
    ('doacao', 0, 'As três causas: educação de jovens, primeira infância e inclusão no trabalho', 'doacao-causas'),
    ('doacao', 1, 'Os seus créditos viram uma doação em seu nome', 'doacao-repasse'),
    ('doacao', 2, 'O comprovante do repasse, que chega por e-mail', 'doacao-comprovante'),
    ('pergunta-na-live', 0, 'Você escreve a pergunta pelo portal', 'live-pergunta'),
    ('pergunta-na-live', 1, 'O mentor responde ao vivo, na live do portal', 'live-ao-vivo'),
    ('pergunta-na-live', 2, 'Se não der tempo ao vivo, a resposta chega num vídeo curto', 'live-video'),
    ('acesso-antecipado', 0, 'O próximo conteúdo, com o selo Antecipado', 'antecipado-selo'),
    ('acesso-antecipado', 1, 'Ele abre para você 7 dias antes de abrir para todos', 'antecipado-calendario'),
    ('acesso-antecipado', 2, 'Ele aparece no início do portal', 'antecipado-inicio'),
    ('aula-bonus', 0, 'A aula bônus, que não está no catálogo', 'bonus-player'),
    ('aula-bonus', 1, 'Uma aula de 15 a 20 minutos', 'bonus-duracao'),
    ('aula-bonus', 2, 'Ela fica no seu portal para você rever quando quiser', 'bonus-lista'),
    ('kit-planejamento', 0, 'O kit em PDF, com 6 modelos', 'kit-capa'),
    ('kit-planejamento', 1, 'Os modelos: 1:1, feedback, metas, delegação, reunião e PDI', 'kit-modelos'),
    ('kit-planejamento', 2, 'O modelo do 1:1, preenchido', 'kit-1a1'),
    ('carta', 0, 'A carta assinada pela equipe da plataforma', 'carta-folha'),
    ('carta', 1, 'Os conteúdos que você concluiu', 'carta-conquistas'),
    ('carta', 2, 'Ela vai para o seu e-mail e, se você quiser, para o seu gestor ou o RH', 'carta-envio'),
    ('clube-do-livro', 0, 'O livro do trimestre, para conversar em grupo', 'clube-livro'),
    ('clube-do-livro', 1, 'O encontro on-line, com até 20 líderes e 1 hora', 'clube-encontro'),
    ('clube-do-livro', 2, 'O link da sala chega por e-mail um dia antes', 'clube-convite'),
    ('mentoria-grupo', 0, 'Antes do encontro, você manda o desafio que quer levar', 'mentoria-desafio'),
    ('mentoria-grupo', 1, 'A turma on-line: o mentor e de 8 a 15 líderes', 'mentoria-sala'),
    ('mentoria-grupo', 2, 'O mentor prepara a conversa com os desafios da turma', 'mentoria-quadro'),
    ('sessao-individual', 0, 'Você escolhe um dos horários que os mentores abriram', 'sessao-agenda'),
    ('sessao-individual', 1, '45 minutos a sós com o mentor, on-line', 'sessao-chamada'),
    ('sessao-individual', 2, 'A conversa é sobre o desafio que você escolher', 'sessao-desafio')
) as f (slug, ordem, legenda, vista) on f.slug = i.slug
where not exists (select 1 from loja_foto x where x.item_id = i.id);

comment on column loja_foto.vista is 'A foto inicial que ainda vai para a S3 (o nome do JPEG em resources/loja/fotos-iniciais); some quando a chave é gravada.';
