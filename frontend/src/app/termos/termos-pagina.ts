import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmailDeContato } from '../compartilhado/email-de-contato';
import { SISTEMA } from '../compartilhado/enderecos';
import { linkParaOSistema } from '../compartilhado/no-app';
import { DIAGNOSTICO_INDIVIDUAL, EMAIL_DE_CONTATO, PORTAL } from '../compartilhado/nomes';
import { CartaoDeContato } from '../compartilhado/pagina-de-texto/cartao-de-contato';
import { IndiceDaPagina } from '../compartilhado/pagina-de-texto/indice-da-pagina';
import { ResumoDaPagina } from '../compartilhado/pagina-de-texto/resumo-da-pagina';
import { TopoDaPagina } from '../compartilhado/pagina-de-texto/topo-da-pagina';
import {
  PRECISA_DE_AJUDA,
  REGRAS_DA_COMUNIDADE,
  TITULOS_DAS_REGRAS,
} from '../compartilhado/regras-da-comunidade';
import { descreverPagina, dizerOEndereco } from '../compartilhado/tags-da-pagina';
import { DATA_DOS_TERMOS } from '../compartilhado/termos';
import { RodapeDoInicio } from '../inicio/rodape/rodape';
import { QuemResponde } from '../privacidade/quem-responde';
import { RESPONSAVEL } from '../privacidade/responsavel';
import {
  CLASSIFICACAO,
  DO_PLANO,
  Parte,
  PARTES,
  QUANTO_CUSTA,
  RESUMO,
  VERSOES,
} from './textos-dos-termos';

/**
 * Os Termos de uso do site, do portal e do app (que abre este endereço), aceitos no cadastro. Quem publica é o mesmo da política
 * (privacidade/responsavel.ts). Cada frase obriga quem oferece o serviço: só entra o que o sistema faz, e nada que tire um direito da
 * pessoa, porque o Código de Defesa do Consumidor anula. A versão aceita fica em compartilhado/termos.ts.
 */
@Component({
  selector: 'app-termos-pagina',
  host: { class: 'pagina-aberta' },
  imports: [
    CartaoDeContato,
    EmailDeContato,
    IndiceDaPagina,
    QuemResponde,
    ResumoDaPagina,
    RodapeDoInicio,
    RouterLink,
    TopoDaPagina,
  ],
  templateUrl: './termos-pagina.html',
  styleUrl: '../compartilhado/pagina-de-texto/pagina-de-texto.css',
})
export class TermosPagina {
  protected readonly responsavel = RESPONSAVEL;
  protected readonly portal = PORTAL;
  protected readonly email = EMAIL_DE_CONTATO;
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly data = DATA_DOS_TERMOS;
  protected readonly versoes = VERSOES;
  protected readonly classificacao = CLASSIFICACAO;
  protected readonly resumo = RESUMO;
  protected readonly quantoCusta = QUANTO_CUSTA;
  protected readonly doPlano = DO_PLANO;
  protected readonly regras = REGRAS_DA_COMUNIDADE;
  protected readonly titulos = TITULOS_DAS_REGRAS;
  protected readonly ajuda = PRECISA_DE_AJUDA;
  protected readonly excluirConta = linkParaOSistema(SISTEMA + '/excluir-conta');
  protected readonly certificado = linkParaOSistema(SISTEMA + '/certificado');

  /** O índice, com o número na frente de cada nome. */
  protected readonly partes = PARTES.map((p) => ({ id: p.id, nome: this.titulo(p.id) }));

  constructor() {
    dizerOEndereco('/termos');
    descreverPagina(
      'Termos de uso',
      'As regras para usar o site, o portal e o aplicativo: quem pode ter conta, o que não pode na comunidade, como denunciar e como sair.',
    );
  }

  /** "6. As regras da comunidade". */
  protected titulo(id: Parte): string {
    return `${this.numero(id)}. ${PARTES.find((p) => p.id === id)!.nome}`;
  }

  protected numero(id: Parte): number {
    return PARTES.findIndex((p) => p.id === id) + 1;
  }
}
