package br.com.diagnosticolider.conteudos;

import java.util.List;

import org.springframework.data.domain.Sort;
import org.springframework.data.repository.Repository;

import br.com.diagnosticolider.questionario.Dimensao;

/** As dimensões do diagnóstico, de todas as versões do questionário: os temas se ligam a elas pelo código. */
interface DimensoesDoDiagnostico extends Repository<Dimensao, Long> {

	List<Dimensao> findAll(Sort sort);

}
