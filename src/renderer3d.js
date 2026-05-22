// 3D 渲染與粒子物理引擎 (Three.js)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { synth3d } from './synth3d.js';
import { logger } from './terminal.js';

class Renderer3D {
  constructor() {
    this.container = null;
    this.canvas = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    
    // 粒子系統
    this.particleCount = 20000;
    this.geometry = null;
    this.material = null;
    this.points = null;
    
    // 物理模擬陣列
    this.positions = null;
    this.colors = null;
    this.velocities = null;
    // 附加屬性：用於螺旋星系旋轉
    this.angles = null;
    this.radii = null;
    this.speeds = null;
    this.heights = null;
    // 用於辨識粒子是否剛被吞噬，避免重複發聲
    this.isSpawned = null;

    // 控制參數
    this.preset = 'spiral'; // 'spiral', 'supernova', 'binary'
    this.rotationSpeed = 0.8;
    this.singularityForce = 1.2;
    this.colorHue = 260; // HSL 中的 H
    
    // 引力奇點與特殊特效
    this.singularityPos = new THREE.Vector3(0, 0, 0);
    this.userSingularities = []; // 使用者中鍵注入的額外奇點 { pos, force, life, intensity }
    this.supernovaPulseTime = 0; // 超新星激發倒數或強度
    this.supernovaExpansion = 0; // 超新星目前擴張半徑
    
    // 雙星奇點
    this.binary1 = new THREE.Vector3();
    this.binary2 = new THREE.Vector3();
    
    // 性能與計時
    this.clock = new THREE.Clock();
    this.fps = 60;
    this.lastFpsUpdate = 0;
    this.frameCount = 0;
    this.soundTriggerThrottle = 0; // 限制發聲頻率
    
    // 視窗 resize 處理
    this.handleResize = this.handleResize.bind(this);
  }

  // 1. 初始化 WebGL 場景
  init(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.container = this.canvas.parentElement;

    // 建立場景與深空背景
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050508, 0.003);

    // 建立相機
    this.camera = new THREE.PerspectiveCamera(
      60,
      this.container.clientWidth / this.container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 45, 90);

