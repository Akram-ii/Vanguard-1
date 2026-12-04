import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import CheckIcon from '@mui/icons-material/Check';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import PublishIcon from '@mui/icons-material/Publish';
import type {
  Group,
  RattrapageRequest,
  Room,
  Session,
  SystemResilienceStatus,
  TimeSlot,
} from '../../shared/types';
import {
  buildSectionsCatalog,
  getWeekdayFromIso,
  STUDY_WEEKDAYS,
} from '../../shared/timetable';
import { apiFetch, ApiError } from '../api';
import html2pdf from 'html2pdf.js';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { SessionCard } from '../components/SessionCard';
import { TimetableCalendar } from '../components/TimetableCalendar';
import { SessionDialog } from '../components/SessionDialog';
import { StatusChip } from '../components/StatusChip';
import { WorkflowTimeline } from '../components/WorkflowTimeline';
import { SEMESTER } from '../constants';
import { brand } from '../theme';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { useSessions } from '../hooks/useSessions';
import {
  addDays,
  formatLongDate,
  isStudyDayIso,
  isoDate,
  nextStudyDayIso,
  studyWeekStart,
  weekLabel,
} from '../utils/date';
import { downloadTimetableIcs } from '../utils/export';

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

async function buildTimetableTableHtml(sessions: Session[]): Promise<string> {
  const sorted = [...sessions].sort((a, b) => {
    if (a.jour !== b.jour) return a.jour.localeCompare(b.jour);
    return a.creneau.debut.localeCompare(b.creneau.debut);
  });

  const header = ['Date', 'Créneau', 'Module', 'Type', 'Section / Groupe', 'Enseignant', 'Salle', 'Statut'];
  const rows = sorted.map((s) => [
    s.jour,
    `${s.creneau.debut} – ${s.creneau.fin}`,
    s.moduleIntitule,
    s.type,
    s.groupeLibelle,
    s.enseignantNom,
    s.salleLibelle,
    s.statut,
  ]);

  const thead = `<thead style="background:${brand.navy};"><tr>${header
    .map((h) => `<th style="padding:8px;border:1px solid #d8e1ec;color:#ffffff;font-weight:700;">${h}</th>`)
    .join('')}</tr></thead>`;
  const bodyRows = rows
    .map(
      (row, index) =>
        `<tr style="background:${index % 2 === 0 ? '#ffffff' : '#f3f6fa'}">${
          row.map((cell) => `<td style="padding:8px;border:1px solid #e2e8f0;">${cell}</td>`).join('')
        }</tr>`,
    )
    .join('');
  const tbody = `<tbody>${bodyRows}</tbody>`;
  const table = `<table border="0" style="width:100%;border-collapse:collapse;font-size:11px;">${thead}${tbody}</table>`;

  const firstJour = sorted[0]?.jour || '';
  const lastJour = sorted[sorted.length - 1]?.jour || '';
  const title = `<div style="font-family:Arial,Helvetica,sans-serif;padding:4px 0 12px;">
    <h2 style="font-size:16px;color:${brand.navy};margin:0 0 4px;">Emploi du Temps — Semestre 2026/2027</h2>
    <p style="font-size:11px;color:#52647a;margin:0;">Période concernée : ${firstJour} → ${lastJour} · ${sorted.length} séance(s)</p>
  </div>`;

  return `${title}${table}`;
}

