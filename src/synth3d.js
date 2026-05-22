// 3D 空間音訊與合成器引擎 (Web Audio API)

class SynthEngine3D {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.isInitialized = false;

    // 預設合成參數
    this.waveform = 'sine';
    this.volume = 0.4;
    this.reverbMix = 0.4;
    this.attack = 0.08;
    this.decay = 1.20;
    this.currentScaleName = 'ambient';

    // 宇宙氛圍調性頻率
    this.scales = {
      // 空間空靈 (Ambient Space - C Minor / Eb Major)
      ambient: [130.81, 146.83, 155.56, 196.00, 220.00, 233.08, 261.63, 293.66, 311.13, 392.00, 440.00, 466.16, 523.25, 587.33, 622.25, 783.99, 880.00, 932.33, 1046.50],
      // 弗里吉亞科幻 (Phrygian / Major 3rd - C Phrygian Dominant)
      phrygian: [130.81, 138.59, 164.81, 174.61, 196.00, 207.65, 233.08, 261.63, 277.18, 329.63, 349.23, 392.00, 415.30, 466.16, 523.25, 554.37, 659.25, 698.46, 783.99],
      // 東方星宿 (Star Pentatonic Minor)
      pentatonic: [116.54, 138.59, 155.56, 174.61, 207.65, 233.08, 277.18, 311.13, 349.23, 415.30, 466.16, 554.37, 622.25, 698.46, 830.61, 932.33, 1108.73, 1244.51],
      // 混沌半音階 (Chaotic Chromatic)
      chromatic: [130.81, 138.59, 146.83, 155.56, 164.81, 174.61, 185.00, 196.00, 207.65, 220.00, 233.08, 246.94, 261.63, 277.18, 293.66, 311.13, 329.63, 349.23, 369.99, 392.00, 415.30, 440.00, 466.16, 493.88, 523.25]
    };
  }

  // 初始化音訊上下文與節點連線
  init() {
    if (this.isInitialized) return;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();

    // 1. 主增益節點 (Master volume)
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    // 2. 空間延遲/殘響迴路 (Delay Loop)
    this.delayNode = this.ctx.createDelay(3.0);
    this.delayFeedback = this.ctx.createGain();

    this.delayNode.delayTime.setValueAtTime(0.45, this.ctx.currentTime); // 450ms 延遲
    this.delayFeedback.gain.setValueAtTime(this.reverbMix * 0.7, this.ctx.currentTime); // 反饋深度

    // 連接延遲迴路
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    
    // 將延遲輸出送至 Master
    this.delayNode.connect(this.masterGain);

    // 3. 設定監聽器 (AudioListener) 預設為坐標原點 (0, 0, 0)
    // 這是 3D 空間定位的聽覺起點
    if (this.ctx.listener) {
      const listener = this.ctx.listener;
      if (listener.positionX) {
        listener.positionX.setValueAtTime(0, this.ctx.currentTime);
        listener.positionY.setValueAtTime(0, this.ctx.currentTime);
        listener.positionZ.setValueAtTime(0, this.ctx.currentTime);
        listener.forwardX.setValueAtTime(0, this.ctx.currentTime);
        listener.forwardY.setValueAtTime(0, this.ctx.currentTime);
        listener.forwardZ.setValueAtTime(-1, this.ctx.currentTime);
      } else {
        // 舊瀏覽器相容性
        listener.setPosition(0, 0, 0);
        listener.setOrientation(0, 0, -1, 0, 1, 0);
      }
    }

    this.isInitialized = true;
    console.log('SynthEngine3D: 3D 空間聲訊引擎成功建立 (HRTF 啟用)');
  }

  // 播放 3D 空間定位音符
  // position: {x, y, z} 行星在 3D 空間的座標
  // index: 音階中的音高索引
  // velocity: 撞擊能量 (0.0 ~ 1.0)
  playSpatialNote(position, index, velocity = 0.5) {
    if (!this.isInitialized || !this.ctx) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const scale = this.scales[this.currentScaleName] || this.scales.ambient;
    const noteFreq = scale[Math.floor(index) % scale.length];
    
    const now = this.ctx.currentTime;

    // 1. 建立 3D 空間定位器 (PannerNode)
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF'; // 高精度頭部相關傳輸函數 (3D 空間必備)
    panner.distanceModel = 'exponential';
    panner.refDistance = 15;      // 超過此距離後音量開始下降
    panner.maxDistance = 1000;
    panner.rolloffFactor = 1.0;

    // 依據傳入的 3D 座標設定空間定位
    // 將座標乘以合適的比例因子，使其在 Web Audio 3D 中定位明顯
    const scaleFactor = 0.05; 
    const pX = position.x * scaleFactor;
    const pY = position.y * scaleFactor;
    const pZ = position.z * scaleFactor;

    if (panner.positionX) {
      panner.positionX.setValueAtTime(pX, now);
      panner.positionY.setValueAtTime(pY, now);
      panner.positionZ.setValueAtTime(pZ, now);
    } else {
      panner.setPosition(pX, pY, pZ);
    }

    // 2. 建立音訊源與 ADSR 包絡線
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = this.waveform;
    osc.frequency.setValueAtTime(noteFreq, now);

    // 依據撞擊力道計算最大音量
    const peakVolume = velocity * 0.35;
    gainNode.gain.setValueAtTime(0, now);
    
    // Attack
    gainNode.gain.linearRampToValueAtTime(peakVolume, now + this.attack);
    // Decay/Release
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + this.attack + this.decay);

    // 3. 連接訊號軌道
    // Osc -> Gain -> Panner -> MasterGain
    osc.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(this.masterGain);

    // 混音送出至空間延遲
    if (this.reverbMix > 0.01) {
      const delaySend = this.ctx.createGain();
      delaySend.gain.setValueAtTime(this.reverbMix * 0.8, now);
      panner.connect(delaySend);
      delaySend.connect(this.delayNode);
    }

    // 4. 啟動播放與回收
    osc.start(now);
    osc.stop(now + this.attack + this.decay + 0.1);

    setTimeout(() => {
      osc.disconnect();
      gainNode.disconnect();
      panner.disconnect();
    }, (this.attack + this.decay + 0.5) * 1000);
  }

  // 激發超新星引力爆發 (廣域超重低音)
  triggerSupernovaPulse() {
    if (!this.isInitialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = 'sawtooth';
    subOsc.type = 'sine';

    // 雙振盪器創造厚重的宇宙隆隆聲 (Cosmic Rumble)
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 1.2);

    subOsc.frequency.setValueAtTime(55, now);
    subOsc.frequency.exponentialRampToValueAtTime(20, now + 1.5);

    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.6, now + 0.08);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

    // 低通濾波器
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(40, now + 1.0);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.masterGain);

    // 大量送入延遲迴路
    const delaySend = this.ctx.createGain();
    delaySend.gain.setValueAtTime(0.5, now);
    gainNode.connect(delaySend);
    delaySend.connect(this.delayNode);

    osc.start(now);
    subOsc.start(now);
    
    osc.stop(now + 2.0);
    subOsc.stop(now + 2.0);

    setTimeout(() => {
      osc.disconnect();
      subOsc.disconnect();
      filter.disconnect();
      gainNode.disconnect();
      delaySend.disconnect();
    }, 2500);
  }

  // 更新參數
  setWaveform(type) {
    this.waveform = type;
  }

  setVolume(val) {
    this.volume = parseFloat(val);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  setReverbMix(val) {
    this.reverbMix = parseFloat(val);
    if (this.delayFeedback && this.ctx) {
      this.delayFeedback.gain.setValueAtTime(this.reverbMix * 0.7, this.ctx.currentTime);
    }
  }

  setAttack(val) {
    this.attack = parseFloat(val);
  }

  setDecay(val) {
    this.decay = parseFloat(val);
  }

  setScale(name) {
    if (this.scales[name]) {
      this.currentScaleName = name;
    }
  }

  // 動態更新 3D 音訊監聽器 (AudioListener) 的相機變換矩陣
  // 這樣當相機在 3D 空間移動時，左右聲道與距離感會非常自然！
  updateListener(camera) {
    if (!this.isInitialized || !this.ctx) return;
    
    const now = this.ctx.currentTime;
    const listener = this.ctx.listener;
    
    // 從 Three.js 相機中獲取坐標與方向向量
    // 使用世界的 position / direction
    const position = camera.position;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    
    const scaleFactor = 0.05;
    
    if (listener.positionX) {
      // 標準 Web Audio API 方法
      listener.positionX.setValueAtTime(position.x * scaleFactor, now);
      listener.positionY.setValueAtTime(position.y * scaleFactor, now);
      listener.positionZ.setValueAtTime(position.z * scaleFactor, now);
      
      listener.forwardX.setValueAtTime(dir.x, now);
      listener.forwardY.setValueAtTime(dir.y, now);
      listener.forwardZ.setValueAtTime(dir.z, now);
      
      listener.upX.setValueAtTime(up.x, now);
      listener.upY.setValueAtTime(up.y, now);
      listener.upZ.setValueAtTime(up.z, now);
    } else {
      // 舊版 API 方法
      listener.setPosition(position.x * scaleFactor, position.y * scaleFactor, position.z * scaleFactor);
      listener.setOrientation(dir.x, dir.y, dir.z, up.x, up.y, up.z);
    }
  }
}

// 動態引入 Three.js 物件（因為 main.js 引入了 THREE，我們可以使用 global THREE 或在此處用 import）
import * as THREE from 'three';

export const synth3d = new SynthEngine3D();
