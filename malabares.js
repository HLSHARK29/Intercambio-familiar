// malabares.js - Animación interactiva de Santa haciendo malabares con los participantes

const COLORES_ESFERAS = [
  { base: '#DC2626', brillo: '#FCA5A5', borde: '#991B1B' }, // Rojo navideño
  { base: '#15803D', brillo: '#86EFAC', borde: '#14532D' }, // Verde pino
  { base: '#D97706', brillo: '#FDE68A', borde: '#92400E' }, // Dorado
  { base: '#2563EB', brillo: '#93C5FD', borde: '#1E3A8A' }, // Azul invierno
  { base: '#9333EA', brillo: '#D8B4FE', borde: '#581C87' }  // Morado festivo
];

export class SantaMalabarista {
  constructor(canvasId, listaUlId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.ulLista = document.getElementById(listaUlId);

    this.participantes = [];
    this.animFrameId = null;
    this.inicioCiclo = performance.now();
    this.activo = false;

    // Tiempos del ciclo en milisegundos
    this.TIEMPO_LECTURA = 2800;    // 2.8s viendo los nombres como chips
    this.TIEMPO_MALABARES = 3200;  // 3.2s haciendo malabares como esferas
    this.DURACION_TOTAL = this.TIEMPO_LECTURA + this.TIEMPO_MALABARES;
  }

  actualizarParticipantes(lista) {
    this.participantes = lista || [];
  }

  iniciar() {
    if (!this.ctx || this.activo) return;
    this.activo = true;
    this.inicioCiclo = performance.now();
    const loop = (ahora) => {
      if (!this.activo) return;
      this.dibujarFrame(ahora);
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  detener() {
    this.activo = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.ulLista) {
      this.ulLista.classList.remove('modo-esferas');
    }
  }

  dibujarFrame(ahora) {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const elapsed = (ahora - this.inicioCiclo) % this.DURACION_TOTAL;
    const enMalabares = elapsed >= this.TIEMPO_LECTURA && this.participantes.length > 0;

    // Alternar visibilidad suave de los chips HTML arriba
    if (this.ulLista) {
      if (enMalabares && !this.ulLista.classList.contains('modo-esferas')) {
        this.ulLista.classList.add('modo-esferas');
      } else if (!enMalabares && this.ulLista.classList.contains('modo-esferas')) {
        this.ulLista.classList.remove('modo-esferas');
      }
    }

    // Progreso normalizado dentro de la fase de malabares (0 a 1)
    const progresoMalabar = enMalabares
      ? (elapsed - this.TIEMPO_LECTURA) / this.TIEMPO_MALABARES
      : 0;

    // Coordenadas de las manos de Santa (se mueven con ritmo al malabarear)
    const ritmo = enMalabares ? Math.sin(progresoMalabar * Math.PI * 6) : Math.sin(ahora * 0.003) * 0.2;
    const manoIzq = { x: w / 2 - 48, y: h - 56 + ritmo * 8 };
    const manoDer = { x: w / 2 + 48, y: h - 56 - ritmo * 8 };

    // 1. Dibujar a Santa Claus en la parte inferior
    this.dibujarSanta(w / 2, h - 10, manoIzq, manoDer, enMalabares);

    // 2. Si estamos en fase de malabares, dibujar las esferas volando en arco
    if (enMalabares) {
      this.dibujarEsferasVolando(progresoMalabar, manoIzq, manoDer);
    } else if (this.participantes.length === 0) {
      ctx.fillStyle = '#991B1B';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('¡Esperando al primer familiar!', w / 2, 36);
    }
  }

  dibujarSanta(cx, baseY, manoIzq, manoDer, emocionado) {
    const { ctx } = this;

    // Cuerpo / Traje rojo
    ctx.fillStyle = '#B91C1C';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 18, 44, 34, 0, Math.PI, 0);
    ctx.fill();

    // Cinturón negro y hebilla dorada
    ctx.fillStyle = '#1F2937';
    ctx.fillRect(cx - 42, baseY - 24, 84, 9);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 8, baseY - 26, 16, 13);

