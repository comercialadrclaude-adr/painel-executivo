/** Abre o relatório numa prévia em tela cheia, com os botões de imprimir e voltar. */
export async function openPrintPreview(html: string, onClose: () => void) {
  const frame = document.createElement("iframe");
  frame.title = "Resumo executivo do Painel";
  frame.className = "dashboard-print-frame";
  const loaded = new Promise<void>((resolve) =>
    frame.addEventListener("load", () => resolve(), { once: true }),
  );
  // A prévia abre por um endereço blob: (não por srcdoc) para os links internos do relatório funcionarem: no PDF das duas
  // regiões, o botão "Ver LESTE ›" aponta para "#regiao-leste". Num documento srcdoc esse "#" é resolvido contra o endereço
  // do painel, então o clique carregava o painel dentro da prévia e o PDF salvo levava um link para o site (pedido do
  // usuário, 08/12/2026: "o botão do resumo do PDF não está funcionando"). Com o blob: o "#" é a própria folha: o clique
  // rola até a Leste e o Chrome grava o botão como link interno do PDF.
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  frame.src = url;
  document.body.append(frame);
  try {
    await loaded;
    const target = frame.contentDocument;
    if (!target) throw new Error("Não foi possível abrir o relatório de impressão.");
    const close = () => {
      frame.remove();
      URL.revokeObjectURL(url);
      onClose();
    };
    const printButton = target.querySelector<HTMLButtonElement>('[data-action="print"]');
    printButton?.addEventListener("click", () => frame.contentWindow?.print());
    target
      .querySelector('[data-action="close"]')
      ?.addEventListener("click", close);
    target.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    frame.classList.add("is-ready");
    printButton?.focus();
    return frame;
  } catch (error) {
    frame.remove();
    URL.revokeObjectURL(url);
    throw error;
  }
}
