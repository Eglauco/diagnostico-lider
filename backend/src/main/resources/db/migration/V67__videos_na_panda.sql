-- =====================================================================
-- Os vídeos passam a ficar na Panda Video (decisão do dono, 28/12/2026)
--
-- Cada vídeo guarda quem o toca (PANDA ou VIMEO), o código dele lá e a chave que o player pede junto: na Panda, a biblioteca
-- ("vz-..."); no Vimeo, o hash do vídeo não listado. O que já estava no Vimeo continua tocando de lá até alguém colar o link novo.
--
-- As colunas antigas (vimeo_id, vimeo_hash, trailer_vimeo e trailer_hash) ficam paradas: se for preciso voltar para a versão anterior
-- do servidor, ela ainda as lê. Saem numa migração futura, junto com o player do Vimeo.
-- =====================================================================
alter table conteudo
    add column trailer_provedor varchar(10) check (trailer_provedor in ('PANDA', 'VIMEO')),
    add column trailer_ref      varchar(40),
    add column trailer_chave    varchar(60),
    add constraint conteudo_trailer_inteiro check ((trailer_provedor is null) = (trailer_ref is null));

alter table conteudo_aula
    add column video_provedor varchar(10) check (video_provedor in ('PANDA', 'VIMEO')),
    add column video_ref      varchar(40),
    add column video_chave    varchar(60),
    add constraint conteudo_aula_video_inteiro check ((video_provedor is null) = (video_ref is null));

alter table conteudo_clipe
    add column video_provedor varchar(10) check (video_provedor in ('PANDA', 'VIMEO')),
    add column video_ref      varchar(40),
    add column video_chave    varchar(60),
    alter column vimeo_id drop not null;

update conteudo set trailer_provedor = 'VIMEO', trailer_ref = trailer_vimeo, trailer_chave = trailer_hash where trailer_vimeo is not null;
update conteudo_aula set video_provedor = 'VIMEO', video_ref = vimeo_id, video_chave = vimeo_hash where vimeo_id is not null;
update conteudo_clipe set video_provedor = 'VIMEO', video_ref = vimeo_id, video_chave = vimeo_hash;

alter table conteudo_clipe
    alter column video_provedor set not null,
    alter column video_ref set not null;
