-- =====================================================================
-- O Portal do Líder sem vínculo nenhum com empresa (decisão do dono em 20/12/2026: "não vai fazer mais diferença").
-- O diagnóstico da empresa já era separado do portal (V47); agora o que é do portal deixa de guardar a empresa:
--
-- comunidade_membro.empresa_id: a empresa de onde o líder veio, que só servia aos números da comunidade por empresa no
--   painel. Os números passam a ser de todos.
-- loja_pedido.empresa_id: a empresa de onde o líder veio, guardada no pedido para o filtro do painel. O filtro sai.
-- portal_indicacao.empresa_id: o grupo da indicação (a empresa ou nula, sem empresa). A indicação passa a ser uma por
--   e-mail e conteúdo: das repetidas, fica a mais recente (com quem indicou por último).
-- comunidade (membro, post, pergunta, denúncia): só a chave 'aberta', a comunidade de todos ('empresa-N' ficou do
--   tempo em que cada empresa tinha a sua; a V46 já tinha juntado todas).
--
-- O que é do diagnóstico da empresa (diagnostico.empresa_id, campanhas, convites, gestores) fica como está.
-- =====================================================================

alter table comunidade_membro drop column empresa_id;

alter table loja_pedido drop column empresa_id;

delete from portal_indicacao i
 using portal_indicacao j
 where j.email = i.email
   and j.conteudo = i.conteudo
   and (j.indicada_em > i.indicada_em or (j.indicada_em = i.indicada_em and j.id > i.id));

alter table portal_indicacao drop constraint portal_indicacao_empresa_id_email_conteudo_key;

alter table portal_indicacao drop column empresa_id;

alter table portal_indicacao add constraint portal_indicacao_email_conteudo_key unique (email, conteudo);

update comunidade_membro set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_post set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_pergunta set comunidade = 'aberta' where comunidade <> 'aberta';
update comunidade_denuncia set comunidade = 'aberta' where comunidade <> 'aberta';

alter table comunidade_membro drop constraint comunidade_membro_comunidade_check;
alter table comunidade_membro add constraint comunidade_membro_comunidade_check check (comunidade = 'aberta');

alter table comunidade_post drop constraint comunidade_post_comunidade_check;
alter table comunidade_post add constraint comunidade_post_comunidade_check check (comunidade = 'aberta');

alter table comunidade_pergunta drop constraint comunidade_pergunta_comunidade_check;
alter table comunidade_pergunta add constraint comunidade_pergunta_comunidade_check check (comunidade = 'aberta');

alter table comunidade_denuncia drop constraint comunidade_denuncia_comunidade_check;
alter table comunidade_denuncia add constraint comunidade_denuncia_comunidade_check check (comunidade = 'aberta');
