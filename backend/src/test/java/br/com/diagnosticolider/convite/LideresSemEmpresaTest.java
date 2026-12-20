package br.com.diagnosticolider.convite;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Os líderes sem empresa na aba Desenvolvimento do Diagnóstico Geral. */
class LideresSemEmpresaTest {

	@Test
	void aEmpresaDigitadaPerdeOsEspacosAMais() {
		assertThat(LideresSemEmpresa.empresaDigitada("  Grupo   Horizonte  ")).isEqualTo("Grupo Horizonte");
		assertThat(LideresSemEmpresa.empresaDigitada("   ")).isNull();
		assertThat(LideresSemEmpresa.empresaDigitada(null)).isNull();
	}

	@Test
	void oGrupoSemEmpresaEOMesmoZeroDoRankingEDasIndicacoes() {
		assertThat(LideresSemEmpresa.GRUPO).isZero()
			.isEqualTo(br.com.diagnosticolider.portal.IndicacoesDoPortal.SEM_EMPRESA);
	}

}
