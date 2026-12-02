import './styles/main.css';
import { CARS, CAR_CATEGORIES, PAINT_PRESETS, NITRO_PRESETS } from './config/cars.js';
import { ZONES, LEVELS } from './config/levels.js';
import { storage, ACHIEVEMENTS } from './engine/StorageManager.js';
import { qualityManager } from './engine/QualityManager.js';
import { audioEngine } from './engine/AudioEngine.js';
import { assetManager } from './engine/AssetManager.js';
import { IntroCinematic } from './engine/IntroCinematic.js';
import { ShowroomScene } from './engine/ShowroomScene.js';
import { RaceController } from './engine/RaceController.js';

class GameApp {
  constructor() {
    this.screens = {
      loading: document.getElementById('screen-loading'),
      intro: document.getElementById('screen-intro'),
      menu: document.getElementById('screen-menu'),
      levels: document.getElementById('screen-levels'),
      collection: document.getElementById('screen-collection'),
      garage: document.getElementById('screen-garage'),
      race: document.getElementById('screen-race')
    };

    this.modals = {
      pause: document.getElementById('modal-pause'),
      win: document.getElementById('modal-win'),
      lose: document.getElementById('modal-lose'),
      settings: document.getElementById('modal-settings'),
      achievements: document.getElementById('modal-achievements'),
      howto: document.getElementById('modal-howto'),
      credits: document.getElementById('modal-credits')
    };

    this.activeZoneId = 1;
    this.garageCategory = 'All';
    this.collectionCategory = 'All';
    this.garagePreviewCarId = storage.data.selectedCarId;
    this.showroom = null;
    this.introCinematic = null;
    this.raceController = null;
    this.currentLevelId = 1;
    this.toastTimer = null;

    this.detectTouchDevice();
    this.syncAudioAndQuality();
    this.initSharedShowroom();
    this.bindUI();
    this.bindKeyboard();
    this.runRealLoadingSequence();
  }

