/**
 * @fileoverview Static artwork paths and color palettes for Ocean Recall regions and Memory Gems.
 */
import level2SeagrassMeadow from '../assets/images/level_2_seagrass_meadow_1794554428686.jpg';

export const MAIN_BACKGROUND_IMAGE = '/assets/ocean/Main_Background_image_2db3436e.png';
export const SANCTUARY_BACKGROUND_IMAGE =
  '/assets/ocean/Sunken_Temple_Beneath_Turquoise_Light_ed461fe0.png';

/** Maps level numbers (1..5) to their corresponding underwater region backdrop artwork. */
export const LEVEL_ARTWORK: Record<number, string> = {
  1: '/assets/ocean/level-1-coastal-shallows_a1316238.png',
  2: level2SeagrassMeadow,
  3: '/assets/ocean/level-3-coral-kingdom_a47f5f45.jpg',
  4: '/assets/ocean/level-4-deep-trench_0a181cce.jpg',
  5: '/assets/ocean/level-5-lost-sanctuary_4272de5e.jpg',
};

/** Visual color tokens for rendering faceted SVG Memory Gems. */
export interface GemTheme {
  primary: string;
  highlight: string;
  shadow: string;
  glow: string;
  badgeText: string;
}

/** Distinct gem color theme per region (Gold, Emerald, Coral, Sapphire, Amethyst). */
export const GEM_THEMES: Record<number, GemTheme> = {
  1: {
    primary: '#F6C453',
    highlight: '#FFF1B8',
    shadow: '#B97E12',
    glow: 'rgba(246, 196, 83, 0.45)',
    badgeText: 'Coastal',
  },
  2: {
    primary: '#2DD49A',
    highlight: '#B4FFE2',
    shadow: '#0E8A60',
    glow: 'rgba(45, 212, 154, 0.45)',
    badgeText: 'Meadow',
  },
  3: {
    primary: '#FB7185',
    highlight: '#FFD3DB',
    shadow: '#BE123C',
    glow: 'rgba(251, 113, 133, 0.45)',
    badgeText: 'Coral',
  },
  4: {
    primary: '#38BDF8',
    highlight: '#CFEFFF',
    shadow: '#0369A1',
    glow: 'rgba(56, 189, 248, 0.45)',
    badgeText: 'Deep Ocean',
  },
  5: {
    primary: '#C084FC',
    highlight: '#F1DCFF',
    shadow: '#7E22CE',
    glow: 'rgba(192, 132, 252, 0.5)',
    badgeText: 'Ocean Memory',
  },
};
