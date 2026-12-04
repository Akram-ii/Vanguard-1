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
import html2pdf from 'html2pdf.js';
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
import { useI18n } from '../i18n';

interface Catalog {
  modules: Module[];
  groups: Group[];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

function formatDecisionDate(value: string | undefined, locale: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(date);
}

async function downloadExclusionDecisionPdf(
  exclusion: ExclusionCase,
  tr: (text: string) => string,
  locale: string,
): Promise<void> {
  const confirmed = exclusion.statut === 'confirmee';
  const statusLabel = tr(confirmed ? 'Exclusion confirmée' : 'Proposition rejetée');
  const detail = (label: string, value: string) =>
    `<div style="flex:1 1 40%;min-width:245px;padding:12px 14px;border:1px solid #dfe6ef;border-radius:8px;">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#66758a;margin-bottom:5px;">${escapeHtml(tr(label))}</div>
      <div style="font-size:13px;font-weight:600;color:#17283f;line-height:1.45;">${escapeHtml(value || '—')}</div>
    </div>`;
  const container = document.createElement('div');
  container.id = `exclusion-decision-pdf-${exclusion.id}`;
  container.style.cssText =
    'position:fixed;left:0;top:0;opacity:0;pointer-events:none;width:760px;padding:38px;background:#fff;color:#17283f;font-family:Arial,Helvetica,sans-serif;';
  container.innerHTML = `
    <header style="display:flex;align-items:center;gap:18px;padding-bottom:22px;border-bottom:3px solid #0b3158;">
      <img src="/logo.png" alt="" style="width:76px;height:76px;object-fit:contain;" />
      <div>
        <div style="font-size:17px;font-weight:700;color:#0b3158;">${escapeHtml(tr('Université Badji Mokhtar Annaba'))}</div>
        <div style="font-size:12px;color:#52647a;margin-top:5px;">${escapeHtml(tr('PUI · R2 Pédagogie'))} · UBMA · UNISOL</div>
        <div style="font-size:10px;letter-spacing:.12em;color:#718198;margin-top:4px;">${escapeHtml(tr('DOCUMENT OFFICIEL'))}</div>
      </div>
    </header>
    <main style="padding-top:26px;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#52647a;">${escapeHtml(tr('Décision relative à une procédure d’exclusion'))}</div>
      <h1 style="font-size:25px;line-height:1.25;color:#0b3158;margin:8px 0 18px;">${escapeHtml(statusLabel)}</h1>
      <div style="padding:17px 19px;background:${confirmed ? '#fff2f0' : '#f1f5f9'};border-left:4px solid ${confirmed ? '#bd352b' : '#64748b'};border-radius:5px;margin-bottom:20px;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#66758a;margin-bottom:6px;">${escapeHtml(tr('Étudiant concerné'))}</div>
        <div style="font-size:21px;font-weight:700;color:#17283f;">${escapeHtml(exclusion.etudiantNom)}</div>
        <div style="font-size:12px;color:#52647a;margin-top:5px;">${escapeHtml(tr('Identifiant étudiant'))} : ${escapeHtml(exclusion.etudiantId)}</div>
      </div>
      <section style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:22px;">
        ${detail('Module', exclusion.moduleIntitule)}
        ${detail('Département', exclusion.departement)}
        ${detail('Faculté', exclusion.faculte)}
        ${detail('Taux d’absences injustifiées', `${Math.round(exclusion.tauxInjustifie * 100)} % · ${tr('seuil')} ${Math.round(exclusion.seuil * 100)} %`)}
      </section>
      <section style="margin-bottom:20px;">
        <h2 style="font-size:14px;color:#0b3158;margin:0 0 8px;">${escapeHtml(tr('Avis du chef de département'))}</h2>
        <div style="padding:13px 15px;background:#f6f8fb;border-radius:7px;font-size:12px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(exclusion.avisN1 || '—')}</div>
      </section>
      <section style="margin-bottom:20px;">
        <h2 style="font-size:14px;color:#0b3158;margin:0 0 8px;">${escapeHtml(tr('Motif de la décision'))}</h2>
        <div style="padding:13px 15px;background:#f6f8fb;border-radius:7px;font-size:12px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(exclusion.motifN2 || '—')}</div>
      </section>
      <section style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px;">
        ${detail('Décision prise par', exclusion.decidedBy || '—')}
        ${detail('Date de décision', formatDecisionDate(exclusion.decidedAt, locale))}
      </section>
      ${exclusion.verificationCode ? `
        <section style="display:flex;align-items:center;justify-content:space-between;gap:18px;padding:14px 16px;border:1px solid #dfe6ef;border-radius:8px;">
          <div>
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#66758a;">${escapeHtml(tr('Référence de vérification'))}</div>
            <div style="font-size:17px;font-weight:700;letter-spacing:.04em;color:#0b3158;margin-top:6px;">${escapeHtml(exclusion.verificationCode)}</div>
            <div style="font-size:10px;color:#66758a;margin-top:5px;">${escapeHtml(tr('Vérifier l’authenticité de cette décision avec le code ou le QR.'))}</div>
          </div>
          ${exclusion.verificationQrDataUrl ? `<img src="${escapeHtml(exclusion.verificationQrDataUrl)}" alt="${escapeHtml(tr('QR de vérification'))}" style="width:92px;height:92px;" />` : ''}
        </section>` : ''}
    </main>
    <footer style="margin-top:24px;padding-top:12px;border-top:1px solid #dfe6ef;font-size:9px;color:#718198;text-align:center;">
      ${escapeHtml(tr('Document généré depuis la plateforme PUI · R2 Pédagogie'))} · ${escapeHtml(formatDecisionDate(new Date().toISOString(), locale))}
    </footer>
  `;
  document.body.appendChild(container);

  try {
    const images = Array.from(container.querySelectorAll('img'));
    await Promise.all(images.map((image) => {
      if (image.complete) {
        if (image.naturalWidth > 0) return Promise.resolve();
        return Promise.reject(new Error(tr('Impossible de charger le logo ou le QR de vérification.')));
      }
      return new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error(tr('Impossible de charger le logo ou le QR de vérification.')));
      });
    }));

    const filenameName = exclusion.etudiantNom
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    await html2pdf()
      .set({
        margin: 12,
        filename: `decision-exclusion-${filenameName || 'etudiant'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: 900,
          windowHeight: 1200,
          scrollX: 0,
          scrollY: 0,
          onclone: (clonedDocument: Document) => {
            const clonedContainer = clonedDocument.getElementById(container.id);
            if (!clonedContainer) {
              throw new Error(tr('Impossible de préparer le contenu du PDF.'));
            }
            clonedContainer.style.opacity = '1';
          },
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(container)
      .save();
  } finally {
    container.remove();
  }
}

export function JustificationsPage() {
  const { role } = useAuth();
  const { lang, tr } = useI18n();
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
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
  const [pdfGeneratingId, setPdfGeneratingId] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : tr('Impossible de charger les données.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tr]);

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
  }, [reportGroupId, reportModuleId, tr]);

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
      setSnackbar(tr(
        decision === 'accepte'
          ? 'Justificatif accepté et étudiant notifié.'
          : 'Justificatif refusé et étudiant notifié.',
      ));
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Décision impossible.'));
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
      setError(tr('Le seuil doit être compris entre 5 % et 80 %.'));
      return;
    }
    setSavingThresholdId(moduleId);
    setError(null);
    try {
      await apiFetch(`/modules/${moduleId}/threshold`, {
        method: 'PATCH',
        body: JSON.stringify({ seuilAbsence: Number((pct / 100).toFixed(4)) }),
      });
      setSnackbar(`${tr('Seuil du module')} ${moduleId} ${tr('mis à jour')} (${pct} %).`);
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Modification du seuil impossible.'));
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
      setSnackbar(tr('Proposition d’exclusion transmise au Doyen (N2).'));
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Instruction impossible.'));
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
      setSnackbar(tr(
        res.progresWarning ||
          (exclDecision === 'confirmee'
            ? 'Exclusion confirmée, QR généré et transmise à PROGRES.'
            : 'Proposition d’exclusion rejetée.'),
      ));
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Décision impossible.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadExclusionDecisionPdf(exclusion: ExclusionCase) {
    setPdfGeneratingId(exclusion.id);
    setError(null);
    try {
      await downloadExclusionDecisionPdf(exclusion, tr, locale);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Génération du PDF impossible.'));
    } finally {
      setPdfGeneratingId(null);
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
      setSnackbar(tr(res.message));
      await loadAll(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Transmission PROGRES impossible.'));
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
        title="Justificatifs & assiduité"
        subtitle="Validation W2, seuils (P-05), rapport de jury (P-06) et exclusions W3 (N1 → N2 → PROGRES)."
      />
      {!canDecide && (
        <Alert severity="info" sx={{ mb: 2 }} className="no-print">
          {tr('Votre profil')} ({role}) {tr('consulte la file en lecture seule')}
          {role === 'N2' ? ` ${tr('et confirme/rejette les propositions d’exclusion (W3).')}` : '.'}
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
              title={tr('État des justificatifs')}
              subtitle={tr('File de validation N1.')}
            />
            <DonutChart
              segments={[
                { label: tr('En attente'), value: pending.length, color: brand.amber },
                { label: tr('Acceptés'), value: accepted, color: brand.green },
                { label: tr('Refusés'), value: refused, color: brand.red },
              ]}
              centerValue={items.length}
              centerLabel={tr('dossiers')}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <ChartHeader
                title={tr('Justificatifs par module')}
                subtitle={tr('Modules les plus concernés par les dépôts.')}
            />
            {moduleStats.length > 0 ? (
              <HorizontalBarChart data={moduleStats} />
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                {tr('Aucun justificatif enregistré.')}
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
        <Tab label={`${tr('Justificatifs W2')} (${pending.length})`} />
        <Tab label={tr('Seuils (P-05)')} />
        <Tab label={tr('Rapport d’assiduité (P-06)')} />
        <Tab label={`${tr('Exclusions W3')} (${cases.length + candidates.length})`} />
      </Tabs>

      {tab === 0 && (
        <>
          <Typography variant="h2" sx={{ mb: 2 }}>
            {tr('En attente')} ({pending.length})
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
                          {item.moduleIntitule} · {tr('séance du')} {formatLongDate(item.seanceDate, locale)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {tr('Déposé le')} {new Date(item.submittedAt).toLocaleString(locale)} · {item.fichierNom}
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
                          {tr('Fichier')}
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
                              {tr('Accepter')}
                            </Button>
                            <Button
                              variant="outlined"
                              color="error"
                              size="small"
                              startIcon={<CloseIcon />}
                              onClick={() => openDecision(item, 'refuse')}
                            >
                              {tr('Refuser')}
                            </Button>
                          </>
                        )}
                      </Stack>
                    </Stack>
                    <WorkflowTimeline
                      steps={[
                        { label: tr('Absence constatée'), status: 'done', timestamp: item.seanceDate },
                        { label: tr('Justificatif déposé'), status: 'done', timestamp: item.submittedAt },
                        { label: tr('Validation N1 & recalcul'), status: 'current' },
                      ]}
                    />
                  </Stack>
                </CardContent>
              </Card>
            ))}
            {pending.length === 0 && <Alert severity="success">{tr('Aucun justificatif en attente.')}</Alert>}
          </Stack>

          <Typography variant="h2" sx={{ mb: 2 }}>
            {tr('Traités')} ({processed.length})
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
                          {item.moduleIntitule} · {tr('séance du')} {formatLongDate(item.seanceDate, locale)}
                        </Typography>
                        {item.motif && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {tr('Motif')} : {item.motif}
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
                        {tr('Fichier')}
                      </Button>
                    </Stack>
                    <WorkflowTimeline
                      steps={[
                        { label: tr('Absence constatée'), status: 'done', timestamp: item.seanceDate },
                        { label: tr('Justificatif déposé'), status: 'done', timestamp: item.submittedAt },
                        {
                          label: tr(item.statut === 'accepte' ? 'Accepté par N1' : 'Refusé par N1'),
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
            {processed.length === 0 && <Alert severity="info">{tr('Aucun justificatif traité.')}</Alert>}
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
                      label={`${tr('Actuel')} : ${Math.round(mod.seuilAbsence * 100)} %`}
                      color="primary"
                      size="small"
                      variant="outlined"
                    />
                  </Stack>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      size="small"
                      type="number"
                      label={tr('Seuil d’absence (%)')}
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
                        {savingThresholdId === mod.id ? tr('Enregistrement…') : tr('Appliquer')}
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
                  label={tr('Groupe')}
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
                  label={tr('Module (optionnel)')}
                  value={reportModuleId}
                  onChange={(e) => setReportModuleId(e.target.value)}
                  sx={{ minWidth: 240 }}
                >
                  <MenuItem value="">{tr('Tous les modules')}</MenuItem>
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
                  {tr('Export CSV')}
                </Button>
                <Button variant="outlined" startIcon={<PrintIcon />} onClick={() => window.print()}>
                  {tr('Imprimer PV')}
                </Button>
                {(role === 'N1' || role === 'N2') && (
                  <Button
                    variant="contained"
                    startIcon={<SendIcon />}
                    disabled={!reportGroupId}
                    onClick={() => void transmitGroupToProgres()}
                  >
                    {tr('Transmettre PROGRES')}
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
                      {tr('Visualisation des taux injustifiés')}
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
                        <TableCell>{tr('Étudiant')}</TableCell>
                        <TableCell align="right">{tr('Séances')}</TableCell>
                        <TableCell align="right">{tr('Présents')}</TableCell>
                        <TableCell align="right">{tr('Abs. Just.')}</TableCell>
                        <TableCell align="right">{tr('Abs. Injust.')}</TableCell>
                        <TableCell align="right">{tr('Taux injust.')}</TableCell>
                        <TableCell>{tr('Statut')}</TableCell>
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
                              label={tr(r.alerte ? 'Seuil dépassé' : 'Conforme')}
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
              {tr('Étudiants au-dessus du seuil')} ({candidates.length})
            </Typography>
            <Stack spacing={1.5}>
              {candidates.map((c) => (
                <Card key={`${c.etudiantId}_${c.moduleId}`}>
                  <CardContent>
                    <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
                      <Box>
                        <Typography variant="h3">{c.etudiantNom}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {c.moduleIntitule} ({c.groupeLibelle}) · {c.absencesInjustifiees} / {c.seancesTenues} {tr('séances')} (
                          {Math.round(c.tauxInjustifie * 100)} % ≥ {tr('seuil')} {Math.round(c.seuil * 100)} %)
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
                          {tr('Proposer l’exclusion (N1)')}
                        </Button>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
              {candidates.length === 0 && (
                <Alert severity="success">{tr('Aucun étudiant en dépassement non instruit.')}</Alert>
              )}
            </Stack>
          </Box>

          <Box>
            <Typography variant="h2" sx={{ mb: 1.5 }}>
              {tr('Dossiers d’exclusion W3')} ({cases.length})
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
                              <Chip label={`${tr('Réf.')} ${c.verificationCode}`} size="small" variant="outlined" />
                            )}
                          </Stack>
                          <Typography color="text.secondary">
                            {c.moduleIntitule} · {Math.round(c.tauxInjustifie * 100)} % ({tr('seuil')} {Math.round(c.seuil * 100)} %)
                          </Typography>
                          <Typography variant="body2" sx={{ mt: 0.5 }}>
                            {tr('Avis N1')} ({c.proposeePar}) : {c.avisN1}
                          </Typography>
                          {c.motifN2 && (
                            <Typography variant="body2" color="text.secondary">
                              {tr('Décision N2')} ({c.decidedBy}) : {c.motifN2}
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
                                  setMotifN2(tr('Exclusion confirmée après vérification du dossier.'));
                                }}
                              >
                                {tr('Confirmer (N2)')}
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
                                {tr('Rejeter')}
                              </Button>
                            </>
                          )}
                          {c.statut !== 'proposee' && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<DownloadIcon />}
                              disabled={pdfGeneratingId === c.id}
                              onClick={() => void handleDownloadExclusionDecisionPdf(c)}
                            >
                              {tr(pdfGeneratingId === c.id ? 'Génération du PDF…' : 'Décision PDF')}
                            </Button>
                          )}
                          {c.statut === 'confirmee' && !c.progresTransmittedAt && (role === 'N1' || role === 'N2') && (
                            <Button
                              size="small"
                              variant="contained"
                              startIcon={<SendIcon />}
                              onClick={() => void transmitGroupToProgres(c.id)}
                            >
                              {tr('Transmettre PROGRES')}
                            </Button>
                          )}
                        </Stack>
                      </Stack>
                      <WorkflowTimeline
                        title={tr('Workflow W3 — Exclusion pour absentéisme')}
                        steps={[
                          {
                            label: tr('Seuil dépassé & alerte'),
                            status: 'done',
                            detail: `${Math.round(c.tauxInjustifie * 100)} % ≥ ${Math.round(c.seuil * 100)} %`,
                          },
                          {
                            label: tr('Instruction & proposition N1'),
                            status: 'done',
                            timestamp: c.proposeeAt,
                          },
                          {
                            label: tr('Décision Doyen (N2)'),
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
                            label: tr('Transmission idempotente PROGRES'),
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
                <Alert severity="info">{tr('Aucune procédure d’exclusion instruite pour le moment.')}</Alert>
              )}
            </Stack>
          </Box>
        </Stack>
      )}

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {tr(decision === 'accepte' ? 'Accepter le justificatif' : 'Refuser le justificatif')}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Alert severity="info">
              {selected?.etudiantNom} · {selected?.moduleIntitule}
            </Alert>
            <TextField
              label={tr('Motif / commentaire')}
              value={motif}
              onChange={(event) => setMotif(event.target.value)}
              multiline
              minRows={3}
              required={decision === 'refuse'}
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setSelected(null)} disabled={submitting}>
                {tr('Annuler')}
              </Button>
              <Button
                variant="contained"
                color={decision === 'accepte' ? 'success' : 'error'}
                onClick={() => void submitDecision()}
                disabled={submitting || (decision === 'refuse' && !motif.trim())}
              >
                {submitting ? tr('Enregistrement…') : tr('Confirmer')}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(proposeTarget)} onClose={() => setProposeTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('Instruire une exclusion (N1 → N2)')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {proposeTarget && (
              <Alert severity="warning">
                {proposeTarget.etudiantNom} · {proposeTarget.moduleIntitule} ({Math.round(proposeTarget.tauxInjustifie * 100)} %)
              </Alert>
            )}
            <TextField
              label={tr('Avis motivé du chef de département')}
              value={avisN1}
              onChange={(e) => setAvisN1(e.target.value)}
              multiline
              minRows={3}
              required
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setProposeTarget(null)} disabled={submitting}>
                {tr('Annuler')}
              </Button>
              <Button
                variant="contained"
                color="warning"
                onClick={() => void submitExclusionProposal()}
                disabled={submitting || avisN1.trim().length < 3}
              >
                {tr('Transmettre à N2')}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(decideTarget)} onClose={() => setDecideTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {tr(exclDecision === 'confirmee' ? 'Confirmer l’exclusion (N2)' : 'Rejeter l’exclusion (N2)')}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {decideTarget && (
              <Alert severity="info">
                {decideTarget.etudiantNom} · {decideTarget.moduleIntitule}
              </Alert>
            )}
            <TextField
              label={tr('Motif officiel du Doyen')}
              value={motifN2}
              onChange={(e) => setMotifN2(e.target.value)}
              multiline
              minRows={3}
              required
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setDecideTarget(null)} disabled={submitting}>
                {tr('Annuler')}
              </Button>
              <Button
                variant="contained"
                color={exclDecision === 'confirmee' ? 'error' : 'primary'}
                onClick={() => void submitExclusionDecision()}
                disabled={submitting || motifN2.trim().length < 3}
              >
                {tr('Confirmer la décision')}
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