async function downloadTimetablePdf(sessions: Session[]): Promise<void> {
  const container = document.createElement('div');
  container.innerHTML = await buildTimetableTableHtml(sessions);
  document.body.appendChild(container);

  try {
    await html2pdf()
      .set({
        margin: 10,
        filename: 'emploi-du-temps-semaine.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(container)
      .save();
  } finally {
    container.remove();
  }
}

export function TimetablePage() {
  const { role } = useAuth();
  const { sessions, loading, error, refetch } = useSessions();
  const [view, setView] = useState<'semaine' | 'semestre'>('semaine');
  const [weekStart, setWeekStart] = useState(() => studyWeekStart(new Date()));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    message: string;
    severity: 'success' | 'error' | 'warning';
  } | null>(null);

  const [rattrapages, setRattrapages] = useState<RattrapageRequest[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>('all');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('all');
  const [resilience, setResilience] = useState<SystemResilienceStatus>({
    r13Degraded: false,
    progresDegraded: false,
  });

  const [rattTarget, setRattTarget] = useState<Session | null>(null);
  const [rattJour, setRattJour] = useState('');
  const [rattDebut, setRattDebut] = useState('14:00');
  const [rattFin, setRattFin] = useState('15:30');
  const [rattSalle, setRattSalle] = useState('A101');
  const [rattMotif, setRattMotif] = useState('');
  const [rattSubmitting, setRattSubmitting] = useState(false);
  const [rattError, setRattError] = useState<string | null>(null);
  const [rattConflicts, setRattConflicts] = useState<{ message: string }[]>([]);

  const loadExtras = useCallback(async () => {
    try {
      const [rattList, resStatus, catalog] = await Promise.all([
        apiFetch<RattrapageRequest[]>('/rattrapages'),
        apiFetch<SystemResilienceStatus>('/mock/resilience'),
        apiFetch<{ rooms: Room[]; groups: Group[] }>('/catalog'),
      ]);
      setRattrapages(rattList);
      setResilience(resStatus);
      setRooms(catalog.rooms || []);
      setGroups(catalog.groups || []);
    } catch {
      // Keep page functional even if auxiliary data fails.
    }
  }, []);

  useEffect(() => {
    void loadExtras();
  }, [loadExtras]);

  useRealtimeTableSync(['seances', 'audit_logs'], () => {
    void loadExtras();
  });

  const sections = useMemo(() => buildSectionsCatalog(groups), [groups]);
  const activeSection = useMemo(
    () => sections.find((s) => s.key === selectedSectionKey) || null,
    [sections, selectedSectionKey],
  );
  const availableGroups = useMemo(
    () => (activeSection ? activeSection.groups : groups),
    [activeSection, groups],
  );

  const handleMoveSession = useCallback(
    async (session: Session, jour: string, creneau: TimeSlot) => {
      try {
        const payload = {
          moduleId: session.moduleId,
          type: session.type,
          groupeId: session.type === 'CM' ? '' : session.groupeId,
          sectionKey: session.sectionKey,
          enseignantId: session.enseignantId,
          salleCode: session.salleCode,
          jour,
          creneau: { debut: creneau.debut, fin: creneau.fin },
          semestre: session.semestre,
          scope: session.isWeekly ? 'series' : 'single',
        };
        await apiFetch(`/sessions/${session.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        refetch();
        setSnackbar({
          message: session.isWeekly
            ? 'Créneau hebdomadaire déplacé pour toute la série.'
            : 'Séance déplacée avec succès.',
          severity: 'success',
        });
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Impossible de déplacer la séance.';
        setSnackbar({ message, severity: 'error' });
      }
    },
    [refetch],
  );

  const handleConfirmDeleteDraft = useCallback(
    async (scope: 'single' | 'series') => {
      if (!deleteTarget) return;
      setDeleting(true);
      try {
        const result = await apiFetch<{ deleted: number }>(
          `/sessions/${deleteTarget.id}?scope=${scope}`,
          { method: 'DELETE' },
        );
        setDeleteTarget(null);
        refetch();
        setSnackbar({
          message:
            result.deleted > 1
              ? `${result.deleted} séances en brouillon supprimées.`
              : 'Brouillon supprimé.',
          severity: 'success',
        });
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Suppression impossible.';
        setSnackbar({ message, severity: 'error' });
      } finally {
        setDeleting(false);
      }
    },
    [deleteTarget, refetch],
  );

  const regularDrafts = sessions.filter(
    (session) => session.statut === 'brouillon' && !session.replacesSeanceId,
  );
  const draftCount = regularDrafts.length;
  const draftSlotCount = useMemo(() => {
    const keys = new Set(
      regularDrafts.map((s) => (s.seriesId ? `series:${s.seriesId}` : s.id)),
    );
    return keys.size;
  }, [regularDrafts]);

  const visibleSessions = useMemo(
    () =>
      sessions.filter(
        (session) => !(session.statut === 'brouillon' && session.replacesSeanceId),
      ),
    [sessions],
  );

  const scopedSessions = useMemo(() => {
    return visibleSessions.filter((session) => {
      if (selectedSectionKey !== 'all') {
        const matchesSection =
          session.sectionKey === selectedSectionKey ||
          activeSection?.groups.some((g) => g.id === session.groupeId);
        if (!matchesSection) return false;
      }
      if (selectedGroupId !== 'all') {
        const groupObj = groups.find((g) => g.id === selectedGroupId);
        const matchesGroup = session.groupeId === selectedGroupId;
        const matchesSectionCm =
          session.type === 'CM' &&
          (session.sectionGroupIds?.includes(selectedGroupId) ||
            (groupObj && session.section === groupObj.section && session.departement === groupObj.departement));
        if (!matchesGroup && !matchesSectionCm) return false;
      }
      return true;
    });
  }, [visibleSessions, selectedSectionKey, selectedGroupId, activeSection, groups]);

  const filtered = useMemo(() => {
    if (view === 'semestre') return scopedSessions;
    const start = isoDate(weekStart);
    const end = isoDate(addDays(weekStart, 4));
    return scopedSessions.filter((session) => session.jour >= start && session.jour <= end);
  }, [scopedSessions, view, weekStart]);

  const grouped = useMemo(() => groupByDay(filtered), [filtered]);
  // Study days: Sunday (0) through Thursday (4) — no Friday or Saturday.
  const days = useMemo(
    () => Array.from({ length: 5 }, (_, index) => isoDate(addDays(weekStart, index))),
    [weekStart],
  );

  const weeklyTemplateByDay = useMemo(() => {
    const bySeries = new Map<string, { representative: Session; count: number }>();
    for (const s of scopedSessions) {
      if (!s.seriesId) continue;
      const existing = bySeries.get(s.seriesId);
      if (!existing) {
        bySeries.set(s.seriesId, { representative: s, count: 1 });
      } else {
        existing.count += 1;
        if (s.jour < existing.representative.jour) {
          existing.representative = s;
        }
      }
    }
    const byWeekday = new Map<number, { representative: Session; count: number }[]>();
    for (const item of bySeries.values()) {
      const wd = getWeekdayFromIso(item.representative.jour);
      const list = byWeekday.get(wd) || [];
      list.push(item);
      byWeekday.set(wd, list);
    }
    for (const list of byWeekday.values()) {
      list.sort((a, b) =>
        a.representative.creneau.debut.localeCompare(b.representative.creneau.debut),
      );
    }
    return byWeekday;
  }, [scopedSessions]);

  const punctualSessionsByDay = useMemo(() => {
    const punctual = scopedSessions.filter((s) => !s.seriesId);
    return groupByDay(punctual);
  }, [scopedSessions]);

  const w1Steps = useMemo(() => {
    const latestCreated = visibleSessions
      .map((s) => s.createdAt)
      .filter(Boolean)
      .sort()
      .pop();
    const published = visibleSessions.filter(
      (s) => s.statut === 'publiee' || s.statut === 'rattrapage',
    );
    const latestPublished = published
      .map((s) => s.publishedAt)
      .filter(Boolean)
      .sort()
      .pop();

    const step1Done = visibleSessions.length > 0;
    const step2Done = published.length > 0 && draftCount === 0;
    const step2Current = draftCount > 0;

    return [
      {
        label: 'Saisie N1 & contrôle conflits / R13',
        status: (step1Done ? 'done' : 'current') as 'done' | 'current',
        timestamp: latestCreated,
        detail: `${visibleSessions.length} séance(s) saisies`,
      },
      {
        label: 'Validation & verrouillage N1',
        status: (step2Done ? 'done' : step2Current ? 'current' : 'upcoming') as
          | 'done'
          | 'current'
          | 'upcoming',
        timestamp: latestPublished,
        detail:
          draftCount > 0
            ? `${draftSlotCount} créneau(x) en brouillon (${draftCount} séance(s))`
            : `${published.length} séance(s) publiée(s) et verrouillée(s)`,
      },
      {
        label: 'Notifications & vues personnalisées',
        status: (published.length > 0 ? 'done' : 'upcoming') as 'done' | 'upcoming',
        timestamp: latestPublished,
        detail: 'Étudiants et enseignants notifiés en temps réel',
      },
    ];
  }, [visibleSessions, draftCount, draftSlotCount]);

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
      refetch();
      await loadExtras();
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

  function openRattrapageDialog(session: Session) {
    setRattTarget(session);
    setRattJour(nextStudyDayIso(session.jour));
    setRattDebut('14:00');
    setRattFin('15:30');
    setRattSalle(session.salleCode || rooms.find((r) => r.statut === 'disponible')?.code || 'A101');
    setRattMotif('');
    setRattError(null);
    setRattConflicts([]);
  }

  const rattStudyDayInvalid = Boolean(rattJour && !isStudyDayIso(rattJour));

  async function submitRattrapage(event: FormEvent) {
    event.preventDefault();
    if (!rattTarget) return;
    if (!isStudyDayIso(rattJour)) {
      setRattError('Les rattrapages doivent être programmés du dimanche au jeudi.');
      return;
    }
    setRattSubmitting(true);
    setRattError(null);
    setRattConflicts([]);
    try {
      await apiFetch(`/sessions/${rattTarget.id}/rattrapage`, {
        method: 'POST',
        body: JSON.stringify({
          jour: rattJour,
          creneau: { debut: rattDebut, fin: rattFin },
          salleCode: rattSalle,
          motif: rattMotif,
        }),
      });
      setRattTarget(null);
      setSnackbar({
        message: 'Demande de rattrapage transmise au chef de département (N1).',
        severity: 'success',
      });
      await loadExtras();
    } catch (err) {
      if (err instanceof ApiError) {
        setRattError(err.message);
        const details = err.details as { conflicts?: { message: string }[] } | undefined;
        setRattConflicts(details?.conflicts || []);
      } else {
        setRattError(err instanceof Error ? err.message : 'Proposition impossible.');
      }
    } finally {
      setRattSubmitting(false);
    }
  }

  async function decideRatt(id: string, decision: 'confirmee' | 'refusee') {
    try {
      await apiFetch(`/rattrapages/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          motif: decision === 'confirmee' ? 'Validé par N1' : 'Créneau refusé par N1',
        }),
      });
      setSnackbar({
        message:
          decision === 'confirmee'
            ? 'Rattrapage confirmé, séance publiée et utilisateurs notifiés.'
            : 'Proposition de rattrapage refusée.',
        severity: decision === 'confirmee' ? 'success' : 'warning',
      });
      refetch();
      await loadExtras();
    } catch (err) {
      setSnackbar({
        message: err instanceof Error ? err.message : 'Décision impossible.',
        severity: 'error',
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Emploi du temps"
        subtitle="Semestre 1 — 2026/2027 · Dimanche à Jeudi · Section (CM) & Groupe (TD/TP)"
        eyebrow="Emploi du temps · M1"
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap className="no-print">
            <ToggleButtonGroup
              size="small"
              exclusive
              value={view}
              onChange={(_event, value: 'semaine' | 'semestre' | null) => value && setView(value)}
            >
              <ToggleButton value="semaine">Semaine</ToggleButton>
              <ToggleButton value="semestre">Semestre</ToggleButton>
            </ToggleButtonGroup>
            <Button
              variant="outlined"
              size="small"
              startIcon={<CalendarTodayIcon />}
              onClick={() => downloadTimetableIcs(scopedSessions)}
              disabled={scopedSessions.length === 0}
            >
              Export iCal (.ics)
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<PictureAsPdfIcon />}
              onClick={() => void downloadTimetablePdf(filtered)}
              disabled={filtered.length === 0}
            >
              Télécharger PDF (.pdf)
            </Button>
            {role === 'N1' && (
              <>
                <Button
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => {
                    setEditingSession(null);
                    setDialogOpen(true);
                  }}
                >
                  Nouvelle séance
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PublishIcon />}
                  onClick={() => void publish()}
                  disabled={publishing || draftCount === 0}
                >
                  {publishing
                    ? 'Publication…'
                    : `Publier${draftSlotCount ? ` (${draftSlotCount})` : ''}`}
                </Button>
              </>
            )}
          </Stack>
        }
      />

      {resilience.r13Degraded && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Mode dégradé actif : le service externe R13 Salles ne répond pas. La disponibilité est
          vérifiée sur le cache local avec traçabilité.
        </Alert>
      )}

      <Box sx={{ mb: 2 }}>
        <WorkflowTimeline title="Workflow W1 — Publication et verrouillage de l’EDT" steps={w1Steps} />
      </Box>

      {role === 'N1' && draftCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {draftSlotCount} créneau(x) en brouillon ({draftCount} séance(s) au total). La publication
          est bloquée si un conflit subsiste.
        </Alert>
      )}
      {role === 'N1' && (
        <Alert severity="info" sx={{ mb: 2 }} className="no-print">
          Les séances publiées sont verrouillées : toute modification ponctuelle passe par une
          demande de rattrapage ou de remplacement.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {sections.length > 0 && (
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ mb: 2 }}
          className="no-print"
        >
          <TextField
            select
            size="small"
            label="Filtrer par section"
            value={selectedSectionKey}
            onChange={(e) => {
              const nextKey = e.target.value;
              setSelectedSectionKey(nextKey);
              setSelectedGroupId('all');
            }}
            sx={{ minWidth: { xs: '100%', sm: 260 } }}
          >
            <MenuItem value="all">Toutes les sections</MenuItem>
            {sections.map((sec) => (
              <MenuItem key={sec.key} value={sec.key}>
                {sec.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Filtrer par groupe"
            value={selectedGroupId}
            onChange={(e) => setSelectedGroupId(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 260 } }}
          >
            <MenuItem value="all">Tous les groupes (CM section + TD/TP)</MenuItem>
            {availableGroups.map((group) => (
              <MenuItem key={group.id} value={group.id}>
                {group.libelle}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      )}

      {view === 'semaine' && (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          useFlexGap
          flexWrap="wrap"
          sx={{ mb: 2, rowGap: 1 }}
          className="no-print"
        >
          <Button
            size="small"
            aria-label="Semaine précédente"
            startIcon={<ChevronLeftIcon />}
            onClick={() => setWeekStart((date) => addDays(date, -7))}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              Précédente
            </Box>
          </Button>
          <Chip label={`${weekLabel(weekStart)} (Dim–Jeu)`} />
          <Button
            size="small"
            aria-label="Semaine suivante"
            endIcon={<ChevronRightIcon />}
            onClick={() => setWeekStart((date) => addDays(date, 7))}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              Suivante
            </Box>
          </Button>
          <Box sx={{ flex: { xs: '0 0 0', sm: 1 } }} />
          <Button
            size="small"
            variant="outlined"
            onClick={() => setWeekStart(studyWeekStart(new Date()))}
            sx={{ ml: { xs: 'auto', sm: 0 } }}
          >
            Semaine actuelle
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
        <TimetableCalendar
          days={days}
          sessions={filtered}
          role={role || 'A1'}
          canEdit={role === 'N1'}
          onEditDraft={(session) => {
            setEditingSession(session);
            setDialogOpen(true);
          }}
          onDeleteDraft={(session) => setDeleteTarget(session)}
          onProposeRattrapage={openRattrapageDialog}
          onMoveSession={handleMoveSession}
        />
      ) : (
        <Stack spacing={4}>
          {weeklyTemplateByDay.size > 0 && (
            <Box>
              <Typography variant="h2" sx={{ mb: 2 }}>
                Emploi du temps hebdomadaire (Semestre)
              </Typography>
              <Stack spacing={3}>
                {STUDY_WEEKDAYS.filter((wd) => weeklyTemplateByDay.has(wd.value)).map((wd) => {
                  const items = weeklyTemplateByDay.get(wd.value) || [];
                  return (
                    <Box key={wd.value}>
                      <Typography variant="h3" sx={{ mb: 1 }}>
                        {wd.label}
                      </Typography>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: {
                            xs: '1fr',
                            sm: 'repeat(2, minmax(0, 1fr))',
                            xl: 'repeat(3, minmax(0, 1fr))',
                          },
                          gap: 2,
                        }}
                      >
                        {items.map(({ representative, count }) => (
                          <SessionCard
                            key={representative.seriesId || representative.id}
                            session={representative}
                            weeklyCount={count}
                            role={role || 'A1'}
                            onEditDraft={(s) => {
                              setEditingSession(s);
                              setDialogOpen(true);
                            }}
                            onDeleteDraft={(s) => setDeleteTarget(s)}
                            onProposeRattrapage={openRattrapageDialog}
                          />
                        ))}
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          )}

          {punctualSessionsByDay.size > 0 && (
            <Box>
              <Typography variant="h2" sx={{ mb: 2 }}>
                Séances ponctuelles &amp; rattrapages
              </Typography>
              <Stack spacing={3}>
                {[...punctualSessionsByDay.entries()].map(([day, list]) => (
                  <Box key={day}>
                    <Typography variant="h3" sx={{ mb: 1, textTransform: 'capitalize' }}>
                      {formatLongDate(day)}
                    </Typography>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                          xs: '1fr',
                          sm: 'repeat(2, minmax(0, 1fr))',
                          xl: 'repeat(3, minmax(0, 1fr))',
                        },
                        gap: 2,
                      }}
                    >
                      {list.map((session) => (
                        <SessionCard
                          key={session.id}
                          session={session}
                          role={role || 'A1'}
                          onEditDraft={(s) => {
                            setEditingSession(s);
                            setDialogOpen(true);
                          }}
                          onDeleteDraft={(s) => setDeleteTarget(s)}
                          onProposeRattrapage={openRattrapageDialog}
                        />
                      ))}
                    </Box>
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      )}

      {rattrapages.length > 0 && (
        <Box sx={{ mt: 4 }} className="no-print">
          <Typography variant="h2" sx={{ mb: 2 }}>
            Demandes de rattrapage et remplacement (Workflow W4)
          </Typography>
          <Stack spacing={2}>
            {rattrapages.map((item) => (
              <Card key={item.id}>
                <CardContent>
                  <Stack spacing={1.5}>
                    <Stack
                      direction={{ xs: 'column', md: 'row' }}
                      justifyContent="space-between"
                      spacing={1}
                      alignItems={{ xs: 'flex-start', md: 'center' }}
                    >
                      <Box>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="h3">
                            {item.moduleIntitule} · {item.groupeLibelle}
                          </Typography>
                          <StatusChip
                            value={
                              item.statut === 'confirmee'
                                ? 'rattrapage'
                                : item.statut === 'refusee'
                                  ? 'refuse'
                                  : 'en_attente'
                            }
                          />
                        </Stack>
                        <Typography variant="body2" color="text.secondary">
                          {item.enseignantNom} · Créneau proposé : {formatLongDate(item.jour)} ({item.creneau.debut}–{item.creneau.fin}) · {item.salleLibelle}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Motif : {item.motif}
                        </Typography>
                      </Box>
                      {role === 'N1' && item.statut === 'en_attente' && (
                        <Stack direction="row" spacing={1}>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={<CheckIcon />}
                            onClick={() => void decideRatt(item.id, 'confirmee')}
                          >
                            Confirmer
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            startIcon={<CloseIcon />}
                            onClick={() => void decideRatt(item.id, 'refusee')}
                          >
                            Refuser
                          </Button>
                        </Stack>
                      )}
                    </Stack>
                    <WorkflowTimeline
                      steps={[
                        {
                          label: 'Absence signalée & créneau proposé',
                          status: 'done',
                          timestamp: item.createdAt,
                        },
                        {
                          label: 'Vérification conflits/R13 & validation N1',
                          status:
                            item.statut === 'confirmee'
                              ? 'done'
                              : item.statut === 'refusee'
                                ? 'error'
                                : 'current',
                          timestamp: item.decidedAt,
                          detail: item.decisionMotif,
                        },
                        {
                          label: 'Notifications & publication EDT',
                          status: item.statut === 'confirmee' ? 'done' : 'upcoming',
                          timestamp: item.statut === 'confirmee' ? item.decidedAt : null,
                        },
                      ]}
                    />
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        </Box>
      )}

      <SessionDialog
        open={dialogOpen}
        editingSession={editingSession}
        defaultWeekStart={isoDate(weekStart)}
        defaultSectionKey={selectedSectionKey !== 'all' ? selectedSectionKey : undefined}
        defaultGroupId={selectedGroupId !== 'all' ? selectedGroupId : undefined}
        onClose={() => {
          setDialogOpen(false);
          setEditingSession(null);
        }}
        onDeleteDraft={(session) => setDeleteTarget(session)}
        onCreated={(mode) => {
          refetch();
          setSnackbar({
            message:
              mode === 'edit'
                ? 'Brouillon mis à jour.'
                : 'Brouillon créé. Publiez l’EDT pour le rendre visible.',
            severity: 'success',
          });
        }}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Supprimer le brouillon</DialogTitle>
        <DialogContent>
          {deleteTarget && (
            <Stack spacing={1.5} sx={{ mt: 0.5 }}>
              <Typography variant="body2">
                Voulez-vous supprimer le brouillon{' '}
                <strong>{deleteTarget.moduleIntitule}</strong> ({deleteTarget.type} ·{' '}
                {deleteTarget.groupeLibelle}) du{' '}
                <span style={{ textTransform: 'capitalize' }}>
                  {formatLongDate(deleteTarget.jour)}
                </span>{' '}
                ({deleteTarget.creneau.debut}–{deleteTarget.creneau.fin}) ?
              </Typography>
              {deleteTarget.isWeekly && (
                <Alert severity="info">
                  Cette séance fait partie d’un créneau hebdomadaire du semestre. Vous pouvez
                  supprimer toute la série ou uniquement cette date.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Annuler
          </Button>
          {deleteTarget?.isWeekly ? (
            <>
              <Button
                variant="outlined"
                color="error"
                startIcon={<DeleteOutlineIcon />}
                disabled={deleting}
                onClick={() => void handleConfirmDeleteDraft('single')}
              >
                Uniquement cette date
              </Button>
              <Button
                variant="contained"
                color="error"
                startIcon={<DeleteOutlineIcon />}
                disabled={deleting}
                onClick={() => void handleConfirmDeleteDraft('series')}
              >
                Toute la série
              </Button>
            </>
          ) : (
            <Button
              variant="contained"
              color="error"
              startIcon={<DeleteOutlineIcon />}
              disabled={deleting}
              onClick={() => void handleConfirmDeleteDraft('single')}
            >
              {deleting ? 'Suppression…' : 'Supprimer'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(rattTarget)} onClose={() => setRattTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>Signaler une absence &amp; proposer un rattrapage</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={submitRattrapage} sx={{ mt: 1 }}>
            {rattTarget && (
              <Alert severity="info">
                Séance remplacée : {rattTarget.moduleIntitule} ({rattTarget.groupeLibelle}) du{' '}
                {formatLongDate(rattTarget.jour)}
              </Alert>
            )}
            {rattError && <Alert severity="error">{rattError}</Alert>}
            {rattStudyDayInvalid && (
              <Alert severity="warning">
                Les séances ne peuvent avoir lieu que du dimanche au jeudi (vendredi et samedi
                exclus).
              </Alert>
            )}
            {rattConflicts.length > 0 && (
              <Alert severity="warning">
                {rattConflicts.map((c, idx) => (
                  <div key={idx}>{c.message}</div>
                ))}
              </Alert>
            )}
            <TextField
              label="Date de rattrapage (dimanche à jeudi)"
              type="date"
              value={rattJour}
              onChange={(e) => setRattJour(e.target.value)}
              InputLabelProps={{ shrink: true }}
              error={rattStudyDayInvalid}
              required
              fullWidth
            />
            <Stack direction="row" spacing={2}>
              <TextField
                label="Début"
                type="time"
                value={rattDebut}
                onChange={(e) => setRattDebut(e.target.value)}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
              />
              <TextField
                label="Fin"
                type="time"
                value={rattFin}
                onChange={(e) => setRattFin(e.target.value)}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
              />
            </Stack>
            <TextField
              select
              label="Salle souhaitée (vérifiée R13)"
              value={rattSalle}
              onChange={(e) => setRattSalle(e.target.value)}
              required
              fullWidth
            >
              {rooms.map((room) => (
                <MenuItem key={room.code} value={room.code}>
                  {room.code} — {room.batiment}
                  {room.statut === 'maintenance' ? ' (maintenance)' : ''}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Motif d’absence / commentaire"
              value={rattMotif}
              onChange={(e) => setRattMotif(e.target.value)}
              placeholder="Ex. Mission scientifique — rattrapage proposé"
              multiline
              minRows={2}
              required
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setRattTarget(null)} disabled={rattSubmitting}>
                Annuler
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={rattSubmitting || rattStudyDayInvalid}
              >
                {rattSubmitting ? 'Envoi…' : 'Proposer le rattrapage'}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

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
