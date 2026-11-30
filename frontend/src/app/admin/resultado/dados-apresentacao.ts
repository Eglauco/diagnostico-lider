import { httpResource } from '@angular/common/http';
import { computed, inject, linkedSignal, resource } from '@angular/core';

import { PainelRh, ResultadoRh } from '../../acompanhar/rh-api';
import { modoDaLogo } from '../../compartilhado/logo-no-escuro';
import { SessaoPainel } from '../acesso/sessao';
import { API_ADMIN } from '../admin-modelos';
import { Apresentador, ModosLogo, montarRoteiro } from '../apresentacao/roteiro';

/**
 * O que a aba Resultado e a janela das notas carregam: o resultado do grupo com as ações, o topo
 * da página do RH (marca, prazo e participação), a marca dona do diagnóstico, como cada logo vai
 * sobre o fundo escuro e quem está logado (o contato do encerramento). Chame num contexto de
 * injeção (inicializador de campo de um componente).
 */
export function dadosDaApresentacao(empresaId: () => string | number | null | undefined) {
  const sessao = inject(SessaoPainel);
  const resultado = httpResource<ResultadoRh>(() => {
    const id = empresaId();
    return id ? `${API_ADMIN}/empresas/${id}/resultado` : undefined;
  });
  const painel = httpResource<PainelRh>(() => {
    const id = empresaId();
    return id ? `${API_ADMIN}/empresas/${id}/painel-rh` : undefined;
  });
  const apresentador = httpResource<Apresentador>(() => `${API_ADMIN}/apresentador`);

  /** Branca (vazada, de uma cor) ou na placa: lido da própria imagem, uma vez por logo. */
  const logos = resource({
    params: () => {
      // Sem a marca de quem apresenta (ainda não veio ou deu erro), só a da empresa conta.
      if (!painel.hasValue() || apresentador.isLoading()) return undefined;
      const quem = apresentador.hasValue() ? apresentador.value() : null;
      return { empresa: painel.value().empresa.logo?.url ?? null, apresentador: quem?.logo?.url ?? null };
    },
    loader: async ({ params }): Promise<ModosLogo> => {
      const [empresa, quem] = await Promise.all([modoDaLogo(params.empresa), modoDaLogo(params.apresentador)]);
      return { empresa, apresentador: quem };
    },
  });

  // Ao recarregar (o endereço assinado da logo muda), fica com o que já sabia: nada pisca.
  const modos = linkedSignal<ModosLogo | undefined, ModosLogo | null>({
    source: () => (logos.hasValue() ? logos.value() : undefined),
    computation: (atual, anterior) => atual ?? anterior?.value ?? null,
  });

  const roteiro = computed(() => {
    // Sem saber como as logos vão, ainda não há roteiro (a apresentação congela o que recebe).
    const m = modos();
    if (!m) return null;
    return montarRoteiro(
      resultado.hasValue() ? resultado.value() : null,
      painel.hasValue() ? painel.value() : null,
      apresentador.hasValue() ? apresentador.value() : null,
      m,
      sessao.usuario(),
    );
  });
  return {
    resultado,
    painel,
    apresentador,
    roteiro,
    recarregar() {
      resultado.reload();
      painel.reload();
    },
  };
}
