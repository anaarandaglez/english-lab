// Sections of the approved functional architecture (ARQUITECTURA FUNCIONAL, sections 1 and 9)
// and their look in direction F. `mvp` says when each one becomes functional.
export const SECTIONS = {
  today: { title: 'Today', short: 'Hoy', color: 'var(--lilac)', hero: 'var(--lime)', art: 'sections/today.svg', mvp: 'MVP 6' },
  path: { title: 'Learning Path', short: 'Ruta', color: 'var(--mint)', hero: 'var(--sky)', art: 'sections/path.svg', mvp: 'MVP 1' },
  practice: { title: 'Practice', short: 'Practicar', color: 'var(--peach)', hero: 'var(--peach)', art: 'sections/practice.svg', mvp: 'MVP 7',
    kicker: 'Práctica libre · no cambia tu ruta', what: 'Práctica libre por tema, nivel, dificultad y tiempo.' },
  revision: { title: 'Revision', short: 'Revisar', color: 'var(--butter)', hero: 'var(--butter)', art: 'sections/revision.svg', stateArt: 'states/empty-revision.svg', mvp: 'MVP 7',
    kicker: 'Generado con tus errores, unidades y vocabulario', what: 'Repasos por nivel, tema, errores y unidad, y evaluaciones acumulativas.' },
  dictionary: { title: 'Dictionary', short: 'Diccionario', color: 'var(--sky)', hero: 'var(--butter)', art: 'sections/dictionary.svg', stateArt: 'states/empty-dict.svg', mvp: 'MVP 4',
    kicker: 'Inglés ⇄ español · voz UK y US', what: 'Búsqueda inglés ↔ español con IPA, audio, acepciones y nivel, integrada con el vocabulario del temario.' },
  vocabulary: { title: 'My Vocabulary', short: 'Vocabulario', color: 'var(--mint)', hero: 'var(--mint)', art: 'sections/vocabulary.svg', mvp: 'MVP 8',
    kicker: 'Tu colección de palabras', what: 'Palabras y expresiones guardadas, con repaso espaciado.' },
  library: { title: 'My Library', short: 'Biblioteca', color: 'var(--sage)', hero: 'var(--sage)', art: 'sections/library.svg', stateArt: 'states/empty-library.svg', mvp: 'MVP 10',
    kicker: 'Todo lo que guardas, en un solo sitio', what: 'Palabras, artículos, canciones, lecciones, ejercicios y explicaciones guardados.' },
  progress: { title: 'Progress', short: 'Progreso', color: 'var(--lilac)', hero: 'var(--lilac)', art: 'sections/progress.svg', mvp: 'MVP 9',
    kicker: 'Tu evolución, con datos reales', what: 'Estadísticas reales, dominio por habilidad, errores frecuentes, objetivos y logros. Sin rachas.' },
  calendar: { title: 'Calendar', short: 'Calendario', color: 'var(--butter)', hero: 'var(--sky)', art: 'sections/calendar.svg', stateArt: 'states/empty-calendar.svg', mvp: 'MVP 6',
    kicker: 'Sin rachas ni penalizaciones', what: 'Vistas diaria, semanal y mensual de lo planificado, hecho y pendiente.' },
  reading: { title: 'Reading & News', nav: 'Reading & News', short: 'Reading', color: 'var(--sky)', hero: 'var(--sage)', art: null, mvp: 'Fase 2',
    kicker: 'What would you like to read about today?', what: 'Noticias y artículos reales en inglés según los temas que elijas, con fuente, fecha, nivel y tiempo de lectura.' },
  marketing: { title: 'Marketing, Advertising & Communication', nav: 'Marketing', short: 'Marketing', color: 'var(--peach)', hero: 'var(--peach)', art: null, mvp: 'Fase 2',
    kicker: 'Inglés especializado y formación complementaria', what: 'Teoría, vocabulario profesional, casos reales, análisis de campañas y actividades prácticas.' },
  music: { title: 'English Through Music', nav: 'Music', short: 'Música', color: 'var(--sage)', hero: 'var(--lilac)', art: 'sections/music.svg', mvp: 'Fase 2',
    kicker: 'Canciones reales, cualquier día', what: 'Búsqueda de canciones, listening, vocabulario, gramática, expresiones coloquiales, referencias culturales y actividades.' },
  settings: { title: 'Ajustes', short: 'Ajustes', color: 'var(--soft)', hero: 'var(--soft)', art: 'sections/welcome.svg', mvp: 'MVP 2',
    kicker: 'Cuenta, perfil y preferencias', what: 'Cuenta individual con código de acceso, prueba de nivel, intereses, tiempo diario, accesibilidad y notificaciones.' },
};

export const GROUPS = [
  ['Estudiar', ['today', 'path', 'practice', 'revision']],
  ['Herramientas', ['dictionary', 'vocabulary', 'library']],
  ['Seguimiento', ['progress', 'calendar']],
  ['Fase 2', ['reading', 'marketing', 'music']],
];

// Bottom bar (mobile) and rail (tablet) show these four plus "Todo".
export const PRIMARY = ['today', 'path', 'dictionary', 'progress'];
