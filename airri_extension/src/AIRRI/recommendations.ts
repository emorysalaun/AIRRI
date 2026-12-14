import {
  configurations,
  type AIRRICandidate,
} from './configurations';

export function getRecommendations(): AIRRICandidate[] {
  return configurations.slice(0, 3);
}
