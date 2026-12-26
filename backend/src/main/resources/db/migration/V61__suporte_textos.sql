-- Dois textos do Suporte que valem no site e no app: só o app diz "toque". Muda apenas o que ninguém editou no painel.
update suporte_dica
   set resposta = 'Use Denunciar na publicação ou na conversa. A pessoa não fica sabendo que foi você.'
 where resposta = 'Toque em Denunciar na publicação ou na conversa. A pessoa não fica sabendo que foi você.';

update suporte_resposta
   set texto = '{nome}, você consegue me mandar um print da tela? É só usar o ícone da imagem, ao lado do campo de escrever.'
 where atalho = 'print'
   and texto = '{nome}, você consegue me mandar um print da tela? Toque no ícone da imagem, ao lado do campo de escrever.';
