import { CARS } from '../config/cars.js';

const STORAGE_KEY = 'fuel_rush_extreme_routes_v1';
const INTRO_SESSION_KEY = 'fuel_rush_intro_seen_session';

const DEFAULT_SAVE = {
  credits: 500,
  selectedCarId: 'wedge_supercar',
  unlockedCars: ['wedge_supercar'],
  carCustomizations: {}, // { [carId]: { paintHex, nitroPresetIndex } }
  unlockedLevel: 1,
  levelRecords: {}, // { [levelId]: { stars, bestScore, bestTime, bestFuelCollected } }
  stats: {
    totalRaces: 0,
    totalWins: 0,
    totalFuelCollected: 0,
    totalSideRoutesTaken: 0,
    totalDriftScore: 0,
    totalDistanceKm: 0
  },
  achievements: [],
  settings: {
    masterVolume: 0.85,
    musicVolume: 0.55,
    engineVolume: 0.85,
    exhaustVolume: 0.9,
    sfxVolume: 0.9,
    muted: false,
    quality: 'auto' // 'auto' | 'high' | 'medium' | 'low'
  }
};

export const ACHIEVEMENTS = [
  { id: 'first_finish', title: 'Ignition Lit', desc: 'Complete Level 1 — First Drive', reward: 300 },
  { id: 'risk_taker', title: 'Fuel Router', desc: 'Take 5 risky side routes to collect fuel', reward: 500 },
  { id: 'drift_king', title: 'Smoke & Sparks', desc: 'Earn 10,000 total drift score', reward: 600 },
  { id: 'zone1_clear', title: 'City Conqueror', desc: 'Complete all 5 levels in Zone 1: City Rush', reward: 1000 },
  { id: 'zone2_clear', title: 'Sandstorm Survivor', desc: 'Complete all 5 levels in Zone 2: Desert Storm', reward: 1800 },
  { id: 'zone3_clear', title: 'Extreme Legend', desc: 'Complete Level 15 — Final Showdown', reward: 3500 },
  { id: 'collector', title: 'Supercar Vault', desc: 'Unlock 5 different supercars in the garage', reward: 1500 },
  { id: 'tank_full', title: 'Reserve Master', desc: 'Finish any race with over 85% fuel remaining', reward: 700 }
];

class StorageManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      const validIds = new Set(CARS.map(c => c.id));
      const unlockedCars = Array.isArray(parsed.unlockedCars)
        ? parsed.unlockedCars.filter(id => validIds.has(id))
        : [];
      if (!unlockedCars.includes(CARS[0].id)) unlockedCars.unshift(CARS[0].id);
      const selectedCarId = validIds.has(parsed.selectedCarId) ? parsed.selectedCarId : CARS[0].id;
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        selectedCarId,
        unlockedCars,
        stats: { ...DEFAULT_SAVE.stats, ...(parsed.stats || {}) },
        settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }

  hasSeenIntroThisSession() {
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  markIntroSeenThisSession() {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore
    }
  }

  getSelectedCar() {
    const car = CARS.find(c => c.id === this.data.selectedCarId) || CARS[0];
    const custom = this.data.carCustomizations[car.id] || {};
    return {
      ...car,
      paintHex: custom.paintHex || car.paintHex,
      nitroPresetIndex: custom.nitroPresetIndex ?? car.nitroPresetIndex
    };
  }

  getCarWithCustom(carId) {
    const car = CARS.find(c => c.id === carId) || CARS[0];
    const custom = this.data.carCustomizations[car.id] || {};
    return {
      ...car,
      paintHex: custom.paintHex || car.paintHex,
      nitroPresetIndex: custom.nitroPresetIndex ?? car.nitroPresetIndex,
      unlocked: this.isCarUnlocked(car.id)
    };
  }

  isCarUnlocked(carId) {
    return this.data.unlockedCars.includes(carId);
  }

  selectCar(carId) {
    if (!this.isCarUnlocked(carId)) return false;
    this.data.selectedCarId = carId;
    this.save();
    return true;
  }

  buyCar(carId) {
    const car = CARS.find(c => c.id === carId);
    if (!car || this.isCarUnlocked(carId)) return { ok: false, reason: 'Unavailable' };
    if (this.data.unlockedLevel < car.unlockLevel) {
      return { ok: false, reason: `Reach Level ${car.unlockLevel} first` };
    }
    if (this.data.credits < car.price) {
      return { ok: false, reason: `Need ${(car.price - this.data.credits).toLocaleString()} more CR` };
    }
    this.data.credits -= car.price;
    this.data.unlockedCars.push(carId);
    this.data.selectedCarId = carId;
    this.checkAchievements();
    this.save();
    return { ok: true };
  }

  setCarCustomization(carId, patch) {
    const prev = this.data.carCustomizations[carId] || {};
    this.data.carCustomizations[carId] = { ...prev, ...patch };
    this.save();
  }

  recordRaceResult({
    levelId,
    won,
    score,
    timeSec,
    fuelCollected,
    fuelRemainingPct,
    driftScore,
    sideRoutesTaken,
    distanceKm,
    stars,
    rewardCredits
  }) {
    this.data.stats.totalRaces += 1;
    this.data.stats.totalFuelCollected += fuelCollected;
    this.data.stats.totalSideRoutesTaken += sideRoutesTaken;
    this.data.stats.totalDriftScore += Math.round(driftScore);
    this.data.stats.totalDistanceKm += distanceKm;

    const newlyUnlockedAchievements = [];

    if (won) {
      this.data.stats.totalWins += 1;
      this.data.credits += rewardCredits;

      if (levelId >= this.data.unlockedLevel && levelId < 15) {
        this.data.unlockedLevel = levelId + 1;
      }

      const prev = this.data.levelRecords[levelId] || {
        stars: 0,
        bestScore: 0,
        bestTime: Infinity,
        bestFuelCollected: 0
      };

      this.data.levelRecords[levelId] = {
        stars: Math.max(prev.stars, stars),
        bestScore: Math.max(prev.bestScore, Math.round(score)),
        bestTime: Math.min(prev.bestTime, timeSec),
        bestFuelCollected: Math.max(prev.bestFuelCollected, fuelCollected)
      };

      if (fuelRemainingPct >= 85) {
        this.grantAchievement('tank_full', newlyUnlockedAchievements);
      }
      if (levelId >= 1) this.grantAchievement('first_finish', newlyUnlockedAchievements);
      if (this.data.levelRecords[5]?.stars > 0) this.grantAchievement('zone1_clear', newlyUnlockedAchievements);
      if (this.data.levelRecords[10]?.stars > 0) this.grantAchievement('zone2_clear', newlyUnlockedAchievements);
      if (this.data.levelRecords[15]?.stars > 0) this.grantAchievement('zone3_clear', newlyUnlockedAchievements);
    }

    this.checkAchievements(newlyUnlockedAchievements);
    this.save();
    return newlyUnlockedAchievements;
  }

  grantAchievement(id, outList = []) {
    if (this.data.achievements.includes(id)) return;
    const ach = ACHIEVEMENTS.find(a => a.id === id);
    if (!ach) return;
    this.data.achievements.push(id);
    this.data.credits += ach.reward;
    outList.push(ach);
  }

  checkAchievements(outList = []) {
    if (this.data.stats.totalSideRoutesTaken >= 5) this.grantAchievement('risk_taker', outList);
    if (this.data.stats.totalDriftScore >= 10000) this.grantAchievement('drift_king', outList);
    if (this.data.unlockedCars.length >= 5) this.grantAchievement('collector', outList);
    return outList;
  }

  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  resetProgress() {
    const keepSettings = { ...this.data.settings };
    this.data = structuredClone(DEFAULT_SAVE);
    this.data.settings = keepSettings;
    this.save();
  }
}

export const storage = new StorageManager();

