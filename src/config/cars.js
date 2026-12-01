export const CAR_CATEGORIES = [
  'All',
  'Hypercar',
  'Supercar',
  'Exotic',
  'Track',
  'Muscle'
];

export const PAINT_PRESETS = [
  { name: 'Arvind Crimson', hex: '#e11d48' },
  { name: 'Cobalt Volt', hex: '#0284c7' },
  { name: 'Solaris Gold', hex: '#f59e0b' },
  { name: 'Obsidian Matte', hex: '#1e293b' },
  { name: 'Emerald Apex', hex: '#059669' },
  { name: 'Cyber Violet', hex: '#7c3aed' },
  { name: 'Arctic Pearl', hex: '#e2e8f0' },
  { name: 'Lava Orange', hex: '#ea580c' }
];

export const NITRO_PRESETS = [
  { name: 'Plasma Cyan', primary: '#00f0ff', secondary: '#3b82f6' },
  { name: 'Solar Flare', primary: '#ff9500', secondary: '#ff2a00' },
  { name: 'Hyper Violet', primary: '#d946ef', secondary: '#7e22ce' },
  { name: 'Toxic Lime', primary: '#84cc16', secondary: '#10b981' },
  { name: 'Crimson Jet', primary: '#fb7185', secondary: '#be123c' }
];

/**
 * 12 Original Fictional Supercars across 5 categories.
 * Every vehicle has unique dimensions, aero kit flags, handling physics,
 * fuel economy, and distinct Web Audio engine synthesis profile.
 */
