import { db } from './firebase-config.js';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { generarSorteo } from './sorteo.js';
import { RascaYGana } from './rasca.js';
import { SantaMalabarista } from './malabares.js';

const DOC_REF = doc(db, "intercambio_familiar", "edicion_2026");
const STORAGE_KEY = "santa_familiar_user_id";
const ADMIN_NOMBRE = "henry";

const ESTADO_INICIAL = {
  configurado: false,
  sorteoRealizado: false,
  fechaLimiteRegistro: "",
  fechaEvento: "",
  montoMinimo: "",
  montoMinimoNinos: "",
  ninosSoloEntreNinos: false,
  categoria: "Abierto (Cada quien sube su lista de deseos)",
  reglasExtra: "",
  participantes: [],
  restricciones: [],
  asignaciones: {}
};

let estadoGlobal = { ...ESTADO_INICIAL };
let usuarioActualId = localStorage.getItem(STORAGE_KEY) || null;
let modoOrganizadorActivo = false;
let rascaInstancia = null;
let clicsGorro = 0;
let idsPreviosLobby = new Set();
let intervaloDeadline = null;
let datosCargadosDesdeNube = false;

const santaMalabares = new SantaMalabarista('canvas-santa-malabares', 'lista-espera-ul');

const NOMBRES_BROMISTAS = new Set([
  "yo", "el yo", "admin", "el admin", "administrador", "el administrador",
  "organizador", "el organizador", "nadie", "anonimo", "anónimo",
  "santa", "santa claus", "grinch", "el grinch", "quien sabe", "quién sabe",
  "no se", "no sé", "prueba", "test"
]);

const MENSAJE_BROMISTA = "jaja, que chistoso, registra tu nombr real o quedaras fuera";

const FRASES_CARBON = [
  "🪨 ¡Atención! Tu Santa Secreto reporta que tu lista de deseos está más vacía que el polo norte en verano. ¡Sube ideas hoy o prepárate para recibir carbón premium!",
  "🎅 Ho, ho, ho... Tu Santa Secreto ya te está vigilando y no sabe qué comprarte. ¡Pon tus opciones de regalo antes de que te toque un par de calcetines usados!",
  "🎄 Alerta navideña: Quien te va a regalar está a punto de entrar en pánico. ¡Sube tus deseos ya para salvar la Navidad!"
];

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}

function verificarBannerInstalacion() {
  const esStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  const cerrado = sessionStorage.getItem('banner_cerrado');
  if (!esStandalone && !cerrado) {
    document.getElementById('banner-instalar').classList.remove('oculto');
  }
}

