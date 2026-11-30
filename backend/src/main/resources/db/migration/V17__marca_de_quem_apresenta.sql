-- A marca de quem apresenta o resultado para a diretoria (a consultoria dona do painel): uma só,
-- configurada no painel, ao lado da marca da empresa cliente nas telas da apresentação. O site vai
-- na tela de encerramento, junto do contato de quem apresenta (o usuário logado).
-- Logo no bucket: {ambiente}/apresentador/logo-v{versao}.png (a versão muda a cada envio).
create table apresentador (
    id            smallint primary key default 1 check (id = 1),
    nome          varchar(80),
    site          varchar(120),
    logo_versao   int check (logo_versao > 0),
    logo_largura  int check (logo_largura > 0),
    logo_altura   int check (logo_altura > 0),
    atualizado_em timestamptz not null default now()
);

insert into apresentador (id) values (1);
