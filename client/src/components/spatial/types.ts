export type SpatialEntityType = 'monolith' | 'glyph' | 'anomaly' | 'beacon' | 'barrier' | 'nutrient';
export type EvolutionEpoch = 'PROTO_ORGANISM' | 'FORAGER' | 'SENTIENT_EXPLORER' | 'SYMBIOTIC_SYNTHESIS';

export interface SpatialEntity {
  id: string;
  name: string;
  type: SpatialEntityType;
  x: number;
  y: number;
  radius: number;
  color: string;
  signature: string;
  nutritionValue?: number;
  isConsumed?: boolean;
  regrowthTimer?: number;
}
