const CHART_SELECTOR = ".recharts-wrapper > svg.recharts-surface";
const SVG_STYLES = [
  "color", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity",
  "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing",
  "text-anchor", "dominant-baseline",
] as const;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Wait for mounted tabs and ResizeObserver, rather than guessing a fixed delay. */
export async function waitForPrintCharts(root: HTMLElement) {
  await document.fonts.ready;
  const deadline = performance.now() + 8000;
  let previous = "";
  let stableFrames = 0;
  while (performance.now() < deadline) {
    await nextFrame();
    const containers = Array.from(root.querySelectorAll(".recharts-responsive-container"));
    const charts = Array.from(root.querySelectorAll<SVGSVGElement>(CHART_SELECTOR));
    const dimensions = charts.map((svg) => {
      const { width, height } = svg.getBoundingClientRect();
      return width > 0 && height > 0 ? `${width}:${height}:${svg.innerHTML.length}` : "";
    });
    const signature = dimensions.join("|");
    if (charts.length === containers.length && dimensions.every(Boolean)) {
      stableFrames = signature === previous ? stableFrames + 1 : 0;
      if (stableFrames >= 3) return;
    } else stableFrames = 0;
    previous = signature;
  }
  throw new Error("Os gráficos não terminaram de carregar. Tente gerar o PDF novamente.");
}

/** Freeze the actual plot surface, never the small SVG icons inside a legend. */
async function chartImage(svg: SVGSVGElement) {
  const { width, height } = svg.getBoundingClientRect();
  if (!width || !height) throw new Error("Um gráfico está sem dimensões para o PDF.");
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const originals = [svg, ...svg.querySelectorAll<SVGElement>("*")];
  const copies = [copy, ...copy.querySelectorAll<SVGElement>("*")];
  originals.forEach((element, index) => {
    const style = getComputedStyle(element);
    SVG_STYLES.forEach((property) => copies[index].style.setProperty(property, style.getPropertyValue(property)));
  });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.style.width = `${width}px`;
  copy.style.height = `${height}px`;
  copy.style.visibility = "visible";
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * 2);
    canvas.height = Math.ceil(height * 2);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar os gráficos do PDF.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const frozen = document.createElement("img");
    frozen.src = canvas.toDataURL("image/png");
    frozen.alt = svg.closest('[data-slot="card"]')?.querySelector('[data-slot="card-title"]')?.textContent ?? "Gráfico";
    frozen.className = "print-chart-image";
    frozen.width = Math.round(width);
    frozen.height = Math.round(height);
    return frozen;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A separate, static document cannot be emptied by React/ResizeObserver at print time. */
export async function createPrintReport(root: HTMLElement, heading: HTMLElement, title: string, onClose: () => void) {
  await waitForPrintCharts(root);
  const report = document.createElement("main");
  report.className = "dashboard-print-report";
  report.append(heading.cloneNode(true));
  for (const section of root.querySelectorAll<HTMLElement>("[data-print-section]")) {
    const copy = section.cloneNode(true) as HTMLElement;
    copy.removeAttribute("hidden");
    copy.removeAttribute("aria-hidden");
    copy.removeAttribute("data-state");
    const originalCharts = Array.from(section.querySelectorAll<SVGSVGElement>(CHART_SELECTOR));
    const copiedCharts = Array.from(copy.querySelectorAll<SVGSVGElement>(CHART_SELECTOR));
    // Work sequentially so large bases do not retain all chart canvases at once.
    for (let index = 0; index < originalCharts.length; index++) {
      copiedCharts[index].replaceWith(await chartImage(originalCharts[index]));
    }
    // Recharts 3 uses a zero-size measurement div around the plot. It is
    // useful to ResizeObserver but would collapse a static percentage image.
    copy.querySelectorAll(".recharts-responsive-container").forEach((container) => {
      const wrapper = container.querySelector(".recharts-wrapper");
      if (wrapper) container.replaceChildren(wrapper);
    });
    copy.querySelectorAll("[data-no-print], .recharts-tooltip-wrapper, script").forEach((element) => element.remove());
    report.append(copy);
  }
  const frame = document.createElement("iframe");
  frame.title = "Relatório completo do Painel Executivo";
  frame.className = "dashboard-print-frame";
  document.body.append(frame);
  try {
    const target = frame.contentDocument;
    if (!target) throw new Error("Não foi possível abrir o relatório de impressão.");
    target.documentElement.lang = "pt-BR";
    target.title = title;
    const toolbar = target.createElement("nav");
    toolbar.className = "print-report-toolbar";
    toolbar.setAttribute("data-no-print", "");
    toolbar.setAttribute("aria-label", "Ações do relatório");
    const label = target.createElement("strong");
    label.textContent = "Relatório completo";
    const printButton = target.createElement("button");
    printButton.type = "button";
    printButton.textContent = "Imprimir / Salvar PDF";
    printButton.addEventListener("click", () => frame.contentWindow?.print());
    const closeButton = target.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "Voltar ao painel";
    const close = () => { frame.remove(); onClose(); };
    closeButton.addEventListener("click", close);
    target.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    toolbar.append(label, printButton, closeButton);
    target.body.append(toolbar);
    const styles = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map((link) =>
      new Promise<void>((resolve, reject) => {
        const stylesheet = target.createElement("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = link.href;
        stylesheet.onload = () => resolve();
        stylesheet.onerror = () => reject(new Error("Não foi possível carregar o estilo do PDF."));
        target.head.append(stylesheet);
      }),
    );
    document.querySelectorAll("style").forEach((style) => target.head.append(style.cloneNode(true)));
    target.body.append(target.importNode(report, true));
    await Promise.all(styles);
    await target.fonts.ready;
    await Promise.all(Array.from(target.images).map((image) => image.decode()));
    for (const image of target.querySelectorAll<HTMLImageElement>(".print-chart-image")) {
      const { width, height } = image.getBoundingClientRect();
      if (!width || !height) throw new Error("Um gráfico ficou sem espaço no relatório. Tente gerar o PDF novamente.");
    }
    frame.classList.add("is-ready");
    printButton.focus();
    return frame;
  } catch (error) {
    frame.remove();
    throw error;
  }
}
