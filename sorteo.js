/**
 * Genera una asignación válida de Amigo Secreto respetando exclusiones y separación opcional de niños.
 * @param {Array<{id: string, nombre: string, esNino?: boolean}>} participantes
 * @param {Array<{de: string, a: string}>} restricciones
 * @param {boolean} ninosSoloEntreNinos
 * @returns {Object|null} Mapa { idQuienRegala: idQuienRecibe } o null si es imposible
 */
export function generarSorteo(participantes, restricciones = [], ninosSoloEntreNinos = false) {
  if (!ninosSoloEntreNinos) {
    return resolverGrupo(participantes, restricciones);
  }

  const ninos = participantes.filter(p => p.esNino);
  const adultos = participantes.filter(p => !p.esNino);

  // Si se activa la regla, cada subgrupo necesita al menos 2 integrantes
  if (ninos.length < 2 || adultos.length < 2) {
    return null;
  }

  const asigNinos = resolverGrupo(ninos, restricciones);
  const asigAdultos = resolverGrupo(adultos, restricciones);

  if (!asigNinos || !asigAdultos) return null;

  return { ...asigAdultos, ...asigNinos };
}

function resolverGrupo(grupo, restricciones) {
  const n = grupo.length;
  if (n < 2) return null;

  const ids = grupo.map(p => p.id);
  const prohibidos = new Set(restricciones.map(r => `${r.de}->${r.a}`));

  const opcionesPorPersona = {};
  for (const giver of ids) {
    opcionesPorPersona[giver] = ids.filter(
      receiver => receiver !== giver && !prohibidos.has(`${giver}->${receiver}`)
    );
    if (opcionesPorPersona[giver].length === 0) return null;
  }

  const ordenados = [...ids].sort(
    (a, b) => opcionesPorPersona[a].length - opcionesPorPersona[b].length
  );

  const asignacion = {};
  const usados = new Set();

  function mezclar(array) {
    const copia = [...array];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  function backtrack(indice) {
    if (indice === ordenados.length) return true;

    const actual = ordenados[indice];
    const candidatos = mezclar(opcionesPorPersona[actual]);

    for (const candidato of candidatos) {
      if (!usados.has(candidato)) {
        asignacion[actual] = candidato;
        usados.add(candidato);

        if (backtrack(indice + 1)) return true;

        usados.delete(candidato);
        delete asignacion[actual];
      }
    }
    return false;
  }

  return backtrack(0) ? asignacion : null;
}