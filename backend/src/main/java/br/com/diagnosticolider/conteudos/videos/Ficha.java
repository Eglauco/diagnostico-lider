package br.com.diagnosticolider.conteudos.videos;

/** O que a Panda Video diz de um vídeo. imagem: o endereço da imagem dele lá (o servidor a copia para a S3). */
public record Ficha(Video video, String titulo, int segundos, int largura, int altura, String imagem) {
}
