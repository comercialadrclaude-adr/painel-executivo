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
    if (target.body?.hasAttribute("data-fit-sheet") && frame.contentWindow) fitSheetsToWindow(target, frame.contentWindow);
    printButton?.focus();
    return frame;
  } catch (error) {
    frame.remove();
    URL.revokeObjectURL(url);
    throw error;
  }
}

// A folha inteira na janela da prévia (pedido do usuário, 08/12/2026, com o print do PDF em paisagem cortado embaixo: "É só
// não cortar o conteúdo. Faça de forma que apareça o resumo sem cortar"). O PDF em paisagem (body com data-fit-sheet) tem
// folhas de ~670 px de altura e a janela, abaixo da barra do alto, costuma ter menos: as folhas encolhem na tela (zoom) até
// caberem inteiras na altura e na largura da janela, e voltam a crescer se a janela aumenta (nunca passam do tamanho real).
// Só na tela (@media screen): o PDF salvo e a impressão não mudam (cada região já cabe numa folha A4 deitada).
export function fitSheetsToWindow(doc: Document, view: Window) {
  const style = doc.createElement("style");
  style.setAttribute("data-fit-sheet-style", "");
  doc.head.append(style);
  const update = () => {
    style.textContent = "";
    const sheets = Array.from(doc.querySelectorAll<HTMLElement>("main"));
    if (!sheets.length) return;
    const height = Math.max(...sheets.map((sheet) => sheet.offsetHeight));
    const width = Math.max(...sheets.map((sheet) => sheet.offsetWidth));
    const bar = doc.querySelector<HTMLElement>(".toolbar")?.offsetHeight ?? 0;
    // 32 px: a margem de 16 px em cima e embaixo da folha.
    const zoom = Math.min(1, (view.innerHeight - bar - 32) / height, (view.innerWidth - 32) / width);
    if (zoom < 1) style.textContent = `@media screen { main { zoom: ${Math.max(0.4, zoom).toFixed(3)}; } }`;
  };
  update();
  view.addEventListener("resize", update);
}
