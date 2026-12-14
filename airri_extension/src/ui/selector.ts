import { renderAIRRI } from '../AIRRI/renderer';
import { getRecommendations } from '../AIRRI/recommendations';
import type { AIRRICandidate } from '../AIRRI/configurations';

function formatMetric(value: number | null): string {
  return value === null ? 'Pending' : `${value.toFixed(1)}%`;
}

export function createSelectorPanel(
  shadow: ShadowRoot,
  selectedText: string,
  onClose: () => void
): HTMLDivElement {
  const recommendations = getRecommendations();
  let selected: AIRRICandidate = recommendations[0];

  const panel = document.createElement('div');
  panel.className = 'airri-panel';

  panel.innerHTML = `
    <div class="airri-header">
      <div>
        <h2>AIRRI Recommendations</h2>
        <p>Choose your preferred balance of readability and machine resistance.</p>
      </div>
      <button class="airri-close" type="button" aria-label="Close">✕</button>
    </div>

    <div class="airri-options"></div>

    <div class="airri-detail">
      <h3>Selected configuration</h3>
      <p class="airri-selected-name"></p>
      <canvas class="airri-full-canvas"></canvas>
      <button class="airri-download" type="button">
        Download PNG
      </button>
    </div>

    <p class="airri-note">
      Performance metrics are pending experimental evaluation.
      Configuration previews are illustrative candidates.
    </p>
  `;

  shadow.appendChild(panel);

  const options = panel.querySelector<HTMLDivElement>('.airri-options')!;
  const fullCanvas = panel.querySelector<HTMLCanvasElement>('.airri-full-canvas')!;
  const selectedName = panel.querySelector<HTMLParagraphElement>('.airri-selected-name')!;

  panel.querySelector('.airri-close')!.addEventListener('click', onClose);

  const cards: HTMLDivElement[] = [];

  function selectCandidate(candidate: AIRRICandidate): void {
    selected = candidate;
    selectedName.textContent = candidate.name;

    cards.forEach((card) => {
      card.classList.toggle(
        'airri-selected',
        card.dataset.id === candidate.id
      );
    });

    renderAIRRI(fullCanvas, selectedText, selected.config);
  }

  for (const candidate of recommendations) {
    const card = document.createElement('div');
    card.className = 'airri-option';
    card.dataset.id = candidate.id;

    const title = document.createElement('h3');
    title.textContent = candidate.name;

    const description = document.createElement('p');
    description.textContent = candidate.description;

    const canvas = document.createElement('canvas');
    canvas.className = 'airri-preview-canvas';

    const metrics = document.createElement('div');
    metrics.className = 'airri-metrics';

    const ocr = document.createElement('div');
    ocr.innerHTML = '<span>Avg. CER increase</span>';

    const ocrValue = document.createElement('strong');
    ocrValue.textContent =
    candidate.metrics.cerIncrease === null
        ? 'Pending'
        : `+${candidate.metrics.cerIncrease.toFixed(1)} pp`;

    ocr.appendChild(ocrValue);

    const ler = document.createElement('div');
    ler.innerHTML = '<span>LER</span>';
    const lerValue = document.createElement('strong');
    lerValue.textContent = formatMetric(candidate.metrics.ler);
    ler.appendChild(lerValue);

    metrics.append(ocr, ler);

    const choose = document.createElement('button');
    choose.className = 'airri-choose';
    choose.textContent = 'Select';
    choose.type = 'button';

    card.append(title, description, canvas, metrics, choose);
    options.appendChild(card);
    cards.push(card);

    choose.addEventListener('click', () => selectCandidate(candidate));

    // Use a short sample in the cards to keep previews compact.
    const previewText = selectedText.slice(0, 160);
    renderAIRRI(canvas, previewText, candidate.config);
  }

  panel.querySelector('.airri-download')!.addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `airri-${selected.id}.png`;
    link.href = fullCanvas.toDataURL('image/png');
    link.click();
  });

  selectCandidate(selected);

  return panel;
}
