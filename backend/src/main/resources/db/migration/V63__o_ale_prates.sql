-- Alê Prates é "o Alê": corrige os textos que vieram prontos com "a Alê" (os dois continuam editáveis no painel).
update conteudo
   set resumo = replace(replace(resumo, 'a Alê Prates', 'o Alê Prates'), 'A Alê Prates', 'O Alê Prates')
 where resumo like '%a Alê Prates%' or resumo like '%A Alê Prates%';

update conteudo_fileira
   set frase = replace(frase, 'pela Alê', 'pelo Alê')
 where frase like '%pela Alê%';
