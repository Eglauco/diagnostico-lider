-- Meu perfil do Portal do Líder: o WhatsApp e a foto de perfil da conta.
--
-- whatsapp: só os dígitos com DDD (10 ou 11), como o WhatsApp do painel. Nulo enquanto a pessoa não
-- salvou o perfil (a página sugere o número do diagnóstico mais recente); vazio quando ela tirou o número.
--
-- foto: a chave da foto atual (nula: sem foto). Os arquivos ficam em portal/contas/{id}/foto-{chave}-{largura}.jpg
-- e cada foto nova ganha outra chave: o endereço muda e o navegador nunca mostra a de antes.
alter table portal_conta
    add column whatsapp varchar(11),
    add column foto varchar(16);
