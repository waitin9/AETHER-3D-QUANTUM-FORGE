import './style.css';
import { synth3d } from './synth3d.js';
import { renderer3d } from './renderer3d.js';
import { logger } from './terminal.js';

// 初始化系統啟動按鈕
const initBtn = document.getElementById('initialize-btn');
const initializerOverlay = document.getElementById('system-initializer');
const appContainer = document.getElementById('app');

initBtn.addEventListener('click', () => {
  // 1. 隱藏啟動畫面，顯示主畫面
  initializerOverlay.classList.add('hidden');
  appContainer.classList.remove('hidden');

  // 2. 啟動音訊與 WebGL
  synth3d.init();
  renderer3d.init('three-canvas');
  logger.init('telemetry-logs');

  // 3. 綁定所有的 UI 參數事件監聽器
  setupUIEventListeners();
  
  logger.log('系統初始化完成，以太3D量子星雲鍛造器啟動。', 'warning');
});

// 設置 UI 元素監聽器與同步更新
function setupUIEventListeners() {
  
  // --- A. 3D 量子引力場控制 ---
  
  // 星系結構 Preset 切換
  const presetBtns = document.querySelectorAll('.preset-btn');
  presetBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      presetBtns.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      
      const preset = e.target.getAttribute('data-preset');
      renderer3d.setPreset(preset);
    });
  });

  // 粒子密度 Slider
  const densitySlider = document.getElementById('particle-density');
  const densityVal = document.getElementById('particle-density-val');
  const headerParticleCount = document.getElementById('particle-count');
  
  densitySlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    densityVal.textContent = `${(val / 1000).toFixed(0)}k`;
    if (headerParticleCount) {
      headerParticleCount.textContent = val.toLocaleString();
    }
    renderer3d.setParticleDensity(val);
  });

  // 旋轉速度 Slider
  const rotationSlider = document.getElementById('galaxy-rotation');
  const rotationVal = document.getElementById('galaxy-rotation-val');
  const headerWarpSpeed = document.getElementById('telemetry-speed');
  
  rotationSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    rotationVal.textContent = val.toFixed(1);
    if (headerWarpSpeed) {
      headerWarpSpeed.textContent = `${val.toFixed(2)}c`;
    }
    renderer3d.setRotationSpeed(val);
  });

  // 奇點引力 Slider
  const gravitySlider = document.getElementById('singularity-force');
  const gravityVal = document.getElementById('singularity-force-val');
  
  gravitySlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    gravityVal.textContent = val.toFixed(1);
    renderer3d.setSingularityForce(val);
  });

  // 星體色溫 Slider
  const colorSlider = document.getElementById('color-temperature');
  const colorVal = document.getElementById('color-temperature-val');
  
  colorSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    colorVal.textContent = `${val}°`;
    renderer3d.setColorHue(val);
  });

  // --- B. 空間 3D 聲訊模組控制 ---
  
  // 振盪器音色切換
  const waveBtns = document.querySelectorAll('.wave-btn');
  waveBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      waveBtns.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      
      const wave = e.target.getAttribute('data-wave');
      synth3d.setWaveform(wave);
      logger.log(`音訊源振盪器波形切換為：${wave.toUpperCase()}`, 'info');
    });
  });

  // 音訊音量 Slider
  const volumeSlider = document.getElementById('synth-volume');
  const volumeVal = document.getElementById('synth-volume-val');
  
  volumeSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    volumeVal.textContent = `${(val * 100).toFixed(0)}%`;
    synth3d.setVolume(val);
  });

  // 殘響空間 Slider
  const reverbSlider = document.getElementById('synth-reverb');
  const reverbVal = document.getElementById('synth-reverb-val');
  
  reverbSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    reverbVal.textContent = `${(val * 100).toFixed(0)}%`;
    synth3d.setReverbMix(val);
  });

  // 起音 Attack Slider
  const attackSlider = document.getElementById('envelope-attack');
  const attackVal = document.getElementById('envelope-attack-val');
  
  attackSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    attackVal.textContent = `${val.toFixed(2)}s`;
    synth3d.setAttack(val);
  });

  // 衰減 Decay Slider
  const decaySlider = document.getElementById('envelope-decay');
  const decayVal = document.getElementById('envelope-decay-val');
  
  decaySlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    decayVal.textContent = `${val.toFixed(2)}s`;
    synth3d.setDecay(val);
  });

  // 引力共鳴音階下拉選單
  const scaleSelect = document.getElementById('scale-selector');
  scaleSelect.addEventListener('change', (e) => {
    const scale = e.target.value;
    synth3d.setScale(scale);
    const scaleText = e.target.options[e.target.selectedIndex].text;
    logger.log(`調性共鳴音階重配置：${scaleText}`, 'warning');
  });

  // --- C. 3D 畫布與相機控制 ---

  // 激發超新星按鈕
  const pulseBtn = document.getElementById('pulse-btn');
  pulseBtn.addEventListener('click', () => {
    renderer3d.pulseSupernova();
  });

  // 重置 3D 鏡頭按鈕
  const resetCamBtn = document.getElementById('camera-reset-btn');
  resetCamBtn.addEventListener('click', () => {
    renderer3d.resetCamera();
  });

  // 3D 畫布的滑鼠點擊注入奇點
  const canvasElement = document.getElementById('three-canvas');
  
  canvasElement.addEventListener('mousedown', (e) => {
    // 判斷是否為滑鼠中鍵 (button === 1)
    // 或者按下 Ctrl 鍵 + 左鍵 (button === 0) 作為備用手勢
    if (e.button === 1 || (e.button === 0 && e.ctrlKey)) {
      e.preventDefault();
      renderer3d.injectSingularity(e.clientX, e.clientY);
    }
  });

  // 雙擊也可以注入奇點
  canvasElement.addEventListener('dblclick', (e) => {
    e.preventDefault();
    renderer3d.injectSingularity(e.clientX, e.clientY);
  });

  // 防止中鍵在畫布上觸發預設瀏覽器滾動行為
  canvasElement.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  });

  // 綁定鍵盤 Spacebar 激發引力超新星
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      // 避免空白鍵滾動網頁
      e.preventDefault();
      
      // 僅在初始化完成且主應用顯示時觸發
      if (!appContainer.classList.contains('hidden')) {
        renderer3d.pulseSupernova();
      }
    }
  });
}
