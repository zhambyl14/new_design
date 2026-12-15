// Ортақ жалған жауаптар (hub-harness). handle(msg) белгісіз түр үшін undefined қайтарады.
const COLORS = ['#3D6BFF', '#0FA97A', '#E8890C', '#8B5CF6', '#E5484D', '#0891B2'];

/** ID бойынша жасалған SVG аватар (data URI) */
export function avatar(id) {
  const n = Number(String(id).replace(/\D/g, '').slice(-3)) || 0;
  const c = COLORS[n % COLORS.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" fill="${c}"/>` +
    `<circle cx="60" cy="46" r="22" fill="#fff" opacity=".9"/><path d="M18 120c4-28 22-40 42-40s38 12 42 40z" fill="#fff" opacity=".9"/></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export function handle(msg) {
  if (msg.type === 'view-photo') return { ok: true, src: avatar(msg.emp) };
  return undefined;
}
