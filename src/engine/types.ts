export type Direction = 'N' | 'E' | 'S' | 'W';

/**
 * Color bitmask:
 *   CYAN    = 1 (001)
 *   AMBER   = 2 (010)
 *   MAGENTA = 4 (100)
 *   EMERALD = 3 (CYAN | AMBER)
 *   VIOLET  = 5 (CYAN | MAGENTA)
 *   CORAL   = 6 (AMBER | MAGENTA)
 *   WHITE   = 7 (CYAN | AMBER | MAGENTA)
 */
export const BEAM_CYAN = 1;
export const BEAM_AMBER = 2;
export const BEAM_MAGENTA = 4;
export const BEAM_EMERALD = 3;
export const BEAM_VIOLET = 5;
export const BEAM_CORAL = 6;
export const BEAM_WHITE = 7;

export type PlaceableType = 'mirror_slash' | 'mirror_backslash' | 'splitter' | 'filter_amber' | 'filter_cyan' | 'filter_magenta';

export type FixedCellType = 'wall' | 'emitter' | 'receiver' | 'portal';

export type CellType = 'empty' | FixedCellType | PlaceableType;

export interface FixedCell {
  x: number;
  y: number;
  type: FixedCellType;
  dir?: Direction;
  color?: number;
  portalId?: string;
}

export interface PlacedPiece {
  x: number;
  y: number;
  type: PlaceableType;
}

export interface LevelInventory {
  mirror_slash?: number;
  mirror_backslash?: number;
  splitter?: number;
  filter_amber?: number;
  filter_cyan?: number;
  filter_magenta?: number;
}

export interface LevelDefinition {
  id: string;
  title: string;
  subtitle: string;
  width: number;
  height: number;
  par: number;
  fixed: FixedCell[];
  inventory: LevelInventory;
  solution?: PlacedPiece[];
  dailyNumber?: number;
  dailyDate?: string;
}

export interface BeamSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: number;
  dir: Direction;
}

export interface ReceiverState {
  x: number;
  y: number;
  targetColor: number;
  receivedColor: number;
  powered: boolean;
}

export interface TraceResult {
  segments: BeamSegment[];
  receiverStates: ReceiverState[];
  allPowered: boolean;
  piecesUsed: number;
  stars: 0 | 1 | 2 | 3;
}

export function beamColorHex(mask: number): string {
  switch (mask & 7) {
    case 1: return '#0EA5E9'; // Cyan
    case 2: return '#F59E0B'; // Amber
    case 3: return '#10B981'; // Emerald (C+A)
    case 4: return '#EC4899'; // Magenta
    case 5: return '#8B5CF6'; // Violet (C+M)
    case 6: return '#F97316'; // Coral (A+M)
    case 7: return '#38BDF8'; // White/prismatic
    default: return '#94A3B8';
  }
}

export function beamColorName(mask: number): string {
  switch (mask & 7) {
    case 1: return 'Cyan';
    case 2: return 'Amber';
    case 3: return 'Emerald';
    case 4: return 'Magenta';
    case 5: return 'Violet';
    case 6: return 'Coral';
    case 7: return 'White';
    default: return 'None';
  }
}
