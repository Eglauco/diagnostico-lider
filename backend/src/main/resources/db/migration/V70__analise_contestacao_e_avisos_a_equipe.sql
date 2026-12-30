-- O provedor de pagamentos às vezes segura um pagamento para análise antes de aprovar: a cobrança ganha essa situação.
alter table assinatura_cobranca drop constraint if exists assinatura_cobranca_estado_check;
alter table assinatura_cobranca add constraint assinatura_cobranca_estado_check
    check (estado in ('ABERTA', 'EM_ANALISE', 'PAGA', 'FALHOU', 'DEVOLVIDA', 'CONTESTADA', 'CANCELADA'));

-- Até quando a empresa responde a uma contestação, no painel do provedor.
alter table assinatura_cobranca add column if not exists responder_ate timestamptz;

-- Quando a equipe recebeu o e-mail de cada caso, para ele sair uma vez só: a contestação, o pedido que o provedor não aceita, a devolução que
-- não termina e o aviso que não deu certo.
alter table assinatura_cobranca add column if not exists equipe_avisada_em timestamptz;
alter table assinatura_a_desfazer add column if not exists equipe_avisada_em timestamptz;
alter table assinatura add column if not exists equipe_avisada_em timestamptz;
alter table pagamento_aviso add column if not exists equipe_avisada_em timestamptz;
