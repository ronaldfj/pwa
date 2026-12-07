/* Contenido del método: áreas de vida, horizontes, acciones sugeridas,
   afirmaciones, reflexiones y textos de cada estado. Solo datos, sin lógica. */

/* ----- Las 6 áreas del Sistema MP3 ----- */
// Los colores son tokens del tema (--a-*), así cambian solos en modo oscuro.
const AREA_NAMES = {
  espiritual: 'Espiritual', familiar: 'Familiar', fisica: 'Física',
  financiera: 'Financiera', profesional: 'Profesional', personal: 'Personal'
};
export const AREA_KEYS = Object.keys(AREA_NAMES);
export const AREAS = Object.fromEntries(AREA_KEYS.map(k => [k, {
  nom: AREA_NAMES[k], color: 'var(--a-' + k + ')', bg: 'var(--a-' + k + '-bg)'
}]));

/* ----- Horizontes de las metas ----- */
export const MAX_HORIZON_YEARS = 10;
export const HORIZON_OPTIONS = Array.from({ length: MAX_HORIZON_YEARS }, (_, i) => i + 1);
export const HORIZONS = [
  { max: 1, id: 'h1', nom: 'Este año', sub: 'Se trabajan ahora: de aquí sale tu meta principal ⭐' },
  { max: 3, id: 'h3', nom: '2–3 años', sub: 'En preparación: aún no piden tu día a día' },
  { max: 5, id: 'h5', nom: '4–5 años', sub: 'Mediano plazo' },
  { max: 10, id: 'h10', nom: '6–10 años · Visión', sub: 'Tu dirección de vida: se visitan, no se cargan' }
];
export function horizonOf(years){
  return HORIZONS.find(h => (years || 1) <= h.max) || HORIZONS[HORIZONS.length - 1];
}

/* ----- Acciones sugeridas (bienvenida y "Mis acciones") ----- */
// goal: nombre de la meta semilla a la que sirve, si el usuario la tiene.
export const SUGGESTED_ACTIONS = [
  { name: 'Leer y meditar un versículo', area: 'espiritual', goal: 'Dedicar tiempo a buscar la voluntad de Dios' },
  { name: 'Jugar 30 min con los niños', area: 'familiar', goal: null },
  { name: 'Caminata de 30 minutos', area: 'fisica', goal: 'Ponerme en forma' },
  { name: 'Leer 20 min (meta: 6 libros/año)', area: 'personal', goal: 'Leer 6 libros al año' },
  { name: 'Practicar inglés 15 min', area: 'profesional', goal: 'Mejorar mi inglés para plazas internacionales' },
  { name: 'Avanzar el negocio en línea', area: 'financiera', goal: 'Emprender un negocio que genere Q10,000 mensuales' }
];

/* ----- Afirmaciones (ritual de mañana y Sustituir) ----- */
// En forma neutra. Para cambiar una frase que ya existía, agrega el par
// vieja → nueva en RENAMED_AFFIRMATIONS: los perfiles guardan la vieja.
export const AFFIRMATIONS = [
  'Me quiero y me respeto.',
  'Soy responsable.',
  'Tengo el control absoluto de mi mente y de mi vida.',
  '¡Puedo hacerlo!',
  'Me gusta mi trabajo y me gusta lo que hago.',
  'Algo maravilloso me va a ocurrir hoy.',
  'Sé que voy a tener éxito.',
  'Me siento saludable, me siento feliz, me siento estupendamente.',
  'Soy un imán para el dinero y las oportunidades.',
  'Perdono a todo el mundo por todo lo que me han hecho.',
  'Me gustan las personas y a las personas les gusto yo.',
  'Yo construyo mi propio destino.',
  'Me acepto tal como soy, y elijo crecer.',
  'Hoy doy lo mejor de mí, y lo mejor de mí es suficiente.',
  'Cada día, en todos los sentidos, estoy mejor y mejor.',
  'Elijo mis pensamientos; elijo pensar en lo que quiero.',
  'Mi mente sostiene un pensamiento a la vez, y elijo este.',
  'Soy más fuerte que cualquier obstáculo de hoy.',
  'Merezco las cosas buenas que llegan a mi vida.',
  'Mis metas son claras y avanzo hacia ellas cada día.',
  'Hago lo importante primero.',
  'Un paso pequeño hoy construye mi mañana.',
  'Cada error me enseña algo; sigo adelante.',
  'Actúo con valentía aunque sienta miedo.',
  'Doy amor sin esperar nada a cambio, y el amor vuelve.',
  'Agradezco todo lo que ya tengo.',
  'Cuido mi cuerpo, mi mente y mi espíritu.',
  'Descansar también es avanzar.',
  'Mi paz vale más que cualquier prisa.',
  'Mi energía es valiosa y la invierto en lo que importa.',
  'Mi familia es mi mayor riqueza.',
  'Mi trabajo aporta valor a otras personas.',
  'Aprendo algo nuevo cada día.',
  'Me preparo hoy para las oportunidades de mañana.',
  'Lo que hoy siembro con constancia, mañana lo cosecho.',
  'Confío en mí y en el camino que elegí.',
  'No necesito hacerlo todo; necesito hacer lo correcto.',
  'Me hablo con la misma bondad con que hablo a quien quiero.',
  'Suelto lo que no controlo y actúo sobre lo que sí.',
  'Soy constante, y la constancia me lleva lejos.'
];
export const RENAMED_AFFIRMATIONS = { 'Me quiero a mí mismo.': 'Me quiero y me respeto.' };

