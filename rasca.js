export class RascaYGana {
  constructor(canvasId, onRevelado) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.onRevelado = onRevelado;
    this.rascando = false;
    this.revelado = false;
    this.inicializar();
  }

  inicializar() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width || 300;
    this.canvas.height = rect.height || 130;

    // Fondo metálico dorado-navideño
    const grad = this.ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
    grad.addColorStop(0, '#D97706');
    grad.addColorStop(0.5, '#F59E0B');
    grad.addColorStop(1, '#B45309');

    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Patrón decorativo sutil
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    for (let x = 15; x < this.canvas.width; x += 35) {
      for (let y = 20; y < this.canvas.height; y += 35) {
        this.ctx.beginPath();
        this.ctx.arc(x, y, 4, 0, Math.PI * 2);
        this.ctx.fill();
      }
    }

    // Texto de instrucción
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText('✨ RASCA AQUÍ CON TU DEDO ✨', this.canvas.width / 2, this.canvas.height / 2);

    this.registrarEventos();
  }

  obtenerPosicion(e) {
    const rect = this.canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : e;
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
  }

  rascar(x, y) {
    if (this.revelado) return;
    this.ctx.globalCompositeOperation = 'destination-out';
    this.ctx.beginPath();
    this.ctx.arc(x, y, 24, 0, Math.PI * 2);
    this.ctx.fill();
    this.verificarPorcentaje();
  }

  verificarPorcentaje() {
    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
    const pixels = imageData.data;
    let transparentes = 0;
    const total = pixels.length / 4;

    // Muestreo cada 16 píxeles para alto rendimiento en celulares
    for (let i = 3; i < pixels.length; i += 64) {
      if (pixels[i] === 0) transparentes++;
    }

    const porcentaje = transparentes / (total / 16);
    if (porcentaje > 0.48 && !this.revelado) {
      this.revelarTodo();
    }
  }

  revelarTodo() {
    this.revelado = true;
    this.canvas.style.transition = 'opacity 0.5s ease';
    this.canvas.style.opacity = '0';
    setTimeout(() => {
      this.canvas.style.display = 'none';
      if (typeof this.onRevelado === 'function') this.onRevelado();
    }, 500);
  }

  registrarEventos() {
    const iniciar = (e) => {
      this.rascando = true;
      const pos = this.obtenerPosicion(e);
      this.rascar(pos.x, pos.y);
    };
    const mover = (e) => {
      if (!this.rascando) return;
      e.preventDefault();
      const pos = this.obtenerPosicion(e);
      this.rascar(pos.x, pos.y);
    };
    const terminar = () => {
      this.rascando = false;
    };

    this.canvas.addEventListener('mousedown', iniciar);
    this.canvas.addEventListener('mousemove', mover);
    window.addEventListener('mouseup', terminar);

    this.canvas.addEventListener('touchstart', iniciar, { passive: false });
    this.canvas.addEventListener('touchmove', mover, { passive: false });
    window.addEventListener('touchend', terminar);
  }
}