-- O diagnóstico pela empresa vira só um diagnóstico, separado do Portal do Líder (pedido do dono em 20/12/2026).

-- 1. O líder de empresa não dá mais WhatsApp: o link da empresa e o convite pessoal não pedem, e os números já
--    guardados saem, porque a finalidade (captar contato) acabou. O WhatsApp continua no link geral (sem empresa).
alter table diagnostico alter column whatsapp drop not null;

update diagnostico set whatsapp = null where empresa_id is not null;

alter table convite drop column whatsapp;

-- A linha do tempo dos convites guardava a troca de número ("WhatsApp: (vazio) → (11) 9…"), junto de outras
-- correções separadas por "; ": sai só o trecho do WhatsApp (e o registro fica sem detalhe se era o único).
update convite_evento
set detalhe = nullif(regexp_replace(regexp_replace(detalhe, 'WhatsApp: [^;]*(; )?', '', 'g'), '; $', ''), '')
where detalhe like '%WhatsApp:%';

-- 2. O portal não mostra mais de que empresa o líder veio: sai o "Mostrar minha empresa" do Meu perfil. O painel
--    continua sabendo a origem de cada um (comunidade_membro.empresa_id, para os números da comunidade).
alter table portal_conta drop column empresa_visivel;
