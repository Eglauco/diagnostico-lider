import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmailDeContato } from '../compartilhado/email-de-contato';
import { SISTEMA } from '../compartilhado/enderecos';
import { linkParaOSistema } from '../compartilhado/no-app';
import {
  CRIAR_CONTA,
  DIAGNOSTICO,
  DIAGNOSTICO_INDIVIDUAL,
  EMAIL_DE_CONTATO,
  MARCA,
  PORTAL,
} from '../compartilhado/nomes';
import { CartaoDeContato } from '../compartilhado/pagina-de-texto/cartao-de-contato';
import { IndiceDaPagina } from '../compartilhado/pagina-de-texto/indice-da-pagina';
import { ResumoDaPagina } from '../compartilhado/pagina-de-texto/resumo-da-pagina';
import { TopoDaPagina } from '../compartilhado/pagina-de-texto/topo-da-pagina';
import { PLANO_NOS_APPS, PLANOS_NO_AR } from '../compartilhado/planos';
import { descreverPagina, dizerOEndereco } from '../compartilhado/tags-da-pagina';
import { RodapeDoInicio } from '../inicio/rodape/rodape';

/** Os casos que a equipe olha antes de todos, cada um com o assunto que já vai escrito no e-mail. */
const URGENTES = [
  {
    titulo: 'Imagem íntima sem permissão',
    texto:
      'Publicaram uma imagem íntima sua, ou de outra pessoa, sem consentimento? Avise a gente, mesmo sem ter conta. Quem fala pela vítima também pode avisar.',
    cuidado:
      'Não mande a imagem. Conte onde ela está, quem publicou e se é você quem aparece nela.',
    assunto: 'Imagem íntima',
    sobre: 'uma imagem íntima',
  },
  {
    titulo: 'Criança ou adolescente em risco',
    texto:
      'Viu algo que sexualiza, expõe ou põe em risco uma criança ou um adolescente? Avise na hora: o conteúdo sai do ar, a conta é encerrada e as autoridades são avisadas.',
    cuidado:
      'Não guarde, não mande e não compartilhe a imagem. Conte só onde ela está. Se há perigo agora, ligue 190.',
    assunto: 'Criança ou adolescente',
    sobre: 'criança ou adolescente em risco',
  },
];

/** Os telefones, os mesmos de PRECISA_DE_AJUDA (compartilhado/regras-da-comunidade.ts). */
const TELEFONES = [
  { numero: '190', para: 'Perigo imediato' },
  { numero: '180', para: 'Violência contra a mulher' },
  { numero: '188', para: 'Apoio emocional (CVV)' },
];

/**
 * O que mais se pergunta de uma assinatura, a partir do dia em que o plano pago é público. O que é só da App Store e do Google Play entra
 * quando o app também vender (as duas chaves estão em compartilhado/planos.ts).
 */
const DA_ASSINATURA = PLANOS_NO_AR
  ? [
      {
        comeco: 'Cancelar.',
        texto: PLANO_NOS_APPS
          ? 'Entre na conta e abra Meu plano: no portal, ele fica no menu do seu perfil; no aplicativo, em Minha jornada. É na hora, com protocolo. Se você assinou pelo iPhone, abra Ajustes, toque no seu nome e em Assinaturas.'
          : `Entre ${PORTAL.no} e abra Meu plano, no menu do seu perfil. É na hora, com protocolo.`,
      },
      {
        comeco: 'Receber o dinheiro de volta.',
        texto: `Nos primeiros 7 dias, desista em Meu plano, e devolvemos tudo.${
          PLANO_NOS_APPS
            ? ' Se você assinou pelo iPhone, peça à Apple em reportaproblem.apple.com.'
            : ''
        }`,
      },
      {
        comeco: 'Trocar o cartão.',
        texto: `Em Meu plano, no quadro Pagamento, toque em “Trocar”. O cartão novo paga já a próxima mensalidade, e o dia da cobrança não muda. Quando ainda não dá para trocar, a tela diz a partir de quando.${
          PLANO_NOS_APPS ? ' Se você assinou pelo aplicativo, a troca é na loja do celular.' : ''
        }`,
      },
      {
        comeco: 'Pagou e os conteúdos não abriram?',
        texto: `Confira se você entrou com o mesmo e-mail com que assinou: o plano é da conta, e não do aparelho. Depois, abra Meu plano: ele procura o pagamento na hora.${
          PLANO_NOS_APPS ? ' No aplicativo, toque ali em “Restaurar compras”.' : ''
        }`,
      },
      {
        comeco: 'Não consegue entrar na conta?',
        texto: 'Escreva para nós pelo e-mail da conta, e cancelamos para você.',
      },
      {
        comeco: 'Quer ler as regras?',
        texto: 'Elas estão nos Termos de uso, na parte “O plano gratuito e o plano pago”.',
      },
    ]
  : [];

