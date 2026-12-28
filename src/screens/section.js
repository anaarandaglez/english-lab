import { SECTIONS } from '../data/sections.js';
import { hero, stateCard } from '../ui/components.js';

// Topics and areas decided in the functional architecture (Reading & News, section 8;
// Marketing, section 9). Shown as a preview of what each section will hold.
const EXTRA = {
  reading: ['Fashion & Beauty', 'Marketing & Advertising', 'Social Media & Digital Trends', 'Business & Entrepreneurship', 'Culture & Entertainment', 'Music', 'Travel & Lifestyle', 'Technology & Innovation', 'Science & Environment', 'Society & Current Affairs', 'Politics & World News', 'Sports'],
  marketing: ['Marketing y branding', 'Publicidad y campañas', 'Marketing digital y social media', 'Relaciones públicas y comunicación corporativa', 'Eventos', 'Diseño gráfico y creatividad', 'Tendencias del sector'],
  settings: ['Cuenta individual con código de acceso', 'Prueba de nivel', 'Intereses', 'Tiempo diario', 'Accesibilidad y notificaciones', 'Exportar e importar mi progreso'],
};

export function renderSection(key) {
  const s = SECTIONS[key];
  const later = s.mvp.startsWith('Fase');
  return `${hero({ bg: s.hero, kicker: s.kicker, title: s.title, illustration: s.art })}
  ${stateCard({
    illustration: s.stateArt,
    tag: later ? `${s.mvp} · después del MVP` : `Llega en el ${s.mvp}`,
    title: 'Qué encontrarás aquí',
    text: s.what,
    items: EXTRA[key] || [],
    action: key === 'settings' ? null : { to: 'path', label: 'Ir al Learning Path' },
  })}`;
}
