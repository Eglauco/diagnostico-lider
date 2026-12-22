-- =====================================================================
-- O que as lojas (Apple e Google) e a LGPD pedem do app Liderança Adulta (21/12/2026):
--
-- 1. Excluir a conta: no app (Meu perfil) e na página pública /excluir-conta, sem o app. O código vai por e-mail
--    (finalidade EXCLUSAO) e confirma. A conta sai com tudo o que é dela: o banco já apaga em cascata o progresso, os
--    certificados, os pontos, os créditos, os pedidos da Loja, o endereço, o perfil, as conversas, as respostas, as
--    reações e as denúncias. A foto do perfil sai da S3 depois.
--
-- 2. Bloquear um líder na comunidade (Apple 1.2, "block abusive users"; Google, "blocking objectionable UGC and
--    users"): quem bloqueia deixa de ver as conversas, as respostas e o perfil de quem bloqueou, e o outro também
--    deixa de ver os de quem bloqueou (assim não há como responder nem procurar). Nenhum dos dois recebe aviso do
--    outro. Só quem bloqueou pode desbloquear; o bloqueado não é avisado.
-- =====================================================================

alter table portal_codigo drop constraint portal_codigo_finalidade_check;
alter table portal_codigo add constraint portal_codigo_finalidade_check
    check (finalidade in ('CADASTRO', 'SENHA', 'EXCLUSAO'));

create table comunidade_bloqueio (
    conta_id     bigint      not null references portal_conta (id) on delete cascade,
    bloqueado_id bigint      not null references portal_conta (id) on delete cascade,
    criado_em    timestamptz not null,
    primary key (conta_id, bloqueado_id),
    check (conta_id <> bloqueado_id)
);

create index ix_comunidade_bloqueio_bloqueado on comunidade_bloqueio (bloqueado_id);

comment on table comunidade_bloqueio is
    'Quem bloqueou quem na comunidade. Vale nos dois sentidos: nenhum dos dois vê as conversas, as respostas e o perfil do outro.';