/* ----- Reflexión rotativa de la Revisión semanal ----- */
export const WEEKLY_REFLECTIONS = [
  { t: 'Perdón', p: '¿Hay alguien —incluyéndote— a quien necesitas perdonar esta semana? Perdonar no es para el otro: es para liberar tu propia mente.' },
  { t: 'Relaciones', p: 'El 85% de la felicidad viene de tus relaciones. ¿A quién de tu familia le diste esta semana atención de calidad, sin juicio?' },
  { t: 'Tiempo (80/20)', p: '¿Tus rocas principales de esta semana fueron de verdad el 20% que produce el 80%? ¿O elegiste lo urgente sobre lo importante?' },
  { t: 'Miedo', p: '¿Qué evitaste esta semana por miedo al fracaso o al rechazo? Recuerda: tu lista de logros es evidencia contra ese miedo.' },
  { t: 'Amor', p: 'El amor se multiplica al darlo. ¿Dónde diste amor desinteresado esta semana? ¿Dónde pudiste y no lo hiciste?' },
  { t: 'Dieta mental', p: '¿Qué alimentó tu mente esta semana: lo que entró antes de dormir y al despertar te construyó o te drenó?' }
];

/* ----- Estado de la semana (solo en la Revisión semanal, regla 8) ----- */
// Tono sin culpa en todos (regla 9).
export const WEEK_STATES = {
  calibrando: { nom: 'Calibrando', color: 'var(--muted)', bg: 'var(--card2)', msg: 'Menos de 5 noches registradas en la semana: el sistema aún no diagnostica. Solo sigue registrando.' },
  enmarcha: { nom: 'En marcha', color: 'var(--calm)', bg: 'var(--calmbg)', msg: 'Tu semana se sostuvo: cumpliste y tus gobernadores están sanos. Causa y efecto operando a tu favor. Si esto dura una semana más, considera subir una acción.' },
  quemandose: { nom: 'Quemándose', color: 'var(--risk)', bg: 'var(--riskbg)', msg: 'Tu mundo exterior brilla pero el interior se deteriora — la Ley de Correspondencia dice que eso no se sostiene. Frena: día de recuperación (la racha se conserva), pausa una acción, o revisa la carga.' },
  aladeriva: { nom: 'A la deriva', color: 'var(--warn)', bg: 'var(--warnbg)', msg: 'Energía tienes — la dirección se soltó. El cerebro es teleológico: sin objetivo claro no dispara. Relee tu meta principal y su propósito: ¿estas acciones siguen siendo las correctas?' },
  apagado: { nom: 'Apagado', color: 'var(--blue)', bg: 'var(--bluebg)', msg: 'Tanque y rumbo bajos, sin culpa. Mañana: recuperación. Al volver, retoma solo tu acción más pequeña y tu afirmación.' }
};

/* ----- Frase de la pantalla de cierre, por tipo de ritual ----- */
export const CLOSING_PHRASES = {
  am: 'Lo que esperas con confianza tiende a materializarse.',
  pm: 'Lo que agradeciste hoy se queda contigo.',
  rec: 'El descanso es parte del método.'
};