    // 建立 WebGL 渲染器 (啟用抗鋸齒與 alpha 通道)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: false
    });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x050508, 1);

    // 建立軌道相機控制
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxDistance = 300;
    this.controls.minDistance = 10;

    // 建立粒子系統
    this.buildParticleSystem();

    // 監聽 Resize 事件
    window.addEventListener('resize', this.handleResize);

    logger.log('WebGL: 3D 渲染引擎與軌道相機初始化完成', 'info');
    
    // 啟動渲染迴圈
    this.animate();
  }

  // 2. 建立 CanvasParticle 漸變發光貼圖
  createParticleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    // 繪製徑向漸變發光球
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.15, 'rgba(255, 230, 255, 0.9)');
    gradient.addColorStop(0.4, 'rgba(163, 60, 255, 0.25)');
    gradient.addColorStop(0.7, 'rgba(0, 255, 255, 0.05)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // 3. 建立/重構粒子系統
  buildParticleSystem() {
    if (this.points) {
      this.scene.remove(this.points);
      this.geometry.dispose();
    }

    this.geometry = new THREE.BufferGeometry();
    
    // 配置物理模擬用的 TypedArrays
    this.positions = new Float32Array(this.particleCount * 3);
    this.colors = new Float32Array(this.particleCount * 3);
    this.velocities = new Float32Array(this.particleCount * 3);
    
    this.angles = new Float32Array(this.particleCount);
    this.radii = new Float32Array(this.particleCount);
    this.speeds = new Float32Array(this.particleCount);
    this.heights = new Float32Array(this.particleCount);
    this.isSpawned = new Uint8Array(this.particleCount);

    this.resetAllParticles();

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    // 使用 ShaderPointsMaterial 或 PointsMaterial
    // 為了極佳的發光質感，使用 blending 疊加模式 (Additive Blending)
    this.material = new THREE.PointsMaterial({
      size: 1.8,
      sizeAttenuation: true,
      transparent: true,
      alphaWrite: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: this.createParticleTexture(),
      vertexColors: true
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.scene.add(this.points);
  }

  // 4. 重置所有粒子至預設結構
  resetAllParticles() {
    const colorObj = new THREE.Color();
    
    for (let i = 0; i < this.particleCount; i++) {
      const idx = i * 3;

      // 1. 半徑與旋轉角度
      // 粒子向中心聚集的機率較高 (指數分布)
      const r = Math.pow(Math.random(), 2.2) * 60 + 2; 
      const theta = Math.random() * Math.PI * 2;
      
      this.radii[i] = r;
      this.angles[i] = theta;
      this.heights[i] = (Math.random() - 0.5) * (8 - r * 0.1); // 半徑越大越扁平
      this.speeds[i] = (1 / Math.sqrt(r)) * 1.5 + (Math.random() - 0.5) * 0.05; // 刻卜勒旋轉速度

      // 2. 初始位置
      if (this.preset === 'spiral') {
        const spiralAngle = theta + r * 0.08; // 螺旋扭曲
        this.positions[idx] = Math.cos(spiralAngle) * r;
        this.positions[idx + 1] = this.heights[i];
        this.positions[idx + 2] = Math.sin(spiralAngle) * r;
        
        this.velocities[idx] = 0;
        this.velocities[idx + 1] = 0;
        this.velocities[idx + 2] = 0;
      } else if (this.preset === 'supernova') {
        // 球體均勻分布
        const u = Math.random();
        const v = Math.random();
        const phi = u * Math.PI * 2;
        const theta2 = Math.acos(2 * v - 1);
        const sr = Math.random() * 8 + 0.1; // 從中心微小區域出發

        this.positions[idx] = sr * Math.sin(theta2) * Math.cos(phi);
        this.positions[idx + 1] = sr * Math.sin(theta2) * Math.sin(phi);
        this.positions[idx + 2] = sr * Math.cos(theta2);

        // 噴射初速度
        const expSpeed = Math.random() * 25 + 15;
        this.velocities[idx] = Math.sin(theta2) * Math.cos(phi) * expSpeed;
        this.velocities[idx + 1] = Math.sin(theta2) * Math.sin(phi) * expSpeed;
        this.velocities[idx + 2] = Math.cos(theta2) * expSpeed;
      } else if (this.preset === 'binary') {
        // 隨機分布在兩個引力核心周圍
        const whichCenter = Math.random() > 0.5 ? 1 : -1;
        const offset = whichCenter * 15; // 兩個中心相距 30

        this.positions[idx] = offset + (Math.random() - 0.5) * 12;
        this.positions[idx + 1] = (Math.random() - 0.5) * 6;
        this.positions[idx + 2] = (Math.random() - 0.5) * 12;

        // 雜亂的速度
        this.velocities[idx] = (Math.random() - 0.5) * 2;
        this.velocities[idx + 1] = (Math.random() - 0.5) * 2;
        this.velocities[idx + 2] = (Math.random() - 0.5) * 2;
      }

      // 3. 設定顏色：根據半徑渲染漸變色 (中心亮/熱，邊緣冷/暗)
      // 透過 HSL 溫度色系 (ColorHue) 來調節
      const mixRatio = r / 60; // 0 ~ 1
      const hue = (this.colorHue + mixRatio * 80) % 360;
      const saturation = 0.9;
      // 中心粒子亮度高
      const lightness = 0.5 + (1 - mixRatio) * 0.45;
      
      colorObj.setHSL(hue / 360, saturation, lightness);
      this.colors[idx] = colorObj.r;
      this.colors[idx + 1] = colorObj.g;
      this.colors[idx + 2] = colorObj.b;

      this.isSpawned[i] = 1;
    }
  }

  // 5. 更新粒子物理模擬 (CPU)
  updatePhysics(delta) {
    const positionAttr = this.geometry.attributes.position;
    const colorAttr = this.geometry.attributes.color;
    const time = this.clock.getElapsedTime();
    const colorObj = new THREE.Color();
    
    // 計算雙奇點位置 (Binary rotation)
    if (this.preset === 'binary') {
      const orbitRadius = 15;
      const orbitSpeed = time * 0.7 * this.rotationSpeed;
      this.binary1.set(Math.cos(orbitSpeed) * orbitRadius, 0, Math.sin(orbitSpeed) * orbitRadius);
      this.binary2.set(-Math.cos(orbitSpeed) * orbitRadius, 0, -Math.sin(orbitSpeed) * orbitRadius);
    }

    // 更新使用者注入的奇點生命值
    for (let j = this.userSingularities.length - 1; j >= 0; j--) {
      const sing = this.userSingularities[j];
      sing.life -= delta;
      if (sing.life <= 0) {
        this.userSingularities.splice(j, 1);
        logger.log('量子奇點引力坍縮已蒸發 (Evaporated)', 'warning');
      }
    }

    // 超新星爆炸半徑擴散
    if (this.supernovaPulseTime > 0) {
      this.supernovaPulseTime -= delta;
      this.supernovaExpansion += delta * 60; // 擴散速度
    }

    // 發聲節流閥計時
    this.soundTriggerThrottle += delta;

    let soundTriggeredCount = 0;

    for (let i = 0; i < this.particleCount; i++) {
      const idx = i * 3;
      let px = this.positions[idx];
      let py = this.positions[idx + 1];
      let pz = this.positions[idx + 2];

      let vx = this.velocities[idx];
      let vy = this.velocities[idx + 1];
      let vz = this.velocities[idx + 2];

      if (this.preset === 'spiral') {
        // --- 螺旋事件視界物理模擬 ---
        // 繞中心黑洞旋轉並徐徐向內墜落
        let r = this.radii[i];
        let theta = this.angles[i];
        
        // 星系整體旋轉與個別粒子角速度
        const speed = this.speeds[i] * this.rotationSpeed;
        theta += speed * delta;
        
        // 逐漸往重力奇點收縮
        const shrinkRate = 0.05 * this.singularityForce * (1 + (15 / (r + 1))); // 半徑越小，拉力越強
        r -= shrinkRate * delta * 50;

        // 計算螺旋扭曲後的坐標
        const spiralAngle = theta + r * 0.08;
        px = Math.cos(spiralAngle) * r;
        pz = Math.sin(spiralAngle) * r;
        py = this.heights[i];

        this.radii[i] = r;
        this.angles[i] = theta;

        // 重力奇點吸引特效
        // 使用者點擊的額外奇點拉扯
        this.userSingularities.forEach(sing => {
          const dx = sing.pos.x - px;
          const dy = sing.pos.y - py;
          const dz = sing.pos.z - pz;
          const distSq = dx * dx + dy * dy + dz * dz + 10;
          const dist = Math.sqrt(distSq);
          const pull = (sing.force * 5) / distSq;
          
          px += (dx / dist) * pull * delta * 15;
          py += (dy / dist) * pull * delta * 15;
          pz += (dz / dist) * pull * delta * 15;
        });

        // 吞噬判定：如果粒子落入事件視界 (r < 1.8)
        if (r < 1.8) {
          // 重新生成於外圍
          this.radii[i] = Math.random() * 15 + 50; 
          this.angles[i] = Math.random() * Math.PI * 2;
          this.heights[i] = (Math.random() - 0.5) * 4;
          this.speeds[i] = (1 / Math.sqrt(this.radii[i])) * 1.5 + (Math.random() - 0.5) * 0.05;
          
          // 當粒子被黑洞奇點「吞噬」時，低機率觸發 3D 空間音符，製造音效流動
          if (this.soundTriggerThrottle > 0.05 && soundTriggeredCount < 2 && Math.random() < 0.02) {
            const tempPos = { x: px, y: py, z: pz };
            // 音高與角速度或半徑成正比 (越靠近中心音高越高)
            const pitchIndex = Math.floor((1 / r) * 12) + 2; 
            synth3d.playSpatialNote(tempPos, pitchIndex, 0.45);
            soundTriggeredCount++;
          }
        }

      } else if (this.preset === 'supernova') {
        // --- 超新星爆發模擬 ---
        // 受到中心引力阻尼阻礙
        const rx = px - this.singularityPos.x;
        const ry = py - this.singularityPos.y;
        const rz = pz - this.singularityPos.z;
        const rSq = rx*rx + ry*ry + rz*rz + 5;
        const rDist = Math.sqrt(rSq);

        // 重力加速度 (減速)
        const gravityAcc = (this.singularityForce * 400) / rSq;
        vx -= (rx / rDist) * gravityAcc * delta;
        vy -= (ry / rDist) * gravityAcc * delta;
        vz -= (rz / rDist) * gravityAcc * delta;

        // 微小的真空摩擦阻尼
        vx *= 0.995;
        vy *= 0.995;
        vz *= 0.995;

        // 更新位置
        px += vx * delta;
        py += vy * delta;
        pz += vz * delta;

        // 引力拉回中心吞噬判定
        if (rDist < 1.5) {
          // 重新從中心激發出來
          const phi = Math.random() * Math.PI * 2;
          const theta2 = Math.acos(2 * Math.random() - 1);
          const expSpeed = Math.random() * 28 + 12;
          
          px = (Math.random() - 0.5) * 2;
          py = (Math.random() - 0.5) * 2;
          pz = (Math.random() - 0.5) * 2;

          vx = Math.sin(theta2) * Math.cos(phi) * expSpeed;
          vy = Math.sin(theta2) * Math.sin(phi) * expSpeed;
          vz = Math.cos(theta2) * expSpeed;

          // 粒子重生音訊回授
          if (this.soundTriggerThrottle > 0.05 && soundTriggeredCount < 1 && Math.random() < 0.015) {
            synth3d.playSpatialNote({ x: px, y: py, z: pz }, Math.floor(Math.random() * 8), 0.3);
            soundTriggeredCount++;
          }
        }

      } else if (this.preset === 'binary') {
        // --- 雙脈衝引力場模擬 ---
        // 受兩個繞轉奇點 Binary1 / Binary2 吸引
        const d1x = this.binary1.x - px;
        const d1y = this.binary1.y - py;
        const d1z = this.binary1.z - pz;
        const dist1Sq = d1x*d1x + d1y*d1y + d1z*d1z + 15;
        const dist1 = Math.sqrt(dist1Sq);

        const d2x = this.binary2.x - px;
        const d2y = this.binary2.y - py;
        const d2z = this.binary2.z - pz;
        const dist2Sq = d2x*d2x + d2y*d2y + d2z*d2z + 15;
        const dist2 = Math.sqrt(dist2Sq);

        // 吸引力加速度
        const force1 = (this.singularityForce * 300) / dist1Sq;
        const force2 = (this.singularityForce * 300) / dist2Sq;

        vx += (d1x / dist1) * force1 * delta;
        vy += (d1y / dist1) * force1 * delta;
        vz += (d1z / dist1) * force1 * delta;

        vx += (d2x / dist2) * force2 * delta;
        vy += (d2y / dist2) * force2 * delta;
        vz += (d2z / dist2) * force2 * delta;

        // 引力摩擦
        vx *= 0.99;
        vy *= 0.99;
        vz *= 0.99;

        // 繞轉離心擾動
        const swirlX = -py * 0.05 * this.rotationSpeed;
        const swirlY = px * 0.05 * this.rotationSpeed;
        vx += swirlX * delta;
        vy += swirlY * delta;

        px += vx * delta;
        py += vy * delta;
        pz += vz * delta;

        // 使用者奇點影響
        this.userSingularities.forEach(sing => {
          const dx = sing.pos.x - px;
          const dy = sing.pos.y - py;
          const dz = sing.pos.z - pz;
          const distSq = dx * dx + dy * dy + dz * dz + 10;
          const dist = Math.sqrt(distSq);
          const pull = (sing.force * 6) / distSq;
          px += (dx / dist) * pull * delta * 12;
          py += (dy / dist) * pull * delta * 12;
          pz += (dz / dist) * pull * delta * 12;
        });

        // 雙子奇點粒子碰撞發聲
        if (this.soundTriggerThrottle > 0.06 && soundTriggeredCount < 2) {
          if (dist1 < 2.2 && Math.random() < 0.02) {
            synth3d.playSpatialNote({ x: px, y: py, z: pz }, 8 + Math.floor(Math.sin(time) * 4), 0.4);
            soundTriggeredCount++;
          } else if (dist2 < 2.2 && Math.random() < 0.02) {
            synth3d.playSpatialNote({ x: px, y: py, z: pz }, 4 + Math.floor(Math.cos(time) * 4), 0.4);
            soundTriggeredCount++;
          }
        }

        // 噴射越界重置
        const outDistSq = px*px + py*py + pz*pz;
        if (outDistSq > 15000) {
          px = (Math.random() - 0.5) * 10;
          py = (Math.random() - 0.5) * 4;
          pz = (Math.random() - 0.5) * 10;
          vx = (Math.random() - 0.5) * 2;
          vy = (Math.random() - 0.5) * 2;
          vz = (Math.random() - 0.5) * 2;
        }
      }

      // 瞬間激發超新星擴張波衝擊
      if (this.supernovaPulseTime > 0) {
        const dx = px - this.singularityPos.x;
        const dy = py - this.singularityPos.y;
        const dz = pz - this.singularityPos.z;
        const d = Math.sqrt(dx*dx + dy*dy + dz*dz) + 0.1;
        
        // 當擴張波掃過粒子半徑時，將其往外推
        const waveFront = this.supernovaExpansion;
        if (d < waveFront && d > waveFront - 8) {
          const pushForce = (1 - (waveFront - d) / 8) * 1.5;
          px += (dx / d) * pushForce;
          py += (dy / d) * pushForce;
          pz += (dz / d) * pushForce;
          
          if (this.preset === 'supernova') {
            vx += (dx / d) * pushForce * 3;
            vy += (dy / d) * pushForce * 3;
            vz += (dz / d) * pushForce * 3;
          }
        }
      }

      // 更新緩衝區
      this.positions[idx] = px;
      this.positions[idx + 1] = py;
      this.positions[idx + 2] = pz;

      this.velocities[idx] = vx;
      this.velocities[idx + 1] = vy;
      this.velocities[idx + 2] = vz;

      // 星雲色溫隨時間微幅波動
      const distFromCenter = Math.sqrt(px*px + py*py + pz*pz);
      const ratio = Math.min(distFromCenter / 65, 1);
      const dynamicHue = (this.colorHue + ratio * 85 + Math.sin(time + i * 0.01) * 15) % 360;
      colorObj.setHSL(dynamicHue / 360, 0.95 - ratio * 0.2, 0.45 + (1 - ratio) * 0.45);
      
      this.colors[idx] = colorObj.r;
      this.colors[idx + 1] = colorObj.g;
      this.colors[idx + 2] = colorObj.b;
    }

    if (soundTriggeredCount > 0) {
      this.soundTriggerThrottle = 0; // 重置發聲節流閥
    }

    // 告知 Three.js 屬性已更新，需要重新繪製
    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
  }

  // 6. 超新星瞬間爆發特效
  pulseSupernova() {
    this.supernovaPulseTime = 1.5; // 爆發持續時間 (秒)
    this.supernovaExpansion = 0;   // 重置波包半徑
    
    // 如果是螺旋 Preset，將其暫時震盪
    if (this.preset === 'spiral') {
      for (let i = 0; i < this.particleCount; i++) {
        // 增強其半徑
        this.radii[i] += Math.random() * 20 + 5;
      }
    } else if (this.preset === 'supernova') {
      // 增強所有向外速度
      for (let i = 0; i < this.particleCount; i++) {
        const idx = i * 3;
        this.velocities[idx] *= 2.2;
        this.velocities[idx + 1] *= 2.2;
        this.velocities[idx + 2] *= 2.2;
      }
    } else if (this.preset === 'binary') {
      for (let i = 0; i < this.particleCount; i++) {
        const idx = i * 3;
        this.velocities[idx] += (Math.random() - 0.5) * 20;
        this.velocities[idx + 1] += (Math.random() - 0.5) * 20;
        this.velocities[idx + 2] += (Math.random() - 0.5) * 20;
      }
    }

    // 觸發音訊隆隆聲
    synth3d.triggerSupernovaPulse();
    
    logger.log('重力超新星脈衝已激發！引力擴散波速 1.5c', 'error');
  }

  // 7. 使用者注入重力奇點
  injectSingularity(clientX, clientY) {
    // 透過 Raycaster 投影點擊坐標至 3D 空間中的引力平面
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    // 座標轉換 (-1 ~ +1)
    const rect = this.renderer.domElement.getBoundingClientRect();
    mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, this.camera);

    // 我們建立一個虛擬的水平網格平面 (Y=0) 來做引力投影
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    
    if (raycaster.ray.intersectPlane(plane, target)) {
      // 注入奇點
      const newSing = {
        pos: target.clone(),
        force: this.singularityForce * 1.5,
        life: 3.5, // 3.5 秒後蒸發
        intensity: 1.0
      };
      
      this.userSingularities.push(newSing);
      
      // 播放高頻奇點定位聲響
      synth3d.playSpatialNote(target, 12 + Math.floor(Math.random() * 5), 0.65);
      
      logger.log(`注入量子奇點於坐標: [${target.x.toFixed(1)}, ${target.y.toFixed(1)}, ${target.z.toFixed(1)}]`, 'warning');
    }
  }

  // 8. 參數即時更新
  setPreset(presetName) {
    this.preset = presetName;
    this.resetAllParticles();
    logger.log(`星系結構切換至：${presetName.toUpperCase()}`, 'info');
  }

  setParticleDensity(count) {
    this.particleCount = count;
    this.buildParticleSystem();
    logger.log(`粒子密度調整為：${count}`, 'info');
  }

  setRotationSpeed(val) {
    this.rotationSpeed = parseFloat(val);
  }

  setSingularityForce(val) {
    this.singularityForce = parseFloat(val);
  }

  setColorHue(val) {
    this.colorHue = parseInt(val);
  }

  resetCamera() {
    this.camera.position.set(0, 45, 90);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    logger.log('3D 視角鏡頭已重置回預設位置', 'info');
  }

  // 9. 視窗尺寸重置
  handleResize() {
    if (!this.container) return;
    
    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  // 10. 渲染迴圈與動態遙測更新
  animate() {
    requestAnimationFrame(() => this.animate());

    const delta = Math.min(this.clock.getDelta(), 0.1); // 限制單幀最高時間避免 lag 導致崩潰

    // 更新物理引擎
    this.updatePhysics(delta);

    // 更新 OrbitControls 相機阻尼
    this.controls.update();

    // 將相機移動矩陣同步至 Web Audio 監聽器，這樣 3D 音訊空間定位才會靈活！
    synth3d.updateListener(this.camera);

    // 渲染場景
    this.renderer.render(this.scene, this.camera);

    // 更新 UI 遙測面板
    this.updateUITelemetry(delta);
  }

  // 11. 更新 UI 面板
  updateUITelemetry(delta) {
    // 1. 計算 FPS
    this.frameCount++;
    const time = this.clock.getElapsedTime();
    if (time - this.lastFpsUpdate > 1.0) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsUpdate = time;
      
      const fpsEl = document.querySelector('.status-val.text-green');
      if (fpsEl) {
        fpsEl.textContent = `${this.fps} FPS`;
      }
    }

    // 2. 更新相機 X, Y, Z 與 Pitch, Yaw 資訊
    const camX = document.getElementById('cam-x');
    const camY = document.getElementById('cam-y');
    const camZ = document.getElementById('cam-z');
    
    if (camX && camY && camZ) {
      camX.textContent = this.camera.position.x.toFixed(2);
      camY.textContent = this.camera.position.y.toFixed(2);
      camZ.textContent = this.camera.position.z.toFixed(2);
    }

    // 計算 Pitch / Yaw (弿)
    const pitchEl = document.getElementById('cam-pitch');
    const yawEl = document.getElementById('cam-yaw');
    if (pitchEl && yawEl) {
      // 轉換成角度
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const yaw = Math.atan2(dir.x, dir.z) * (180 / Math.PI);
      const pitch = Math.asin(dir.y) * (180 / Math.PI);
      
      pitchEl.textContent = `${pitch.toFixed(1)}°`;
      yawEl.textContent = `${yaw.toFixed(1)}°`;
    }
  }
}

export const renderer3d = new Renderer3D();