const PARTES = [
  { id: 'contato', nome: 'Fale com a gente' },
  { id: 'entrar', nome: 'Como entrar?' },
  { id: 'senha', nome: 'Esqueci a senha' },
  ...(PLANOS_NO_AR ? [{ id: 'assinatura', nome: 'Assinatura e pagamento' }] : []),
  { id: 'excluir-conta', nome: 'Como excluir a conta?' },
  { id: 'denunciar', nome: 'Como denunciar?' },
  { id: 'ajuda', nome: 'Precisa de ajuda agora?' },
];

/**
 * O suporte público, o endereço que as lojas pedem na ficha do app: serve para quem não tem conta ou não consegue entrar. Quem está
 * dentro do portal ou do app fala com o Suporte de lá (portal/suporte/), que é outra coisa. Aqui não há promessa de prazo, a não ser
 * o das denúncias, o mesmo dos Termos.
 */
@Component({
  selector: 'app-pagina-de-suporte',
  host: { class: 'pagina-aberta' },
  imports: [
    CartaoDeContato,
    EmailDeContato,
    IndiceDaPagina,
    ResumoDaPagina,
    RodapeDoInicio,
    RouterLink,
    TopoDaPagina,
  ],
  templateUrl: './pagina-de-suporte.html',
  styleUrl: '../compartilhado/pagina-de-texto/pagina-de-texto.css',
})
export class PaginaDeSuporte {
  protected readonly marca = MARCA;
  protected readonly portal = PORTAL;
  protected readonly email = EMAIL_DE_CONTATO;
  protected readonly partes = PARTES;
  protected readonly daAssinatura = DA_ASSINATURA;
  protected readonly nomeDaParte = PARTES.find((p) => p.id === 'assinatura')?.nome;
  protected readonly urgentes = URGENTES.map((u) => ({
    ...u,
    href: `mailto:${EMAIL_DE_CONTATO}?subject=${encodeURIComponent(u.assunto)}`,
  }));
  protected readonly telefones = TELEFONES;

  protected readonly suporteDoPortal = SISTEMA + '/portal-lider/suporte';
  protected readonly entrar = SISTEMA + '/portal-lider/entrar';
  protected readonly senha = SISTEMA + '/portal-lider/esqueci-a-senha';
  protected readonly criarConta = SISTEMA + CRIAR_CONTA;
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly diagnostico = SISTEMA + DIAGNOSTICO;
  protected readonly excluirConta = linkParaOSistema(SISTEMA + '/excluir-conta');

  /** No celular, onde a lista do lado não cabe: o que a pessoa veio resolver. */
  protected readonly atalhos = [
    { para: 'entrar', texto: 'Entrar na conta, ou criar uma' },
    { para: 'senha', texto: 'Trocar a senha que esqueci' },
    { para: 'excluir-conta', texto: 'Excluir a conta' },
    { para: 'denunciar', texto: 'Denunciar algo que vi' },
    { para: 'ajuda', texto: 'Telefones para uma emergência' },
  ];

  constructor() {
    dizerOEndereco('/suporte');
    descreverPagina(
      'Suporte',
      'Como falar com a gente, entrar na conta, trocar a senha, excluir a conta e denunciar algo que você viu no portal ou no aplicativo.',
    );
  }
}
