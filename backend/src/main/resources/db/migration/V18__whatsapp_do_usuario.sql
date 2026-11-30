-- O WhatsApp de cada usuário do painel (só os dígitos: DDD e número). Quem apresenta o resultado
-- para a diretoria é o usuário logado: o nome, o e-mail e este WhatsApp vão no encerramento.
alter table usuario add column whatsapp varchar(11);
