// api.js — Conexión con el backend en Railway (Node/Express + Postgres)
const PIN_KEY = 'reclamos_pin';

// URL fija: a diferencia de Apps Script (una URL /exec distinta por cada
// implementación), Railway sirve un solo dominio público para todos los
// dispositivos — no hace falta que cada uno la configure a mano.
const API_URL = 'https://reclamos-rmn-backend-production.up.railway.app';
function getApiUrl() { return API_URL; }

// El PIN vive en sessionStorage (no localStorage): se pide de nuevo en cada
// sesión de navegador nueva, no queda guardado para siempre en la máquina.
function getPin() { return sessionStorage.getItem(PIN_KEY) || ''; }
function setPin(pin) { sessionStorage.setItem(PIN_KEY, pin); }
function clearPin() { sessionStorage.removeItem(PIN_KEY); }

// Ya no hay nada que configurar (la URL es fija), pero se mantiene esta
// función para no tener que tocar las 5 páginas que la llaman como wrapper
// antes de verificarPin().
// 30/11/2026: de paso pregunta (en paralelo, sin demorar nada) si el
// sistema está apagado — ver mostrarSistemaApagado() más abajo.
function verificarConfig(callback) {
  _consultarSistemaApagado();
  callback();
}

// ── Sistema apagado (30/11/2026) ────────────────────────────────────
// Con el backend en modo apagado (MODO_APAGADO en Railway, ver
// src/acceso.js en reclamos-rmn-backend) no entra ningún PIN: esta
// pantalla tapa la página (encima de la del PIN) en vez de dejar que el
// personal pruebe PINes o vea errores sueltos. No se cierra; cuando el
// sistema se vuelve a prender, alcanza con recargar.
const TURNOS_INFORMES_URL = 'https://turnos-informes-backend-production.up.railway.app/';
function mostrarSistemaApagado() {
  if (document.getElementById('apagado-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'apagado-overlay';
  overlay.setAttribute('role', 'alert');
  overlay.innerHTML = `
    <style>
      #apagado-overlay{position:fixed;inset:0;z-index:10000;background:#0d0f14;padding:16px;
        display:flex;align-items:center;justify-content:center;font-family:'DM Sans',sans-serif;}
      #apagado-box{background:#13161e;border:1px solid #252a38;border-radius:20px;padding:40px 32px;
        width:360px;max-width:100%;display:flex;flex-direction:column;gap:12px;text-align:center;}
      #apagado-box .apagado-icon{font-size:2rem;}
      #apagado-box h2{font-family:'DM Serif Display',serif;font-weight:400;font-size:1.3rem;color:#e8ecf4;margin:0;}
      #apagado-box p{font-size:.85rem;color:#8892aa;line-height:1.5;margin:0;}
      #apagado-box a{margin-top:6px;padding:12px 20px;border-radius:10px;background:#4f7cff;color:#fff;
        text-decoration:none;font-size:.9rem;font-weight:500;}
      #apagado-box a:hover{background:#3a68f0;}
      #apagado-box a:focus-visible{outline:2px solid #e8ecf4;outline-offset:2px;}
    </style>
    <div id="apagado-box">
      <div class="apagado-icon" aria-hidden="true">🔒</div>
      <h2>Sistema fuera de servicio</h2>
      <p>Este sistema no está disponible por el momento.</p>
      <p>Administrativos: Turnos e Informes sigue funcionando.</p>
      <a href="${TURNOS_INFORMES_URL}">Ir a Turnos e Informes</a>
    </div>`;
  document.body.appendChild(overlay);
}

// Una consulta liviana sin PIN (action=estado). Si no contesta, se sigue
// como siempre: nunca frena el uso normal.
async function _consultarSistemaApagado() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${getApiUrl()}?action=estado`, { signal: ctrl.signal });
    const data = res.ok ? await res.json() : null;
    if (data && data.apagado) mostrarSistemaApagado();
  } catch (err) {
    // sin conexión: lo resuelve la pantalla del PIN como siempre
  } finally {
    clearTimeout(timer);
  }
}

// Pantalla de PIN — protege todo el sistema (nombre, DNI, diagnóstico,
// informes de pacientes) mientras no haya un login real. El PIN nunca vive
// en el código: lo valida el backend (PIN_APP; en Piso, PIN_PISO).
// 24/11/2026: botón 👁 para ver lo que se escribió, y un problema de
// conexión ya no se muestra como "PIN incorrecto" — médicos de piso creían
// que el PIN estaba mal cuando el pedido ni llegaba al servidor.
const PIN_TIMEOUT_MS = 20000;
function mostrarPantallaPin(onSuccess) {
  // Solo cambia el texto (qué habilita cada PIN lo decide el servidor):
  // piso.html se marca con <body data-pin="piso">.
  const nombrePin = document.body.dataset.pin === 'piso' ? 'PIN de piso' : 'PIN de administrativo';
  const overlay = document.createElement('div');
  overlay.id = 'pin-overlay';
  overlay.innerHTML = `
    <style>
      #pin-overlay{position:fixed;inset:0;z-index:9999;background:#0d0f14;
        display:flex;align-items:center;justify-content:center;font-family:'DM Sans',sans-serif;}
      #pin-box{background:#13161e;border:1px solid #252a38;border-radius:20px;
        padding:40px;width:340px;max-width:90vw;display:flex;flex-direction:column;gap:16px;
        text-align:center;animation:pinUp .4s ease both;}
      @keyframes pinUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
      #pin-box .pin-icon{font-size:2rem;}
      #pin-box h2{font-family:'DM Serif Display',serif;font-weight:400;font-size:1.2rem;color:#e8ecf4;}
      #pin-box p{font-size:.8rem;color:#8892aa;line-height:1.5;}
      #pin-campo{position:relative;}
      #pin-input{width:100%;padding:12px 48px;background:#1a1e29;border:1px solid #252a38;
        border-radius:10px;color:#e8ecf4;font-size:1.2rem;letter-spacing:.3em;text-align:center;
        outline:none;transition:border-color .2s;}
      #pin-input:focus{border-color:#4f7cff;}
      #btn-pin-ver{position:absolute;right:6px;top:50%;transform:translateY(-50%);
        width:38px;height:38px;border:none;border-radius:8px;background:transparent;
        color:#8892aa;font-size:1.1rem;line-height:1;cursor:pointer;transition:background .2s;}
      #btn-pin-ver:hover{background:#252a38;}
      #btn-pin-ver[aria-pressed="true"]{background:#2a3a6a;color:#e8ecf4;}
      #btn-pin-ver:focus-visible{outline:2px solid #4f7cff;outline-offset:1px;}
      #pin-error{font-size:.78rem;color:#ef4444;min-height:1.1em;line-height:1.45;}
      #pin-error.conexion{color:#f5a524;}
      #btn-pin-entrar{padding:12px 20px;border-radius:10px;background:#4f7cff;border:none;
        color:#fff;font-family:'DM Sans',sans-serif;font-size:.9rem;font-weight:500;
        cursor:pointer;transition:all .2s;width:100%;}
      #btn-pin-entrar:hover{background:#3a68f0;transform:translateY(-1px);}
      #btn-pin-entrar:disabled{background:#2a3a6a;color:#5a6a9a;cursor:not-allowed;transform:none;}
    </style>
    <div id="pin-box">
      <div class="pin-icon">🔒</div>
      <h2>Acceso restringido</h2>
      <p>Este sistema tiene datos de pacientes. Ingresá el ${nombrePin} para continuar.</p>
      <div id="pin-campo">
        <input id="pin-input" type="password" autocomplete="off" autocapitalize="off"
          autocorrect="off" spellcheck="false" placeholder="••••" aria-label="PIN" />
        <button id="btn-pin-ver" type="button" aria-pressed="false"
          aria-label="Mostrar el PIN" title="Mostrar lo que escribiste">👁</button>
      </div>
      <div id="pin-error" aria-live="polite"></div>
      <button id="btn-pin-entrar">Entrar</button>
    </div>`;
  document.body.appendChild(overlay);

  const input = document.getElementById('pin-input');
  const error = document.getElementById('pin-error');
  const btn   = document.getElementById('btn-pin-entrar');
  const ver   = document.getElementById('btn-pin-ver');
  input.focus();

  ver.addEventListener('click', () => {
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    ver.setAttribute('aria-pressed', String(mostrar));
    ver.setAttribute('aria-label', mostrar ? 'Ocultar el PIN' : 'Mostrar el PIN');
    ver.title = mostrar ? 'Ocultar el PIN' : 'Mostrar lo que escribiste';
    input.focus();
  });

  function mostrarError(texto, esDeConexion) {
    error.textContent = texto;
    error.classList.toggle('conexion', !!esDeConexion);
  }

  async function intentar() {
    const pin = input.value.trim();
    if (!pin || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Verificando…';
    mostrarError('');
    try {
      const r = await _validarPin(pin);
      if (r.ok) {
        setPin(pin);
        overlay.remove();
        onSuccess();
      } else if (r.pinIncorrecto) {
        // Se deja lo escrito (seleccionado): con 👁 se ve qué se tipeó, y
        // escribir de nuevo lo reemplaza.
        mostrarError('❌ PIN incorrecto. Tocá 👁 para ver lo que escribiste.');
        input.focus();
        input.select();
      } else {
        mostrarError(r.mensaje, true);
        input.focus();
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Entrar';
    }
  }

  btn.addEventListener('click', intentar);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') intentar(); });
}

// Le pregunta al servidor si el PIN sirve. 'config' no expone datos de
// pacientes pero sí requiere PIN válido — es el pedido más liviano para
// confirmarlo. Separa "el servidor dijo que no" ({ pinIncorrecto }) de
// "no se pudo preguntar" ({ mensaje }).
async function _validarPin(pin) {
  const NO_REVISADO = 'el PIN no se pudo revisar.';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PIN_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${getApiUrl()}?action=config&pin=${encodeURIComponent(pin)}`, { signal: ctrl.signal });
  } catch (err) {
    return {
      mensaje: err && err.name === 'AbortError'
        ? `📡 El servidor no responde: ${NO_REVISADO} Probá de nuevo en un momento.`
        : `📡 Sin conexión con el servidor: ${NO_REVISADO} Revisá el Wi-Fi o los datos y probá de nuevo.`,
    };
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) return { mensaje: `⚠️ Error del servidor (HTTP ${res.status}): ${NO_REVISADO} Probá de nuevo en un momento.` };
  let data;
  try {
    data = await res.json();
  } catch (err) {
    return { mensaje: `⚠️ Respuesta inesperada del servidor: ${NO_REVISADO} Probá de nuevo en un momento.` };
  }
  if (data && data.ok) return { ok: true };
  if (data && data.apagado) {
    mostrarSistemaApagado();
    return { mensaje: '🔒 Sistema fuera de servicio.' };
  }
  if (data && data.error === 'PIN inválido') return { pinIncorrecto: true };
  console.warn('Validación de PIN:', data && data.error);
  return { mensaje: `⚠️ El servidor tuvo un problema: ${NO_REVISADO} Probá de nuevo en un momento.` };
}

