
import { createSelectorPanel } from './ui/selector';

let selectedText = '';
let selectedRange: Range | null = null;

let button: HTMLButtonElement | null = null;
let panel: HTMLDivElement | null = null;

const host = document.createElement('div');
host.id = 'airri-extension-root';
host.style.position = 'fixed';
host.style.zIndex = '2147483647';
host.style.top = '0';
host.style.left = '0';

const shadow = host.attachShadow({ mode: 'open' });
document.documentElement.appendChild(host);

const style = document.createElement('style');

style.textContent = `
  * {
    box-sizing: border-box;
  }

  button {
    font-family: Arial, sans-serif;
    cursor: pointer;
  }

  .airri-button {
    position: fixed;
    padding: 8px 12px;
    border: 1px solid #444;
    border-radius: 6px;
    background: #242424;
    color: white;
    font: 14px Arial, sans-serif;
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    transform: translate(-50%, -100%);
  }

  .airri-button:hover {
    background: #404040;
  }

  .airri-panel {
    position: fixed;
    top: 20px;
    right: 20px;
    width: min(850px, calc(100vw - 40px));
    max-height: calc(100vh - 40px);
    overflow-y: auto;
    padding: 22px;
    background: #fff;
    border: 1px solid #ddd;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.25);
    font: 14px Arial, sans-serif;
    color: #222;
  }

  .airri-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 22px;
  }

  .airri-header h2 {
    font-size: 20px;
    margin: 0 0 8px;
  }

  .airri-header p {
    margin: 0;
    color: #666;
    line-height: 1.5;
  }

  .airri-close {
    background: transparent;
    border: none;
    font-size: 20px;
    color: #555;
  }

  .airri-options {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .airri-option {
    min-width: 0;
    border: 2px solid #e5e5e5;
    border-radius: 10px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .airri-option.airri-selected {
    border-color: #242424;
    background: #fafafa;
  }

  .airri-option h3 {
    font-size: 14px;
    margin: 0;
  }

  .airri-option p {
    font-size: 12px;
    color: #666;
    line-height: 1.4;
    margin: 0;
    min-height: 34px;
  }

  .airri-preview-canvas {
    display: block;
    width: 100%;
    max-height: 150px;
    object-fit: contain;
    object-position: top;
    border: 1px solid #eee;
    background: white;
  }

  .airri-metrics {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: auto;
  }

  .airri-metrics div {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .airri-metrics span {
    font-size: 11px;
    color: #777;
  }

  .airri-metrics strong {
    font-size: 18px;
    font-weight: 700;
  }

  .airri-choose,
  .airri-download {
    padding: 10px 14px;
    border: none;
    border-radius: 6px;
    background: #242424;
    color: white;
    font-size: 13px;
    font-weight: 600;
  }

  .airri-choose:hover,
  .airri-download:hover {
    background: #444;
  }

  .airri-detail {
    margin-top: 24px;
    padding-top: 18px;
    border-top: 1px solid #eee;
  }

  .airri-detail h3 {
    font-size: 16px;
    margin: 0 0 6px;
  }

  .airri-selected-name {
    color: #666;
    margin: 0 0 12px;
  }

  .airri-full-canvas {
    display: block;
    width: 100%;
    border: 1px solid #eee;
    background: white;
    margin-bottom: 12px;
  }

  .airri-note {
    font-size: 11px;
    color: #777;
    margin: 16px 0 0;
    line-height: 1.5;
  }

  @media (max-width: 650px) {
    .airri-options {
      grid-template-columns: 1fr;
    }
  }
`;

shadow.appendChild(style);

function removeButton(): void {
  button?.remove();
  button = null;
  selectedRange = null;
}

function removePanel(): void {
  panel?.remove();
  panel = null;
}

function updateButtonPosition(): void {
  if (!button || !selectedRange) return;

  const rect = selectedRange.getBoundingClientRect();

  const x = Math.max(45, Math.min(
    rect.left + rect.width / 2,
    window.innerWidth - 45
  ));

  const y = rect.top - 8;

  button.style.left = `${x}px`;
  button.style.top = `${y}px`;

  const visible =
    rect.bottom > 0 &&
    rect.top < window.innerHeight &&
    rect.right > 0 &&
    rect.left < window.innerWidth &&
    y >= 35;

  button.style.display = visible ? 'block' : 'none';
}

function openPanel(): void {
  removeButton();
  removePanel();

  panel = createSelectorPanel(shadow, selectedText, removePanel);
}

function showButton(): void {
  removeButton();

  button = document.createElement('button');
  button.className = 'airri-button';
  button.textContent = 'AIRRI';
  button.type = 'button';

  button.addEventListener('click', openPanel);
  shadow.appendChild(button);
}

document.addEventListener('mouseup', (event: MouseEvent) => {
  if (event.composedPath().includes(host)) return;

  const selection = window.getSelection();
  const text = selection?.toString().trim();

  if (!text || !selection || selection.rangeCount === 0) {
    removeButton();
    return;
  }

  selectedText = text;

  showButton();
  selectedRange = selection.getRangeAt(0).cloneRange();

  updateButtonPosition();
});

window.addEventListener('scroll', updateButtonPosition, true);
window.addEventListener('resize', updateButtonPosition);

console.log('AIRRI extension loaded!');
