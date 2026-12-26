-- A equipe pode acabar com a pausa das mensagens de alguém antes do prazo (e a "até a equipe liberar" só acaba assim): quem liberou e
-- quando ficam no registro da denúncia, como as outras decisões.
alter table comunidade_denuncia add column liberada_em timestamptz;
alter table comunidade_denuncia add column liberada_por varchar(120);
alter table comunidade_denuncia add constraint comunidade_denuncia_liberada_check
    check ((liberada_em is null) = (liberada_por is null) and (liberada_em is null or pausa is not null));
