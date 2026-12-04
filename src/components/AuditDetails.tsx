import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useI18n } from '../i18n';

/** Libellés lisibles des clés de métadonnées du journal (RG-16). */
const KEY_LABELS: Record<string, string> = {
  motif: 'Motif',
  avis: 'Avis',
  moduleId: 'Module',
  moduleIntitule: 'Module',
  etudiantId: 'Étudiant',
  etudiantNom: 'Étudiant',
  groupeId: 'Groupe',
  enseignantId: 'Enseignant',
  remplacantId: 'Remplaçant',
  remplacantNom: 'Remplaçant',
  ancien: 'Ancien enseignant',
  remplacant: 'Remplaçant',
  statut: 'Statut',
  decision: 'Décision',
  action: 'Suite',
  jour: 'Date',
  creneau: 'Créneau',
  salle: 'Salle',
  salles: 'Salles',
  surveillants: 'Surveillants',
  type: 'Type',
  semestre: 'Semestre',
  published: 'Séances publiées',
  notified: 'Personnes notifiées',
  notifies: 'Personnes notifiées',
  deleted: 'Supprimées',
  updatedCount: 'Séances modifiées',
  scope: 'Portée',
  recurrence: 'Récurrence',
  weeks: 'Semaines',
  tauxInjustifie: 'Taux injustifié',
  seuil: 'Seuil',
  ancienSeuil: 'Ancien seuil',
  nouveauSeuil: 'Nouveau seuil',
  avant: 'Avant',
  apres: 'Après',
  verificationCode: 'Référence',
  progresKey: 'Clé PROGRES',
  choix: 'Choix',
  relances: 'Relances',
  unites: 'Unités',
  heuresComplementaires: 'Heures complémentaires',
  creneaux: 'Créneaux',
  pause: 'Pause',
  dateDebut: 'Du',
  dateFin: 'Au',
  libelle: 'Libellé',
  seances: 'Séances',
  conflicts: 'Conflits',
  indisponibles: 'Créneaux indisponibles',
  vacataireNom: 'Vacataire',
  sectionKey: 'Section',
  seriesId: 'Série',
  datesExclues: 'Dates exclues',
  seancesRamadan: 'Séances en grille Ramadan',
  auto: 'Surveillants automatiques',
};

const VALUE_LABELS: Record<string, string> = {
  accepte: 'accepté',
  refuse: 'refusé',
  en_attente: 'en attente',
  justifiee: 'justifiée',
  injustifiee: 'non justifiée',
  levee: 'levée',
  remplacement: 'remplacement',
  rattrapage: 'rattrapage',
  aucune: 'aucune',
  confirmee: 'confirmée',
  rejetee: 'rejetée',
  series: 'toute la série',
  single: 'cette séance',
  hebdomadaire: 'hebdomadaire',
  ponctuelle: 'ponctuelle',
};

/** « SEANCE_DEPLACEE » → « Séance déplacée » (repli lisible pour les codes d'action). */
export function auditActionLabel(code: string): string {
  const text = code.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'oui' : 'non';
  if (typeof value === 'number') {
    if (key === 'tauxInjustifie' || ((key === 'seuil' || key.endsWith('Seuil')) && value > 0 && value < 1)) return `${Math.round(value * 100)} %`;
    return String(value);
  }
  if (typeof value === 'string') return VALUE_LABELS[value] || value;
  if (Array.isArray(value)) {
    return value
      .map((v) => (typeof v === 'object' && v ? formatObject(v as Record<string, unknown>) : formatValue(key, v)))
      .filter(Boolean)
      .join(', ');
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('debut' in obj && 'fin' in obj && Object.keys(obj).length === 2) return `${obj.debut}–${obj.fin}`;
    return formatObject(obj);
  }
  return String(value);
}

function formatObject(obj: Record<string, unknown>): string {
  if ('message' in obj && typeof obj.message === 'string') return obj.message;
  return Object.entries(obj)
    .map(([k, v]) => {
      const text = formatValue(k, v);
      return text ? `${KEY_LABELS[k] || k} : ${text}` : '';
    })
    .filter(Boolean)
    .join(' · ');
}

/** Détails d'une entrée du journal, en paires « libellé : valeur » au lieu de JSON brut. */
export function AuditDetails({ metadata, compact = false }: { metadata?: Record<string, unknown>; compact?: boolean }) {
  const { tr } = useI18n();
  const entries = Object.entries(metadata || [])
    .map(([key, value]) => ({ key, label: KEY_LABELS[key] || key, text: formatValue(key, value) }))
    .filter((e) => e.text);
  if (!entries.length) return <Typography variant="caption" color="text.secondary">—</Typography>;
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        columnGap: 1,
        rowGap: 0.25,
        fontSize: compact ? '0.75rem' : '0.8rem',
        color: 'text.secondary',
      }}
    >
      {entries.map((e) => (
        <Box key={e.key} sx={{ display: 'contents' }}>
          <Box component="dt" sx={{ fontWeight: 600, color: 'text.primary', whiteSpace: 'nowrap' }}>{tr(e.label)}</Box>
          <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{e.text}</Box>
        </Box>
      ))}
    </Box>
  );
}