export const CARS = [
  {
    id: 'apex_spectre',
    name: 'Arvind Spectre V8',
    category: 'Supercar',
    tagline: 'Balanced twin-turbo street predator',
    unlockedByDefault: true,
    price: 0,
    unlockLevel: 1,
    paintHex: '#e11d48',
    accentHex: '#111827',
    nitroPresetIndex: 0,
    audioProfile: 'twin_turbo_v8',
    stats: {
      topSpeed: 295,      // km/h
      acceleration: 82,   // 0-100 rating
      handling: 84,
      braking: 80,
      fuelEfficiency: 86,
      nitroPower: 80
    },
    physics: {
      maxSpeed: 84,       // m/s (scaled arcade)
      accelForce: 34,
      brakeForce: 54,
      turnRate: 2.35,
      grip: 8.6,
      driftGrip: 3.4,
      fuelCapacity: 100,
      fuelBurnBase: 2.35,
      nitroBoost: 1.38
    },
    bodyStyle: {
      length: 4.55,
      width: 1.98,
      height: 1.14,
      noseSlope: 0.32,
      cabinLength: 1.75,
      wingType: 'gt_low',
      exhaustCount: 2,
      headlightStyle: 'blade',
      hasSideScoops: true,
      hasRoofScoop: false
    }
  },
  {
    id: 'solaris_gt',
    name: 'Solaris Zenith R',
    category: 'Exotic',
    tagline: 'Razor-sharp cornering exotic',
    unlockedByDefault: false,
    price: 1200,
    unlockLevel: 2,
    paintHex: '#f59e0b',
    accentHex: '#0f172a',
    nitroPresetIndex: 1,
    audioProfile: 'flat6_rasp',
    stats: {
      topSpeed: 304,
      acceleration: 84,
      handling: 91,
      braking: 86,
      fuelEfficiency: 88,
      nitroPower: 82
    },
    physics: {
      maxSpeed: 87,
      accelForce: 35.5,
      brakeForce: 58,
      turnRate: 2.55,
      grip: 9.4,
      driftGrip: 3.8,
      fuelCapacity: 105,
      fuelBurnBase: 2.25,
      nitroBoost: 1.39
    },
    bodyStyle: {
      length: 4.48,
      width: 1.96,
      height: 1.12,
      noseSlope: 0.28,
      cabinLength: 1.8,
      wingType: 'ducktail',
      exhaustCount: 2,
      headlightStyle: 'twin_pod',
      hasSideScoops: true,
      hasRoofScoop: false
    }
  },
  {
    id: 'titan_hellhound',
    name: 'Titan Hellhound SC',
    category: 'Muscle',
    tagline: 'Supercharged V8 brute with massive torque',
    unlockedByDefault: false,
    price: 1800,
    unlockLevel: 3,
    paintHex: '#ea580c',
    accentHex: '#18181b',
    nitroPresetIndex: 1,
    audioProfile: 'muscle_v8',
    stats: {
      topSpeed: 298,
      acceleration: 89,
      handling: 74,
      braking: 76,
      fuelEfficiency: 74,
      nitroPower: 90
    },
    physics: {
      maxSpeed: 86,
      accelForce: 39,
      brakeForce: 50,
      turnRate: 2.15,
      grip: 7.5,
      driftGrip: 2.8,
      fuelCapacity: 112,
      fuelBurnBase: 2.65,
      nitroBoost: 1.44
    },
    bodyStyle: {
      length: 4.78,
      width: 2.06,
      height: 1.24,
      noseSlope: 0.16,
      cabinLength: 1.9,
      wingType: 'lip',
      exhaustCount: 4,
      headlightStyle: 'quad_halo',
      hasSideScoops: false,
      hasRoofScoop: true
    }
  },
  {
    id: 'phantom_k9',
    name: 'Phantom K9 Aero',
    category: 'Track',
    tagline: 'Downforce-locked circuit scalpel',
    unlockedByDefault: false,
    price: 2500,
    unlockLevel: 4,
    paintHex: '#0284c7',
    accentHex: '#09090b',
    nitroPresetIndex: 0,
    audioProfile: 'v10_screamer',
    stats: {
      topSpeed: 314,
      acceleration: 86,
      handling: 95,
      braking: 94,
      fuelEfficiency: 82,
      nitroPower: 84
    },
    physics: {
      maxSpeed: 90,
      accelForce: 37,
      brakeForce: 64,
      turnRate: 2.7,
      grip: 10.2,
      driftGrip: 4.1,
      fuelCapacity: 104,
      fuelBurnBase: 2.4,
      nitroBoost: 1.40
    },
    bodyStyle: {
      length: 4.65,
      width: 2.04,
      height: 1.08,
      noseSlope: 0.34,
      cabinLength: 1.65,
      wingType: 'swan_gt',
      exhaustCount: 2,
      headlightStyle: 'slit',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'valkyrie_rs',
    name: 'Valkyrie RS-10',
    category: 'Supercar',
    tagline: 'Naturally aspirated V10 precision machine',
    unlockedByDefault: false,
    price: 3400,
    unlockLevel: 5,
    paintHex: '#e2e8f0',
    accentHex: '#dc2626',
    nitroPresetIndex: 4,
    audioProfile: 'v10_screamer',
    stats: {
      topSpeed: 325,
      acceleration: 88,
      handling: 90,
      braking: 89,
      fuelEfficiency: 84,
      nitroPower: 86
    },
    physics: {
      maxSpeed: 93,
      accelForce: 38.5,
      brakeForce: 60,
      turnRate: 2.55,
      grip: 9.2,
      driftGrip: 3.6,
      fuelCapacity: 108,
      fuelBurnBase: 2.38,
      nitroBoost: 1.42
    },
    bodyStyle: {
      length: 4.58,
      width: 2.0,
      height: 1.11,
      noseSlope: 0.33,
      cabinLength: 1.72,
      wingType: 'gt_high',
      exhaustCount: 4,
      headlightStyle: 'blade',
      hasSideScoops: true,
      hasRoofScoop: false
    }
  },
  {
    id: 'mirage_sirocco',
    name: 'Mirage Sirocco',
    category: 'Exotic',
    tagline: 'Desert-tuned active-aero grand exotic',
    unlockedByDefault: false,
    price: 4500,
    unlockLevel: 6,
    paintHex: '#059669',
    accentHex: '#111827',
    nitroPresetIndex: 3,
    audioProfile: 'twin_turbo_v8',
    stats: {
      topSpeed: 332,
      acceleration: 90,
      handling: 89,
      braking: 88,
      fuelEfficiency: 92,
      nitroPower: 88
    },
    physics: {
      maxSpeed: 95,
      accelForce: 40,
      brakeForce: 60,
      turnRate: 2.5,
      grip: 9.1,
      driftGrip: 3.7,
      fuelCapacity: 118,
      fuelBurnBase: 2.15,
      nitroBoost: 1.43
    },
    bodyStyle: {
      length: 4.62,
      width: 2.02,
      height: 1.13,
      noseSlope: 0.30,
      cabinLength: 1.78,
      wingType: 'active_split',
      exhaustCount: 2,
      headlightStyle: 'twin_pod',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'obsidian_dominator',
    name: 'Obsidian Dominator GT',
    category: 'Muscle',
    tagline: 'Widebody carbon drag-circuit monster',
    unlockedByDefault: false,
    price: 5800,
    unlockLevel: 7,
    paintHex: '#1e293b',
    accentHex: '#f59e0b',
    nitroPresetIndex: 1,
    audioProfile: 'muscle_v8',
    stats: {
      topSpeed: 338,
      acceleration: 94,
      handling: 80,
      braking: 82,
      fuelEfficiency: 78,
      nitroPower: 95
    },
    physics: {
      maxSpeed: 97,
      accelForce: 43,
      brakeForce: 56,
      turnRate: 2.3,
      grip: 8.1,
      driftGrip: 3.0,
      fuelCapacity: 116,
      fuelBurnBase: 2.55,
      nitroBoost: 1.48
    },
    bodyStyle: {
      length: 4.82,
      width: 2.12,
      height: 1.2,
      noseSlope: 0.2,
      cabinLength: 1.85,
      wingType: 'gt_low',
      exhaustCount: 4,
      headlightStyle: 'quad_halo',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'zephyr_pro',
    name: 'Zephyr Evo-7',
    category: 'Track',
    tagline: 'Lightweight endurance prototype',
    unlockedByDefault: false,
    price: 7200,
    unlockLevel: 8,
    paintHex: '#7c3aed',
    accentHex: '#e2e8f0',
    nitroPresetIndex: 2,
    audioProfile: 'flat6_rasp',
    stats: {
      topSpeed: 344,
      acceleration: 91,
      handling: 97,
      braking: 96,
      fuelEfficiency: 94,
      nitroPower: 89
    },
    physics: {
      maxSpeed: 99,
      accelForce: 41.5,
      brakeForce: 68,
      turnRate: 2.8,
      grip: 10.6,
      driftGrip: 4.2,
      fuelCapacity: 120,
      fuelBurnBase: 2.08,
      nitroBoost: 1.44
    },
    bodyStyle: {
      length: 4.68,
      width: 2.05,
      height: 1.05,
      noseSlope: 0.36,
      cabinLength: 1.6,
      wingType: 'swan_gt',
      exhaustCount: 2,
      headlightStyle: 'slit',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'hyperion_v12',
    name: 'Hyperion V12 Strada',
    category: 'Hypercar',
    tagline: 'Quad-exhaust V12 flagship hypercar',
    unlockedByDefault: false,
    price: 9000,
    unlockLevel: 9,
    paintHex: '#e11d48',
    accentHex: '#f8fafc',
    nitroPresetIndex: 0,
    audioProfile: 'v12_hyper',
    stats: {
      topSpeed: 362,
      acceleration: 94,
      handling: 91,
      braking: 92,
      fuelEfficiency: 85,
      nitroPower: 93
    },
    physics: {
      maxSpeed: 104,
      accelForce: 44,
      brakeForce: 64,
      turnRate: 2.6,
      grip: 9.6,
      driftGrip: 3.7,
      fuelCapacity: 115,
      fuelBurnBase: 2.35,
      nitroBoost: 1.47
    },
    bodyStyle: {
      length: 4.74,
      width: 2.08,
      height: 1.09,
      noseSlope: 0.35,
      cabinLength: 1.7,
      wingType: 'active_split',
      exhaustCount: 4,
      headlightStyle: 'blade',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'volt_kronos',
    name: 'Kronos Hybrid-X',
    category: 'Hypercar',
    tagline: 'Tri-motor torque-vectoring hybrid hypercar',
    unlockedByDefault: false,
    price: 11500,
    unlockLevel: 11,
    paintHex: '#0284c7',
    accentHex: '#38bdf8',
    nitroPresetIndex: 0,
    audioProfile: 'hybrid_hyper',
    stats: {
      topSpeed: 374,
      acceleration: 98,
      handling: 94,
      braking: 94,
      fuelEfficiency: 96,
      nitroPower: 94
    },
    physics: {
      maxSpeed: 108,
      accelForce: 47,
      brakeForce: 66,
      turnRate: 2.7,
      grip: 10.0,
      driftGrip: 3.9,
      fuelCapacity: 122,
      fuelBurnBase: 1.98,
      nitroBoost: 1.48
    },
    bodyStyle: {
      length: 4.72,
      width: 2.07,
      height: 1.07,
      noseSlope: 0.37,
      cabinLength: 1.68,
      wingType: 'swan_gt',
      exhaustCount: 2,
      headlightStyle: 'slit',
      hasSideScoops: true,
      hasRoofScoop: false
    }
  },
  {
    id: 'eclipse_reaper',
    name: 'Eclipse Reaper LM',
    category: 'Track',
    tagline: 'Le Mans inspired night-combat hyper-track weapon',
    unlockedByDefault: false,
    price: 14000,
    unlockLevel: 12,
    paintHex: '#1e293b',
    accentHex: '#e11d48',
    nitroPresetIndex: 4,
    audioProfile: 'v12_hyper',
    stats: {
      topSpeed: 382,
      acceleration: 96,
      handling: 98,
      braking: 98,
      fuelEfficiency: 90,
      nitroPower: 95
    },
    physics: {
      maxSpeed: 111,
      accelForce: 46,
      brakeForce: 70,
      turnRate: 2.85,
      grip: 10.8,
      driftGrip: 4.2,
      fuelCapacity: 120,
      fuelBurnBase: 2.2,
      nitroBoost: 1.49
    },
    bodyStyle: {
      length: 4.8,
      width: 2.1,
      height: 1.04,
      noseSlope: 0.38,
      cabinLength: 1.58,
      wingType: 'swan_gt',
      exhaustCount: 4,
      headlightStyle: 'blade',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  },
  {
    id: 'arvind_omega',
    name: 'Arvind Omega Zero',
    category: 'Hypercar',
    tagline: 'Signature flagship hypercar — ultimate velocity',
    unlockedByDefault: false,
    price: 18000,
    unlockLevel: 14,
    paintHex: '#7c3aed',
    accentHex: '#f59e0b',
    nitroPresetIndex: 2,
    audioProfile: 'v12_hyper',
    stats: {
      topSpeed: 405,
      acceleration: 100,
      handling: 99,
      braking: 98,
      fuelEfficiency: 95,
      nitroPower: 100
    },
    physics: {
      maxSpeed: 118,
      accelForce: 50,
      brakeForce: 72,
      turnRate: 2.9,
      grip: 10.9,
      driftGrip: 4.3,
      fuelCapacity: 126,
      fuelBurnBase: 2.05,
      nitroBoost: 1.54
    },
    bodyStyle: {
      length: 4.78,
      width: 2.1,
      height: 1.05,
      noseSlope: 0.38,
      cabinLength: 1.65,
      wingType: 'active_split',
      exhaustCount: 4,
      headlightStyle: 'slit',
      hasSideScoops: true,
      hasRoofScoop: true
    }
  }
];

