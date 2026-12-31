-- Atalho provisório (31/12/2026): os primeiros clipes do app são arquivos MP4 na nossa S3, até a Panda Video ter os vídeos em pé.
-- video_ref é a chave do arquivo (conteudos/clipes/{chave}.mp4), a mesma da imagem dele (miniatura).
alter table conteudo_clipe
    drop constraint conteudo_clipe_video_provedor_check,
    add constraint conteudo_clipe_video_provedor_check check (video_provedor in ('PANDA', 'VIMEO', 'S3'));
