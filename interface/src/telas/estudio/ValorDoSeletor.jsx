// O navegador mantém a opção e o texto sincronizados, inclusive pelo teclado.
// O botão inicial é inerte conforme a semântica de select personalizável.
export default function ValorDoSeletor() {
  if (typeof HTMLSelectedContentElement === "undefined") return null;
  return <button type="button" aria-hidden="true"><selectedcontent /></button>;
}
