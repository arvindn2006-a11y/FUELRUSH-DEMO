export const CAR_CATEGORIES = [
  'All',
  'Hypercar',
  'Supercar',
  'Exotic',
  'Track',
  'Muscle'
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
 * 12 Visually Distinct Supercars across 6 engineering archetypes.
 * Hero/Concept models use the artist-modeled CC-BY-4.0 Khronos CarConcept.glb
 * paired with distinct aero body-kits (GT3 wings, front splitters, canards, roof scoops);
 * additional archetypes use C2-smooth Catmull-Rom sculpted GLB models.
 */
export const CARS = [
  {
    id: 'apex_spectre',
    name: 'Arvind Spectre V8',
    category: 'Supercar',
    archetype: 'concept_street',
    modelUrl: './models/external/CarConcept.glb',
    isConceptBase: true,
    aeroKit: 'street_gt',
    tagline: 'Mid-engine twin-turbo V8 street predator',
    unlockedByDefault: true,
    price: 0,
    unlockLevel: 1,
    paintHex: '#d90429',
    accentHex: '#111827',
    nitroPresetIndex: 0,
    audioProfile: 'twin_turbo_v8',
    stats: { topSpeed: 306, acceleration: 84, handling: 86, braking: 83, fuelEfficiency: 86, nitroPower: 83 },
    physics: { maxSpeed: 87, accelForce: 35.5, brakeForce: 56, turnRate: 2.40, grip: 8.9, driftGrip: 3.5, fuelCapacity: 100, fuelBurnBase: 2.30, nitroBoost: 1.38 },
    design: { length: 4.82, width: 2.04, height: 1.24, wheelRadius: 0.36 }
  },
  {
    id: 'solaris_gt',
    name: 'Solaris Zenith R',
    category: 'Exotic',
    archetype: 'german_gt',
    modelUrl: './models/cars/solaris_gt.glb',
    tagline: 'Sculpted flat-6 rear-engine cornering scalpel',
    unlockedByDefault: false,
    price: 1200,
    unlockLevel: 2,
    paintHex: '#ff7b00',
    accentHex: '#0f172a',
    nitroPresetIndex: 1,
    audioProfile: 'flat6_rasp',
    stats: { topSpeed: 314, acceleration: 86, handling: 92, braking: 88, fuelEfficiency: 88, nitroPower: 84 },
    physics: { maxSpeed: 89, accelForce: 36.5, brakeForce: 60, turnRate: 2.58, grip: 9.5, driftGrip: 3.8, fuelCapacity: 105, fuelBurnBase: 2.22, nitroBoost: 1.39 },
    design: {
      length: 4.52, width: 1.98, height: 1.18, noseTaper: 0.72, waistPinch: 0.90, haunchFlare: 1.09,
      cabinOffsetZ: 0.06, cabinLength: 1.88, roofWidthRatio: 0.68, fenderCrest: 0.14, hoodDip: 0.06,
      wingType: 'ducktail', exhaustStyle: 'twin_center_oval', headlightStyle: 'twin_pod', taillightStyle: 'full_bar',
      wheelStyle: 'spoke_5_star', wheelRadius: 0.35, hasRoofScoop: false, hasSharkFin: false, hasCanards: false, hasButtress: false
    }
  },
  {
    id: 'titan_hellhound',
    name: 'Titan Hellhound SC',
    category: 'Muscle',
    archetype: 'widebody_muscle',
    modelUrl: './models/cars/titan_hellhound.glb',
    tagline: 'Supercharged crossplane V8 widebody street brute',
    unlockedByDefault: false,
    price: 1800,
    unlockLevel: 3,
    paintHex: '#ea580c',
    accentHex: '#18181b',
    nitroPresetIndex: 1,
    audioProfile: 'muscle_v8',
    stats: { topSpeed: 308, acceleration: 91, handling: 77, braking: 79, fuelEfficiency: 75, nitroPower: 91 },
    physics: { maxSpeed: 88, accelForce: 39.8, brakeForce: 53, turnRate: 2.22, grip: 7.8, driftGrip: 2.9, fuelCapacity: 112, fuelBurnBase: 2.58, nitroBoost: 1.44 },
    design: {
      length: 4.84, width: 2.08, height: 1.24, noseTaper: 0.80, waistPinch: 0.94, haunchFlare: 1.07,
      cabinOffsetZ: 0.22, cabinLength: 1.94, roofWidthRatio: 0.74, fenderCrest: 0.07, hoodDip: -0.08,
      wingType: 'lip', exhaustStyle: 'quad_outboard', headlightStyle: 'quad_halo', taillightStyle: 'triple_slash',
      wheelStyle: 'deep_dish_6', wheelRadius: 0.365, hasRoofScoop: false, hasSharkFin: false, hasCanards: false, hasButtress: false
    }
  },
  {
    id: 'phantom_k9',
    name: 'Phantom K9 Aero',
    category: 'Track',
    archetype: 'concept_track',
    modelUrl: './models/external/CarConcept.glb',
    isConceptBase: true,
    aeroKit: 'gt3_swan',
    tagline: 'Track-focused GT3 weapon with swan-neck carbon wing',
    unlockedByDefault: false,
    price: 2500,
    unlockLevel: 4,
    paintHex: '#00a8ff',
    accentHex: '#09090b',
    nitroPresetIndex: 0,
    audioProfile: 'v10_screamer',
    stats: { topSpeed: 322, acceleration: 88, handling: 95, braking: 94, fuelEfficiency: 83, nitroPower: 86 },
    physics: { maxSpeed: 92, accelForce: 38, brakeForce: 64, turnRate: 2.74, grip: 10.3, driftGrip: 4.1, fuelCapacity: 104, fuelBurnBase: 2.36, nitroBoost: 1.41 },
    design: { length: 4.86, width: 2.08, height: 1.24, wheelRadius: 0.36 }
  },
  {
    id: 'valkyrie_rs',
    name: 'Valkyrie RS-10',
    category: 'Supercar',
    archetype: 'italian_wedge',
    modelUrl: './models/cars/valkyrie_rs.glb',
    tagline: 'Naturally aspirated V10 Italian wedge exotic',
    unlockedByDefault: false,
    price: 3400,
    unlockLevel: 5,
    paintHex: '#cbd5e1',
    accentHex: '#d90429',
    nitroPresetIndex: 4,
    audioProfile: 'v10_screamer',
    stats: { topSpeed: 330, acceleration: 89, handling: 91, braking: 90, fuelEfficiency: 85, nitroPower: 88 },
    physics: { maxSpeed: 94, accelForce: 39, brakeForce: 61, turnRate: 2.58, grip: 9.4, driftGrip: 3.7, fuelCapacity: 108, fuelBurnBase: 2.34, nitroBoost: 1.43 },
    design: {
      length: 4.62, width: 2.04, height: 1.10, noseTaper: 0.62, waistPinch: 0.84, haunchFlare: 1.09,
      cabinOffsetZ: -0.14, cabinLength: 1.68, roofWidthRatio: 0.65, fenderCrest: 0.13, hoodDip: 0.08,
      wingType: 'gt_high', exhaustStyle: 'quad_high', headlightStyle: 'y_blade', taillightStyle: 'triple_slash',
      wheelStyle: 'y_split_10', wheelRadius: 0.35, hasRoofScoop: false, hasSharkFin: false, hasCanards: true, hasButtress: true
    }
  },
  {
    id: 'mirage_sirocco',
    name: 'Mirage Sirocco',
    category: 'Exotic',
    archetype: 'british_hyper',
    modelUrl: './models/cars/mirage_sirocco.glb',
    tagline: 'British active-aero grand tourer built for endurance',
    unlockedByDefault: false,
    price: 4500,
    unlockLevel: 6,
    paintHex: '#059669',
    accentHex: '#111827',
    nitroPresetIndex: 3,
    audioProfile: 'twin_turbo_v8',
    stats: { topSpeed: 338, acceleration: 91, handling: 90, braking: 89, fuelEfficiency: 92, nitroPower: 89 },
    physics: { maxSpeed: 96, accelForce: 40.5, brakeForce: 61, turnRate: 2.54, grip: 9.3, driftGrip: 3.7, fuelCapacity: 118, fuelBurnBase: 2.12, nitroBoost: 1.44 },
    design: {
      length: 4.68, width: 2.05, height: 1.11, noseTaper: 0.64, waistPinch: 0.82, haunchFlare: 1.09,
      cabinOffsetZ: -0.02, cabinLength: 1.74, roofWidthRatio: 0.65, fenderCrest: 0.15, hoodDip: 0.10,
      wingType: 'active_split', exhaustStyle: 'twin_high_center', headlightStyle: 'crescent_arc', taillightStyle: 'full_bar',
      wheelStyle: 'turbine_aero', wheelRadius: 0.355, hasRoofScoop: true, hasSharkFin: false, hasCanards: false, hasButtress: true
    }
  },
  {
    id: 'obsidian_dominator',
    name: 'Obsidian Dominator GT',
    category: 'Muscle',
    archetype: 'widebody_muscle',
    modelUrl: './models/cars/obsidian_dominator.glb',
    tagline: 'Carbon widebody twin-charged street dominator',
    unlockedByDefault: false,
    price: 5800,
    unlockLevel: 7,
    paintHex: '#181c24',
    accentHex: '#ff7b00',
    nitroPresetIndex: 1,
    audioProfile: 'muscle_v8',
    stats: { topSpeed: 344, acceleration: 95, handling: 82, braking: 84, fuelEfficiency: 78, nitroPower: 95 },
    physics: { maxSpeed: 98, accelForce: 43.5, brakeForce: 58, turnRate: 2.34, grip: 8.3, driftGrip: 3.1, fuelCapacity: 116, fuelBurnBase: 2.52, nitroBoost: 1.48 },
    design: {
      length: 4.86, width: 2.14, height: 1.18, noseTaper: 0.77, waistPinch: 0.91, haunchFlare: 1.09,
      cabinOffsetZ: 0.18, cabinLength: 1.84, roofWidthRatio: 0.72, fenderCrest: 0.08, hoodDip: -0.09,
      wingType: 'gt_low', exhaustStyle: 'quad_outboard', headlightStyle: 'quad_halo', taillightStyle: 'blade_split',
      wheelStyle: 'deep_dish_6', wheelRadius: 0.37, hasRoofScoop: false, hasSharkFin: false, hasCanards: true, hasButtress: false
    }
  },
  {
    id: 'zephyr_pro',
    name: 'Zephyr Evo-7',
    category: 'Track',
    archetype: 'electric_hyper',
    modelUrl: './models/cars/zephyr_pro.glb',
    tagline: 'Ultra-low drag endurance track prototype',
    unlockedByDefault: false,
    price: 7200,
    unlockLevel: 8,
    paintHex: '#7c3aed',
    accentHex: '#e2e8f0',
    nitroPresetIndex: 2,
    audioProfile: 'flat6_rasp',
    stats: { topSpeed: 350, acceleration: 92, handling: 97, braking: 96, fuelEfficiency: 94, nitroPower: 90 },
    physics: { maxSpeed: 100, accelForce: 42, brakeForce: 68, turnRate: 2.82, grip: 10.6, driftGrip: 4.2, fuelCapacity: 120, fuelBurnBase: 2.06, nitroBoost: 1.45 },
    design: {
      length: 4.72, width: 2.06, height: 1.05, noseTaper: 0.60, waistPinch: 0.83, haunchFlare: 1.08,
      cabinOffsetZ: -0.10, cabinLength: 1.62, roofWidthRatio: 0.62, fenderCrest: 0.14, hoodDip: 0.11,
      wingType: 'swan_gt', exhaustStyle: 'twin_center_oval', headlightStyle: 'slit_laser', taillightStyle: 'full_bar',
      wheelStyle: 'turbine_aero', wheelRadius: 0.35, hasRoofScoop: true, hasSharkFin: true, hasCanards: true, hasButtress: true
    }
  },
  {
    id: 'hyperion_v12',
    name: 'Hyperion V12 Strada',
    category: 'Hypercar',
    archetype: 'concept_hyper',
    modelUrl: './models/external/CarConcept.glb',
    isConceptBase: true,
    aeroKit: 'hyper_split',
    tagline: 'Screaming V12 flagship hypercar with active rear aero',
    unlockedByDefault: false,
    price: 9000,
    unlockLevel: 9,
    paintHex: '#d90429',
    accentHex: '#f8fafc',
    nitroPresetIndex: 0,
    audioProfile: 'v12_hyper',
    stats: { topSpeed: 368, acceleration: 95, handling: 92, braking: 93, fuelEfficiency: 85, nitroPower: 94 },
    physics: { maxSpeed: 105, accelForce: 44.5, brakeForce: 65, turnRate: 2.62, grip: 9.7, driftGrip: 3.8, fuelCapacity: 115, fuelBurnBase: 2.34, nitroBoost: 1.48 },
    design: { length: 4.86, width: 2.08, height: 1.24, wheelRadius: 0.36 }
  },
  {
    id: 'volt_kronos',
    name: 'Kronos Hybrid-X',
    category: 'Hypercar',
    archetype: 'electric_hyper',
    modelUrl: './models/cars/volt_kronos.glb',
    tagline: 'Tri-motor torque-vectoring cyber hypercar',
    unlockedByDefault: false,
    price: 11500,
    unlockLevel: 11,
    paintHex: '#00a8ff',
    accentHex: '#38bdf8',
    nitroPresetIndex: 0,
    audioProfile: 'hybrid_hyper',
    stats: { topSpeed: 378, acceleration: 98, handling: 94, braking: 95, fuelEfficiency: 96, nitroPower: 95 },
    physics: { maxSpeed: 109, accelForce: 47.5, brakeForce: 67, turnRate: 2.72, grip: 10.1, driftGrip: 3.9, fuelCapacity: 122, fuelBurnBase: 1.96, nitroBoost: 1.49 },
    design: {
      length: 4.76, width: 2.07, height: 1.06, noseTaper: 0.58, waistPinch: 0.84, haunchFlare: 1.07,
      cabinOffsetZ: -0.10, cabinLength: 1.72, roofWidthRatio: 0.64, fenderCrest: 0.12, hoodDip: 0.08,
      wingType: 'active_split', exhaustStyle: 'twin_high_center', headlightStyle: 'cyber_bar', taillightStyle: 'full_bar',
      wheelStyle: 'turbine_aero', wheelRadius: 0.355, hasRoofScoop: false, hasSharkFin: true, hasCanards: true, hasButtress: true
    }
  },
  {
    id: 'eclipse_reaper',
    name: 'Eclipse Reaper LM',
    category: 'Track',
    archetype: 'track_gt3',
    modelUrl: './models/cars/eclipse_reaper.glb',
    tagline: 'Le Mans inspired carbon endurance hyper-track monster',
    unlockedByDefault: false,
    price: 14000,
    unlockLevel: 12,
    paintHex: '#181c24',
    accentHex: '#d90429',
    nitroPresetIndex: 4,
    audioProfile: 'v12_hyper',
    stats: { topSpeed: 388, acceleration: 96, handling: 98, braking: 98, fuelEfficiency: 90, nitroPower: 96 },
    physics: { maxSpeed: 112, accelForce: 46.5, brakeForce: 70, turnRate: 2.86, grip: 10.8, driftGrip: 4.2, fuelCapacity: 120, fuelBurnBase: 2.18, nitroBoost: 1.50 },
    design: {
      length: 4.86, width: 2.12, height: 1.04, noseTaper: 0.56, waistPinch: 0.78, haunchFlare: 1.11,
      cabinOffsetZ: -0.16, cabinLength: 1.56, roofWidthRatio: 0.58, fenderCrest: 0.17, hoodDip: 0.12,
      wingType: 'swan_gt', exhaustStyle: 'twin_high_center', headlightStyle: 'slit_laser', taillightStyle: 'blade_split',
      wheelStyle: 'centerlock_12', wheelRadius: 0.355, hasRoofScoop: true, hasSharkFin: true, hasCanards: true, hasButtress: true
    }
  },
  {
    id: 'arvind_omega',
    name: 'Arvind Omega Zero',
    category: 'Hypercar',
    archetype: 'concept_omega',
    modelUrl: './models/external/CarConcept.glb',
    isConceptBase: true,
    aeroKit: 'omega_lm',
    tagline: 'Arvind Originals flagship apex hypercar — ultimate velocity',
    unlockedByDefault: false,
    price: 18000,
    unlockLevel: 14,
    paintHex: '#181c24',
    accentHex: '#ff7b00',
    nitroPresetIndex: 0,
    audioProfile: 'v12_hyper',
    stats: { topSpeed: 412, acceleration: 100, handling: 99, braking: 99, fuelEfficiency: 95, nitroPower: 100 },
    physics: { maxSpeed: 118, accelForce: 50, brakeForce: 72, turnRate: 2.92, grip: 11.0, driftGrip: 4.3, fuelCapacity: 126, fuelBurnBase: 2.02, nitroBoost: 1.55 },
    design: { length: 4.90, width: 2.10, height: 1.24, wheelRadius: 0.36 }
  }
];