function verificarPin(callback) {
  if (getPin()) { callback(); } else { mostrarPantallaPin(callback); }
}

async function apiGet(params = {}) {
  const url = getApiUrl();
  if (!url) throw new Error('API no configurada');
  const qs = new URLSearchParams({ ...params, pin: getPin() }).toString();
  const res = await fetch(`${url}?${qs}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data && data.apagado) mostrarSistemaApagado();
  if (data && data.ok === false && data.error === 'PIN inválido') clearPin();
  return data;
}

async function apiPost(body) {
  const url = getApiUrl();
  if (!url) throw new Error('API no configurada');
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...body, pin: getPin() }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data && data.apagado) mostrarSistemaApagado();
  if (data && data.ok === false && data.error === 'PIN inválido') clearPin();
  return data;
}

async function getReclamos(filtro = {}) {
  const result = await apiGet({ action: 'list', ...filtro });
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
async function getDashboard() {
  const result = await apiGet({ action: 'dashboard' });
  if (!result.ok) throw new Error(result.error);
  return result; // { list, recitados, stats }
}
async function getAnalitica() {
  const result = await apiGet({ action: 'analitica' });
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
async function getStats() {
  const result = await apiGet({ action: 'stats' });
  if (!result.ok) throw new Error(result.error);
  return result.stats;
}
async function getConfig() {
  const result = await apiGet({ action: 'config' });
  if (!result.ok) throw new Error(result.error);
  return result.regiones;
}
async function getRecitados() {
  const result = await apiGet({ action: 'recitados' });
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
async function addReclamo(data) {
  const result = await apiPost({ action: 'add', data });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function updateReclamo(id, changes) {
  const result = await apiPost({ action: 'update', id, changes });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// "No está en PEL → revisar": el médico lo pide, el técnico responde
// (apartado Revisión de tecnicos.html).
async function pedirRevision(id, motivo) {
  const result = await apiPost({ action: 'pedirRevision', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function responderRevision(id, respuesta) {
  const result = await apiPost({ action: 'responderRevision', id, respuesta });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function getRevisiones() {
  const result = await apiGet({ action: 'listarRevisiones' });
  if (!result.ok) throw new Error(result.error);
  return result.revisiones;
}
async function cerrarInternadoNoRealizado(id) {
  const result = await apiPost({ action: 'cerrarInternadoNoRealizado', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// "🚫 Estudio cancelado" (Médicos, 16/10/2026): cualquier internado pendiente
// de informe; devuelve { nroReclamo, turnoAnulado }.
async function cancelarEstudioInternado(id, motivo) {
  const result = await apiPost({ action: 'cancelarEstudioInternado', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function resolverReclamo(id, comentario) {
  const result = await apiPost({ action: 'resolver', id, comentario });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function resolverPlacas(id, comentario) {
  const result = await apiPost({ action: 'resolverPlacas', id, comentario });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function resolverRegion(id, region, comentario, todasRegiones) {
  const result = await apiPost({ action: 'resolverRegion', id, region, comentario, todasRegiones });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function recitarReclamo(id, motivo) {
  const result = await apiPost({ action: 'recitar', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// Dar turno a un recitado o cambiarle la fecha. `origen`: 'Técnicos' o
// 'Administrativo' — queda en el log y en la lista "Con turno dado".
async function asignarTurnoRecitado(id, fechaNuevo, origen) {
  const result = await apiPost({ action: 'asignarTurno', id, fechaNuevo, origen });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// Recitados con turno dado que todavía no vinieron (26/12/2026), con
// turnoDadoEn/turnoDadoDesde y recitarFechaNuevoIso para "Cambiar fecha".
async function getRecitadosConTurno() {
  const result = await apiGet({ action: 'recitadosConTurno' });
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
// "↩ Deshacer": el recitado vuelve a la lista para llamar y dar turno.
async function deshacerTurnoRecitado(id, origen) {
  const result = await apiPost({ action: 'deshacerTurnoRecitado', id, origen });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function solicitarRecitado(data) {
  const result = await apiPost({ action: 'solicitarRecitado', data });
  if (!result.ok) throw new Error(result.error);
  return result;
}

// ── Pedidos de turno para internados ────────────────────────────────
async function crearPedidoTurno(data) {
  const result = await apiPost({ action: 'crearPedidoTurno', data });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}
async function getPedidosTurno() {
  const result = await apiGet({ action: 'listarPedidosTurno' });
  if (!result.ok) throw new Error(result.error);
  _marcarAnuladosCubiertos(result.pedidos);
  return result.pedidos;
}

// Turno anulado en la agenda pero el paciente tiene turno vigente por OTRO
// pedido (21/10/2026, a pedido: el aviso solo tiene que salir si el
// paciente se quedó sin turno — caso real: pedido repetido, se anuló uno de
// los dos turnos). p.cubiertoPor = { id, fechaTurno, horaTurno } de ese
// otro pedido; lineasTurnoHtml (autorizar-pedido.js) lo muestra en gris en
// vez del aviso rojo.
function _marcarAnuladosCubiertos(pedidos) {
  const dniDe = (p) => String(p.dni || '').replace(/\D/g, '').replace(/^0+/, '');
  (pedidos || []).forEach((p) => {
    if (!p.turnoAnuladoEn) return;
    const otro = pedidos.find((q) => q.id !== p.id && dniDe(q) && dniDe(q) === dniDe(p) &&
      q.estado === 'turno_asignado' && !q.turnoAnuladoEn);
    if (otro) p.cubiertoPor = { id: otro.id, fechaTurno: otro.fechaTurno, horaTurno: otro.horaTurno };
  });
}
// datos: { autorizadoPor, comentario, conInforme } — del cuadro de
// js/autorizar-pedido.js (15 y 16/10/2026). autorizadoPor y conInforme
// (true/false) son obligatorios en el backend.
async function autorizarPedidoTurno(id, datos = {}) {
  const result = await apiPost({ action: 'autorizarPedidoTurno', id, autorizadoPor: datos.autorizadoPor, comentario: datos.comentario, conInforme: datos.conInforme });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}
async function rechazarPedidoTurno(id, motivo) {
  const result = await apiPost({ action: 'rechazarPedidoTurno', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}
async function reabrirPedidoTurno(id) {
  const result = await apiPost({ action: 'reabrirPedidoTurno', id });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}
// "✔ Ya se realizó — descartar" (técnicos, 10/10/2026): saca de la lista un
// pedido autorizado que se hizo por fuera del circuito. fecha: dd/mm/aaaa.
async function descartarPedidoRealizado(id, fecha) {
  const result = await apiPost({ action: 'descartarPedidoRealizado', id, fecha });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}
// "↩ Revertir y rechazar" un pedido ya autorizado o con turno (6/10/2026):
// devuelve { pedido, turnoAnulado, reclamoCancelado }.
async function revertirPedidoTurno(id, motivo) {
  const result = await apiPost({ action: 'revertirPedidoTurno', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result;
}

// Botón "↩ Revertir y rechazar" (medico.html e internados.html): pide el
// motivo, confirma (avisando si se anula un turno de la agenda) y revierte.
// Devuelve true si se revirtió, para que la pantalla recargue.
async function confirmarYRevertirPedido(p) {
  const motivo = prompt(`¿Por qué se revierte la autorización de ${p.apellido}, ${p.nombre}?\n\nEl pedido pasa a Rechazado con este motivo (Piso lo ve).`);
  if (motivo === null) return false;
  if (!motivo.trim()) { alert('El motivo es obligatorio.'); return false; }
  const conTurno = p.estado === 'turno_asignado' && p.fechaTurno;
  const aviso = conTurno
    ? `Se va a anular el turno del ${p.fechaTurno} ${p.horaTurno || ''} en la agenda de Resonancia y el pedido queda rechazado.`
    : 'El pedido queda rechazado y se cancela el internado pendiente de informe.';
  if (!confirm(`${aviso}\n\nMotivo: ${motivo.trim()}\n\n¿Confirmás?`)) return false;
  const r = await revertirPedidoTurno(p.id, motivo.trim());
  return r;
}
async function asignarTurnoPedido(id, turno) {
  const result = await apiPost({ action: 'asignarTurnoPedido', id, turno });
  if (!result.ok) throw new Error(result.error);
  return result.pedido;
}

// Piso: reclamo directo para un estudio ya realizado cuyo informe no llegó
// (sin pasar por un pedido de turno), y el estado de los que ya se cargaron
// desde acá (por esta vía o porque se les asignó el turno).
async function crearReclamoInternado(data) {
  const result = await apiPost({ action: 'crearReclamoInternado', data });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function getInternadosPiso() {
  const result = await apiGet({ action: 'listarInternadosPiso' });
  if (!result.ok) throw new Error(result.error);
  return result.internados;
}

// ── Integración directa con la agenda real (jefatura-rmn-sistema2) ──
// Hasta el 15/9/2026 esto le pegaba al Apps Script viejo de resonancia-pwa
// — el turno tardaba en aparecer (o no aparecía) en la agenda real, porque
// esa PWA ya lee directo de Railway/Postgres, no del Sheet. Ahora habla
// directo con la API de Railway, mismo patrón que ncx.html/neurologia.html
// (páginas sin login de Railway): un PIN de rol ('tecnicos', pin_roles en
// jefatura-rmn-sistema2) reemplaza al token de sesión, validado del lado
// del servidor — ver rpc/tecnicosPublico.js en ese repo. El PIN es un
// secreto compartido interno (no de paciente), mismo nivel de exposición
// que ya tenía la URL del Apps Script acá mismo.
const JEFATURA_API_URL = 'https://jefatura-rmn-sistema2-production.up.railway.app/api/rpc/';
const TECNICOS_PIN = 'nNY-V7LCaUEx';

async function _jefaturaRpc(fn, args) {
  const res = await fetch(`${JEFATURA_API_URL}${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ args })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  // La agenda (sistema2) también se apaga con su propio interruptor.
  if (json && json.apagado) mostrarSistemaApagado();
  if (!json.ok) throw new Error(json.error || 'Error de la agenda');
  return json;
}

