package br.com.diagnosticolider.rh;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.empresa.EmpresaRepository;

/**
 * Na aba Líderes de uma empresa, o resumo do Portal do Líder de cada líder (desde quando, o último acesso, o tempo, os
 * concluídos, os certificados e os créditos). O acompanhamento completo, com as ações, fica no Desenvolvimento do
 * painel, com todos os líderes juntos (AdminTodosController). Exige usuário logado, como todo /api/admin.
 */
@RestController
@RequestMapping("/api/admin/empresas/{id}")
class AdminPortalDosLideresController {

	private final PortalDosLideres portal;

	private final EmpresaRepository empresas;

	AdminPortalDosLideresController(PortalDosLideres portal, EmpresaRepository empresas) {
		this.portal = portal;
		this.empresas = empresas;
	}

	/** O Portal do Líder de cada líder, para a aba Líderes: só quem já criou o acesso, com o id do convite. */
	@GetMapping("/lideres/portal")
	List<DesenvolvimentoDtos.PortalDoLider> portal(@PathVariable Long id) {
		if (!empresas.existsById(id)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
		return portal.daEmpresa(id);
	}

}
