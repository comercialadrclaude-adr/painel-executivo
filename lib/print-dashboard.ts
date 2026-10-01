/** Abre o relatório numa prévia em tela cheia, com os botões de imprimir e voltar. */
export async function openPrintPreview(html: string, onClose: () => void) {
  const frame = document.createElement("iframe");
  frame.title = "Resumo executivo do Painel";
  frame.className = "dashboard-print-frame";
  const loaded = new Promise<void>((resolve) =>
    frame.addEventListener("load", () => resolve(), { once: true }),
  );
  frame.srcdoc = html;
  document.body.append(frame);
  try {
    await loaded;
    const target = frame.contentDocument;
    if (!target) throw new Error("Não foi possível abrir o relatório de impressão.");
    const close = () => {
      frame.remove();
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
    throw error;
  }
}