  detectTouchDevice() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch) document.body.classList.add('is-touch');
  }

  syncAudioAndQuality() {
    audioEngine.applySettings(storage.data.settings);
    qualityManager.setSetting(storage.data.settings.quality);
  }

  initSharedShowroom() {
    const canvas = document.getElementById('showroom-canvas');
    this.showroom = new ShowroomScene(canvas, qualityManager.getProfile());
    this.showroom.setMode('loading');
    this.showroom.start();
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });

    if (name === 'loading' || name === 'menu' || name === 'garage') {
      this.showroom?.setMode(name);
      this.showroom?.start();
    } else {
      this.showroom?.stop();
    }
  }

  closeAllModals() {
    Object.values(this.modals).forEach(m => m.classList.add('hidden'));
  }

  async runRealLoadingSequence() {
    const bar = document.getElementById('loading-bar');
    const pctEl = document.getElementById('loading-pct');
    const statusEl = document.getElementById('loading-status');
    const tipEl = document.getElementById('loading-tip');
    const errBox = document.getElementById('loading-error');
    const errMsg = document.getElementById('loading-error-msg');
    const carInfoEl = document.getElementById('loading-car-info');

    errBox.classList.add('hidden');
    const heroCar = CARS[CARS.length - 1];
    carInfoEl.textContent = `${heroCar.name} • ${heroCar.category} (${heroCar.stats.topSpeed} km/h)`;

    const tips = [
      'TIP: Risky side routes carry high-value fuel drums & full-tank stations!',
      'TIP: Hold SHIFT (or DRIFT) in sharp turns to build drift multipliers & recharge Nitro!',
      'TIP: Press C or tap CAM while racing to switch between Chase, Close & Hood cameras!'
    ];
    tipEl.textContent = tips[Math.floor(Math.random() * tips.length)];

    const setProgress = (pct, msg) => {
      bar.style.width = `${pct}%`;
      pctEl.textContent = `${Math.round(pct)}%`;
      statusEl.textContent = msg;
    };

    try {
      setProgress(5, 'Verifying WebGL pipeline...');
      if (!window.WebGLRenderingContext) {
        throw new Error('WebGL is not supported by this browser.');
      }

      setProgress(8, 'Loading CC0 recorded engine & ignition audio...');
      await audioEngine.preloadRecordedAudio((ratio, file) => {
        setProgress(8 + ratio * 14, `Decoding audio: ${file}...`);
      });

      await assetManager.preloadEssential(
        storage.data.selectedCarId,
        ({ pct, currentLabel }) => setProgress(22 + pct * 0.78, currentLabel),
        () => {
          // The instant wedge_supercar.glb finishes loading, drop the actual 3D supercar onto the loading turntable!
          this.showroom?.showCar(heroCar).catch(() => {});
        }
      );

      setProgress(100, 'All essential 3D assets ready!');
      assetManager.preloadRemainingGarageCars();

      await new Promise(r => setTimeout(r, 320));
      if (!storage.hasSeenIntroThisSession()) {
        this.startIntro();
      } else {
        await this.enterMainMenu();
      }
    } catch (err) {
      statusEl.textContent = 'Asset Loading Failed';
      errMsg.textContent = err?.message || 'Unable to load required 3D vehicle models.';
      errBox.classList.remove('hidden');
    }
  }

  startIntro() {
    this.showScreen('intro');
    if (this.introCinematic) {
      this.introCinematic.dispose();
      this.introCinematic = null;
    }

    const titleBlock = document.querySelector('[data-intro-title]');
    const prodBlock = document.querySelector('[data-intro-prod]');
    const flashEl = document.querySelector('[data-intro-flash]');
    titleBlock?.classList.remove('visible');
    prodBlock?.classList.remove('visible');
    if (flashEl) flashEl.style.opacity = '0';

    const canvas = document.getElementById('intro-canvas');
    this.introCinematic = new IntroCinematic({
      canvas,
      overlayEl: this.screens.intro,
      qualityProfile: qualityManager.getProfile(),
      onComplete: () => {
        storage.markIntroSeenThisSession();
        this.introCinematic?.dispose();
        this.introCinematic = null;
        this.enterMainMenu();
      }
    });
    this.introCinematic.start();
  }

  async enterMainMenu() {
    this.closeAllModals();
    this.cleanupRace();
    this.showScreen('menu');
    this.refreshMenu();
    const activeCar = storage.getSelectedCar();
    await this.showroom?.showCar(activeCar).catch(() => {});
  }

  refreshMenu() {
    const car = storage.getSelectedCar();
    document.getElementById('menu-credits').textContent = `${storage.data.credits.toLocaleString()} CR`;
    document.getElementById('menu-level').textContent = `${storage.data.unlockedLevel} / 15`;
    document.getElementById('menu-cars').textContent = `${storage.data.unlockedCars.length} / ${CARS.length}`;
    document.getElementById('menu-active-car').textContent = `${car.name} (${car.category})`;
  }

  // ==================== LEVEL SELECT ====================
  openLevels() {
    this.showScreen('levels');
    document.getElementById('levels-credits').textContent = `${storage.data.credits.toLocaleString()} CR`;
    this.renderZoneTabs();
    this.renderLevelsGrid();
  }

  renderZoneTabs() {
    const container = document.getElementById('zone-tabs');
    container.innerHTML = '';
    ZONES.forEach(z => {
      const btn = document.createElement('button');
      btn.className = `zone-tab ${this.activeZoneId === z.id ? 'active' : ''}`;
      btn.innerHTML = `
        <div class="zone-tab-title">ZONE ${z.id}: ${z.name} (${z.difficulty})</div>
        <div class="zone-tab-sub">${z.description}</div>
      `;
      btn.onclick = () => {
        audioEngine.unlock();
        audioEngine.playUiClick();
        this.activeZoneId = z.id;
        this.renderZoneTabs();
        this.renderLevelsGrid();
      };
      container.appendChild(btn);
    });
  }

  renderLevelsGrid() {
    const grid = document.getElementById('levels-grid');
    grid.innerHTML = '';
    const zoneLevels = LEVELS.filter(l => l.zoneId === this.activeZoneId);

    zoneLevels.forEach(lvl => {
      const unlocked = lvl.id <= storage.data.unlockedLevel;
      const rec = storage.data.levelRecords[lvl.id];
      const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';

      const card = document.createElement('div');
      card.className = `level-card ${unlocked ? '' : 'locked'}`;
      card.innerHTML = `
        <div>
          <div class="lvl-top">
            <span class="lvl-num">LEVEL ${String(lvl.id).padStart(2, '0')}</span>
            <span class="lvl-stars">${stars}</span>
          </div>
          <div class="lvl-name">${lvl.name}</div>
          <div class="lvl-sub">${lvl.subtitle}</div>
        </div>
        <div class="lvl-meta">
          <span>${(lvl.length / 1000).toFixed(1)} km</span>
          <span>${lvl.sideRoutes.length} Fuel Routes</span>
          <span>+${lvl.rewardCredits} CR</span>
        </div>
        <button class="${unlocked ? 'btn-primary' : 'btn-ghost'}" ${unlocked ? '' : 'disabled'}>
          ${unlocked ? (rec ? 'REPLAY LEVEL' : 'START RACE') : 'LOCKED'}
        </button>
      `;
      if (unlocked) {
        card.querySelector('button').onclick = () => {
          audioEngine.unlock();
          audioEngine.playUiClick();
          this.startRace(lvl.id);
        };
      }
      grid.appendChild(card);
    });
  }

  // ==================== CAR COLLECTION ====================
  openCollection() {
    this.showScreen('collection');
    document.getElementById('collection-credits').textContent = `${storage.data.credits.toLocaleString()} CR`;
    this.renderCollectionCategories();
    this.renderCollectionGrid();
  }

  renderCollectionCategories() {
    const wrap = document.getElementById('collection-categories');
    wrap.innerHTML = '';
    CAR_CATEGORIES.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = `cat-pill ${this.collectionCategory === cat ? 'active' : ''}`;
      btn.textContent = cat;
      btn.onclick = () => {
        audioEngine.playUiClick();
        this.collectionCategory = cat;
        this.renderCollectionCategories();
        this.renderCollectionGrid();
      };
      wrap.appendChild(btn);
    });
  }

  renderCollectionGrid() {
    const grid = document.getElementById('collection-grid');
    grid.innerHTML = '';
    const filtered = this.collectionCategory === 'All'
      ? CARS
      : CARS.filter(c => c.category === this.collectionCategory);

    filtered.forEach(car => {
      const unlocked = storage.isCarUnlocked(car.id);
      const active = storage.data.selectedCarId === car.id;
      const card = document.createElement('div');
      card.className = `level-card ${unlocked ? '' : 'locked'}`;
      card.innerHTML = `
        <div>
          <div class="lvl-top">
            <span class="lvl-num">${car.category.toUpperCase()}</span>
            <span class="lvl-stars">${active ? 'ACTIVE' : (unlocked ? 'OWNED' : `LVL ${car.unlockLevel}`)}</span>
          </div>
          <div class="lvl-name">${car.name}</div>
          <div class="lvl-sub">${car.tagline}</div>
        </div>
        <div class="lvl-meta">
          <span>${car.stats.topSpeed} km/h</span>
          <span>ACC ${car.stats.acceleration}</span>
          <span>${unlocked ? 'READY' : `${car.price} CR`}</span>
        </div>
        <button class="btn-primary">INSPECT IN 3D GARAGE</button>
      `;
      card.querySelector('button').onclick = () => {
        audioEngine.unlock();
        audioEngine.playUiClick();
        this.openGarage(car.id);
      };
      grid.appendChild(card);
    });
  }

  // ==================== 3D GARAGE ====================
  openGarage(initialCarId) {
    this.showScreen('garage');
    document.getElementById('garage-credits').textContent = `${storage.data.credits.toLocaleString()} CR`;
    this.garagePreviewCarId = initialCarId || storage.data.selectedCarId;
    this.renderGarageCategories();
    this.renderGarageList();
    this.selectGaragePreview(this.garagePreviewCarId);
  }

  renderGarageCategories() {
    const wrap = document.getElementById('garage-categories');
    wrap.innerHTML = '';
    CAR_CATEGORIES.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = `cat-pill ${this.garageCategory === cat ? 'active' : ''}`;
      btn.textContent = cat;
      btn.onclick = () => {
        audioEngine.playUiClick();
        this.garageCategory = cat;
        this.renderGarageCategories();
        this.renderGarageList();
      };
      wrap.appendChild(btn);
    });
  }

  renderGarageList() {
    const list = document.getElementById('garage-car-list');
    list.innerHTML = '';
    const filtered = this.garageCategory === 'All'
      ? CARS
      : CARS.filter(c => c.category === this.garageCategory);

    filtered.forEach(car => {
      const unlocked = storage.isCarUnlocked(car.id);
      const selected = storage.data.selectedCarId === car.id;
      const btn = document.createElement('button');
      btn.className = `car-item ${this.garagePreviewCarId === car.id ? 'active' : ''}`;
      btn.innerHTML = `
        <div>
          <div class="car-item-name">${car.name}</div>
          <div class="car-item-cat">${car.category} &bull; ${car.stats.topSpeed} km/h</div>
        </div>
        <span>${selected ? 'ACTIVE' : (unlocked ? 'OWNED' : `${car.price} CR`)}</span>
      `;
      btn.onclick = () => {
        audioEngine.unlock();
        audioEngine.playUiClick();
        this.selectGaragePreview(car.id);
      };
      list.appendChild(btn);
    });
  }

  async selectGaragePreview(carId) {
    this.garagePreviewCarId = carId;
    const car = storage.getCarWithCustom(carId);
    this.renderGarageList();

    document.getElementById('g-car-cat').textContent = car.category.toUpperCase();
    document.getElementById('g-car-name').textContent = car.name;
    document.getElementById('g-car-tag').textContent = car.tagline;

    try {
      await this.showroom?.showCar(car);
    } catch (err) {
      document.getElementById('g-car-tag').textContent = `Model load error: ${err.message}`;
    }

    const statsWrap = document.getElementById('g-stats');
    const rows = [
      ['Top Speed', Math.round((car.stats.topSpeed / 420) * 100), car.stats.topSpeed],
      ['Accel', car.stats.acceleration, car.stats.acceleration],
      ['Handling', car.stats.handling, car.stats.handling],
      ['Braking', car.stats.braking, car.stats.braking],
      ['Nitro', car.stats.nitroPower, car.stats.nitroPower]
    ];
    statsWrap.innerHTML = rows.map(([label, pct, val]) => `
      <div class="s-row">
        <span>${label}</span>
        <div class="s-track"><div class="s-fill" style="width:${pct}%"></div></div>
        <span>${val}</span>
      </div>
    `).join('');

    const paintWrap = document.getElementById('g-paint-swatches');
    paintWrap.innerHTML = '';
    PAINT_PRESETS.forEach(p => {
      const sw = document.createElement('button');
      sw.className = `swatch ${car.paintHex.toLowerCase() === p.hex.toLowerCase() ? 'active' : ''}`;
      sw.style.background = p.hex;
      sw.title = p.name;
      sw.onclick = () => {
        audioEngine.playUiClick();
        storage.setCarCustomization(car.id, { paintHex: p.hex });
        this.showroom?.updateCustomization(p.hex, undefined);
        this.selectGaragePreview(car.id);
      };
      paintWrap.appendChild(sw);
    });

    const nitroWrap = document.getElementById('g-nitro-swatches');
    nitroWrap.innerHTML = '';
    NITRO_PRESETS.forEach((n, idx) => {
      const sw = document.createElement('button');
      sw.className = `swatch ${car.nitroPresetIndex === idx ? 'active' : ''}`;
      sw.style.background = `linear-gradient(135deg, ${n.primary}, ${n.secondary})`;
      sw.title = n.name;
      sw.onclick = () => {
        audioEngine.playUiClick();
        storage.setCarCustomization(car.id, { nitroPresetIndex: idx });
        this.showroom?.updateCustomization(undefined, idx);
        this.selectGaragePreview(car.id);
      };
      nitroWrap.appendChild(sw);
    });

    const act = document.getElementById('g-action-area');
    act.innerHTML = '';
    if (car.unlocked) {
      const isSelected = storage.data.selectedCarId === car.id;
      const btn = document.createElement('button');
      btn.className = isSelected ? 'btn-ghost' : 'btn-primary';
      btn.textContent = isSelected ? 'SELECTED FOR RACING' : 'SELECT SUPERCAR';
      btn.onclick = () => {
        audioEngine.playUiClick();
        storage.selectCar(car.id);
        this.selectGaragePreview(car.id);
      };
      act.appendChild(btn);

      const raceBtn = document.createElement('button');
      raceBtn.className = 'btn-primary';
      raceBtn.textContent = 'DRIVE NOW';
      raceBtn.onclick = () => {
        audioEngine.playUiClick();
        storage.selectCar(car.id);
        this.startRace(storage.data.unlockedLevel);
      };
      act.appendChild(raceBtn);
    } else {
      const canLevel = storage.data.unlockedLevel >= car.unlockLevel;
      const canAfford = storage.data.credits >= car.price;
      const btn = document.createElement('button');
      btn.className = canLevel && canAfford ? 'btn-primary' : 'btn-ghost';
      btn.textContent = !canLevel
        ? `UNLOCK AT LEVEL ${car.unlockLevel}`
        : `UNLOCK FOR ${car.price.toLocaleString()} CR`;
      btn.onclick = () => {
        const res = storage.buyCar(car.id);
        if (res.ok) {
          audioEngine.playFuelStation();
          document.getElementById('garage-credits').textContent = `${storage.data.credits.toLocaleString()} CR`;
          this.selectGaragePreview(car.id);
        } else {
          audioEngine.playUiClick();
          btn.textContent = res.reason.toUpperCase();
        }
      };
      act.appendChild(btn);
    }
  }

  // ==================== RACING ====================
  async startRace(levelId) {
    this.closeAllModals();
    this.cleanupRace();
    this.currentLevelId = levelId;
    const levelConfig = LEVELS.find(l => l.id === levelId) || LEVELS[0];
    const carConfig = storage.getSelectedCar();

    if (!assetManager.has(carConfig.modelUrl)) {
      await assetManager.loadGLB(carConfig.modelUrl);
    }

    this.showScreen('race');
    audioEngine.unlock();
    audioEngine.startMusic();

    document.getElementById('hud-level').textContent =
      `LVL ${String(levelConfig.id).padStart(2, '0')} • ${levelConfig.name.toUpperCase()}`;
    document.getElementById('hud-objective').textContent = levelConfig.objectiveText;

    const countdownEl = document.getElementById('hud-countdown');
    countdownEl.classList.add('hidden');

    this.raceController = new RaceController({
      canvas: document.getElementById('race-canvas'),
      carConfig,
      levelConfig,
      qualityProfile: qualityManager.getProfile(),
      callbacks: {
        onCountdown: (txt) => {
          countdownEl.textContent = txt;
          countdownEl.classList.remove('hidden');
          if (txt === 'GO!') {
            setTimeout(() => countdownEl.classList.add('hidden'), 650);
          }
        },
        onEventToast: (msg) => this.showRaceToast(msg),
        onTelemetry: (t) => this.updateRaceHUD(t),
        onRaceEnd: (res) => this.handleRaceEnd(res)
      }
    });

    this.raceController.start();
  }

  showRaceToast(msg) {
    const el = document.getElementById('hud-toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 1500);
  }

  updateRaceHUD(t) {
    document.getElementById('hud-speed').textContent = t.speedKmh;
    document.getElementById('hud-gear').textContent = t.gear;
    document.getElementById('hud-score').textContent = t.score.toLocaleString();
    document.getElementById('hud-fuel-count').textContent = t.fuelCollected;

    // Update curved SVG RPM tachometer arc (285 total path dasharray)
    const rpmNorm = Math.max(0, Math.min(1, (t.rpm - 1000) / 8000));
    const rpmArc = document.getElementById('hud-rpm-arc');
    if (rpmArc) {
      rpmArc.style.strokeDashoffset = String(285 * (1 - rpmNorm));
    }

    const remaining = Math.max(0, t.timeLimitSec - t.timeSec);
    const mins = Math.floor(remaining / 60);
    const secs = (remaining % 60).toFixed(1).padStart(4, '0');
    document.getElementById('hud-timer').textContent = `${String(mins).padStart(2, '0')}:${secs}`;

    const distPct = Math.min(100, (t.distanceM / t.totalLengthM) * 100);
    document.getElementById('hud-dist-fill').style.width = `${distPct}%`;
    document.getElementById('hud-dist-text').textContent = `${t.distanceM} / ${t.totalLengthM} m`;

    const fuelClamped = Math.max(0, Math.min(100, t.fuelPct));
    document.getElementById('hud-fuel-pct').textContent = `${Math.round(fuelClamped)}%`;
    document.getElementById('hud-fuel-bar').style.width = `${fuelClamped}%`;
    document.getElementById('fuel-panel').classList.toggle('low-fuel', fuelClamped < 25);

    const nitroClamped = Math.max(0, Math.min(100, t.nitroPct));
    document.getElementById('hud-nitro-pct').textContent = `${Math.round(nitroClamped)}%`;
    document.getElementById('hud-nitro-bar').style.width = `${nitroClamped}%`;

    const alertEl = document.getElementById('hud-route-alert');
    if (t.routeAlert) {
      alertEl.textContent = `${t.routeAlert.side === 'LEFT' ? '◀' : ''} FUEL ROUTE ${t.routeAlert.dist}m ${t.routeAlert.hasStation ? '(STATION!)' : ''} ${t.routeAlert.side === 'RIGHT' ? '▶' : ''}`;
      alertEl.classList.remove('hidden');
    } else {
      alertEl.classList.add('hidden');
    }

    document.getElementById('hud-side-badge').classList.toggle('hidden', !t.onSideRoute);

    const driftEl = document.getElementById('hud-drift-badge');
    if (t.drifting && t.speedKmh > 65) {
      driftEl.textContent = `DRIFT ${t.driftScore} • ×${t.driftCombo.toFixed(1)}`;
      driftEl.classList.remove('hidden');
    } else {
      driftEl.classList.add('hidden');
    }

    const blurOpacity = t.nitroActive ? 0.85 : Math.max(0, (t.speedRatio - 0.65) * 1.4);
    document.getElementById('speed-blur-overlay').style.opacity = String(blurOpacity);
  }

  handleRaceEnd(res) {
    const newAchs = storage.recordRaceResult(res);

    if (res.won) {
      document.getElementById('win-stars').textContent = '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars);
      document.getElementById('win-stats').innerHTML = `
        <div class="r-stat"><small>SCORE</small><strong>${res.score.toLocaleString()}</strong></div>
        <div class="r-stat"><small>RACE TIME</small><strong>${res.timeSec.toFixed(1)} s</strong></div>
        <div class="r-stat"><small>FUEL COLLECTED</small><strong>${res.fuelCollected} (${res.fuelRemainingPct}% Left)</strong></div>
        <div class="r-stat"><small>DRIFT &amp; REWARD</small><strong>${res.driftScore} / +${res.rewardCredits} CR</strong></div>
      `;
      document.getElementById('win-achievements').textContent = newAchs.length
        ? `NEW ACHIEVEMENT: ${newAchs.map(a => a.title).join(', ')}`
        : '';
      const nextBtn = document.getElementById('btn-win-next');
      nextBtn.style.display = res.levelId < 15 ? 'inline-block' : 'none';
      this.modals.win.classList.remove('hidden');
    } else {
      document.getElementById('lose-reason').textContent = res.reason;
      document.getElementById('lose-stats').innerHTML = `
        <div class="r-stat"><small>SCORE</small><strong>${res.score.toLocaleString()}</strong></div>
        <div class="r-stat"><small>DISTANCE</small><strong>${(res.distanceKm * 1000).toFixed(0)} m</strong></div>
        <div class="r-stat"><small>FUEL COLLECTED</small><strong>${res.fuelCollected}</strong></div>
        <div class="r-stat"><small>CONSOLATION</small><strong>+${res.rewardCredits} CR</strong></div>
      `;
      this.modals.lose.classList.remove('hidden');
    }
  }

  cleanupRace() {
    if (this.raceController) {
      this.raceController.dispose();
      this.raceController = null;
    }
    audioEngine.stopMusic();
  }

  togglePause(forceState) {
    if (!this.raceController || this.raceController.ended) return;
    const nextPaused = forceState !== undefined ? forceState : !this.raceController.paused;
    this.raceController.setPaused(nextPaused);
    this.modals.pause.classList.toggle('hidden', !nextPaused);
  }

  openSettings() {
    const s = storage.data.settings;
    document.getElementById('set-master').value = s.masterVolume;
    document.getElementById('set-music').value = s.musicVolume;
    document.getElementById('set-engine').value = s.engineVolume;
    document.getElementById('set-exhaust').value = s.exhaustVolume ?? 0.9;
    document.getElementById('set-sfx').value = s.sfxVolume;
    document.getElementById('set-muted').checked = s.muted;
    document.getElementById('set-quality').value = s.quality;
    this.modals.settings.classList.remove('hidden');
  }

  openAchievements() {
    const st = storage.data.stats;
    document.getElementById('career-stats-box').innerHTML = `
      <div class="r-stat"><small>RACES / WINS</small><strong>${st.totalRaces} / ${st.totalWins}</strong></div>
      <div class="r-stat"><small>FUEL COLLECTED</small><strong>${st.totalFuelCollected}</strong></div>
      <div class="r-stat"><small>SIDE ROUTES TAKEN</small><strong>${st.totalSideRoutesTaken}</strong></div>
      <div class="r-stat"><small>TOTAL DRIFT SCORE</small><strong>${st.totalDriftScore.toLocaleString()}</strong></div>
    `;
    const list = document.getElementById('achievements-list');
    list.innerHTML = ACHIEVEMENTS.map(a => {
      const done = storage.data.achievements.includes(a.id);
      return `
        <div class="ach-item ${done ? 'done' : ''}">
          <div>
            <strong>${a.title}</strong>
            <div style="font-size:0.85rem;color:#94a3b8">${a.desc}</div>
          </div>
          <span>${done ? 'UNLOCKED' : `+${a.reward} CR`}</span>
        </div>
      `;
    }).join('');
    this.modals.achievements.classList.remove('hidden');
  }

  bindUI() {
    const unlockClick = () => {
      audioEngine.unlock();
      audioEngine.playUiClick();
    };

    document.getElementById('btn-retry-load').onclick = () => this.runRealLoadingSequence();

    document.getElementById('btn-intro-audio').onclick = async () => {
      await audioEngine.unlock();
      audioEngine.playIntroRev();
      document.getElementById('btn-intro-audio').textContent = 'AUDIO ACTIVE';
    };

    document.getElementById('btn-skip-intro').onclick = () => {
      unlockClick();
      this.introCinematic?.finish();
    };

    document.getElementById('btn-play-now').onclick = () => {
      unlockClick();
      this.startRace(storage.data.unlockedLevel);
    };
    document.getElementById('btn-open-career').onclick = () => { unlockClick(); this.openAchievements(); };
    document.getElementById('btn-open-garage').onclick = () => { unlockClick(); this.openGarage(); };
    document.getElementById('btn-open-collection').onclick = () => { unlockClick(); this.openCollection(); };
    document.getElementById('btn-open-levels').onclick = () => { unlockClick(); this.openLevels(); };
    document.getElementById('btn-open-settings').onclick = () => { unlockClick(); this.openSettings(); };
    document.getElementById('btn-open-howto').onclick = () => {
      unlockClick();
      this.modals.howto.classList.remove('hidden');
    };
    document.getElementById('btn-open-credits').onclick = () => {
      unlockClick();
      this.modals.credits.classList.remove('hidden');
    };
    document.getElementById('btn-close-howto').onclick = () => {
      unlockClick();
      this.modals.howto.classList.add('hidden');
    };
    document.getElementById('btn-close-credits').onclick = () => {
      unlockClick();
      this.modals.credits.classList.add('hidden');
    };
    document.getElementById('btn-replay-intro').onclick = () => { unlockClick(); this.startIntro(); };

    document.getElementById('btn-levels-back').onclick = () => { unlockClick(); this.enterMainMenu(); };
    document.getElementById('btn-collection-back').onclick = () => { unlockClick(); this.enterMainMenu(); };
    document.getElementById('btn-garage-back').onclick = () => { unlockClick(); this.enterMainMenu(); };

    document.getElementById('btn-cam').onclick = () => {
      unlockClick();
      const mode = this.raceController?.cycleCameraView();
      if (mode) this.showRaceToast(`CAMERA: ${mode.toUpperCase()}`);
    };
    document.getElementById('btn-pause').onclick = () => { unlockClick(); this.togglePause(true); };
    document.getElementById('btn-resume').onclick = () => { unlockClick(); this.togglePause(false); };
    document.getElementById('btn-restart').onclick = () => { unlockClick(); this.startRace(this.currentLevelId); };
    document.getElementById('btn-pause-settings').onclick = () => { unlockClick(); this.openSettings(); };
    document.getElementById('btn-pause-menu').onclick = () => { unlockClick(); this.enterMainMenu(); };

    document.getElementById('btn-win-next').onclick = () => {
      unlockClick();
      this.startRace(Math.min(15, this.currentLevelId + 1));
    };
    document.getElementById('btn-win-replay').onclick = () => { unlockClick(); this.startRace(this.currentLevelId); };
    document.getElementById('btn-win-menu').onclick = () => { unlockClick(); this.enterMainMenu(); };

    document.getElementById('btn-lose-retry').onclick = () => { unlockClick(); this.startRace(this.currentLevelId); };
    document.getElementById('btn-lose-garage').onclick = () => {
      unlockClick();
      this.closeAllModals();
      this.cleanupRace();
      this.openGarage();
    };
    document.getElementById('btn-lose-menu').onclick = () => { unlockClick(); this.enterMainMenu(); };

    const bindSlider = (id, key) => {
      document.getElementById(id).oninput = (e) => {
        storage.updateSettings({ [key]: parseFloat(e.target.value) });
        this.syncAudioAndQuality();
      };
    };
    bindSlider('set-master', 'masterVolume');
    bindSlider('set-music', 'musicVolume');
    bindSlider('set-engine', 'engineVolume');
    bindSlider('set-exhaust', 'exhaustVolume');
    bindSlider('set-sfx', 'sfxVolume');

    document.getElementById('set-muted').onchange = (e) => {
      storage.updateSettings({ muted: e.target.checked });
      this.syncAudioAndQuality();
    };
    document.getElementById('set-quality').onchange = (e) => {
      storage.updateSettings({ quality: e.target.value });
      this.syncAudioAndQuality();
    };
    document.getElementById('btn-reset-save').onclick = () => {
      storage.resetProgress();
      this.modals.settings.classList.add('hidden');
      this.enterMainMenu();
    };
    document.getElementById('btn-close-settings').onclick = () => {
      unlockClick();
      this.modals.settings.classList.add('hidden');
    };
    document.getElementById('btn-close-ach').onclick = () => {
      unlockClick();
      this.modals.achievements.classList.add('hidden');
    };

    document.querySelectorAll('#touch-controls [data-input]').forEach(btn => {
      const key = btn.getAttribute('data-input');
      const setState = (down) => {
        btn.classList.toggle('pressed', down);
        this.raceController?.setInput({ [key]: down });
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audioEngine.unlock();
        setState(true);
      });
      btn.addEventListener('pointerup', (e) => { e.preventDefault(); setState(false); });
      btn.addEventListener('pointercancel', () => setState(false));
      btn.addEventListener('pointerleave', () => setState(false));
    });

    window.addEventListener('resize', () => {
      this.showroom?.resize();
      this.introCinematic?.resize();
      this.raceController?.resize();
    });
  }

  bindKeyboard() {
    const mapKey = (code) => {
      switch (code) {
        case 'KeyW': case 'ArrowUp': return 'accel';
        case 'KeyS': case 'ArrowDown': return 'brake';
        case 'KeyA': case 'ArrowLeft': return 'left';
        case 'KeyD': case 'ArrowRight': return 'right';
        case 'Space': return 'nitro';
        case 'ShiftLeft': case 'ShiftRight': return 'drift';
        default: return null;
      }
    };

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.screens.race.classList.contains('active')) {
        this.togglePause();
        return;
      }
      if (e.code === 'KeyC' && this.screens.race.classList.contains('active') && this.raceController) {
        const mode = this.raceController.cycleCameraView();
        this.showRaceToast(`CAMERA: ${mode.toUpperCase()}`);
        return;
      }
      const mapped = mapKey(e.code);
      if (mapped && this.raceController) {
        e.preventDefault();
        audioEngine.unlock();
        this.raceController.setInput({ [mapped]: true });
      }
    });

    window.addEventListener('keyup', (e) => {
      const mapped = mapKey(e.code);
      if (mapped && this.raceController) {
        this.raceController.setInput({ [mapped]: false });
      }
    });
  }
}

const boot = () => {
  window.__fuelRushApp = new GameApp();
};

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
