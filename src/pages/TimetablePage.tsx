import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PublishIcon from '@mui/icons-material/Publish';
import type { Session } from '../../shared/types';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { SessionCard } from '../components/SessionCard';
import { SessionDialog } from '../components/SessionDialog';
import { useSessions } from '../hooks/useSessions';
import { addDays, formatLongDate, formatMonth, isoDate, mondayOf, weekLabel } from '../utils/date';
import { SEMESTER } from '../constants';

function groupByDay(sessions: Session[]): Map<string, Session[]> {
  const map = new Map<string, Session[]>();
  for (const session of sessions) {
    const list = map.get(session.jour) || [];
    list.push(session);
    map.set(session.jour, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.creneau.debut.localeCompare(b.creneau.debut));
  }
  return map;
}

export function TimetablePage() {
  const { role } = useAuth();
  const { sessions, loading, error } = useSessions();
  const [view, setView] = useState<'semaine' | 'semestre'>('semaine');
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' | 'warning' } | null>(null);

  const draftCount = sessions.filter((session) => session.statut === 'brouillon').length;

  const filtered = useMemo(() => {
    if (view === 'semestre') return sessions;
    const start = isoDate(weekStart);
    const end = isoDate(addDays(weekStart, 6));
    return sessions.filter((session) => session.jour >= start && session.jour <= end);
  }, [sessions, view, weekStart]);

  const grouped = useMemo(() => groupByDay(filtered), [filtered]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => isoDate(addDays(weekStart, index))),
    [weekStart],
  );

  async function publish() {
    setPublishing(true);
    try {
      const result = await apiFetch<{ published: number }>('/timetable/publish', {
        method: 'POST',
        body: JSON.stringify({ semestre: SEMESTER }),
      });
      setSnackbar({
        message: `EDT publié et verrouillé : ${result.published} séance(s).`,
        severity: 'success',
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Publication impossible.';
      setSnackbar({ message, severity: 'error' });
    } finally {
      setPublishing(false);
    }
  }

  const semesterGroups = useMemo(() => {
    const byMonth = new Map<string, Map<string, Session[]>>();
    for (const [day, list] of grouped.entries()) {
      const month = formatMonth(day);
      const monthMap = byMonth.get(month) || new Map<string, Session[]>();
      monthMap.set(day, list);
      byMonth.set(month, monthMap);
    }
    return byMonth;
  }, [grouped]);

  return (
    <>
      <PageHeader
        title="Emploi du temps"
        subtitle="Semestre 1 — 2026/2027 · les brouillons sont invisibles au-delà du département"
        actions={
          <>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={view}
              onChange={(_event, value: 'semaine' | 'semestre' | null) => value && setView(value)}
            >
              <ToggleButton value="semaine">Semaine</ToggleButton>
              <ToggleButton value="semestre">Semestre</ToggleButton>
            </ToggleButtonGroup>
            {role === 'N1' && (
              <>
                <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setDialogOpen(true)}>
                  Nouvelle séance
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PublishIcon />}
                  onClick={() => void publish()}
                  disabled={publishing || draftCount === 0}
                >
                  {publishing ? 'Publication…' : `Publier${draftCount ? ` (${draftCount})` : ''}`}
                </Button>
              </>
            )}
          </>
        }
      />

      {role === 'N1' && draftCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {draftCount} séance(s) en brouillon. La publication est bloquée si un conflit subsiste.
        </Alert>
      )}
      {role === 'N1' && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Les séances publiées sont verrouillées : une modification passe par un rattrapage ou un
          remplacement lié.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {view === 'semaine' && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
          <Button size="small" startIcon={<ChevronLeftIcon />} onClick={() => setWeekStart((date) => addDays(date, -7))}>
            Précédente
          </Button>
          <Chip label={weekLabel(weekStart)} />
          <Button size="small" endIcon={<ChevronRightIcon />} onClick={() => setWeekStart((date) => addDays(date, 7))}>
            Suivante
          </Button>
          <Box sx={{ flex: 1 }} />
          <Button size="small" onClick={() => setWeekStart(mondayOf(new Date()))}>
            Aujourd’hui
          </Button>
        </Stack>
      )}

      {loading ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : filtered.length === 0 ? (
        <Alert severity="info">Aucune séance sur cette période.</Alert>
      ) : view === 'semaine' ? (
        <Stack spacing={3}>
          {days.map((day) => {
            const list = grouped.get(day) || [];
            return (
              <Box key={day}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                  <Typography variant="h3" sx={{ textTransform: 'capitalize' }}>
                    {formatLongDate(day)}
                  </Typography>
                  <Chip label={`${list.length} séance(s)`} size="small" />
                </Stack>
                {list.length === 0 ? (
                  <Typography color="text.secondary" variant="body2">
                    Pas de séance.
                  </Typography>
                ) : (
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' },
                      gap: 2,
                    }}
                  >
                    {list.map((session) => (
                      <SessionCard key={session.id} session={session} role={role || 'A1'} />
                    ))}
                  </Box>
                )}
              </Box>
            );
          })}
        </Stack>
      ) : (
        <Stack spacing={4}>
          {[...semesterGroups.entries()].map(([month, byDay]) => (
            <Box key={month}>
              <Typography variant="h2" sx={{ mb: 2, textTransform: 'capitalize' }}>
                {month}
              </Typography>
              <Stack spacing={3}>
                {[...byDay.entries()].map(([day, list]) => (
                  <Box key={day}>
                    <Typography variant="h3" sx={{ mb: 1, textTransform: 'capitalize' }}>
                      {formatLongDate(day)}
                    </Typography>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' },
                        gap: 2,
                      }}
                    >
                      {list.map((session) => (
                        <SessionCard key={session.id} session={session} role={role || 'A1'} />
                      ))}
                    </Box>
                  </Box>
                ))}
              </Stack>
            </Box>
          ))}
        </Stack>
      )}

      <SessionDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={() => setSnackbar({ message: 'Brouillon créé. Publiez l’EDT pour le rendre visible.', severity: 'success' })}
      />

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={6000}
        onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {snackbar ? (
          <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)} variant="filled">
            {snackbar.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}
