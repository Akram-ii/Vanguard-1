import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { Link as RouterLink } from 'react-router-dom';
import type { AbsenceDashboard, Justification, Role } from '../../shared/types';
import { apiFetch } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { SessionCard } from '../components/SessionCard';
import { useSessions } from '../hooks/useSessions';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { todayIso } from '../utils/date';

const ROLE_DESCRIPTION: Record<Role, string> = {
  A1: 'Vous consultez votre emploi du temps, vos absences et vos ressources. Aucune note n’est saisie ici.',
  A2: 'Vous faites l’appel, déposez des ressources et suivez vos séances. Les notes restent sur PROGRES.',
  A3: 'Vous consultez l’organisation logistique et l’emploi du temps en lecture seule.',
  N1: 'Vous construisez et publiez l’emploi du temps de votre département et validez les justificatifs.',
  N2: 'Vous supervisez les indicateurs de la faculté en lecture seule.',
  N3: 'Vous bénéficiez d’une vue globale en lecture seule.',
};

export function DashboardPage() {
  const { role, profile, claims, user } = useAuth();
  const { sessions, loading: sessionsLoading } = useSessions();
  const [absences, setAbsences] = useState<AbsenceDashboard | null>(null);
  const [pending, setPending] = useState<Justification[]>([]);

  const loadDashboard = useCallback(() => {
    if (!role || !user) return;
    if (role === 'A1') {
      apiFetch<AbsenceDashboard>('/me/absences')
        .then((data) => setAbsences(data))
        .catch(() => undefined);
    }
    if (role === 'N1' || role === 'N2' || role === 'N3') {
      apiFetch<Justification[]>('/justifications?statut=en_attente')
        .then((data) => setPending(data))
        .catch(() => undefined);
    }
  }, [role, user]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useRealtimeTableSync(
    ['presences', 'justificatifs', 'seances', 'modules'],
    loadDashboard,
    Boolean(role && user),
  );

  const upcoming = useMemo(() => {
    const today = todayIso();
    return sessions
      .filter((session) => session.jour >= today)
      .sort((a, b) => a.jour.localeCompare(b.jour) || a.creneau.debut.localeCompare(b.creneau.debut))
      .slice(0, 3);
  }, [sessions]);

  const drafts = sessions.filter((session) => session.statut === 'brouillon').length;
  const maxRate = absences?.summaries.reduce(
    (highest, summary) => Math.max(highest, summary.tauxInjustifie),
    0,
  ) || 0;
  const alerts = absences?.summaries.filter((summary) => summary.alerte).length || 0;

  return (
    <>
      <PageHeader
        title={`Bonjour ${profile?.nom?.split(' ')[0] || 'à vous'}`}
        subtitle={ROLE_DESCRIPTION[role || 'A1']}
        actions={
          <>
            <Button component={RouterLink} to="/emploi-du-temps" variant="contained" startIcon={<CalendarMonthIcon />}>
              Emploi du temps
            </Button>
            {(role === 'A1' || role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') && (
              <Button component={RouterLink} to="/ressources" variant="outlined" startIcon={<FolderOpenIcon />}>
                Ressources
              </Button>
            )}
          </>
        }
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
          gap: 2,
          mb: 3,
        }}
      >
        <Card>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              Profil
            </Typography>
            <Typography variant="h3" sx={{ mt: 0.5 }}>
              {role}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {claims?.departement || 'Périmètre global'}
            </Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              Séances visibles
            </Typography>
            <Typography variant="h3" sx={{ mt: 0.5 }}>
              {sessionsLoading ? '…' : sessions.length}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {drafts > 0 ? `${drafts} brouillon(s) à publier` : 'Aucun brouillon en attente'}
            </Typography>
          </CardContent>
        </Card>
        {role === 'A1' ? (
          <>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Taux d’absence injustifiée max.
                </Typography>
                <Typography variant="h3" sx={{ mt: 0.5 }}>
                  {Math.round(maxRate * 100)} %
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, maxRate * 100)}
                  color={alerts > 0 ? 'error' : maxRate > 0.15 ? 'warning' : 'success'}
                  sx={{ mt: 1, height: 8, borderRadius: 4 }}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Module(s) en alerte
                </Typography>
                <Typography variant="h3" sx={{ mt: 0.5 }}>
                  {alerts}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Seuil calculé sur les absences injustifiées.
                </Typography>
              </CardContent>
            </Card>
          </>
        ) : role === 'A2' ? (
          <>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Prochaine séance
                </Typography>
                <Typography variant="h3" sx={{ mt: 0.5 }}>
                  {upcoming[0]?.creneau.debut || '—'}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {upcoming[0]?.moduleIntitule || 'Aucune séance à venir'}
                </Typography>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Action rapide
                </Typography>
                {upcoming[0] ? (
                  <Button
                    component={RouterLink}
                    to={`/seances/${upcoming[0].id}/appel`}
                    variant="contained"
                    sx={{ mt: 1 }}
                    fullWidth
                  >
                    Appel de la séance
                  </Button>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Aucune séance à venir.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Justificatifs en attente
                </Typography>
                <Typography variant="h3" sx={{ mt: 0.5 }}>
                  {pending.length}
                </Typography>
                <Button component={RouterLink} to="/justificatifs" size="small" sx={{ mt: 1, px: 0 }} endIcon={<ArrowForwardIcon />}>
                  Ouvrir la file
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="caption" color="text.secondary">
                  Rôle et périmètre
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  <Chip label={role || ''} color="primary" size="small" />
                  <Chip label={claims?.departement || 'Global'} size="small" variant="outlined" />
                  <Chip label={claims?.faculte || 'Toutes facultés'} size="small" variant="outlined" />
                </Stack>
              </CardContent>
            </Card>
          </>
        )}
      </Box>

      {(role === 'N1' || role === 'N2' || role === 'N3') && pending.length > 0 && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button component={RouterLink} to="/justificatifs" color="inherit" size="small" startIcon={<FactCheckIcon />}>
              Traiter
            </Button>
          }
        >
          {pending.length} justificatif(s) attendent une décision.
        </Alert>
      )}

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="h2">Prochaines séances</Typography>
        <Button component={RouterLink} to="/emploi-du-temps" endIcon={<ArrowForwardIcon />}>
          Tout voir
        </Button>
      </Stack>
      {upcoming.length === 0 ? (
        <Alert severity="info">Aucune séance à venir dans votre périmètre.</Alert>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {upcoming.map((session) => (
            <SessionCard key={session.id} session={session} role={role || 'A1'} />
          ))}
        </Box>
      )}

      <Alert severity="success" sx={{ mt: 4 }}>
        Ce module ne permet aucune saisie de notes : les résultats restent exclusivement dans
        PROGRES.
      </Alert>
    </>
  );
}
