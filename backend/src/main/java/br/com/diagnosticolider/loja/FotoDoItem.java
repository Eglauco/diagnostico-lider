package br.com.diagnosticolider.loja;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma foto do item, na ordem da galeria: a chave dos arquivos na S3, em duas larguras, 4:3. A foto inicial de um item
 * (as da V35 e da V42) nasce só com a vista, o nome do JPEG em resources/loja/fotos-iniciais, e fica escondida até o
 * servidor subir o arquivo para a S3 (FotosIniciaisDaLoja), gravar a chave e limpar a vista.
 */
@Entity
@Table(name = "loja_foto")
class FotoDoItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "item_id", nullable = false)
	private Long itemId;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false, length = 160)
	private String legenda;

	@Column(length = 16)
	private String chave;

	/** A foto inicial que ainda vai para a S3; nula depois do envio. */
	@Column(length = 40)
	private String vista;

	protected FotoDoItem() {
	}

	FotoDoItem(Long itemId, int ordem, String legenda, String chave) {
		this.itemId = itemId;
		this.ordem = ordem;
		this.legenda = legenda;
		this.chave = chave;
	}

	Long getId() {
		return id;
	}

	Long getItemId() {
		return itemId;
	}

	int getOrdem() {
		return ordem;
	}

	void mudarOrdem(int ordem) {
		this.ordem = ordem;
	}

	String getLegenda() {
		return legenda;
	}

	void mudarLegenda(String legenda) {
		this.legenda = legenda;
	}

	String getChave() {
		return chave;
	}

	String getVista() {
		return vista;
	}

	/** A foto inicial já está na S3: daqui em diante, é uma foto como as do painel. */
	void enviada(String chave) {
		this.chave = chave;
		this.vista = null;
	}

}
