/** O que a verificação pública (GET /api/public/certificados/{código}) entrega. O e-mail nunca vem. */
export interface CertificadoPublico {
  /** "7KQ9-M2XD-4TBW". */
  codigo: string;
  /** O nome da pessoa, como sai no certificado. */
  nome: string;
  /** O endereço do conteúdo no portal. */
  conteudo: string;
  conteudoNome: string;
  categoria: string;
  mentores: string[];
  /** A carga horária em minutos (0: o conteúdo não tinha a duração). */
  minutos: number;
  /** O conteúdo tinha avaliação: a pessoa passou com 7,0 em cada módulo. */
  avaliado: boolean;
  concluidoEm: string;
  emitidoEm: string;
  /** O endereço desta verificação (o mesmo do QR Code do PDF e do LinkedIn). */
  endereco: string;
  emissor: {
    nome: string | null;
    cnpj: string | null;
    assinatura: string | null;
    cargo: string | null;
    /** O id da página da empresa no LinkedIn (null: vai o nome). */
    linkedin: string | null;
  };
  /** Quem abriu é a dona do certificado (a sessão do portal neste aparelho é a dela). */
  seu: boolean;
  /** De uma conta de demonstração, fictícia: o certificado não comprova nada. */
  demonstracao?: boolean;
}

export const enderecoDoPdf = (codigo: string) =>
  `/api/public/certificados/${encodeURIComponent(codigo)}/certificado.pdf`;

/**
 * A curva do certificado: sai da margem e sobe até o ponto (o mesmo caminho do PDF, em
 * templates/relatorio/certificado.html). Desenhada num quadro de 1000 × 100 sem manter a proporção;
 * o ponto fica fora do SVG, em {@link PONTO_DA_CURVA}, para continuar redondo.
 */
export const CAMINHO_DA_CURVA = 'M0 92 C 210 92 330 90 470 66 S 760 16 976 12';
export const PONTO_DA_CURVA = { x: 97.6, y: 12 };

const DIA_LONGO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const DIA_CURTO = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const ANO_E_MES = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

/** "8 de dezembro de 2026", no horário de Brasília. */
export const dataPorExtenso = (iso: string) => DIA_LONGO.format(new Date(iso));

/** "08/12/2026", no horário de Brasília. */
export const dataCurta = (iso: string) => DIA_CURTO.format(new Date(iso));

/** A carga horária como no PDF: "47 min", "2h", "2h30" (null: sem a duração). */
export function cargaHoraria(minutos: number): string | null {
  if (!(minutos > 0)) return null;
  if (minutos < 60) return `${minutos} min`;
  const resto = minutos % 60;
  return `${Math.floor(minutos / 60)}h${resto ? String(resto).padStart(2, '0') : ''}`;
}

/** O que o certificado é: o mesmo texto do PDF (templates/relatorio/certificado.html). */
export function natureza(c: Pick<CertificadoPublico, 'minutos' | 'demonstracao'>): string {
  if (c.demonstracao) {
    return 'Certificado de demonstração, de uma conta fictícia. Não comprova a conclusão de um conteúdo.';
  }
  return c.minutos > 0
    ? 'Curso livre. Comprova a conclusão do conteúdo e a carga horária. Não é diploma.'
    : 'Curso livre. Comprova a conclusão do conteúdo. Não é diploma.';
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
export function juntarNomes(nomes: string[]): string {
  if (nomes.length < 2) return nomes[0] ?? '';
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/**
 * O "Adicionar ao perfil" do LinkedIn, com tudo preenchido: o nome do conteúdo, quem emite (a página
 * da empresa, se configurada), o mês da conclusão, o código e o endereço da verificação.
 */
export function linkDoLinkedin(c: CertificadoPublico): string {
  const [ano, mes] = ANO_E_MES.format(new Date(c.concluidoEm)).split('-');
  const p = new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: c.conteudoNome });
  if (c.emissor.linkedin) p.set('organizationId', c.emissor.linkedin);
  else p.set('organizationName', c.emissor.nome ?? 'Alê Prates');
  p.set('issueYear', String(Number(ano)));
  p.set('issueMonth', String(Number(mes)));
  p.set('certUrl', c.endereco);
  p.set('certId', c.codigo);
  return `https://www.linkedin.com/profile/add?${p}`;
}