    // Brazos hacia las manos
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 32, baseY - 34);
    ctx.lineTo(manoIzq.x, manoIzq.y);
    ctx.moveTo(cx + 32, baseY - 34);
    ctx.lineTo(manoDer.x, manoDer.y);
    ctx.stroke();

    // Guantes blancos
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(manoIzq.x, manoIzq.y, 8, 0, Math.PI * 2);
    ctx.arc(manoDer.x, manoDer.y, 8, 0, Math.PI * 2);
    ctx.fill();

    // Cabeza
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(cx, baseY - 58, 21, 0, Math.PI * 2);
    ctx.fill();

    // Barba esponjosa
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, baseY - 46, 22, 0, Math.PI);
    ctx.arc(cx - 12, baseY - 50, 9, 0, Math.PI * 2);
    ctx.arc(cx + 12, baseY - 50, 9, 0, Math.PI * 2);
    ctx.fill();

    // Ojos felices
    ctx.fillStyle = '#1F2937';
    ctx.beginPath();
    ctx.arc(cx - 7, baseY - 62, 2.3, 0, Math.PI * 2);
    ctx.arc(cx + 7, baseY - 62, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Nariz roja
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(cx, baseY - 56, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Gorro de Santa
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(cx - 21, baseY - 68);
    ctx.quadraticCurveTo(cx, baseY - 102, cx + 26, baseY - 82);
    ctx.lineTo(cx + 21, baseY - 68);
    ctx.closePath();
    ctx.fill();

    // Borde blanco del gorro y pompón
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cx - 23, baseY - 73, 46, 8, 4);
    ctx.arc(cx + 27, baseY - 81, 6, 0, Math.PI * 2);
    ctx.fill();

    if (emocionado) {
      ctx.fillStyle = '#991B1B';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ ¡Mezclando participantes! ✨', cx, 16);
    }
  }

  dibujarEsferasVolando(progreso, manoIzq, manoDer) {
    const { ctx } = this;
    const total = this.participantes.length;

    // Factor de escala entrada/salida suave (0 -> 1 -> 0)
    let escala = 1;
    if (progreso < 0.12) escala = progreso / 0.12;
    else if (progreso > 0.88) escala = (1 - progreso) / 0.12;

    this.participantes.forEach((p, idx) => {
      const paleta = COLORES_ESFERAS[idx % COLORES_ESFERAS.length];

      // Desfase único por participante para que vayan en cascada
      const fase = (progreso * 2.2 + idx / total) % 1;
      // Alterna dirección de lanzamiento izquierda <-> derecha
      const vaDerecha = Math.floor(progreso * 2.2 + idx / total) % 2 === 0;

      const origenX = vaDerecha ? manoIzq.x : manoDer.x;
      const destinoX = vaDerecha ? manoDer.x : manoIzq.x;

      // Posición horizontal suave y arco parabólico alto
      const x = origenX + (destinoX - origenX) * fase + Math.sin(fase * Math.PI * 2 + idx) * 14;
      const alturaArco = 115 + (idx % 3) * 16;
      const y = manoIzq.y - Math.sin(fase * Math.PI) * alturaArco;

      const radio = Math.max(16, Math.min(23, 25 - total * 0.4)) * escala;
      if (radio <= 1) return;

      // Casquillo dorado de la esfera navideña
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(x - 4 * escala, y - radio - 4 * escala, 8 * escala, 5 * escala);

      // Cuerpo de la esfera
      ctx.fillStyle = paleta.base;
      ctx.beginPath();
      ctx.arc(x, y, radio, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = paleta.borde;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Brillo superior izquierdo
      ctx.fillStyle = paleta.brillo;
      ctx.beginPath();
      ctx.arc(x - radio * 0.35, y - radio * 0.35, radio * 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Nombre corto dentro de la esfera
      if (escala > 0.65) {
        const etiqueta = p.nombre.length > 7 ? p.nombre.slice(0, 6) + '.' : p.nombre;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `bold ${Math.round(10 * escala)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(etiqueta, x, y + 1);
      }
    });
  }
}
