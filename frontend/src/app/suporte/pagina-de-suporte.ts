import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmailDeContato } from '../compartilhado/email-de-contato';
import { SISTEMA } from '../compartilhado/enderecos';
import { EMAIL_DE_CONTATO, MARCA, PORTAL } from '../compartilhado/nomes';
import { CartaoDeContato } from '../compartilhado/pagina-de-texto/cartao-de-contato';
import { IndiceDaPagina } from '../compartilhado/pagina-de-texto/indice-da-pagina';
import { ResumoDaPagina } from '../compartilhado/pagina-de-texto/resumo-da-pagina';
import { TopoDaPagina } from '../compartilhado/pagina-de-texto/topo-da-pagina';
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

const PARTES = [
  { id: 'contato', nome: 'Fale com a gente' },
  { id: 'entrar', nome: 'Como entrar?' },
  { id: 'senha', nome: 'Esqueci a senha' },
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
  protected readonly urgentes = URGENTES.map((u) => ({
    ...u,
    href: `mailto:${EMAIL_DE_CONTATO}?subject=${encodeURIComponent(u.assunto)}`,
  }));
  protected readonly telefones = TELEFONES;

  protected readonly suporteDoPortal = SISTEMA + '/portal-lider/suporte';
  protected readonly entrar = SISTEMA + '/portal-lider/entrar';
  protected readonly senha = SISTEMA + '/portal-lider/esqueci-a-senha';
  protected readonly diagnostico = SISTEMA + '/diagnostico';
  protected readonly excluirConta = SISTEMA + '/excluir-conta';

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
