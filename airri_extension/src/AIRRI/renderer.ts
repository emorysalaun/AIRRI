
import type { AIRRIConfig } from './config';

import { drawText, measureTextHeight } from './canvas/drawText';
import { drawNoise } from './canvas/perturbations/noise';
import { createSeededRng, deriveSeed } from './canvas/seededRng';
import {
  drawStripes,
  drawBetweenLineStripes
} from './canvas/perturbations/stripes';

export function renderAIRRI(
  canvas: HTMLCanvasElement,
  text: string,
  config: AIRRIConfig
): void {
  const {
    noise,
    stripes,
    fontSize,
    lineSpacing,
    charSpacing,
    wordSpacing,
    perturbationColor,
    stripeAngle,
    stripeMode,
    opacityJitter,
    seed
  } = config;

  // Calculate the height required for the selected text.
  const height = measureTextHeight(
    canvas,
    text,
    fontSize,
    lineSpacing,
    wordSpacing,
    charSpacing
  );

  canvas.style.height = `${height}px`;

  // Draw text with seeded opacity jitter.
  const opacityRandom = createSeededRng(
    deriveSeed(seed, 'opacityJitter')
  );

  const layout = drawText(
    canvas,
    text,
    fontSize,
    lineSpacing,
    wordSpacing,
    charSpacing,
    opacityJitter,
    opacityRandom
  );

  if (!layout) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();

  // Apply noise.
  if (noise > 0) {
    const noiseRandom = createSeededRng(
      deriveSeed(seed, 'noise')
    );

    drawNoise(
      ctx,
      rect.width,
      rect.height,
      noise,
      perturbationColor,
      noiseRandom
    );
  }

  // Apply stripes.
  if (stripes > 0) {
    if (stripeMode === 'global') {
      drawStripes(
        ctx,
        rect.width,
        rect.height,
        stripes,
        8,
        8,
        perturbationColor,
        stripeAngle
      );
    } else {
      drawBetweenLineStripes(
        ctx,
        rect.width,
        layout.lineYs,
        fontSize,
        layout.lineHeight,
        stripes,
        perturbationColor
      );
    }
  }
}
