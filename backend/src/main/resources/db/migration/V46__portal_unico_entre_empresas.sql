-- =====================================================================
-- Um Portal do Líder só para todos (decisão do dono, 19/12/2026): os líderes das empresas e os que vieram sem
-- empresa ficam juntos num ranking, numa comunidade e numa Loja; cada um mostra só de qual empresa veio. As chaves
-- por empresa (ranking e pedidos da Loja) saem; a chave geral da Loja continua.
--
-- Comunidade: todos vão para a chave 'aberta', que passa a ser a comunidade de todos (o nome ficou do tempo em que
-- cada empresa tinha a sua). O membro guarda a empresa de onde veio (empresa_id, a do diagnóstico mais recente que
-- vale, atualizada a cada acesso), que aparece ao lado do nome. Um ritual da Pergunta de segunda por semana: dos
-- que havia, um por comunidade, fica o mais antigo, com as respostas, as reações e quem seguia os outros.
--
-- portal_conta.empresa_visivel: o líder mostra a empresa no perfil, nos posts e no Top 10 (começa ligada; ele
-- desliga em Meu perfil). O nome no Top 10 volta a desligado para todos: o público do ranking mudou (agora é de
-- todas as empresas), e cada líder escolhe de novo.
-- =====================================================================

alter table comunidade_membro add column empresa_id bigint references empresa (id) on delete set null;

update comunidade_membro m
   set empresa_id = substring(m.comunidade from 9)::bigint
 where m.comunidade like 'empresa-%'
   and exists (select 1 from empresa e where e.id = substring(m.comunidade from 9)::bigint);

comment on column comunidade_membro.empresa_id is 'A empresa de onde o líder veio (a do diagnóstico mais recente que vale), atualizada a cada acesso; nula: veio sem empresa.';

-- O ritual de cada semana que fica: o mais antigo.
create temporary table ritual_que_fica on commit drop as
select p.id, p.semana, min(p.id) over (partition by p.semana) as fica
  from comunidade_post p
 where p.tipo = 'RITUAL';

delete from ritual_que_fica where id = fica;

update comunidade_resposta r set post_id = q.fica from ritual_que_fica q where r.post_id = q.id;

insert into comunidade_seguindo (conta_id, post_id, desde)
select s.conta_id, q.fica, s.desde from comunidade_seguindo s join ritual_que_fica q on q.id = s.post_id
on conflict do nothing;

insert into comunidade_reacao (conta_id, alvo, alvo_id, tipo, criado_em)
select x.conta_id, x.alvo, q.fica, x.tipo, x.criado_em
  from comunidade_reacao x join ritual_que_fica q on x.alvo = 'POST' and x.alvo_id = q.id
on conflict do nothing;

delete from comunidade_reacao x using ritual_que_fica q where x.alvo = 'POST' and x.alvo_id = q.id;

delete from comunidade_oculto_para o using ritual_que_fica q where o.alvo = 'POST' and o.alvo_id = q.id;

delete from comunidade_post p using ritual_que_fica q where p.id = q.id;

update comunidade_post p
   set respostas = (select count(*) from comunidade_resposta r
                     where r.post_id = p.id and r.apagado_em is null and r.oculto_em is null),
       apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO')
 where p.tipo = 'RITUAL';

update comunidade_membro set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_post set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_pergunta set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_denuncia set comunidade = 'aberta' where comunidade <> 'aberta';

alter table portal_conta add column empresa_visivel boolean not null default true;

comment on column portal_conta.empresa_visivel is 'O líder mostra a empresa de onde veio no perfil da comunidade, nos posts e no Top 10 (quando o nome aparece).';

update portal_conta set nome_no_ranking = false where nome_no_ranking;

alter table empresa drop column ranking_ligado;
alter table empresa drop column trocas_ligadas;
