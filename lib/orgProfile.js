// Profil déclaratif de l'organisation (facultatif, hors scores) : validation et nettoyage communs
// à l'entrée publique, à la fiche de l'organisation et à la fiche staff. Une valeur vide devient null.
// Le texte est nettoyé (caractères de contrôle retirés) et jamais interprété comme du HTML.
import appConfig from '../app.config';

export const PROFILE_FIELDS = ['founded_year', 'history', 'budget_band', 'main_funders', 'projects_done', 'projects_ongoing', 'projects_ongoing_list'];
const TEXT = ['history', 'main_funders', 'projects_ongoing_list'];
const INTS = ['projects_done', 'projects_ongoing'];

const cleanText = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim();
const intOf = (v, min, max) => {
  const s = String(v).trim();
  if (!/^\d{1,6}$/.test(s)) return NaN;
  const n = Number(s);
  return n >= min && n <= max ? n : NaN;
};

// patch : seuls les champs présents sont traités. Retourne { out } ou { error: true }.
export function cleanOrgProfile(patch = {}, now = new Date()) {
  const cfg = appConfig.orgProfile, out = {};
  for (const f of PROFILE_FIELDS) {
    if (!(f in patch)) continue;
    const raw = patch[f];
    const empty = raw == null || (typeof raw === 'string' && raw.trim() === '');
    if (empty) { out[f] = null; continue; }
    if (typeof raw === 'object' || typeof raw === 'boolean') return { error: true };
    if (f === 'founded_year') {
      const n = intOf(raw, cfg.minYear, now.getFullYear());
      if (Number.isNaN(n)) return { error: true };
      out[f] = n;
    } else if (INTS.includes(f)) {
      const n = intOf(raw, 0, cfg.maxCount);
      if (Number.isNaN(n)) return { error: true };
      out[f] = n;
    } else if (f === 'budget_band') {
      if (!cfg.budgetBands.includes(String(raw))) return { error: true };
      out[f] = String(raw);
    } else if (TEXT.includes(f)) {
      if (typeof raw !== 'string') return { error: true };
      const v = cleanText(raw);
      if (v.length > cfg.maxLen[f]) return { error: true };
      out[f] = v || null;
    }
  }
  return { out };
}
