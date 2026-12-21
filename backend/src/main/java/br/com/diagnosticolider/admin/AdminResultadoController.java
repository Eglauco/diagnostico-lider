package br.com.diagnosticolider.admin;

import java.time.Clock;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.acompanhamento.ResultadoDaEmpresa;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.empresa.LogomarcaService;
import br.com.diagnosticolider.admin.RhDtos.PainelRh;
import br.com.diagnosticolider.admin.RhDtos.ResultadoRh;

/**
 * No painel, a aba Resultado da empresa e a apresentação para a diretoria: o resultado do grupo (a
 * última foto anônima, que só o painel vê desde 20/12/2026: a equipe envia ao gestor por fora), com as
 * ações por faixa e por dimensão, e o topo da empresa (marca, prazo e participação ao vivo), que a apresentação usa. Exige usuário logado, como todo /api/admin.
 */
@RestController
@RequestMapping("/api/admin/empresas/{id}")
class AdminResultadoController {

	private final ResultadoDaEmpresa resultados;

	private final EmpresaRepository empresas;

	private final DiagnosticoRepository diagnosticos;

	private final ParticipacaoService participacao;

	private final LogomarcaService logomarcas;

	private final Clock clock;

	AdminResultadoController(ResultadoDaEmpresa resultados, EmpresaRepository empresas,
			DiagnosticoRepository diagnosticos, ParticipacaoService participacao, LogomarcaService logomarcas,
			Clock clock) {
		this.resultados = resultados;
		this.empresas = empresas;
		this.diagnosticos = diagnosticos;
		this.participacao = participacao;
		this.logomarcas = logomarcas;
		this.clock = clock;
	}

	@GetMapping("/resultado")
	ResultadoRh resultado(@PathVariable Long id) {
		empresa(id);
		return ResultadoRh.paraPainel(resultados.atual(id));
	}

	/** O topo da empresa (como a antiga página do RH mostrava): a apresentação usa a marca, o prazo e quem respondeu. */
	@GetMapping("/painel-rh")
	PainelRh painel(@PathVariable Long id) {
		Empresa empresa = empresa(id);
		var agora = clock.instant();
		int concluidos = (int) diagnosticos.countByEmpresaIdAndStatusAndInativadoEmIsNull(id, StatusDiagnostico.CONCLUIDO);
		return new PainelRh(logomarcas.marca(empresa), empresa.getEncerraEm(), empresa.encerrada(agora),
				participacao.aoVivo(id), concluidos, agora);
	}

	private Empresa empresa(Long id) {
		return empresas.findById(id).orElseThrow(() -> new NaoEncontradoException("Empresa não encontrada."));
	}

}
