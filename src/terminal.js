// 遙測終端日誌控制
class TelemetryLogger {
  constructor() {
    this.container = null;
    this.maxLines = 30;
    this.bootMessages = [
      "SYSTEM: INITIALIZING QUANTUM CORE...",
      "SYSTEM: LOADING GEOMETRIC QUANTIZATION SYSTEM...",
      "SYSTEM: ESTABLISHING AUDIO GRAPH (WEB AUDIO API)...",
      "SYSTEM: LINKING HRTF SPATIALIZATION DATASET...",
      "SYSTEM: SHADER COMPILATION STATUS: OK",
      "SYSTEM: NEURAL LINK ESTABLISHED. READY FOR OPERATOR INPUT."
    ];
  }

  init(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.container.innerHTML = '';
    
    // 循序漸進地播放開機特效
    this.bootMessages.forEach((msg, i) => {
      setTimeout(() => {
        let type = 'info';
        if (msg.includes('STATUS') || msg.includes('READY')) {
          type = 'warning';
        }
        this.log(msg, type);
      }, i * 350);
    });
  }

  log(message, type = 'info') {
    if (!this.container) {
      console.log(`[${type.toUpperCase()}] ${message}`);
      return;
    }

    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}.${(now.getMilliseconds() / 10).toFixed(0).padStart(2, '0')}`;

    // 建立新行元素
    const line = document.createElement('div');
    line.className = `terminal-line ${type}`;
    
    const timestampSpan = document.createElement('span');
    timestampSpan.className = 'timestamp';
    timestampSpan.textContent = `[${timeStr}]`;

    const contentSpan = document.createElement('span');
    contentSpan.className = 'log-content';
    contentSpan.textContent = ` ${message}`;

    line.appendChild(timestampSpan);
    line.appendChild(contentSpan);

    this.container.appendChild(line);

    // 限制最大顯示行數，避免性能損耗
    while (this.container.childElementCount > this.maxLines) {
      this.container.removeChild(this.container.firstChild);
    }

    // 自動捲動至底部
    this.container.scrollTop = this.container.scrollHeight;
  }
}

export const logger = new TelemetryLogger();
