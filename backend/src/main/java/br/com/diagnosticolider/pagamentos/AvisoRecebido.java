package br.com.diagnosticolider.pagamentos;

import java.util.Map;

/**
 * Um aviso como chegou.
 *
 * @param cabecalhos com o nome em minúsculas
 * @param chave a que veio no endereço ({@code ?chave=}), para os provedores que não assinam o que mandam (nula: não veio)
 * @param corpo sem mexer em nada: a assinatura vale para os bytes que chegaram
 */
public record AvisoRecebido(Map<String, String> cabecalhos, String chave, byte[] corpo) {
}
