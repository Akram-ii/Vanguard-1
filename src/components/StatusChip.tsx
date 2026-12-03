import Chip from '@mui/material/Chip';

const MAP: Record<string, { label: string; color: 'success' | 'warning' | 'error' | 'info' | 'default' }> = {
  brouillon: { label: 'Brouillon', color: 'warning' },
  publiee: { label: 'Publiée', color: 'success' },
  rattrapage: { label: 'Rattrapage', color: 'info' },
  annulee: { label: 'Annulée', color: 'error' },
  present: { label: 'Présent', color: 'success' },
  absent: { label: 'Absent', color: 'error' },
  en_attente: { label: 'En attente', color: 'warning' },
  accepte: { label: 'Accepté', color: 'success' },
  refuse: { label: 'Refusé', color: 'error' },
};

export function StatusChip({ value, size = 'small' }: { value: string; size?: 'small' | 'medium' }) {
  const entry = MAP[value] || { label: value, color: 'default' as const };
  return <Chip label={entry.label} color={entry.color} size={size} variant="outlined" />;
}
