/**
 * CSS lido como texto (`import css from './a.css' with { loader: 'text' }`): o relatório do líder manda o
 * próprio estilo ao servidor, que gera o PDF igual ao da impressão.
 */
declare module '*.css' {
  const texto: string;
  export default texto;
}
