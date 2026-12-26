-- =====================================================================
-- O acesso dos mentores (22/12/2026): o mentor entra no Portal do Líder e no app com a conta dele, responde as perguntas
-- das aulas dos conteúdos que ensina e participa da comunidade com o selo de mentor. Nunca entra no painel.
--
-- O papel não fica na conta: a cada chamada, o servidor olha se o e-mail dela está aqui, ativo (a mesma ideia da equipe,
-- que é reconhecida pelo usuário do painel). Desativar tira o papel na hora.
-- =====================================================================

create table mentor_acesso (
    id                bigint        generated always as identity primary key,
    mentor_id         bigint        not null unique references conteudo_mentor (id) on delete cascade,
    -- Em minúsculas, como em portal_conta.
    email             varchar(254)  not null unique check (email = lower(email)),
    ativo             boolean       not null default true,
    criado_em         timestamptz   not null,
    -- O e-mail das perguntas novas: a primeira sai na hora e as seguintes vão juntas; ou uma vez por dia; ou nunca.
    aviso_por_email   varchar(16)   not null default 'NA_HORA' check (aviso_por_email in ('NA_HORA', 'UMA_VEZ_POR_DIA', 'DESLIGADO')),
    -- Até que hora as perguntas já foram em algum e-mail, e quando saiu o último.
    email_ate         timestamptz   not null,
    email_em          timestamptz
);

-- A conta que nasceu do acesso do mentor (o e-mail e a senha do cadastro dele no painel): sem o papel de mentor (e sem
-- outro), ela não entra mais. Só dessa conta o painel define a senha.
alter table portal_conta add column cadastro_de_mentor boolean not null default false;

-- Quem da equipe recebe por e-mail as perguntas feitas à equipe.
alter table usuario add column perguntas_por_email boolean not null default false;
alter table usuario add column perguntas_email_ate timestamptz;
alter table usuario add column perguntas_email_em timestamptz;

-- ---------------------------------------------------------------------
-- As perguntas. destino: quem responde (o mentor da aula ou a equipe da plataforma). particular: só quem perguntou e quem
-- responde veem (as feitas à equipe); as outras ficam na aula para todos. As feitas à equipe podem não ter aula.
-- quem_ve_o_nome: a escolha de quem pergunta (as de antes seguem sem nome para ninguém, como a tela prometia).
-- continua_de_id: "Perguntar de novo", sempre ligada à primeira pergunta da conversa.
-- chegou_em: desde quando ela espera quem responde hoje (passar para a equipe recomeça a conta).
-- ---------------------------------------------------------------------
alter table comunidade_pergunta alter column conteudo drop not null;
alter table comunidade_pergunta alter column aula drop not null;
alter table comunidade_pergunta add column destino varchar(8) not null default 'MENTOR' check (destino in ('MENTOR', 'EQUIPE'));
alter table comunidade_pergunta add column particular boolean not null default false;
alter table comunidade_pergunta add column quem_ve_o_nome varchar(8) not null default 'NINGUEM'
    check (quem_ve_o_nome in ('NINGUEM', 'MENTOR', 'TODOS'));
alter table comunidade_pergunta add column continua_de_id bigint references comunidade_pergunta (id) on delete cascade;
alter table comunidade_pergunta add column chegou_em timestamptz;
alter table comunidade_pergunta add column passada_por varchar(120);
alter table comunidade_pergunta add column lembrada_em timestamptz;
update comunidade_pergunta set chegou_em = criado_em;
alter table comunidade_pergunta alter column chegou_em set not null;
alter table comunidade_pergunta add constraint comunidade_pergunta_aula_check check ((conteudo is null) = (aula is null));
alter table comunidade_pergunta add constraint comunidade_pergunta_sem_aula_check check (conteudo is not null or particular);

create index ix_comunidade_pergunta_continua on comunidade_pergunta (continua_de_id) where continua_de_id is not null;

-- As respostas. autor: quem assina. As de antes foram escritas pela equipe, então ficam assinadas por ela.
-- mentor_nome: o nome fica mesmo se o cadastro do mentor sair. resolveu: quantos tocaram em "Resolveu minha dúvida".
alter table comunidade_resposta_do_mentor alter column conteudo drop not null;
alter table comunidade_resposta_do_mentor alter column aula drop not null;
alter table comunidade_resposta_do_mentor add column autor varchar(8) not null default 'EQUIPE' check (autor in ('MENTOR', 'EQUIPE'));
alter table comunidade_resposta_do_mentor add column mentor_id bigint references conteudo_mentor (id) on delete set null;
alter table comunidade_resposta_do_mentor add column mentor_nome varchar(120);
alter table comunidade_resposta_do_mentor add column resolveu int not null default 0 check (resolveu >= 0);

create index ix_comunidade_resposta_do_mentor_mentor on comunidade_resposta_do_mentor (mentor_id, respondida_em desc)
    where mentor_id is not null;

create table comunidade_resposta_resolveu (
    conta_id     bigint       not null references portal_conta (id) on delete cascade,
    resposta_id  bigint       not null references comunidade_resposta_do_mentor (id) on delete cascade,
    criado_em    timestamptz  not null,
    primary key (conta_id, resposta_id)
);

create index ix_comunidade_resposta_resolveu on comunidade_resposta_resolveu (resposta_id);

-- O sino e o histórico de e-mails ganham o assunto do mentor.
alter table portal_aviso drop constraint portal_aviso_tipo_check;
alter table portal_aviso add constraint portal_aviso_tipo_check check (tipo in ('CERTIFICADO', 'INDICACAO', 'ESTREIA',
    'REVISAO', 'CHECK_IN', 'MEDIR', 'MARCO', 'SEMANA', 'NOVIDADE', 'NOVO_MODULO', 'EM_BREVE', 'LOJA', 'COMUNIDADE', 'MENTOR'));

alter table email_enviado drop constraint email_enviado_tipo_check;
alter table email_enviado add constraint email_enviado_tipo_check check (tipo in (
    'CONVITE', 'LEMBRETE', 'RESULTADO', 'GESTOR_DIARIO', 'GESTOR_FINAL', 'ACESSO_RH', 'ACESSO_PORTAL', 'SUA_SEMANA', 'LOJA',
    'COMUNIDADE', 'MENTOR'));
