import { useCallback, useEffect, useState } from 'react';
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
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import GavelIcon from '@mui/icons-material/Gavel';
import PrintIcon from '@mui/icons-material/Print';
import SendIcon from '@mui/icons-material/Send';
import TuneIcon from '@mui/icons-material/Tune';
import type {
  ExclusionCandidate,
  ExclusionCase,
  Group,
  GroupAttendanceReport,
  Justification,
  Module,
} from '../../shared/types';
import { apiFetch, downloadWithAuth } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { WorkflowTimeline } from '../components/WorkflowTimeline';
import { ChartHeader, DonutChart, HorizontalBarChart, chartPalette } from '../components/charts';
import { brand } from '../theme';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { formatLongDate } from '../utils/date';

interface Catalog {
  modules: Module[];
  groups: Group[];
}

export function JustificationsPage() {
  const { role } = useAuth();
  const [tab, setTab] = useState(0);
  const [items, setItems] = useState<Justification[]>([]);
  const [catalog, setCatalog] = useState<Catalog>({ modules: [], groups: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Justification | null>(null);
  const [decision, setDecision] = useState<'accepte' | 'refuse'>('accepte');
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  // Thresholds (P-05)
  const [thresholds, setThresholds] = useState<Record<string, number>>({});
  const [savingThresholdId, setSavingThresholdId] = useState<string | null>(null);

  // Group report (P-06 / P-08)
  const [reportGroupId, setReportGroupId] = useState('');
  const [reportModuleId, setReportModuleId] = useState('');
  const [report, setReport] = useState<GroupAttendanceReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Exclusions (W3 / P-07)
  const [candidates, setCandidates] = useState<ExclusionCandidate[]>([]);
  const [cases, setCases] = useState<ExclusionCase[]>([]);
  const [proposeTarget, setProposeTarget] = useState<ExclusionCandidate | null>(null);
  const [avisN1, setAvisN1] = useState('');
  const [decideTarget, setDecideTarget] = useState<ExclusionCase | null>(null);
  const [exclDecision, setExclDecision] = useState<'confirmee' | 'rejetee'>('confirmee');
  const [motifN2, setMotifN2] = useState('');

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [justs, cat, excl] = await Promise.all([
        apiFetch<Justification[]>('/justifications'),
        apiFetch<Catalog>('/catalog'),
        apiFetch<{ candidates: ExclusionCandidate[]; cases: ExclusionCase[] }>('/exclusions'),
      ]);
      setItems(justs);
      setCatalog(cat);
      const nextThresholds: Record<string, number> = {};
      for (const m of cat.modules) nextThresholds[m.id] = Math.round(m.seuilAbsence * 100);
      setThresholds(nextThresholds);
      if (cat.groups.length) {
        setReportGroupId((cur) => cur || cat.groups[0].id);
      }
      setCandidates(excl.candidates);
      setCases(excl.cases);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les données.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useRealtimeTableSync(
    ['justificatifs', 'presences', 'seances', 'modules', 'audit_logs'],
    () => {
      void loadAll(true);
    },
  );

  const loadReport = useCallback(async () => {
    if (!reportGroupId) return;
    setReportLoading(true);
    try {
      const qs = reportModuleId ? `?moduleId=${encodeURIComponent(reportModuleId)}` : '';
      const data = await apiFetch<GroupAttendanceReport>(
        `/groups/${reportGroupId}/attendance-report${qs}`,
      );
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rapport indisponible.');
    } finally {
      setReportLoading(false);
    }
  }, [reportGroupId, reportModuleId]);

  useEffect(() => {
    if (tab === 2 && reportGroupId) {
      void loadReport();
    }
  }, [tab, reportGroupId, reportModuleId, loadReport]);

  const pending = items.filter((item) => item.statut === 'en_attente');
  const processed = items.filter((item) => item.statut !== 'en_attente');
  const canDecide = role === 'N1';
  const accepted = items.filter((item) => item.statut === 'accepte').length;
  const refused = items.filter((item) => item.statut === 'refuse').length;
  const moduleStats = Object.entries(
    items.reduce<Record<string, number>>((acc, item) => {
      acc[item.moduleIntitule] = (acc[item.moduleIntitule] || 0) + 1;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value], index) => ({
      label,
      value,
      color: [chartPalette.navy, chartPalette.azure, chartPalette.green, chartPalette.amber, chartPalette.red, chartPalette.muted][
        index % 6
      ],
    }));

  async function submitDecision() {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/justifications/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut: decision, motif }),
      });
      setSelected(null);
      setMotif('');
      setSnackbar(
        decision === 'accepte'
          ? 'Justificatif accepté et étudiant notifié.'
          : 'Justificatif refusé et étudiant notifié.',
      );
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Décision impossible.');
    } finally {
      setSubmitting(false);
    }
  }

  function openDecision(item: Justification, value: 'accepte' | 'refuse') {
    setSelected(item);
    setDecision(value);
    setMotif(value === 'accepte' ? 'Justificatif conforme.' : '');
  }

  async function saveThreshold(moduleId: string) {
    const pct = thresholds[moduleId];
    if (!pct || pct < 5 || pct > 80) {
      setError('Le seuil doit être compris entre 5 % et 80 %.');
      return;
    }
    setSavingThresholdId(moduleId);
    setError(null);
    try {
      await apiFetch(`/modules/${moduleId}/threshold`, {
        method: 'PATCH',
        body: JSON.stringify({ seuilAbsence: Number((pct / 100).toFixed(4)) }),
      });
      setSnackbar(`Seuil du module ${moduleId} mis à jour (${pct} %).`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification du seuil impossible.');
    } finally {
      setSavingThresholdId(null);
    }
  }

  async function submitExclusionProposal() {
    if (!proposeTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/exclusions', {
        method: 'POST',
        body: JSON.stringify({
          etudiantId: proposeTarget.etudiantId,
          moduleId: proposeTarget.moduleId,
          groupeId: proposeTarget.groupeId,
          avis: avisN1,
        }),
      });
      setProposeTarget(null);
      setAvisN1('');
      setSnackbar('Proposition d’exclusion transmise au Doyen (N2).');
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Instruction impossible.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitExclusionDecision() {
    if (!decideTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ exclusion: ExclusionCase; progresWarning?: string }>(
        `/exclusions/${decideTarget.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ decision: exclDecision, motif: motifN2 }),
        },
      );
      setDecideTarget(null);
      setMotifN2('');
      setSnackbar(
        res.progresWarning ||
          (exclDecision === 'confirmee'
            ? 'Exclusion confirmée, QR généré et transmise à PROGRES.'
            : 'Proposition d’exclusion rejetée.'),
      );
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Décision impossible.');
    } finally {
      setSubmitting(false);
    }
  }

  async function transmitGroupToProgres(caseId?: string) {
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/progres/transmit-absences', {
        method: 'POST',
        body: JSON.stringify({
          caseId,
          groupId: reportGroupId || undefined,
          moduleId: reportModuleId || undefined,
        }),
      });
      setSnackbar(res.message);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transmission PROGRES impossible.');
    }
  }

  if (loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <PageHeader
        title="Justificatifs & Assiduité"
        subtitle="Validation W2, seuils configurables (P-05), rapport jury (P-06) et exclusions W3 (N1 → N2 → PROGRES)."
        eyebrow="Présences · M2"
      />
      {!canDecide && (
        <Alert severity="info" sx={{ mb: 2 }} className="no-print">
          Votre profil ({role}) consulte la file en lecture seule
          {role === 'N2' ? ' et confirme/rejette les propositions d’exclusion (W3).' : '.'}
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1.3fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <Card>
          <CardContent>
            <ChartHeader
              eyebrow="Workflow W2"
              title="État des justificatifs"
              subtitle="File de validation N1 — temps réel."
            />
            <DonutChart
              segments={[
                { label: 'En attente', value: pending.length, color: brand.amber },
                { label: 'Acceptés', value: accepted, color: brand.green },
                { label: 'Refusés', value: refused, color: brand.red },
              ]}
              centerValue={items.length}
              centerLabel="dossiers"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <ChartHeader
              eyebrow="Périmètre"
              title="Justificatifs par module"
              subtitle="Modules les plus concernés par les dépôts."
            />
            {moduleStats.length > 0 ? (
              <HorizontalBarChart data={moduleStats} />
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                Aucun justificatif enregistré.
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      <Tabs
        value={tab}
        onChange={(_e, next: number) => setTab(next)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 3, borderBottom: '1px solid', borderColor: 'divider' }}
        className="no-print"
      >
        <Tab label={`Justificatifs W2 (${pending.length})`} />
        <Tab label="Seuils configurables (P-05)" />
        <Tab label="Rapport d’assiduité (P-06)" />
        <Tab label={`Exclusions W3 (${cases.length + candidates.length})`} />
      </Tabs>

      {tab === 0 && (
        <>
          <Typography variant="h2" sx={{ mb: 2 }}>
            En attente ({pending.length})
          </Typography>
          <Stack spacing={1.5} sx={{ mb: 4 }}>
            {pending.map((item) => (
              <Card key={item.id}>
                <CardContent>
                  <Stack spacing={2}>
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between">
                      <Box>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="h3">{item.etudiantNom}</Typography>
                          <StatusChip value={item.statut} />
                        </Stack>
                        <Typography color="text.secondary">
                          {item.moduleIntitule} · séance du {formatLongDate(item.seanceDate)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Déposé le {new Date(item.submittedAt).toLocaleString('fr-FR')} · {item.fichierNom}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                        <Button
                          size="small"
                          startIcon={<DownloadIcon />}
                          onClick={() =>
                            void downloadWithAuth(`/justifications/${item.id}/file`, item.fichierNom).catch(
                              (err: Error) => setError(err.message),
                            )
                          }
                        >
                          Fichier
                        </Button>
                        {canDecide && (
                          <>
                            <Button
                              variant="contained"
                              color="success"
                              size="small"
                              startIcon={<CheckIcon />}
                              onClick={() => openDecision(item, 'accepte')}
                            >
                              Accepter
                            </Button>
                            <Button
                              variant="outlined"
                              color="error"
                              size="small"
                              startIcon={<CloseIcon />}
                              onClick={() => openDecision(item, 'refuse')}
                            >
                              Refuser
                            </Button>
                          </>
                        )}
                      </Stack>
                    </Stack>
                    <WorkflowTimeline
                      steps={[
                        { label: 'Absence constatée', status: 'done', timestamp: item.seanceDate },
                        { label: 'Justificatif déposé', status: 'done', timestamp: item.submittedAt },
                        { label: 'Validation N1 & recalcul', status: 'current' },
                      ]}
                    />
                  </Stack>
                </CardContent>
              </Card>
            ))}
            {pending.length === 0 && <Alert severity="success">Aucun justificatif en attente.</Alert>}
          </Stack>

          <Typography variant="h2" sx={{ mb: 2 }}>
            Traités ({processed.length})
          </Typography>
          <Stack spacing={1.5}>
            {processed.map((item) => (
              <Card key={item.id}>
                <CardContent>
                  <Stack spacing={2}>
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between">
                      <Box>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="h3">{item.etudiantNom}</Typography>
                          <StatusChip value={item.statut} />
                        </Stack>
                        <Typography color="text.secondary">
                          {item.moduleIntitule} · séance du {formatLongDate(item.seanceDate)}
                        </Typography>
                        {item.motif && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            Motif : {item.motif}
                          </Typography>
                        )}
                      </Box>
                      <Button
                        size="small"
                        startIcon={<DownloadIcon />}
                        onClick={() =>
                          void downloadWithAuth(`/justifications/${item.id}/file`, item.fichierNom).catch(
                            (err: Error) => setError(err.message),
                          )
                        }
                      >
                        Fichier
                      </Button>
                    </Stack>
                    <WorkflowTimeline
                      steps={[
                        { label: 'Absence constatée', status: 'done', timestamp: item.seanceDate },
                        { label: 'Justificatif déposé', status: 'done', timestamp: item.submittedAt },
                        {
                          label: item.statut === 'accepte' ? 'Accepté par N1' : 'Refusé par N1',
                          status: item.statut === 'accepte' ? 'done' : 'error',
                          timestamp: item.decidedAt,
                          detail: item.motif,
                        },
                      ]}
                    />
                  </Stack>
                </CardContent>
              </Card>
            ))}
            {processed.length === 0 && <Alert severity="info">Aucun justificatif traité.</Alert>}
          </Stack>
        </>
      )}

      {tab === 1 && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {catalog.modules.map((mod) => (
            <Card key={mod.id}>
              <CardContent>
                <Stack spacing={1.5}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Box>
                      <Typography variant="h3">
                        {mod.id} — {mod.intitule}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {mod.departement} · {mod.niveau}
                      </Typography>
                    </Box>
                    <Chip
                      label={`Actuel : ${Math.round(mod.seuilAbsence * 100)} %`}
                      color="primary"
                      size="small"
                      variant="outlined"
                    />
                  </Stack>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      size="small"
                      type="number"
                      label="Seuil d’absence (%)"
                      value={thresholds[mod.id] ?? Math.round(mod.seuilAbsence * 100)}
                      onChange={(e) =>
                        setThresholds((prev) => ({ ...prev, [mod.id]: Number(e.target.value) }))
                      }
                      inputProps={{ min: 5, max: 80 }}
                      disabled={!canDecide}
                      sx={{ width: 180 }}
                    />
                    {canDecide && (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<TuneIcon />}
                        onClick={() => void saveThreshold(mod.id)}
                        disabled={savingThresholdId === mod.id}
                      >
                        {savingThresholdId === mod.id ? 'Enregistrement…' : 'Appliquer'}
                      </Button>
                    )}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}

      {tab === 2 && (
        <Stack spacing={2}>
          <Card className="no-print">
            <CardContent>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
                <TextField
                  select
                  size="small"
                  label="Groupe"
                  value={reportGroupId}
                  onChange={(e) => setReportGroupId(e.target.value)}
                  sx={{ minWidth: 220 }}
                >
                  {catalog.groups.map((g) => (
                    <MenuItem key={g.id} value={g.id}>
                      {g.libelle}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Module (optionnel)"
                  value={reportModuleId}
                  onChange={(e) => setReportModuleId(e.target.value)}
                  sx={{ minWidth: 240 }}
                >
                  <MenuItem value="">Tous les modules</MenuItem>
                  {catalog.modules.map((m) => (
                    <MenuItem key={m.id} value={m.id}>
                      {m.id} — {m.intitule}
                    </MenuItem>
                  ))}
                </TextField>
                <Box sx={{ flex: 1 }} />
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  disabled={!reportGroupId}
                  onClick={() => {
                    const qs = reportModuleId
                      ? `?moduleId=${encodeURIComponent(reportModuleId)}&format=csv`
                      : '?format=csv';
                    void downloadWithAuth(
                      `/groups/${reportGroupId}/attendance-report${qs}`,
                      `assiduite-${reportGroupId}.csv`,
                    ).catch((err: Error) => setError(err.message));
                  }}
                >
                  Export CSV
                </Button>
                <Button variant="outlined" startIcon={<PrintIcon />} onClick={() => window.print()}>
                  Imprimer PV
                </Button>
                {(role === 'N1' || role === 'N2') && (
                  <Button
                    variant="contained"
                    startIcon={<SendIcon />}
                    disabled={!reportGroupId}
                    onClick={() => void transmitGroupToProgres()}
                  >
                    Transmettre PROGRES
                  </Button>
                )}
              </Stack>
            </CardContent>
          </Card>

          {reportLoading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : report ? (
            <Card>
              <CardContent>
                <Typography variant="h3" gutterBottom>
                  PV d’assiduité — {report.groupLibelle} ({report.moduleIntitule})
                </Typography>
                {report.rows.length > 0 && (
                  <Box sx={{ mb: 3, mt: 1 }}>
                    <Typography variant="overline" color="text.secondary">
                      Visualisation des taux injustifiés
                    </Typography>
                    <Box sx={{ mt: 1 }}>
                      <HorizontalBarChart
                        data={report.rows.map((row) => ({
                          label: row.etudiantNom,
                          value: Math.round(row.tauxInjustifie * 100),
                          marker: Math.round(row.seuil * 100),
                          color: row.alerte ? chartPalette.red : chartPalette.green,
                          hint: `${row.etudiantNom} : ${Math.round(row.tauxInjustifie * 100)} % (seuil ${Math.round(row.seuil * 100)} %)`,
                        }))}
                        unit=" %"
                        max={100}
                      />
                    </Box>
                  </Box>
                )}
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Étudiant</TableCell>
                        <TableCell align="right">Séances</TableCell>
                        <TableCell align="right">Présents</TableCell>
                        <TableCell align="right">Abs. Just.</TableCell>
                        <TableCell align="right">Abs. Injust.</TableCell>
                        <TableCell align="right">Taux injust.</TableCell>
                        <TableCell>Statut</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {report.rows.map((r) => (
                        <TableRow key={r.etudiantId}>
                          <TableCell>{r.etudiantNom}</TableCell>
                          <TableCell align="right">{r.seancesTenues}</TableCell>
                          <TableCell align="right">{r.presents}</TableCell>
                          <TableCell align="right">{r.justifiees}</TableCell>
                          <TableCell align="right">{r.injustifiees}</TableCell>
                          <TableCell align="right">{Math.round(r.tauxInjustifie * 100)} %</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={r.alerte ? 'Seuil dépassé' : 'Conforme'}
                              color={r.alerte ? 'error' : 'success'}
                              variant="outlined"
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              </CardContent>
            </Card>
          ) : null}
        </Stack>
      )}

      {tab === 3 && (
        <Stack spacing={3}>
          <Box>
            <Typography variant="h2" sx={{ mb: 1.5 }}>
              Étudiants au-dessus du seuil ({candidates.length})
            </Typography>
            <Stack spacing={1.5}>
              {candidates.map((c) => (
                <Card key={`${c.etudiantId}_${c.moduleId}`}>
                  <CardContent>
                    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
                      <Box>
                        <Typography variant="h3">{c.etudiantNom}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {c.moduleIntitule} ({c.groupeLibelle}) · {c.absencesInjustifiees} / {c.seancesTenues} séances (
                          {Math.round(c.tauxInjustifie * 100)} % ≥ seuil {Math.round(c.seuil * 100)} %)
                        </Typography>
                      </Box>
                      {role === 'N1' && (
                        <Button
                          variant="contained"
                          color="warning"
                          size="small"
                          startIcon={<GavelIcon />}
                          onClick={() => {
                            setProposeTarget(c);
                            setAvisN1('Seuil d’absentéisme injustifié dépassé sans régularisation.');
                          }}
                        >
                          Proposer l’exclusion (N1)
                        </Button>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
              {candidates.length === 0 && (
                <Alert severity="success">Aucun étudiant en dépassement non instruit.</Alert>
              )}
            </Stack>
          </Box>

          <Box>
            <Typography variant="h2" sx={{ mb: 1.5 }}>
              Dossiers d’exclusion W3 ({cases.length})
            </Typography>
            <Stack spacing={2}>
              {cases.map((c) => (
                <Card key={c.id}>
                  <CardContent>
                    <Stack spacing={2}>
                      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
                        <Box>
                          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                            <Typography variant="h3">{c.etudiantNom}</Typography>
                            <StatusChip
                              value={
                                c.statut === 'confirmee'
                                  ? 'refuse'
                                  : c.statut === 'rejetee'
                                    ? 'accepte'
                                    : 'en_attente'
                              }
                            />
                            {c.verificationCode && (
                              <Chip label={`Réf. ${c.verificationCode}`} size="small" variant="outlined" />
                            )}
                          </Stack>
                          <Typography color="text.secondary">
                            {c.moduleIntitule} · {Math.round(c.tauxInjustifie * 100)} % (seuil {Math.round(c.seuil * 100)} %)
                          </Typography>
                          <Typography variant="body2" sx={{ mt: 0.5 }}>
                            Avis N1 ({c.proposeePar}) : {c.avisN1}
                          </Typography>
                          {c.motifN2 && (
                            <Typography variant="body2" color="text.secondary">
                              Décision N2 ({c.decidedBy}) : {c.motifN2}
                            </Typography>
                          )}
                        </Box>
                        <Stack direction="row" spacing={1} alignItems="center" className="no-print">
                          {c.verificationQrDataUrl && (
                            <Box
                              component="img"
                              src={c.verificationQrDataUrl}
                              alt={`QR ${c.verificationCode}`}
                              sx={{ width: 84, height: 84, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
                            />
                          )}
                          {role === 'N2' && c.statut === 'proposee' && (
                            <>
                              <Button
                                size="small"
                                variant="contained"
                                color="error"
                                onClick={() => {
                                  setDecideTarget(c);
                                  setExclDecision('confirmee');
                                  setMotifN2('Exclusion confirmée après vérification du dossier.');
                                }}
                              >
                                Confirmer (N2)
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() => {
                                  setDecideTarget(c);
                                  setExclDecision('rejetee');
                                  setMotifN2('');
                                }}
                              >
                                Rejeter
                              </Button>
                            </>
                          )}
                          {c.statut === 'confirmee' && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<PrintIcon />}
                              onClick={() => window.print()}
                            >
                              Décision PDF
                            </Button>
                          )}
                          {c.statut === 'confirmee' && !c.progresTransmittedAt && (role === 'N1' || role === 'N2') && (
                            <Button
                              size="small"
                              variant="contained"
                              startIcon={<SendIcon />}
                              onClick={() => void transmitGroupToProgres(c.id)}
                            >
                              Transmettre PROGRES
                            </Button>
                          )}
                        </Stack>
                      </Stack>
                      <WorkflowTimeline
                        title="Workflow W3 — Exclusion pour absentéisme"
                        steps={[
                          {
                            label: 'Seuil dépassé & alerte',
                            status: 'done',
                            detail: `${Math.round(c.tauxInjustifie * 100)} % ≥ ${Math.round(c.seuil * 100)} %`,
                          },
                          {
                            label: 'Instruction & proposition N1',
                            status: 'done',
                            timestamp: c.proposeeAt,
                          },
                          {
                            label: 'Décision Doyen (N2)',
                            status:
                              c.statut === 'confirmee'
                                ? 'done'
                                : c.statut === 'rejetee'
                                  ? 'error'
                                  : 'current',
                            timestamp: c.decidedAt,
                            detail: c.verificationCode,
                          },
                          {
                            label: 'Transmission idempotente PROGRES',
                            status: c.progresTransmittedAt
                              ? 'done'
                              : c.statut === 'confirmee'
                                ? 'current'
                                : 'upcoming',
                            timestamp: c.progresTransmittedAt,
                            detail: c.progresKey,
                          },
                        ]}
                      />
                    </Stack>
                  </CardContent>
                </Card>
              ))}
              {cases.length === 0 && (
                <Alert severity="info">Aucune procédure d’exclusion instruite pour le moment.</Alert>
              )}
            </Stack>
          </Box>
        </Stack>
      )}

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {decision === 'accepte' ? 'Accepter le justificatif' : 'Refuser le justificatif'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Alert severity="info">
              {selected?.etudiantNom} · {selected?.moduleIntitule}
            </Alert>
            <TextField
              label="Motif / commentaire"
              value={motif}
              onChange={(event) => setMotif(event.target.value)}
              multiline
              minRows={3}
              required={decision === 'refuse'}
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setSelected(null)} disabled={submitting}>
                Annuler
              </Button>
              <Button
                variant="contained"
                color={decision === 'accepte' ? 'success' : 'error'}
                onClick={() => void submitDecision()}
                disabled={submitting || (decision === 'refuse' && !motif.trim())}
              >
                {submitting ? 'Enregistrement…' : 'Confirmer'}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(proposeTarget)} onClose={() => setProposeTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>Instruire une exclusion (N1 → N2)</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {proposeTarget && (
              <Alert severity="warning">
                {proposeTarget.etudiantNom} · {proposeTarget.moduleIntitule} ({Math.round(proposeTarget.tauxInjustifie * 100)} %)
              </Alert>
            )}
            <TextField
              label="Avis motivé du chef de département"
              value={avisN1}
              onChange={(e) => setAvisN1(e.target.value)}
              multiline
              minRows={3}
              required
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setProposeTarget(null)} disabled={submitting}>
                Annuler
              </Button>
              <Button
                variant="contained"
                color="warning"
                onClick={() => void submitExclusionProposal()}
                disabled={submitting || avisN1.trim().length < 3}
              >
                Transmettre à N2
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(decideTarget)} onClose={() => setDecideTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {exclDecision === 'confirmee' ? 'Confirmer l’exclusion (N2)' : 'Rejeter l’exclusion (N2)'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {decideTarget && (
              <Alert severity="info">
                {decideTarget.etudiantNom} · {decideTarget.moduleIntitule}
              </Alert>
            )}
            <TextField
              label="Motif officiel du Doyen"
              value={motifN2}
              onChange={(e) => setMotifN2(e.target.value)}
              multiline
              minRows={3}
              required
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setDecideTarget(null)} disabled={submitting}>
                Annuler
              </Button>
              <Button
                variant="contained"
                color={exclDecision === 'confirmee' ? 'error' : 'primary'}
                onClick={() => void submitExclusionDecision()}
                disabled={submitting || motifN2.trim().length < 3}
              >
                Confirmer la décision
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={5000}
        onClose={() => setSnackbar(null)}
        message={snackbar || ''}
      />
    </>
  );
}
