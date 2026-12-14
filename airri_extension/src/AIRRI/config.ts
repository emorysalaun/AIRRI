
export interface AIRRIConfig {
  noise: number;
  stripes: number;

  fontSize: number;
  lineSpacing: number;
  charSpacing: number;
  wordSpacing: number;

  perturbationColor: string;
  stripeAngle: number;
  stripeMode: 'global' | 'between-lines';

  opacityJitter: number;
  seed: number;
}

export const defaultConfig: AIRRIConfig = {
  noise: 0,
  stripes: 0.2,

  fontSize: 16,
  lineSpacing: 0,
  charSpacing: 3,
  wordSpacing: 15,

  perturbationColor: '#000000',
  stripeAngle: 25,
  stripeMode: 'global',

  opacityJitter: 0.6,
  seed: 0
};
