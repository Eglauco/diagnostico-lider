-- =====================================================================
-- O Portal do Gestor saiu de vez (decisão do dono em 21/12/2026): o gestor só recebe os e-mails da avaliação, o
-- relatório diário de participação e o aviso de encerramento, sem página, sem código de acesso e sem botão para a
-- plataforma. Os links antigos (/portal-gestor e /acompanhar) caem na página não encontrada.
--
-- rh_codigo, rh_acesso e rh_atividade: os códigos de entrada, os aparelhos conectados e o que o gestor fez na página.
--   Saem inteiras. O que o gestor fez nos convites fica na linha do tempo de cada líder (evento_convite, com o autor
--   "RH · e-mail"), como histórico.
-- empresa.capa_*: a imagem do topo da página do RH. A empresa fica só com a foto da apresentação para a diretoria
--   (as colunas fundo_*). O arquivo de cada imagem vai para arquivo_a_apagar e sai da S3 na subida do servidor
--   (ArquivosAApagar), porque a migração não fala com o bucket.
--
-- Os valores ACESSO_RH (e-mail), CONTATO_EMAIL e CONTATO_WHATSAPP (eventos) continuam aceitos: são do histórico.
-- =====================================================================

create table arquivo_a_apagar (
    caminho   varchar(300) primary key,
    motivo    varchar(200) not null,
    criado_em timestamptz  not null default now()
);

comment on table arquivo_a_apagar is
    'Arquivos da S3 que o banco deixou de usar: o servidor apaga cada um na subida e tira a linha (ArquivosAApagar).';

insert into arquivo_a_apagar (caminho, motivo)
select 'empresas/' || id || '/capa-v' || capa_versao || '.jpg', 'A imagem do topo da página do RH (V51, 21/12/2026)'
  from empresa
 where capa_versao is not null;

drop table rh_atividade;

drop table rh_acesso;

drop table rh_codigo;

alter table empresa
    drop column capa_versao,
    drop column capa_largura,
    drop column capa_altura,
    drop column capa_foco_x,
    drop column capa_foco_y;
