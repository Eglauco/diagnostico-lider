-- Regra do projeto (16/12/2026): todo arquivo fica na S3, nunca no banco, e nenhuma imagem vem de fora.
-- Os vídeos continuam no Vimeo, que é quem toca.

-- Os trailers de exemplo (vídeos do Pexels) viram links de exemplo do Vimeo: o vídeo da primeira aula
-- do conteúdo. Quem já tem trailer no Vimeo fica como está.
update conteudo c
   set trailer_vimeo = primeira.vimeo_id,
       trailer_hash = primeira.vimeo_hash
  from (select distinct on (m.conteudo_id) m.conteudo_id, a.vimeo_id, a.vimeo_hash
          from conteudo_aula a
          join conteudo_modulo m on m.id = a.modulo_id
         where a.vimeo_id is not null
         order by m.conteudo_id, m.ordem, a.ordem) primeira
 where primeira.conteudo_id = c.id
   and c.trailer_vimeo is null
   and c.trailer_exemplo is not null;

-- As capas de exemplo (fotos do Unsplash) e os trailers do Pexels saem: as capas já estão na S3.
alter table conteudo drop column capa_exemplo;
alter table conteudo drop column trailer_exemplo;

-- A miniatura da aula deixa de ser o endereço do CDN do Vimeo e passa a ser a chave da imagem copiada
-- para a S3 (conteudos/miniaturas/{chave}-{largura}.jpg). A cópia das aulas que já existem roda ao subir.
update conteudo_aula set miniatura = null;
alter table conteudo_aula alter column miniatura type varchar(16);