function normalizarTexto(str) {
  return str.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function esUsuarioAdmin() {
  const usuario = estadoGlobal.participantes.find(p => p.id === usuarioActualId);
  if (!usuario) return false;
  return normalizarTexto(usuario.nombre) === ADMIN_NOMBRE;
}

function generarId(nombre) {
  return normalizarTexto(nombre).replace(/\s+/g, '_') + '_' + Math.floor(100 + Math.random() * 900);
}

function mostrarAlertaBromista() {
  const cajaAlerta = document.getElementById('alerta-recordatorio');
  const tituloAlerta = document.getElementById('alerta-titulo');
  const textoAlerta = document.getElementById('alerta-texto');

  if (cajaAlerta && tituloAlerta && textoAlerta) {
    tituloAlerta.textContent = "🤡 ¡Alto ahí, comediante!";
    textoAlerta.textContent = MENSAJE_BROMISTA;
    cajaAlerta.classList.remove('oculto');
    document.getElementById('btn-cerrar-alerta').onclick = () => {
      cajaAlerta.classList.add('oculto');
    };
  }

  dispararNotificacionNativa("🤡 ¡Alto ahí, comediante!", MENSAJE_BROMISTA);
  alert(MENSAJE_BROMISTA);
}

async function iniciarApp() {
  verificarBannerInstalacion();

  const snap = await getDoc(DOC_REF);
  if (!snap.exists()) {
    await setDoc(DOC_REF, ESTADO_INICIAL);
  }

  onSnapshot(DOC_REF, (docSnap) => {
    if (docSnap.exists()) {
      estadoGlobal = { ...ESTADO_INICIAL, ...docSnap.data() };
      datosCargadosDesdeNube = true;
      renderizarTodo();
    }
  });
}

function renderizarTodo() {
  actualizarHeader();

  // Respetar siempre la vinculación guardada en el dispositivo
  const idGuardado = localStorage.getItem(STORAGE_KEY);
  if (idGuardado) {
    usuarioActualId = idGuardado;
  }

  const usuario = estadoGlobal.participantes.find(p => p.id === usuarioActualId);

  if (!usuario) {
    // Solo limpiar localStorage si ya confirmamos los datos de la nube y ese ID realmente no existe
    if (datosCargadosDesdeNube && usuarioActualId) {
      localStorage.removeItem(STORAGE_KEY);
    }
    usuarioActualId = null;
    modoOrganizadorActivo = false;
    santaMalabares.detener();
    document.getElementById('barra-usuario').classList.add('oculto');
    document.getElementById('panel-configuracion').classList.add('oculto');
    document.getElementById('modal-admin').classList.add('oculto');
    mostrarVista('vista-bienvenida');
    renderizarNombresRapidos();
    return;
  }

  if (!esUsuarioAdmin()) {
    modoOrganizadorActivo = false;
    document.getElementById('panel-configuracion').classList.add('oculto');
    document.getElementById('modal-admin').classList.add('oculto');
  }

  document.getElementById('barra-usuario').classList.remove('oculto');
  document.getElementById('saludo-usuario').textContent = `¡Hola, ${usuario.nombre}! ${usuario.esNino ? '🧸' : '🎄'}`;

  verificarAlertasUsuario(usuario);

  if (!estadoGlobal.sorteoRealizado) {
    mostrarVista('vista-lobby');
    renderizarLobby();
  } else {
    modoOrganizadorActivo = false;
    santaMalabares.detener();
    if (intervaloDeadline) clearInterval(intervaloDeadline);
    mostrarVista('vista-tablero');
    renderizarTablero(usuario);
  }
}

function mostrarVista(idVista) {
  ['vista-bienvenida', 'vista-lobby', 'vista-animacion-sorteo', 'vista-tablero'].forEach(id => {
    document.getElementById(id).classList.toggle('oculto', id !== idVista);
  });
}

function actualizarHeader() {
  const sub = document.getElementById('subtitulo-evento');
  if (estadoGlobal.fechaEvento) {
    const fecha = new Date(estadoGlobal.fechaEvento);
    sub.textContent = `📅 ${fecha.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
  } else {
    sub.textContent = "Edición Familiar 2026";
  }
}

// --- VISTA 1: IDENTIFICACIÓN (Solo se muestra si el dispositivo aún no tiene dueño) ---
function renderizarNombresRapidos() {
  const grid = document.getElementById('lista-nombres-rapidos');
  grid.innerHTML = '';

  estadoGlobal.participantes.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'name-chip-btn';
    btn.textContent = `${p.esNino ? '🧸 ' : ''}${p.nombre}`;
    btn.onclick = () => seleccionarUsuarioExistente(p.id, p.nombre);
    grid.appendChild(btn);
  });

  const form = document.getElementById('form-identificarse');
  form.classList.toggle('oculto', estadoGlobal.sorteoRealizado);
}

function seleccionarUsuarioExistente(id, nombre = "") {
  const yaVinculado = localStorage.getItem(STORAGE_KEY);
  if (yaVinculado && estadoGlobal.participantes.some(p => p.id === yaVinculado)) {
    usuarioActualId = yaVinculado;
    renderizarTodo();
    return;
  }

  if (nombre && !confirm(`¿Confirmas que eres ${nombre}?\n\nPor seguridad del intercambio, este teléfono quedará vinculado exclusivamente a tu nombre y no se podrá cambiar después.`)) {
    return;
  }

  usuarioActualId = id;
  modoOrganizadorActivo = false;
  document.getElementById('panel-configuracion').classList.add('oculto');
  localStorage.setItem(STORAGE_KEY, id);
  renderizarTodo();
}

document.getElementById('form-identificarse').addEventListener('submit', async (e) => {
  e.preventDefault();

  const yaVinculado = localStorage.getItem(STORAGE_KEY);
  if (yaVinculado && estadoGlobal.participantes.some(p => p.id === yaVinculado)) {
    usuarioActualId = yaVinculado;
    renderizarTodo();
    return;
  }

  const input = document.getElementById('input-nombre-usuario');
  const nombreLimpio = input.value.trim();
  if (!nombreLimpio) return;

  const nombreNorm = normalizarTexto(nombreLimpio);

  if (NOMBRES_BROMISTAS.has(nombreNorm)) {
    input.value = '';
    mostrarAlertaBromista();
    return;
  }

  const existente = estadoGlobal.participantes.find(
    p => normalizarTexto(p.nombre) === nombreNorm
  );

  if (existente) {
    seleccionarUsuarioExistente(existente.id, existente.nombre);
    input.value = '';
    return;
  }

  if (estadoGlobal.sorteoRealizado) {
    alert("El sorteo ya se realizó y la lista está cerrada.");
    return;
  }

  if (!confirm(`¿Registrar a "${nombreLimpio}" en este teléfono?\n\nEste dispositivo quedará vinculado a tu usuario.`)) {
    return;
  }

  const nuevoId = generarId(nombreLimpio);
  const nuevosParticipantes = [
    ...estadoGlobal.participantes,
    { id: nuevoId, nombre: nombreLimpio, esNino: false, deseos: [], rasgado: false, recordatorio: null }
  ];

  modoOrganizadorActivo = false;
  document.getElementById('panel-configuracion').classList.add('oculto');
  localStorage.setItem(STORAGE_KEY, nuevoId);
  usuarioActualId = nuevoId;
  input.value = '';

  await updateDoc(DOC_REF, { participantes: nuevosParticipantes });
});

// --- VISTA 2: LOBBY Y CONFIGURACIÓN ---
function renderizarLobby() {
  const conteo = document.getElementById('conteo-espera');
  const ulEspera = document.getElementById('lista-espera-ul');
  conteo.textContent = estadoGlobal.participantes.length;
  ulEspera.innerHTML = '';

  const huboInicializacion = idsPreviosLobby.size > 0;
  const nuevosIds = new Set();

  estadoGlobal.participantes.forEach(p => {
    nuevosIds.add(p.id);
    const li = document.createElement('li');
    li.textContent = `${p.esNino ? '🧸 ' : ''}${p.nombre}`;
    if (huboInicializacion && !idsPreviosLobby.has(p.id)) {
      li.classList.add('nuevo-integrante');
    }
    ulEspera.appendChild(li);
  });
  idsPreviosLobby = nuevosIds;

  santaMalabares.actualizarParticipantes(estadoGlobal.participantes);
  actualizarBloqueDeadline();

  const panelConfig = document.getElementById('panel-configuracion');
  const bloqueEspera = document.getElementById('bloque-espera-participante');
  const controlesOrg = document.getElementById('controles-organizador-espera');

  const esAdmin = esUsuarioAdmin();
  controlesOrg.classList.toggle('oculto', !(esAdmin && modoOrganizadorActivo));

  if (esAdmin && !panelConfig.classList.contains('oculto')) {
    bloqueEspera.classList.add('oculto');
    santaMalabares.detener();
  } else {
    panelConfig.classList.add('oculto');
    bloqueEspera.classList.remove('oculto');
    santaMalabares.iniciar();
  }

  renderizarListaConfig();
}

function actualizarBloqueDeadline() {
  const cajaDeadline = document.getElementById('bloque-deadline-registro');
  const txtFecha = document.getElementById('texto-fecha-limite');
  const txtContador = document.getElementById('contador-deadline');

  if (intervaloDeadline) {
    clearInterval(intervaloDeadline);
    intervaloDeadline = null;
  }

  if (!estadoGlobal.fechaLimiteRegistro) {
    cajaDeadline.classList.add('oculto');
    return;
  }

  cajaDeadline.classList.remove('oculto');
  const fechaObj = new Date(estadoGlobal.fechaLimiteRegistro);
  txtFecha.textContent = fechaObj.toLocaleString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
  });

  const refrescarReloj = () => {
    const diff = fechaObj.getTime() - Date.now();
    if (diff <= 0) {
      txtContador.textContent = "🔔 ¡Registro cerrado! Listo para hacer el sorteo";
      return;
    }
    const dias = Math.floor(diff / (1000 * 60 * 60 * 24));
    const horas = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const segs = Math.floor((diff / 1000) % 60);

    const pad = (n) => String(n).padStart(2, '0');
    const prefijoDias = dias > 0 ? `${dias}d ` : '';
    txtContador.textContent = `⏱️ Faltan ${prefijoDias}${pad(horas)}h ${pad(mins)}m ${pad(segs)}s`;
  };

  refrescarReloj();
  intervaloDeadline = setInterval(refrescarReloj, 1000);
}

function abrirPanelConfiguracion() {
  if (!esUsuarioAdmin()) return;
  modoOrganizadorActivo = true;
  santaMalabares.detener();
  mostrarVista('vista-lobby');
  document.getElementById('bloque-espera-participante').classList.add('oculto');
  document.getElementById('panel-configuracion').classList.remove('oculto');
  cargarCamposConfiguracion();
}

function cerrarPanelConfiguracion() {
  document.getElementById('panel-configuracion').classList.add('oculto');
  document.getElementById('bloque-espera-participante').classList.remove('oculto');
  document.getElementById('controles-organizador-espera').classList.toggle('oculto', !(esUsuarioAdmin() && modoOrganizadorActivo));
  santaMalabares.iniciar();
}

document.getElementById('btn-abrir-config-lobby').addEventListener('click', abrirPanelConfiguracion);
document.getElementById('btn-cerrar-config').addEventListener('click', cerrarPanelConfiguracion);

function cargarCamposConfiguracion() {
  document.getElementById('cfg-fecha-limite').value = estadoGlobal.fechaLimiteRegistro || '';
  document.getElementById('cfg-fecha').value = estadoGlobal.fechaEvento || '';
  document.getElementById('cfg-monto').value = estadoGlobal.montoMinimo || '';
  document.getElementById('cfg-monto-ninos').value = estadoGlobal.montoMinimoNinos || '';
  document.getElementById('cfg-ninos-entre-ninos').checked = Boolean(estadoGlobal.ninosSoloEntreNinos);
  document.getElementById('cfg-reglas-extra').value = estadoGlobal.reglasExtra || '';
  renderizarListaConfig();
}

document.getElementById('cfg-categoria').addEventListener('change', (e) => {
  const custom = document.getElementById('cfg-categoria-custom');
  custom.classList.toggle('oculto', e.target.value !== 'Personalizada');
});

function renderizarListaConfig() {
  const ul = document.getElementById('lista-config-participantes');
  const selDe = document.getElementById('rest-de');
  const selA = document.getElementById('rest-a');

  const prevDe = selDe.value;
  const prevA = selA.value;

  ul.innerHTML = '';
  selDe.innerHTML = '';
  selA.innerHTML = '';

  estadoGlobal.participantes.forEach(p => {
    const li = document.createElement('li');

    const infoSpan = document.createElement('span');
    infoSpan.textContent = `${p.esNino ? '🧸' : '🧑'} ${p.nombre}`;

    const controles = document.createElement('div');
    controles.style.display = 'flex';
    controles.style.alignItems = 'center';
    controles.style.gap = '8px';

    const btnTipo = document.createElement('button');
    btnTipo.type = 'button';
    btnTipo.className = 'btn-mini';
    btnTipo.style.background = p.esNino ? '#15803D' : '#6B7280';
    btnTipo.textContent = p.esNino ? 'Niño' : 'Adulto';
    btnTipo.onclick = async () => {
      const actualizados = estadoGlobal.participantes.map(item =>
        item.id === p.id ? { ...item, esNino: !item.esNino } : item
      );
      await updateDoc(DOC_REF, { participantes: actualizados });
    };

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-close-small';
    btnDel.textContent = '🗑️';
    btnDel.onclick = async () => {
      const filtrados = estadoGlobal.participantes.filter(item => item.id !== p.id);
      const restFiltradas = estadoGlobal.restricciones.filter(r => r.de !== p.id && r.a !== p.id);
      await updateDoc(DOC_REF, { participantes: filtrados, restricciones: restFiltradas });
    };

    controles.appendChild(btnTipo);
    controles.appendChild(btnDel);
    li.appendChild(infoSpan);
    li.appendChild(controles);
    ul.appendChild(li);

    selDe.add(new Option(p.nombre, p.id));
    selA.add(new Option(p.nombre, p.id));
  });

  if (prevDe && estadoGlobal.participantes.some(p => p.id === prevDe)) selDe.value = prevDe;
  if (prevA && estadoGlobal.participantes.some(p => p.id === prevA)) selA.value = prevA;
  else if (estadoGlobal.participantes.length > 1 && selDe.value === selA.value) {
    selA.selectedIndex = 1;
  }

  renderizarRestricciones();
}

function renderizarRestricciones() {
  const ulRest = document.getElementById('lista-restricciones');
  ulRest.innerHTML = '';

  const visitados = new Set();

  estadoGlobal.restricciones.forEach((r, idx) => {
    const pDe = estadoGlobal.participantes.find(p => p.id === r.de);
    const pA = estadoGlobal.participantes.find(p => p.id === r.a);
    if (!pDe || !pA) return;

    const inversoIdx = estadoGlobal.restricciones.findIndex(
      otra => otra.de === r.a && otra.a === r.de
    );
    const esMutuo = inversoIdx !== -1;
    const clavePar = [r.de, r.a].sort().join('::');

    if (esMutuo && visitados.has(clavePar)) return;
    if (esMutuo) visitados.add(clavePar);

    const li = document.createElement('li');
    li.innerHTML = esMutuo
      ? `<span>🚫 <strong>${pDe.nombre}</strong> ↔ <strong>${pA.nombre}</strong> <small>(mutuo)</small></span>`
      : `<span>🚫 <strong>${pDe.nombre}</strong> ➔ <strong>${pA.nombre}</strong></span>`;

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-close-small';
    btnDel.textContent = '✕';
    btnDel.onclick = async () => {
      const nuevas = estadoGlobal.restricciones.filter((_, i) => {
        if (i === idx) return false;
        if (esMutuo && i === inversoIdx) return false;
        return true;
      });
      await updateDoc(DOC_REF, { restricciones: nuevas });
    };

    li.appendChild(btnDel);
    ulRest.appendChild(li);
  });
}

async function agregarParticipanteDesdeAdmin() {
  if (!esUsuarioAdmin()) return;
  const input = document.getElementById('input-nuevo-participante');
  const chkNino = document.getElementById('chk-nuevo-nino');
  const nombre = input.value.trim();
  if (!nombre) return;

  const nombreNorm = normalizarTexto(nombre);
  if (NOMBRES_BROMISTAS.has(nombreNorm)) {
    input.value = '';
    mostrarAlertaBromista();
    return;
  }

  const yaExiste = estadoGlobal.participantes.some(
    p => normalizarTexto(p.nombre) === nombreNorm
  );
  if (yaExiste) {
    alert("Ese nombre ya está en la lista.");
    return;
  }

  const nuevos = [
    ...estadoGlobal.participantes,
    { id: generarId(nombre), nombre, esNino: chkNino.checked, deseos: [], rasgado: false, recordatorio: null }
  ];
  input.value = '';
  chkNino.checked = false;
  input.focus();
  await updateDoc(DOC_REF, { participantes: nuevos });
}

document.getElementById('btn-agregar-participante').addEventListener('click', agregarParticipanteDesdeAdmin);

document.getElementById('input-nuevo-participante').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    agregarParticipanteDesdeAdmin();
  }
});

document.getElementById('btn-agregar-restriccion').addEventListener('click', async () => {
  if (!esUsuarioAdmin()) return;
  const de = document.getElementById('rest-de').value;
  const a = document.getElementById('rest-a').value;
  const mutuo = document.getElementById('rest-mutuo').checked;

  if (!de || !a) return;
  if (de === a) {
    alert("Selecciona dos personas distintas.");
    return;
  }

  const nuevas = [...estadoGlobal.restricciones];
  if (!nuevas.some(r => r.de === de && r.a === a)) {
    nuevas.push({ de, a });
  }
  if (mutuo && !nuevas.some(r => r.de === a && r.a === de)) {
    nuevas.push({ de: a, a: de });
  }

  await updateDoc(DOC_REF, { restricciones: nuevas });
});

function leerDatosFormularioConfig() {
  const selCat = document.getElementById('cfg-categoria').value;
  const customCat = document.getElementById('cfg-categoria-custom').value.trim();
  return {
    configurado: true,
    fechaLimiteRegistro: document.getElementById('cfg-fecha-limite').value,
    fechaEvento: document.getElementById('cfg-fecha').value,
    montoMinimo: document.getElementById('cfg-monto').value,
    montoMinimoNinos: document.getElementById('cfg-monto-ninos').value,
    ninosSoloEntreNinos: document.getElementById('cfg-ninos-entre-ninos').checked,
    categoria: selCat === 'Personalizada' && customCat ? customCat : selCat,
    reglasExtra: document.getElementById('cfg-reglas-extra').value.trim()
  };
}

document.getElementById('btn-guardar-borrador').addEventListener('click', async () => {
  if (!esUsuarioAdmin()) return;
  const datos = leerDatosFormularioConfig();
  await updateDoc(DOC_REF, datos);
  cerrarPanelConfiguracion();
  alert("✅ Cambios guardados.");
});

async function ejecutarSorteoConValidacion(usarFormulario = true) {
  if (!esUsuarioAdmin()) return;

  if (estadoGlobal.participantes.length < 3) {
    alert("Se necesitan al menos 3 participantes para el intercambio.");
    return;
  }

  const datos = usarFormulario
    ? leerDatosFormularioConfig()
    : {
        configurado: true,
        fechaLimiteRegistro: estadoGlobal.fechaLimiteRegistro,
        fechaEvento: estadoGlobal.fechaEvento,
        montoMinimo: estadoGlobal.montoMinimo,
        montoMinimoNinos: estadoGlobal.montoMinimoNinos,
        ninosSoloEntreNinos: estadoGlobal.ninosSoloEntreNinos,
        categoria: estadoGlobal.categoria,
        reglasExtra: estadoGlobal.reglasExtra
      };

  const asignaciones = generarSorteo(
    estadoGlobal.participantes,
    estadoGlobal.restricciones,
    datos.ninosSoloEntreNinos
  );

  if (!asignaciones) {
    alert("⚠️ No se pudo realizar el sorteo con estas reglas (revisa que haya al menos 2 niños y 2 adultos si activaste el grupo infantil, o quita alguna restricción).");
    return;
  }

  santaMalabares.detener();
  mostrarVista('vista-animacion-sorteo');

  setTimeout(async () => {
    await updateDoc(DOC_REF, {
      ...datos,
      asignaciones,
      sorteoRealizado: true
    });
  }, 2400);
}

document.getElementById('btn-realizar-sorteo').addEventListener('click', () => ejecutarSorteoConValidacion(true));
document.getElementById('btn-sortear-desde-espera').addEventListener('click', () => ejecutarSorteoConValidacion(false));

// --- VISTA 3: TABLERO POST-SORTEO ---
function renderizarTablero(usuario) {
  const idAsignado = estadoGlobal.asignaciones[usuario.id];
  const asignado = estadoGlobal.participantes.find(p => p.id === idAsignado);

  if (!asignado) return;

  document.getElementById('nombre-asignado').textContent = asignado.nombre;
  document.getElementById('nombre-asignado-deseos').textContent = asignado.nombre;

  const canvas = document.getElementById('canvas-rasca');
  const btnRapido = document.getElementById('btn-revelar-rapido');
  const bloqueDeseos = document.getElementById('bloque-deseos-asignado');

  const alCompletarRasca = async () => {
    bloqueDeseos.classList.remove('oculto');
    btnRapido.classList.add('oculto');
    if (!usuario.rasgado) {
      const actualizados = estadoGlobal.participantes.map(p =>
        p.id === usuario.id ? { ...p, rasgado: true } : p
      );
      await updateDoc(DOC_REF, { participantes: actualizados });
    }
  };

  if (usuario.rasgado) {
    canvas.style.display = 'none';
    btnRapido.classList.add('oculto');
    bloqueDeseos.classList.remove('oculto');
  } else {
    canvas.style.display = 'block';
    btnRapido.classList.remove('oculto');
    bloqueDeseos.classList.add('oculto');
    if (!rascaInstancia) {
      rascaInstancia = new RascaYGana('canvas-rasca', alCompletarRasca);
    }
    btnRapido.onclick = () => rascaInstancia.revelarTodo();
  }

  const ulDeseosAsig = document.getElementById('lista-deseos-asignado');
  const bloqueSinDeseos = document.getElementById('bloque-sin-deseos');
  ulDeseosAsig.innerHTML = '';

  if (asignado.deseos && asignado.deseos.length > 0) {
    bloqueSinDeseos.classList.add('oculto');
    asignado.deseos.forEach(d => {
      const li = document.createElement('li');
      li.textContent = `🎁 ${d}`;
      ulDeseosAsig.appendChild(li);
    });
  } else {
    bloqueSinDeseos.classList.remove('oculto');
    configurarBotonRecordatorio(asignado);
  }

  const ulMisDeseos = document.getElementById('lista-mis-deseos');
  ulMisDeseos.innerHTML = '';
  (usuario.deseos || []).forEach((deseo, idx) => {
    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.justifyContent = 'space-between';
    li.style.alignItems = 'center';
    li.style.gap = '8px';

    const spanTexto = document.createElement('span');
    spanTexto.textContent = `🎄 ${deseo}`;
    spanTexto.style.flex = '1';

    const acciones = document.createElement('div');
    acciones.style.display = 'flex';
    acciones.style.gap = '6px';

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'btn-close-small';
    btnEdit.title = 'Editar preferencia';
    btnEdit.textContent = '✏️';
    btnEdit.onclick = async () => {
      const nuevoTexto = prompt("Edita tu preferencia (puedes agregar talla, color o detalles):", deseo);
      if (nuevoTexto === null) return;
      const limpio = nuevoTexto.trim();
      if (!limpio || limpio === deseo) return;

      const nuevosDeseos = usuario.deseos.map((item, i) => (i === idx ? limpio : item));
      const actualizados = estadoGlobal.participantes.map(p =>
        p.id === usuario.id ? { ...p, deseos: nuevosDeseos } : p
      );
      try {
        await updateDoc(DOC_REF, { participantes: actualizados });
      } catch (err) {
        console.error(err);
        alert("No se pudo guardar el cambio. Revisa tu conexión.");
      }
    };

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-close-small';
    btnDel.title = 'Eliminar preferencia';
    btnDel.textContent = '✕';
    btnDel.onclick = async () => {
      const nuevosDeseos = usuario.deseos.filter((_, i) => i !== idx);
      const actualizados = estadoGlobal.participantes.map(p =>
        p.id === usuario.id ? { ...p, deseos: nuevosDeseos } : p
      );
      try {
        await updateDoc(DOC_REF, { participantes: actualizados });
      } catch (err) {
        console.error(err);
        alert("No se pudo eliminar. Revisa tu conexión.");
      }
    };

    acciones.appendChild(btnEdit);
    acciones.appendChild(btnDel);
    li.appendChild(spanTexto);
    li.appendChild(acciones);
    ulMisDeseos.appendChild(li);
  });

  document.getElementById('regla-fecha').textContent = estadoGlobal.fechaEvento
    ? new Date(estadoGlobal.fechaEvento).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })
    : 'Por confirmar en el grupo familiar';

  document.getElementById('regla-monto').textContent = estadoGlobal.montoMinimo
    ? `$${estadoGlobal.montoMinimo} MXN`
    : 'Sin monto mínimo';

  const hayNinos = estadoGlobal.participantes.some(p => p.esNino);
  const liMontoNinos = document.getElementById('li-regla-monto-ninos');
  if (hayNinos) {
    liMontoNinos.classList.remove('oculto');
    const montoN = Number(estadoGlobal.montoMinimoNinos);
    document.getElementById('regla-monto-ninos').textContent =
      estadoGlobal.montoMinimoNinos !== "" && montoN > 0
        ? `$${montoN} MXN`
        : 'Libre / Puede ser hecho a mano (desde $0)';
  } else {
    liMontoNinos.classList.add('oculto');
  }

  document.getElementById('li-regla-grupo-ninos').classList.toggle('oculto', !estadoGlobal.ninosSoloEntreNinos);
  document.getElementById('regla-categoria').textContent = estadoGlobal.categoria;

  const liExtra = document.getElementById('li-regla-extra');
  if (estadoGlobal.reglasExtra) {
    liExtra.classList.remove('oculto');
    document.getElementById('regla-extra').textContent = estadoGlobal.reglasExtra;
  } else {
    liExtra.classList.add('oculto');
  }
}

document.getElementById('form-mis-deseos').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('input-mi-deseo');
  const texto = input.value.trim();
  const idActivo = usuarioActualId || localStorage.getItem(STORAGE_KEY);
  if (!texto || !idActivo) return;

  const actualizados = estadoGlobal.participantes.map(p => {
    if (p.id === idActivo) {
      return { ...p, deseos: [...(p.deseos || []), texto], recordatorio: null };
    }
    return p;
  });

  try {
    await updateDoc(DOC_REF, { participantes: actualizados });
    input.value = '';
  } catch (err) {
    console.error(err);
    alert("No se pudo guardar tu deseo. Intenta de nuevo.");
  }
});

function configurarBotonRecordatorio(asignado) {
  const btn = document.getElementById('btn-mandar-recordatorio');
  const estadoTxt = document.getElementById('estado-recordatorio');

  const ultimoEnvio = asignado.recordatorio?.timestamp || 0;
  const horasPasadas = (Date.now() - ultimoEnvio) / (1000 * 60 * 60);

  if (ultimoEnvio && horasPasadas < 6) {
    btn.disabled = true;
    btn.style.opacity = '0.6';
    estadoTxt.textContent = "✅ Ya le mandaste un aviso hace poco. ¡Démosle chance!";
  } else {
    btn.disabled = false;
    btn.style.opacity = '1';
    estadoTxt.textContent = "";
    btn.onclick = async () => {
      const frase = FRASES_CARBON[Math.floor(Math.random() * FRASES_CARBON.length)];
      const actualizados = estadoGlobal.participantes.map(p =>
        p.id === asignado.id
          ? { ...p, recordatorio: { mensaje: frase, timestamp: Date.now(), leido: false } }
          : p
      );
      await updateDoc(DOC_REF, { participantes: actualizados });
    };
  }
}

function verificarAlertasUsuario(usuario) {
  const cajaAlerta = document.getElementById('alerta-recordatorio');
  const tituloAlerta = document.getElementById('alerta-titulo');
  const textoAlerta = document.getElementById('alerta-texto');

  if (usuario.recordatorio && !usuario.recordatorio.leido && (!usuario.deseos || usuario.deseos.length === 0)) {
    tituloAlerta.textContent = "🎅 ¡Mensaje urgente de tu Santa Secreto!";
    textoAlerta.textContent = usuario.recordatorio.mensaje;
    cajaAlerta.classList.remove('oculto');
    dispararNotificacionNativa("🎅 ¡Tu Santa Secreto te busca!", usuario.recordatorio.mensaje);

    document.getElementById('btn-cerrar-alerta').onclick = async () => {
      cajaAlerta.classList.add('oculto');
      const actualizados = estadoGlobal.participantes.map(p =>
        p.id === usuario.id ? { ...p, recordatorio: { ...p.recordatorio, leido: true } } : p
      );
      await updateDoc(DOC_REF, { participantes: actualizados });
    };
    return;
  }

  if (estadoGlobal.sorteoRealizado && estadoGlobal.fechaEvento) {
    const diasRestantes = (new Date(estadoGlobal.fechaEvento) - Date.now()) / (1000 * 60 * 60 * 24);
    if (diasRestantes > 0 && diasRestantes <= 5 && !sessionStorage.getItem('aviso_fecha_visto')) {
      const diasRedondeados = Math.ceil(diasRestantes);
      tituloAlerta.textContent = `⏰ ¡Faltan ${diasRedondeados} día(s) para el intercambio!`;
      textoAlerta.textContent = "¿Ya compraste o preparaste el regalo de tu Amigo Secreto? ¡Que no te agarren las prisas navideñas!";
      cajaAlerta.classList.remove('oculto');
      dispararNotificacionNativa("🎄 ¡Ya casi es el intercambio!", textoAlerta.textContent);

      document.getElementById('btn-cerrar-alerta').onclick = () => {
        cajaAlerta.classList.add('oculto');
        sessionStorage.setItem('aviso_fecha_visto', '1');
      };
    }
  }
}

document.getElementById('btn-activar-notificaciones').addEventListener('click', async () => {
  if (!('Notification' in window)) {
    alert("Tu navegador no soporta notificaciones. Asegúrate de instalar la app en tu pantalla de inicio.");
    return;
  }
  const permiso = await Notification.requestPermission();
  if (permiso === 'granted') {
    dispararNotificacionNativa("🎄 ¡Notificaciones activadas!", "Te avisaremos si tu Santa Secreto te manda un mensaje.");
  } else {
    alert("No se concedió permiso. Revisa la configuración de notificaciones de tu teléfono.");
  }
});

function dispararNotificacionNativa(titulo, cuerpo) {
  if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then(reg => {
      reg.showNotification(titulo, {
        body: cuerpo,
        icon: './icons/icon-192.png?v=2',
        vibrate: [200, 100, 200]
      });
    });
  }
}

// Modal instructivo
const modalInst = document.getElementById('modal-instalacion');
document.getElementById('btn-abrir-guia').onclick = () => modalInst.classList.remove('oculto');
document.getElementById('btn-footer-instalar').onclick = () => modalInst.classList.remove('oculto');
document.getElementById('btn-cerrar-modal-inst').onclick = () => modalInst.classList.add('oculto');
document.getElementById('btn-cerrar-banner').onclick = () => {
  document.getElementById('banner-instalar').classList.add('oculto');
  sessionStorage.setItem('banner_cerrado', '1');
};

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.dataset.tab;
    document.getElementById('tab-ios').classList.toggle('oculto', target !== 'ios');
    document.getElementById('tab-android').classList.toggle('oculto', target !== 'android');
  });
});

// Panel Admin Oculto (Triple clic en 🎅 — SOLO responde si el usuario activo es Henry)
document.getElementById('gorro-admin').addEventListener('click', () => {
  if (!esUsuarioAdmin()) {
    clicsGorro = 0;
    return;
  }

  clicsGorro++;
  if (clicsGorro >= 3) {
    clicsGorro = 0;
    modoOrganizadorActivo = true;
    abrirPanelAdmin();
  }
  setTimeout(() => { clicsGorro = 0; }, 1200);
});

function abrirPanelAdmin() {
  if (!esUsuarioAdmin()) return;

  const ul = document.getElementById('lista-estatus-admin');
  ul.innerHTML = '';
  estadoGlobal.participantes.forEach(p => {
    const tieneDeseos = p.deseos && p.deseos.length > 0;
    const li = document.createElement('li');
    li.innerHTML = `
      <span><strong>${p.esNino ? '🧸 ' : ''}${p.nombre}</strong></span>
      <span>${p.rasgado ? '👀 Ya vio' : '🎟️ Sin raspar'} | ${tieneDeseos ? `📝 ${p.deseos.length} deseo(s)` : '⚠️ Sin deseos'}</span>
    `;
    ul.appendChild(li);
  });
  document.getElementById('modal-admin').classList.remove('oculto');
}

document.getElementById('btn-cerrar-admin').onclick = () => {
  document.getElementById('modal-admin').classList.add('oculto');
};

document.getElementById('btn-admin-abrir-config').onclick = () => {
  if (!esUsuarioAdmin()) return;
  document.getElementById('modal-admin').classList.add('oculto');

  if (!estadoGlobal.sorteoRealizado) {
    abrirPanelConfiguracion();
  } else {
    alert("El sorteo ya está realizado. Si necesitas editar reglas o participantes, primero usa 'Reiniciar Sorteo' en este panel.");
  }
};

document.getElementById('btn-reiniciar-sorteo').onclick = async () => {
  if (!esUsuarioAdmin()) return;
  if (!confirm("¿Reiniciar el sorteo? Todos volverán al lobby manteniendo reglas y participantes.")) return;

  const resetParticipantes = estadoGlobal.participantes.map(p => ({ ...p, rasgado: false }));
  await updateDoc(DOC_REF, {
    sorteoRealizado: false,
    asignaciones: {},
    participantes: resetParticipantes
  });
  rascaInstancia = null;
  modoOrganizadorActivo = true;
  document.getElementById('modal-admin').classList.add('oculto');
  abrirPanelConfiguracion();
};

document.getElementById('btn-restablecer-todo').onclick = async () => {
  if (!esUsuarioAdmin()) return;
  if (!confirm("⚠️ ¿Seguro que quieres RESTABLECER TODO? Se borrarán participantes, reglas, restricciones, deseos y el sorteo.")) return;
  if (!confirm("Última confirmación: esta acción deja la app completamente en blanco. ¿Continuar?")) return;

  rascaInstancia = null;
  modoOrganizadorActivo = false;
  usuarioActualId = null;
  localStorage.removeItem(STORAGE_KEY);
  document.getElementById('modal-admin').classList.add('oculto');
  document.getElementById('panel-configuracion').classList.add('oculto');

  await setDoc(DOC_REF, ESTADO_INICIAL);
};

iniciarApp();