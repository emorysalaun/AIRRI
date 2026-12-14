
import type { AIRRIConfig } from './config';
import { defaultConfig } from './config';

export interface OCRModelMetrics {
  cleanCER: number;
  protectedCER: number;
  cleanWER: number;
  protectedWER: number;
}

export interface AIRRIMetrics {
  // Percentage-point increases relative to clean text.
  cerIncrease: number | null;
  werIncrease: number | null;

  // Downstream LLM error rate (%).
  ler: number | null;

  // Optional per-model extraction results.
  ocrModels?: {
    easyOCR: OCRModelMetrics;
    tesseract: OCRModelMetrics;
    gotOCR2: OCRModelMetrics;
  };
}

export interface AIRRICandidate {
  id: string;
  name: string;
  description: string;
  config: AIRRIConfig;
  metrics: AIRRIMetrics;
}

export const configurations: AIRRICandidate[] = [
  {
    id: 'readability',
    name: 'Readability-focused',
    description: 'Lighter perturbations for easier reading.',
    config: {
      ...defaultConfig,
      stripes: 0.08,
      opacityJitter: 0.2,
      charSpacing: 1,
      wordSpacing: 6,
    },
    metrics: {
      cerIncrease: null,
      werIncrease: null,
      ler: null,
    },
  },

  {
    id: 'balanced',
    name: 'Balanced',
    description: 'Configuration evaluated in the AIRRI paper.',
    config: {
      ...defaultConfig,
      fontSize: 16,
      charSpacing: 3,
      wordSpacing: 15,
      lineSpacing: 0,
      stripes: 0.2,
      stripeAngle: 25,
      opacityJitter: 0.6,
      noise: 0,
    },
    metrics: {
      // Mean increase across the three OCR models.
      // HE Assignment dataset.
      cerIncrease: 54.71,
      werIncrease: 53.27,

      // Not yet measured as a single pooled
      // per-configuration downstream LER.
      ler: null,

      ocrModels: {
        easyOCR: {
          cleanCER: 6.94,
          protectedCER: 55.95,
          cleanWER: 24.86,
          protectedWER: 96.67,
        },
        tesseract: {
          cleanCER: 2.26,
          protectedCER: 100.00,
          cleanWER: 10.65,
          protectedWER: 100.00,
        },
        gotOCR2: {
          cleanCER: 30.70,
          protectedCER: 48.09,
          cleanWER: 63.26,
          protectedWER: 61.90,
        },
      },
    },
  },

  {
    id: 'resistance',
    name: 'Resistance-focused',
    description: 'Stronger perturbations to challenge OCR.',
    config: {
      ...defaultConfig,
      stripes: 0.35,
      opacityJitter: 0.75,
      charSpacing: 3,
      wordSpacing: 15,
    },
    metrics: {
      cerIncrease: null,
      werIncrease: null,
      ler: null,
    },
  },
];
