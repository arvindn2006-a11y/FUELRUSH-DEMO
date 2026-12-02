export const CAR_CATEGORIES = [
  'All',
  'Supercar'
];

export const PAINT_PRESETS = [
  { name: 'Arvind Crimson', hex: '#d90429' },
  { name: 'Electric Cobalt', hex: '#00a8ff' },
  { name: 'Solaris Amber', hex: '#ff7b00' },
  { name: 'Stealth Obsidian', hex: '#181c24' },
  { name: 'Emerald Apex', hex: '#059669' },
  { name: 'Hyper Violet', hex: '#7c3aed' },
  { name: 'Metallic Silver', hex: '#cbd5e1' },
  { name: 'Inferno Orange', hex: '#ea580c' }
];

export const NITRO_PRESETS = [
  { name: 'Plasma Cyan', primary: '#00f0ff', secondary: '#2563eb' },
  { name: 'Solar Flare', primary: '#ff9500', secondary: '#ff2a00' },
  { name: 'Hyper Violet', primary: '#d946ef', secondary: '#7e22ce' },
  { name: 'Toxic Lime', primary: '#84cc16', secondary: '#10b981' },
  { name: 'Crimson Jet', primary: '#fb7185', secondary: '#be123c' }
];

/**
 * Playable 3D Vehicle Roster.
 * Uses the imported 3D model public/models/cars/wedge_supercar.glb.
 */
export const CARS = [
  {
    id: 'wedge_supercar',
    name: 'Wedge Supercar',
    category: 'Supercar',
    archetype: 'italian_wedge',
    modelUrl: './models/cars/wedge_supercar.glb',
    isWedgeSupercar: true,
    tagline: 'Mid-engine V10 aerodynamic wedge supercar',
    unlockedByDefault: true,
    price: 0,
    unlockLevel: 1,
    paintHex: '#cbd5e1',
    accentHex: '#d90429',
    nitroPresetIndex: 0,
    audioProfile: 'v10_screamer',
    stats: { topSpeed: 330, acceleration: 89, handling: 91, braking: 90, fuelEfficiency: 85, nitroPower: 88 },
    physics: { maxSpeed: 94, accelForce: 39, brakeForce: 61, turnRate: 2.58, grip: 9.4, driftGrip: 3.7, fuelCapacity: 108, fuelBurnBase: 2.34, nitroBoost: 1.43 },
    design: { length: 4.46, width: 2.15, height: 1.16, wheelRadius: 0.35 }
  }
];
