import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SISTEMA } from '../compartilhado/enderecos';
import { linkParaOSistema } from '../compartilhado/no-app';
import { PORTAL } from '../compartilhado/nomes';
import { CartaoDeContato } from '../compartilhado/pagina-de-texto/cartao-de-contato';
import { IndiceDaPagina } from '../compartilhado/pagina-de-texto/indice-da-pagina';
import { ResumoDaPagina } from '../compartilhado/pagina-de-texto/resumo-da-pagina';
import { TopoDaPagina } from '../compartilhado/pagina-de-texto/topo-da-pagina';
import { descreverPagina, dizerOEndereco } from '../compartilhado/tags-da-pagina';
import { RodapeDoInicio } from '../inicio/rodape/rodape';
import { Ficha } from './ficha-de-dados';
import { QuemResponde } from './quem-responde';
import { RESPONSAVEL, VERSOES } from './responsavel';
import {
  COOKIES,
  DIREITOS,
  FICA_DEPOIS_DA_CONTA,
  FICHAS,
  FORNECEDORES,
  INDICE,
  NAO_FAZEMOS,
  QUEM_VE,
  RESUMO,
  SAI_COM_A_CONTA,
} from './textos-da-privacidade';

/**
 * A política de privacidade, a mesma para o site e para o app (que abre este endereço). A App Store e o Google Play pedem que ela
 * seja pública, sem PDF e sem login. Só entra aqui o que o código faz: cada frase pode ser cobrada depois.
 */
@Component({
  selector: 'app-privacidade-pagina',
  host: { class: 'pagina-aberta' },
  imports: [
    CartaoDeContato,
    Ficha,
    IndiceDaPagina,
    QuemResponde,
    ResumoDaPagina,
    RodapeDoInicio,
    RouterLink,
    TopoDaPagina,
  ],
  templateUrl: './privacidade-pagina.html',
  styleUrl: '../compartilhado/pagina-de-texto/pagina-de-texto.css',
})
export class PrivacidadePagina {
  protected readonly responsavel = RESPONSAVEL;
  protected readonly versoes = VERSOES;
  protected readonly portal = PORTAL;
  protected readonly excluirConta = linkParaOSistema(SISTEMA + '/excluir-conta');
  protected readonly resumo = RESUMO;
  protected readonly partes = INDICE;
  protected readonly fichas = FICHAS;
  protected readonly quemVe = QUEM_VE;
  protected readonly naoFazemos = NAO_FAZEMOS;
  protected readonly fornecedores = FORNECEDORES;
  protected readonly direitos = DIREITOS;
  protected readonly sai = SAI_COM_A_CONTA;
  protected readonly fica = FICA_DEPOIS_DA_CONTA;
  protected readonly cookies = COOKIES;

  constructor() {
    dizerOEndereco('/privacidade');
    descreverPagina(
      'Política de Privacidade',
      'Quais dados o site e o aplicativo usam, para quê, por quanto tempo e quem recebe. E como ver, corrigir e apagar os seus.',
    );
  }
}