async function resonanciaPwaConfig() {
  const json = await _jefaturaRpc('api_tecnicos_leerEstudiosPublico', [{ pin: TECNICOS_PIN }]);
  return { estudios: json.estudios };
}
// fecha: dd/MM/yyyy
async function resonanciaPwaSlots(fecha, estudio, origen) {
  return _jefaturaRpc('api_tecnicos_slotsPublico', [{ pin: TECNICOS_PIN, fecha, estudio, origen: origen || 'AMBULATORIO' }]);
}
async function resonanciaPwaAsignar(datos) {
  return _jefaturaRpc('api_tecnicos_asignarPublico', [{ pin: TECNICOS_PIN, ...datos }]);
}
// fechaDesde/fechaHasta: dd/MM/yyyy — turnos ya ocupando la franja de
// internados (20-22hs) en cada día del rango, un día por fila en la
// franja de guía antes de elegir horario.
async function resonanciaPwaAgendaInternacion(fechaDesde, fechaHasta) {
  return _jefaturaRpc('api_tecnicos_agendaInternacionPublico', [{ pin: TECNICOS_PIN, fechaDesde, fechaHasta }]);
}
// Aviso de Resonancia para Piso/Médicos/Internados (20/10/2026, ej. equipo
// fuera de servicio) — lo publica tecnicos.html y lo muestra
// js/aviso-servicio.js. getAvisoPiso devuelve null si no hay uno vigente.
async function getAvisoPiso() {
  const result = await apiGet({ action: 'avisoPiso' });
  if (!result.ok) throw new Error(result.error);
  return result.aviso || null;
}
async function publicarAvisoPiso(datos) {
  const result = await apiPost({ action: 'publicarAvisoPiso', mensaje: datos.mensaje, bloqueaPedidos: datos.bloqueaPedidos, hasta: datos.hasta, por: datos.por });
  if (!result.ok) throw new Error(result.error);
  return result.aviso;
}
async function quitarAvisoPiso(id, por) {
  const result = await apiPost({ action: 'quitarAvisoPiso', id, por });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// Turnos de internación activos de un DNI en la agenda (20/10/2026) —
// tecnicos.html ofrece vincular uno de esos en vez de dar otro turno.
async function resonanciaPwaTurnosInternacion(dni) {
  return _jefaturaRpc('api_tecnicos_turnosInternacionPublico', [{ pin: TECNICOS_PIN, dni }]);
}
async function entregarReclamo(id) {
  const result = await apiPost({ action: 'entregar', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}

async function resolverTodo(id, comentario, todasRegiones) {
  const result = await apiPost({ action: 'resolverTodo', id, comentario, todasRegiones });
  if (!result.ok) throw new Error(result.error);
  return result;
}

// ── Envíos (bot-informes.js → reclamos-rmn) ─────────────────────────
async function getInformesListos() {
  const result = await apiGet({ action: 'listarInformesListos' });
  if (!result.ok) throw new Error(result.error);
  return result.listos;
}
async function getGmailHealth() {
  return apiGet({ action: 'gmailHealth' }); // { ok, error? } — no tira si falla, se chequea a mano
}
// Lee nombre/DNI de adentro del PDF y los compara contra el reclamo — se
// llama antes de mandar el mail para mostrar el cartel de confirmación.
async function verificarInforme(id) {
  const result = await apiGet({ action: 'verificarInforme', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function confirmarEnvioInforme(id) {
  const result = await apiPost({ action: 'confirmarEnvioInforme', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function enviarMailInforme(id) {
  const result = await apiPost({ action: 'enviarMailInforme', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function marcarComoEnviado(id) {
  const result = await apiPost({ action: 'marcarComoEnviado', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function correrBotInformes(id) {
  const result = await apiPost({ action: 'correrBotInformes', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
// Carga manual del informe (23/9/2026, a pedido) — para cuando el bot no
// lo baja de PEL aunque esté FINALIZADO ahí (bug real encontrado con el
// reclamo de Suarez, Yahir: DNI/fecha correctos, PEL lo muestra
// FINALIZADO, el bot corrió sin error y no lo encontró igual). Misma
// acción que ya usa el bot (subirInforme) — reclamos-rmn-backend ya la
// acepta con PIN humano, no solo con el token de bot.
async function subirInformeManual(id, archivoBase64, mimeType, nombreArchivo, marcarResuelto) {
  const result = await apiPost({
    action: 'subirInforme', id, archivoBase64, mimeType, nombreArchivo,
    credencial: 'Cargado a mano', marcarResuelto,
  });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function rechazarInforme(id, motivo) {
  const result = await apiPost({ action: 'rechazarInforme', id, motivo });
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function getInformesRebotados() {
  const result = await apiGet({ action: 'listarInformesRebotados' });
  if (!result.ok) throw new Error(result.error);
  return result.rebotados;
}
async function getInformesEnviados(dias) {
  const result = await apiGet({ action: 'listarInformesEnviados', ...(dias ? { dias } : {}) });
  if (!result.ok) throw new Error(result.error);
  return result.enviados;
}
async function reintentarEnvioInforme(id) {
  const result = await apiPost({ action: 'reintentarEnvioInforme', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}

// ── Órdenes escaneadas (escaner-ordenes-resonancia → reclamos-rmn) ──
async function getOrdenes(fecha, categoria) {
  const result = await apiGet({ action: 'listarOrdenes', ...(fecha ? { fecha } : {}), ...(categoria ? { categoria } : {}) });
  if (!result.ok) throw new Error(result.error);
  return result.ordenes;
}

// ── Dictado de informes (pages/dictado.html) — transcripción y reformateo
// vía Gemini API en el backend, reemplaza al prototipo local Whisper+Ollama.
async function getPlantillasDictado() {
  const result = await apiGet({ action: 'plantillasDictado' });
  if (!result.ok) throw new Error(result.error);
  return result.plantillas;
}
async function transcribirAudio(audioBase64, mimeType) {
  const result = await apiPost({ action: 'transcribirAudio', audioBase64, mimeType });
  if (!result.ok) throw new Error(result.error);
  return result.texto;
}
async function generarInformeDictado(texto, plantillaId) {
  const result = await apiPost({ action: 'formatearDictado', texto, plantilla: plantillaId });
  if (!result.ok) throw new Error(result.error);
  return result.informe;
}

// Lista compartida de dictados pendientes entre dispositivos — se guarda
// desde donde se graba, se busca/usa desde cualquier otro con el mismo PIN.
async function guardarDictadoPendiente(nombre, texto, estudio) {
  const result = await apiPost({ action: 'guardarDictadoPendiente', nombre, texto, estudio });
  if (!result.ok) throw new Error(result.error);
  return result.pendiente;
}
async function getDictadosPendientes() {
  const result = await apiGet({ action: 'listarDictadosPendientes' });
  if (!result.ok) throw new Error(result.error);
  return result.pendientes;
}
async function borrarDictadoPendiente(id) {
  const result = await apiPost({ action: 'borrarDictadoPendiente', id });
  if (!result.ok) throw new Error(result.error);
  return result;
}
