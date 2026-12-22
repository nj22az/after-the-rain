// Spatial 3D WebAudio Soundscape, Surface Footsteps, Procedural Cozy Fender Rhodes Loop & User Track Player

export class ShopSoundscape {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.ambienceVol = 0.85;
    this.builtInMusicOn = true;
    this.builtInMusicVol = 0.36;

    this.buffers = {};
    this.sources3d = {};
    this.breezeGain = null;
    this.musicGain = null;

    this.userAudioEl = new Audio();
    this.userAudioEl.loop = true;
    this.userTrackName = '';
    this.userPlaying = false;

    this.lastTickSecond = -1;
    this.wasInsideShop = false;
    this.posInit = false;
    this.lastStepX = 0;
    this.lastStepZ = 0;
    this.stepAccum = 0;
  }

  async unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.unlocked = true;
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch (_) {}
    }
    this._setupProceduralAudio();
    this._loadSampleClips();
  }

  _make3DPanner(wx, wy, wz, refDist, maxDist) {
    // Convert Unity world (wx, wy, wz) -> Three.js right-handed (-wx, wy, wz)
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 1.35;
    panner.positionX.value = -wx;
    panner.positionY.value = wy;
    panner.positionZ.value = wz;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    panner.connect(gain);
    gain.connect(this.ctx.destination);
    return { panner, gain };
  }

  _setupProceduralAudio() {
    const sr = this.ctx.sampleRate;

    // 1. 4.0s West Chiller 60Hz/120Hz/180Hz compressor hum + evaporator airflow
    const humLen = sr * 4;
    const humBuf = this.ctx.createBuffer(1, humLen, sr);
    const hd = humBuf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < humLen; i++) {
      const t = i / sr;
      const mod = 0.88 + 0.12 * Math.sin(Math.PI * 2 * 0.5 * t);
      const hum = 0.16 * Math.sin(Math.PI * 2 * 60 * t)
                + 0.22 * Math.sin(Math.PI * 2 * 120 * t + 0.4)
                + 0.08 * Math.sin(Math.PI * 2 * 180 * t + 1.1);
      lp = lp * 0.94 + (Math.random() * 2 - 1) * 0.06;
      hd[i] = (hum * mod + lp * 0.15) * 0.55;
    }
    const chiller = this._make3DPanner(4.82, 1.25, 8.75, 1.2, 10.0);
    const humSrc = this.ctx.createBufferSource();
    humSrc.buffer = humBuf;
    humSrc.loop = true;
    humSrc.connect(chiller.panner);
    humSrc.start();
    this.sources3d.chiller = chiller;

    // 2. Crisp Showa Quartz Wall Clock Second-Hand Escapement Tick buffer
    const tickLen = Math.floor(sr * 0.075);
    const tickBuf = this.ctx.createBuffer(1, tickLen, sr);
    const td = tickBuf.getChannelData(0);
    for (let i = 0; i < tickLen; i++) {
      const t = i / sr;
      const fast = Math.exp(-140 * t);
      const body = Math.exp(-62 * t);
      td[i] = Math.max(-0.95, Math.min(0.95,
        (Math.random() * 2 - 1) * fast * 0.42 +
        (0.55 * Math.sin(Math.PI * 2 * 1680 * t) + 0.35 * Math.sin(Math.PI * 2 * 740 * t)) * body));
    }
    this.buffers.clockTick = tickBuf;
    this.sources3d.clock = this._make3DPanner(7.96, 2.41, 12.78, 1.0, 8.5);
    this.sources3d.clock.gain.gain.value = 0.35;

    // 3. Door Chime 3D anchor
    this.sources3d.doorChime = this._make3DPanner(8.00, 2.15, 4.92, 1.5, 12.0);
    this.sources3d.doorChime.gain.gain.value = 0.65;

    // 4. 2D Post-Rain Coastal Breeze
    const brLen = sr * 6;
    const brBuf = this.ctx.createBuffer(1, brLen, sr);
    const bd = brBuf.getChannelData(0);
    let b1 = 0, b2 = 0;
    for (let i = 0; i < brLen; i++) {
      const t = i / sr;
      b1 = b1 * 0.975 + (Math.random() * 2 - 1) * 0.025;
      b2 = b2 * 0.92 + b1 * 0.08;
      const swell = 0.65 + 0.35 * Math.sin(Math.PI * 2 * (t / 6.0));
      bd[i] = b2 * swell * 0.65;
    }
    const brSrc = this.ctx.createBufferSource();
    brSrc.buffer = brBuf;
    brSrc.loop = true;
    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = 0.08;
    brSrc.connect(this.breezeGain);
    this.breezeGain.connect(this.ctx.destination);
    brSrc.start();

    // 5. 24-second Stereo Fender Rhodes & Vibraphone Loop ("After the Rain in Minato")
    const chordDur = 6.0;
    const totalFrames = Math.floor(sr * chordDur * 4);
    const musBuf = this.ctx.createBuffer(2, totalFrames, sr);
    const chL = musBuf.getChannelData(0);
    const chR = musBuf.getChannelData(1);
    const chords = [
      [174.61, 261.63, 329.63, 392.00, 440.00], // Fmaj9
      [146.83, 220.00, 261.63, 329.63, 392.00], // Dm11
      [116.54, 220.00, 293.66, 349.23, 440.00], // Bbmaj9
      [130.81, 261.63, 349.23, 392.00, 440.00], // C13sus4
    ];
    const bells = [
      [0.75, 523.25, -0.25], [2.25, 659.25, 0.25], [3.85, 587.33, 0.10],
      [6.80, 523.25,  0.22], [8.40, 440.00, -0.20], [10.1, 587.33, 0.15],
      [12.8, 587.33, -0.24], [14.5, 698.46, 0.24], [16.2, 659.25, -0.12],
      [18.8, 587.33,  0.18], [20.4, 523.25, -0.18], [22.0, 440.00, 0.05],
    ];
    for (let c = 0; c < 4; c++) {
      const notes = chords[c];
      const f0 = Math.floor(c * chordDur * sr);
      const fEnd = Math.min(totalFrames, Math.floor((c * chordDur + chordDur + 1.1) * sr));
      for (let f = f0; f < fEnd; f++) {
        const dst = f % totalFrames;
        const lt = (f - f0) / sr;
        const env = Math.min(1, lt / 0.18) * Math.exp(-0.34 * lt) * (lt > chordDur ? Math.max(0, 1 - (lt - chordDur) / 1.1) : 1);
        let sumL = 0, sumR = 0;
        for (let k = 0; k < notes.length; k++) {
          const vt = lt - k * 0.042;
          if (vt <= 0) continue;
          const vEnv = Math.min(1, vt / 0.06) * env;
          const freq = notes[k];
          const tine = 0.14 * Math.sin(Math.PI * 2 * freq * 3 * vt) * Math.exp(-2.8 * vt);
          const body = Math.sin(Math.PI * 2 * freq * vt + tine) + 0.22 * Math.sin(Math.PI * 2 * freq * 2 * vt) * Math.exp(-1.1 * vt);
          const pan = (k - 2) * 0.14;
          sumL += body * vEnv * (0.5 - pan * 0.5);
          sumR += body * vEnv * (0.5 + pan * 0.5);
        }
        chL[dst] += sumL * 0.23;
        chR[dst] += sumR * 0.23;
      }
    }
    for (const [st, freq, pan] of bells) {
      const f0 = Math.floor(st * sr);
      const len = Math.floor(2.6 * sr);
      for (let i = 0; i < len; i++) {
        const dst = (f0 + i) % totalFrames;
        const bt = i / sr;
        const env = Math.min(1, bt / 0.015) * Math.exp(-1.45 * bt);
        const sig = (Math.sin(Math.PI * 2 * freq * bt) + 0.18 * Math.sin(Math.PI * 2 * freq * 4 * bt) * Math.exp(-4.5 * bt)) * env * 0.11;
        chL[dst] += sig * (0.5 - pan * 0.5);
        chR[dst] += sig * (0.5 + pan * 0.5);
      }
    }
    const musSrc = this.ctx.createBufferSource();
    musSrc.buffer = musBuf;
    musSrc.loop = true;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.builtInMusicOn ? this.builtInMusicVol : 0;
    musSrc.connect(this.musicGain);
    this.musicGain.connect(this.ctx.destination);
    musSrc.start();
  }

  async _loadSampleClips() {
    const names = [
      ['doorChime', 'door-chime.mp3'],
      ['click', 'click.mp3'],
      ['clunk', 'clunk.mp3'],
      ['water', 'water.mp3'],
      ['cicadas', 'cicadas.mp3'],
      ['crickets', 'crickets.mp3'],
      ['stepStone', 'steps-stone.mp3'],
      ['stepAsphalt', 'steps-asphalt.mp3'],
      ['stepWood', 'steps-wood.mp3'],
    ];
    await Promise.all(names.map(async ([key, fn]) => {
      try {
        const res = await fetch(`./assets/audio/${fn}`);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        this.buffers[key] = await this.ctx.decodeAudioData(arr);
      } catch (_) {}
    }));

    if (!this.ctx) return;
    const startLoop3D = (key, bufKey, wx, wy, wz, refD, maxD) => {
      if (!this.buffers[bufKey]) return;
      const node = this._make3DPanner(wx, wy, wz, refD, maxD);
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[bufKey];
      src.loop = true;
      src.connect(node.panner);
      src.start();
      this.sources3d[key] = node;
    };
    startLoop3D('harbourWater', 'water', -80.0, 0.15, 24.0, 5.0, 42.0);
    startLoop3D('fieldsNature', 'cicadas', -1.5, 0.8, 64.0, 5.0, 46.0);
    startLoop3D('backLotNature', 'crickets', -1.0, 1.8, 22.0, 3.5, 26.0);
  }

  loadUserAudioFile(file) {
    if (!file) return;
    this.unlock();
    const url = URL.createObjectURL(file);
    this.userAudioEl.src = url;
    this.userTrackName = file.name.replace(/\.[^/.]+$/, '');
    this.userAudioEl.play().then(() => { this.userPlaying = true; }).catch(() => {});
  }

  toggleUserAudio() {
    this.unlock();
    if (!this.userAudioEl.src) return false;
    if (this.userAudioEl.paused) {
      this.userAudioEl.play().then(() => { this.userPlaying = true; }).catch(() => {});
      this.userPlaying = true;
    } else {
      this.userAudioEl.pause();
      this.userPlaying = false;
    }
    return true;
  }

  playOneShot2D(bufKey, vol = 0.35, rate = 1.0) {
    if (!this.ctx || !this.buffers[bufKey]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[bufKey];
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start();
  }

  playClick(pitch = 1.0) { this.playOneShot2D('click', 0.34, pitch); }
  playClunk(pitch = 1.04) { this.playOneShot2D('clunk', 0.40, pitch); }

  playDoorChime() {
    if (!this.ctx || !this.buffers.doorChime || !this.sources3d.doorChime || this.ambienceVol <= 0.01) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.doorChime;
    this.sources3d.doorChime.gain.gain.value = 0.62 * this.ambienceVol;
    src.connect(this.sources3d.doorChime.panner);
    src.start();
  }

  tick(wx, wy, wz, fwdX, fwdY, fwdZ, isMoving, anyCoolerOpen, dt) {
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Update 3D WebAudio Listener in Three.js coordinates (-wx, wy, wz)
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = -wx;
      L.positionY.value = wy;
      L.positionZ.value = wz;
      L.forwardX.value = fwdX;
      L.forwardY.value = fwdY;
      L.forwardZ.value = fwdZ;
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    }

    const insideShop = wx >= 3.8 && wx <= 12.2 && wz >= 4.95 && wz <= 17.0;
    if (!this.posInit) {
      this.wasInsideShop = insideShop;
      this.lastStepX = wx;
      this.lastStepZ = wz;
      this.posInit = true;
    } else if (insideShop !== this.wasInsideShop) {
      if (wx >= 6.5 && wx <= 9.5 && Math.abs(wz - 4.95) < 1.35) this.playDoorChime();
      this.wasInsideShop = insideShop;
    }

    // 1. Live 3D Wall Clock Tick synced to local system second
    const sec = new Date().getSeconds();
    if (sec !== this.lastTickSecond) {
      this.lastTickSecond = sec;
      if (this.buffers.clockTick && this.sources3d.clock && this.ambienceVol > 0.02) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.clockTick;
        src.playbackRate.value = (sec % 2 === 0) ? 1.02 : 0.94;
        this.sources3d.clock.gain.gain.value = 0.36 * this.ambienceVol;
        src.connect(this.sources3d.clock.panner);
        src.start();
      }
    }

    // 2. Dynamic Spatial Volumes
    const amb = Math.max(0, Math.min(1, this.ambienceVol));
    if (this.sources3d.chiller)
      this.sources3d.chiller.gain.gain.value = amb * (insideShop ? (anyCoolerOpen ? 0.44 : 0.30) : 0.08);
    if (this.breezeGain)
      this.breezeGain.gain.value = amb * (insideShop ? 0.07 : 0.22);
    if (this.sources3d.harbourWater)
      this.sources3d.harbourWater.gain.gain.value = amb * 0.46;
    if (this.sources3d.fieldsNature)
      this.sources3d.fieldsNature.gain.gain.value = amb * (insideShop ? 0.04 : 0.30);
    if (this.sources3d.backLotNature)
      this.sources3d.backLotNature.gain.gain.value = amb * (insideShop ? 0.04 : 0.20);

    // 3. Surface-aware footsteps
    if (isMoving && amb > 0.02) {
      const dx = wx - this.lastStepX;
      const dz = wz - this.lastStepZ;
      this.stepAccum += Math.hypot(dx, dz);
      if (this.stepAccum >= 0.56) {
        this.stepAccum = 0;
        let key = 'stepStone';
        if (insideShop && wz >= 13.0 && wx >= 9.0 && this.buffers.stepWood) key = 'stepWood';
        else if (!insideShop && (wz < -2.4 || wz > 24.5) && this.buffers.stepAsphalt) key = 'stepAsphalt';
        this.playOneShot2D(key, 0.19 * amb, 0.93 + Math.random() * 0.14);
      }
    }
    this.lastStepX = wx;
    this.lastStepZ = wz;

    // 4. Auto-duck built-in Rhodes loop when user audio file is playing
    if (this.musicGain) {
      const target = (this.builtInMusicOn && !this.userPlaying) ? this.builtInMusicVol : 0;
      const cur = this.musicGain.gain.value;
      this.musicGain.gain.value = cur + (target - cur) * Math.min(1, dt * 3.0);
    }
  }
}
