-- =====================================================================
-- O app Liderança Adulta (Android e iOS), decisão do dono em 21/12/2026: o mesmo portal num app nativo, com o
-- cadastro direto no app, sem passar pelo diagnóstico individual (no site, o cadastro continua pedindo o diagnóstico).
--
-- portal_conta.cadastro_pelo_app: a conta nasceu no app. Ela vale como líder (comunidade, ranking e Loja) mesmo sem
--   diagnóstico; a faixa e a dimensão mais fraca ficam vazias até a pessoa fazer o diagnóstico com o mesmo e-mail.
-- portal_acesso.pelo_app: o aparelho entrou pelo app. O token vai no cabeçalho Authorization (não em cookie) e vale
--   180 dias desde o último uso (no navegador, 30).
-- =====================================================================

alter table portal_conta add column cadastro_pelo_app boolean not null default false;

comment on column portal_conta.cadastro_pelo_app is
    'A conta nasceu no app Liderança Adulta, sem o diagnóstico individual (vale como líder mesmo assim).';

alter table portal_acesso add column pelo_app boolean not null default false;

comment on column portal_acesso.pelo_app is
    'O aparelho entrou pelo app (token no cabeçalho Authorization, 180 dias desde o último uso).';
