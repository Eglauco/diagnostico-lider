-- O Suporte ao vivo depois da revisão (24/12/2026): o que faltava guardar para a espera, os números e o registro dizerem a verdade.

-- "Fechar por hoje" e "Abrir por 1 hora" também dizem desde quando: a espera só perde (ou ganha) o tempo que mudou de verdade.
alter table suporte_geral add column fechado_desde timestamptz;
alter table suporte_geral add column aberto_desde timestamptz;
update suporte_geral set fechado_desde = coalesce(alterado_em, now()) where fechado_ate is not null;
update suporte_geral set aberto_desde = coalesce(alterado_em, now()) where aberto_ate is not null;

-- Um feriado em que a equipe atende no horário de sempre: segue a tabela da semana, com o almoço dela.
alter table suporte_dia add column semana boolean not null default false;
alter table suporte_dia add constraint suporte_dia_semana_check check (not semana or abre is null);

-- na_hora: o Suporte estava aberto quando o líder pediu ajuda.
-- conta_certa: a espera coube no que a tela disse (nula: a tela não disse nenhum tempo, ou ainda não dá para saber).
-- voltou_em: desde quando está de volta na fila (quem atendia saiu, ou o líder continuou a conversa).
alter table suporte_atendimento add column na_hora boolean not null default true;
alter table suporte_atendimento add column conta_certa boolean;
alter table suporte_atendimento add column voltou_em timestamptz;
update suporte_atendimento set na_hora = not recado;
update suporte_atendimento set conta_certa = assumido_em <= prometido_ate where assumido_em is not null and prometido_ate is not null;
update suporte_atendimento set voltou_em = coalesce(reaberto_em, ultima_da_equipe_em, na_fila_desde) where situacao = 'NA_FILA' and voltou;

-- A mesma nota mandada de novo não grava duas vezes.
alter table suporte_nota add column chave uuid;
create unique index ux_suporte_nota_chave on suporte_nota (atendimento_id, chave) where chave is not null;

create index ix_suporte_assumido_em on suporte_atendimento (assumido_em) where assumido_em is not null;
create index ix_suporte_resposta_em on suporte_atendimento (primeira_resposta_em) where primeira_resposta_em is not null;
create index ix_suporte_assunto on suporte_atendimento (assunto_id) where assunto_id is not null;
create index ix_suporte_da_equipe_em on suporte_atendimento (ultima_da_equipe_em) where ultima_da_equipe_em is not null;
create index ix_suporte_avaliacao_sem_olhar on suporte_avaliacao (atendimento_id) where vista_em is null;
