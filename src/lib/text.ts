import { SITE } from '../config/site';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESC[c]);
}

/**
 * Lightweight content formatting used across the config files:
 *   *word*   → <em>word</em>   (italic serif accent)
 *   [[text]] → placeholder marker for client-confirmed content
 * Input is escaped first, so config strings can never inject HTML.
 */
export function rich(s: string): string {
  let out = escapeHtml(s);
  out = out.replace(/\[\[(.+?)\]\]/g, (_m, t: string) =>
    SITE.showDraftMarkers ? `<span class="tbc" title="Placeholder — client to confirm">${t}</span>` : t,
  );
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return out;
}

/** Strip formatting markers for meta tags, aria-labels and analytics. */
export function plain(s: string): string {
  return s.replace(/\[\[(.+?)\]\]/g, '$1').replace(/\*(.+?)\*/g, '$1');
}

export function isPlaceholder(s: string): boolean {
  return /\[\[.+?\]\]/.test(s);
}
