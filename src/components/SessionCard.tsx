import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import type { Role, Session } from '../../shared/types';
import { formatShortDate } from '../utils/date';
import { StatusChip } from './StatusChip';

export function SessionCard({ session, role }: { session: Session; role: Role }) {
  const canCall = role === 'A2' && session.statut !== 'annulee';
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, height: '100%' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>
            {formatShortDate(session.jour)}
          </Typography>
          <StatusChip value={session.statut} />
        </Stack>
        <Typography variant="h3">{session.moduleIntitule}</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Chip label={session.type} size="small" color="secondary" variant="outlined" />
          <Chip label={session.groupeLibelle} size="small" variant="outlined" />
        </Stack>
        <Stack spacing={0.75} sx={{ color: 'text.secondary', flex: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <AccessTimeIcon fontSize="small" />
            <Typography variant="body2">
              {session.creneau.debut} – {session.creneau.fin}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            <PersonOutlineIcon fontSize="small" />
            <Typography variant="body2">{session.enseignantNom}</Typography>
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            <PlaceOutlinedIcon fontSize="small" />
            <Typography variant="body2">{session.salleLibelle}</Typography>
          </Stack>
        </Stack>
        {canCall && (
          <Button
            component={RouterLink}
            to={`/seances/${session.id}/appel`}
            variant="outlined"
            size="small"
            fullWidth
          >
            Faire l’appel
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
