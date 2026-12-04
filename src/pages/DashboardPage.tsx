import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import DeleteIcon from '@mui/icons-material/Delete';
import { Link as RouterLink } from 'react-router-dom';
import type { AbsenceDashboard, Cv, Justification, Memoire, MemoireStatut, Module, ModuleAffectation, Publication, Role, VoeuCampaign, VoeuStats } from '../../shared/types';
import { apiFetch } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { SessionCard } from '../components/SessionCard';
import {
  ChartHeader,
  DonutChart,
  HorizontalBarChart,
  ProgressRing,
  StatCard,
  chartPalette,
} from '../components/charts';
import { brand } from '../theme';
import { useSessions } from '../hooks/useSessions';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { todayIso } from '../utils/date';
import { useI18n } from '../i18n';

const ROLE_DESCRIPTION: Record<Role, string> = {
  A1: 'Vous consultez votre emploi du temps, vos absences et vos ressources. Aucune note n’est saisie ici.',
  A2: 'Vous faites l’appel, déposez des ressources et suivez vos séances. Les notes restent sur PROGRES.',
  A3: 'Vous consultez l’organisation logistique et l’emploi du temps en lecture seule.',
  N1: 'Vous construisez et publiez l’emploi du temps de votre département et validez les justificatifs.',
  N2: 'Vous supervisez les indicateurs de la faculté en lecture seule.',
  N3: 'Vous bénéficiez d’une vue globale en lecture seule.',
};

export function DashboardPage() {
  const { role, claims, user } = useAuth();
  const { lang, t, tr } = useI18n();
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
  const { sessions, loading: sessionsLoading } = useSessions();
  const [absences, setAbsences] = useState<AbsenceDashboard | null>(null);
  const [pending, setPending] = useState<Justification[]>([]);
  const [campaigns, setCampaigns] = useState<VoeuCampaign[]>([]);
  const [stats, setStats] = useState<VoeuStats | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [voeuModuleId, setVoeuModuleId] = useState('');
  const [voeuNiveau, setVoeuNiveau] = useState('M1');
  const [voeuTypeCours, setVoeuTypeCours] = useState<'CM' | 'TD' | 'TP'>('CM');
  const [voeuCreneauDebut, setVoeuCreneauDebut] = useState('09:00');
  const [voeuCreneauFin, setVoeuCreneauFin] = useState('10:30');
  const [voeuContraintes, setVoeuContraintes] = useState('');
  const [voeuSubmitting, setVoeuSubmitting] = useState(false);
  const [voeuFeedback, setVoeuFeedback] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [cvs, setCvs] = useState<Cv[]>([]);
  const [cvGrade, setCvGrade] = useState('');
  const [cvFormation, setCvFormation] = useState('');
  const [cvEnseignement, setCvEnseignement] = useState('');
  const [cvRecherche, setCvRecherche] = useState('');
  const [cvEncadrements, setCvEncadrements] = useState('');
  const [cvSaving, setCvSaving] = useState(false);
  const [cvFeedback, setCvFeedback] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [affectationModuleId, setAffectationModuleId] = useState('');
  const [affectation, setAffectation] = useState<ModuleAffectation | null>(null);
  const [affectationFeedback, setAffectationFeedback] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [memoires, setMemoires] = useState<Memoire[]>([]);
  const [memoireFeedback, setMemoireFeedback] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [orcid, setOrcid] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [pubFeedback, setPubFeedback] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const MEMOIRE_STATUTS: MemoireStatut[] = ['sujet_propense', 'sujet_valide', 'redaction', 'presoutenance', 'depot'];

  const loadVoeuStats = useCallback(async (campagneId: string) => {
    if (!campagneId) return;
    try {
      const data = await apiFetch<VoeuStats>(`/voeux/campagnes/${campagneId}/stats`);
      setStats(data);
    } catch {
      // Keep dashboard functional if stats are unavailable.
    }
  }, []);

  const closeVoeuCampaign = useCallback(async (campagneId: string) => {
    try {
      await apiFetch(`/voeux/campagnes/${campagneId}/close`, { method: 'POST' });
      setVoeuFeedback({ message: 'Campagne fermée.', severity: 'success' });
    } catch (err) {
      setVoeuFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    }
  }, []);

  const openVoeuCampaign = useCallback(async (moduleId: string) => {
    try {
      const campaign = await apiFetch<VoeuCampaign>('/voeux/campagnes', {
        method: 'POST',
        body: JSON.stringify({ moduleId }),
      });
      setVoeuFeedback({
        message: `Campagne de vœux ouverte pour le module ${moduleId}.`,
        severity: 'success',
      });
      return campaign;
    } catch (err) {
      setVoeuFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
      return null;
    }
  }, []);

  const submitVoeu = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!user?.uid) return;
      const campaign = campaigns.find((item) => item.moduleId === voeuModuleId) || null;
      if (!campaign) {
        setVoeuFeedback({ message: 'Sélectionnez un module.', severity: 'error' });
        return;
      }
      setVoeuSubmitting(true);
      setVoeuFeedback(null);
      try {
        await apiFetch(`/voeux`, {
          method: 'POST',
          body: JSON.stringify({
            campagneId: campaign.id,
            enseignantId: user.uid,
            moduleId: campaign.moduleId,
            niveau: voeuNiveau,
            typeCours: voeuTypeCours,
            creneaux: [{ debut: voeuCreneauDebut, fin: voeuCreneauFin }],
            contraintes: voeuContraintes,
          }),
        });
        setVoeuFeedback({ message: 'Vœu soumis. Le département a été notifié.', severity: 'success' });
        setVoeuContraintes('');
      } catch (err) {
        setVoeuFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
      } finally {
        setVoeuSubmitting(false);
      }
    },
    [campaigns, user?.uid, voeuContraintes, voeuCreneauDebut, voeuCreneauFin, voeuModuleId, voeuNiveau, voeuTypeCours],
  );

  const saveCv = useCallback(async () => {
    if (!user?.uid) return;
    setCvSaving(true);
    setCvFeedback(null);
    try {
      const saved = await apiFetch<Cv>('/cvs', {
        method: 'POST',
        body: JSON.stringify({
          userId: user.uid,
          grade: cvGrade,
          formation: cvFormation,
          enseignement: cvEnseignement,
          recherche: cvRecherche,
          encadrements: cvEncadrements,
        }),
      });
      setCvs((prev) => {
        const rest = prev.filter((item) => item.userId !== saved.userId);
        return [...rest, saved];
      });
      setCvFeedback({ message: 'CV enregistré.', severity: 'success' });
    } catch (err) {
      setCvFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    } finally {
      setCvSaving(false);
    }
  }, [user?.uid, cvGrade, cvFormation, cvEnseignement, cvRecherche, cvEncadrements]);

  const loadAffectation = useCallback(async () => {
    if (!affectationModuleId) return;
    try {
      const data = await apiFetch<ModuleAffectation>(`/affectations/modules/${affectationModuleId}`);
      setAffectation(data);
      setAffectationFeedback(null);
    } catch (err) {
      setAffectationFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    }
  }, [affectationModuleId]);

  const advanceMemoire = useCallback(async (memoire: Memoire) => {
    const index = MEMOIRE_STATUTS.indexOf(memoire.statut);
    const next = MEMOIRE_STATUTS[index + 1];
    if (!next) return;
    try {
      const updated = await apiFetch<Memoire>(`/memoires/${memoire.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut: next }),
      });
      setMemoires((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setMemoireFeedback({ message: `Jalon avancé : ${updated.statut}`, severity: 'success' });
    } catch (err) {
      setMemoireFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    }
  }, []);

  const importOrcid = useCallback(async () => {
    if (!orcid) return;
    setPublishing(true);
    setPubFeedback(null);
    try {
      const result = await apiFetch<{ imported: number; duplicates: number; total: number }>('/publications/orcid', {
        method: 'POST',
        body: JSON.stringify({ orcid }),
      });
      setPubFeedback({
        message: `Import ORCID terminé : ${result.imported} ajoutée(s), ${result.duplicates} doublon(s) sur ${result.total} publication(s).`,
        severity: 'success',
      });
      const pubs = await apiFetch<Publication[]>('/publications');
      setPublications(pubs);
    } catch (err) {
      setPubFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    } finally {
      setPublishing(false);
    }
  }, [orcid]);

  const deletePublication = useCallback(async (id: string) => {
    try {
      await apiFetch(`/publications/${id}`, { method: 'DELETE' });
      setPublications((prev) => prev.filter((pub) => pub.id !== id));
      setPubFeedback({ message: 'Publication supprimée.', severity: 'success' });
    } catch (err) {
      setPubFeedback({ message: err instanceof Error ? err.message : 'Erreur.', severity: 'error' });
    }
  }, []);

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
    if (role === 'N1' || role === 'A2') {
      apiFetch<VoeuCampaign[]>('/voeux/campagnes')
        .then((data) => {
          setCampaigns(data);
          if (role === 'N1' && data[0]) void loadVoeuStats(data[0].id);
        })
        .catch(() => undefined);
    }
    if (role === 'N1' || role === 'N2') {
      apiFetch<{ modules: Module[] }>('/catalog')
        .then((data) => {
          setModules(data.modules || []);
          if (!affectationModuleId) setAffectationModuleId(data.modules?.[0]?.id || '');
        })
        .catch(() => undefined);
    }
    if (role === 'A2') {
      apiFetch<Cv[]>('/cvs')
        .then((data) => {
          setCvs(data);
          const own = data.find((item) => item.userId === user.uid);
          if (own) {
            setCvGrade(own.grade);
            setCvFormation(own.formation);
            setCvEnseignement(own.enseignement);
            setCvRecherche(own.recherche);
            setCvEncadrements(own.encadrements);
          }
        })
        .catch(() => undefined);
      apiFetch<Memoire[]>('/memoires')
        .then(setMemoires)
        .catch(() => undefined);
    }
    if (role === 'A1' || role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') {
      apiFetch<Publication[]>('/publications')
        .then(setPublications)
        .catch(() => undefined);
    }
  }, [role, user, loadVoeuStats]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useRealtimeTableSync(
    ['presences', 'justificatifs', 'seances', 'modules', 'campagnes_voeux', 'voeux'],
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

  const absenceTotals = useMemo(() => {
    const summaries = absences?.summaries || [];
    return {
      justified: summaries.reduce((sum, summary) => sum + summary.absencesJustifiees, 0),
      unjustified: summaries.reduce((sum, summary) => sum + summary.absencesInjustifiees, 0),
    };
  }, [absences]);

  const memoireSegments = useMemo(() => {
    const labels: Record<string, string> = {
      sujet_propense: 'Sujet proposé',
      sujet_valide: 'Sujet validé',
      redaction: 'Rédaction',
      presoutenance: 'Pré-soutenance',
      depot: 'Dépôt',
    };
    const colors = [chartPalette.navy, chartPalette.azure, chartPalette.green, chartPalette.amber, chartPalette.red];
    return MEMOIRE_STATUTS.map((statut, index) => ({
      label: labels[statut] || statut,
      value: memoires.filter((memoire) => memoire.statut === statut).length,
      color: colors[index % colors.length],
    }));
  }, [memoires]);

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={tr(ROLE_DESCRIPTION[role || 'A1'])}
        actions={
          <>
            <Button component={RouterLink} to="/emploi-du-temps" variant="contained" startIcon={<CalendarMonthIcon />}>
              {tr('Emploi du temps')}
            </Button>
            {(role === 'A1' || role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') && (
              <Button component={RouterLink} to="/ressources" variant="outlined" startIcon={<FolderOpenIcon />}>
                {tr('Ressources')}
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
        <StatCard
          label={tr('Rôle')}
          value={role ? t.roles[role] : '—'}
          helper={claims?.departement || tr('Périmètre global')}
        />
        <StatCard
          label={tr('Séances visibles')}
          value={sessionsLoading ? '…' : sessions.length}
          helper={drafts > 0 ? `${drafts} ${tr('brouillon(s) à publier')}` : tr('Aucun brouillon en attente')}
        />
        {role === 'A1' ? (
          <>
            <StatCard
              label={tr('Taux injustifié max.')}
              value={`${Math.round(maxRate * 100)} %`}
              helper={alerts > 0 ? `${alerts} ${tr('module(s) au-dessus du seuil')}` : tr('Sous le seuil d’alerte')}
            />
            <StatCard
              label={tr('Module(s) en alerte')}
              value={alerts}
              helper={tr('Calculé sur les absences injustifiées')}
            />
          </>
        ) : role === 'A2' ? (
          <>
            <StatCard
              label={tr('Prochaine séance')}
              value={upcoming[0]?.creneau.debut || '—'}
              helper={upcoming[0]?.moduleIntitule || tr('Aucune séance à venir')}
            />
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ py: 2.25, display: 'flex', flexDirection: 'column', height: '100%' }}>
                <Typography variant="overline" color="text.secondary">
                  {tr('Appel')}
                </Typography>
                {upcoming[0] ? (
                  <Button
                    component={RouterLink}
                    to={`/seances/${upcoming[0].id}/appel`}
                    variant="contained"
                    color="secondary"
                    sx={{ mt: 1.5 }}
                    fullWidth
                  >
                    {tr('Appel de la séance')}
                  </Button>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {tr('Aucune séance à venir.')}
                  </Typography>
                )}
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <StatCard
              label={tr('Justificatifs en attente')}
              value={pending.length}
              helper={tr('File de validation N1')}
            />
            <StatCard
              label={tr('Périmètre')}
              value={claims?.departement || 'Global'}
              helper={claims?.faculte || tr('Toutes facultés')}
            />
          </>
        )}
      </Box>

      {role === 'A1' && absences && absences.summaries.length > 0 && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.55fr) minmax(0, 1fr)' },
            gap: 2,
            mb: 3,
          }}
        >
          <Card>
            <CardContent>
              <ChartHeader
                title={tr('Taux injustifié et seuil')}
                subtitle={tr('Le repère sombre indique le seuil configuré pour chaque module.')}
              />
              <HorizontalBarChart
                data={absences.summaries.map((summary) => ({
                  label: summary.moduleIntitule,
                  value: Math.round(summary.tauxInjustifie * 100),
                  marker: Math.round(summary.seuil * 100),
                  color: summary.alerte ? chartPalette.red : chartPalette.green,
                  hint: `${summary.moduleIntitule} : ${Math.round(summary.tauxInjustifie * 100)} % (seuil ${Math.round(summary.seuil * 100)} %)`,
                }))}
                unit=" %"
                max={100}
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <ChartHeader title={tr('Absences justifiées et injustifiées')} />
              <DonutChart
                segments={[
                  { label: tr('Justifiées'), value: absenceTotals.justified, color: chartPalette.green },
                  { label: tr('Injustifiées'), value: absenceTotals.unjustified, color: chartPalette.red },
                ]}
                centerValue={absenceTotals.justified + absenceTotals.unjustified}
                centerLabel={tr('absences')}
              />
            </CardContent>
          </Card>
        </Box>
      )}

      {role === 'A2' && memoires.length > 0 && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <ChartHeader
              title={tr('Avancement des mémoires')}
              subtitle={tr('Répartition des mémoires par jalon du parcours.')}
            />
            <HorizontalBarChart data={memoireSegments} />
          </CardContent>
        </Card>
      )}

      {(role === 'N1' || role === 'N2' || role === 'N3') && pending.length > 0 && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button component={RouterLink} to="/justificatifs" color="inherit" size="small" startIcon={<FactCheckIcon />}>
              {tr('Traiter')}
            </Button>
          }
        >
          {pending.length} {tr('justificatif(s) attendent une décision.')}
        </Alert>
      )}

      {(role === 'N1' || role === 'N2') && (
        <Box sx={{ mb: 3 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Typography variant="h2">{tr('Campagnes de vœux')}</Typography>
            {role === 'N1' && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<FactCheckIcon />}
                onClick={() => void openVoeuCampaign(voeuModuleId)}
                disabled={!voeuModuleId}
              >
                {tr('Ouvrir une campagne')}
              </Button>
            )}
          </Stack>
          {role === 'N1' && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
              <TextField
                select
                label={tr('Module')}
                value={voeuModuleId}
                onChange={(event) => setVoeuModuleId(event.target.value)}
                sx={{ minWidth: 280 }}
              >
                {modules.map((module) => (
                  <MenuItem key={module.id} value={module.id}>
                    {module.intitule}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          )}
          {voeuFeedback && <Alert severity={voeuFeedback.severity} sx={{ mb: 2 }}>{voeuFeedback.message}</Alert>}
          {campaigns.length === 0 ? (
            <Alert severity="info">
              {tr(role === 'N1' ? 'Aucune campagne de vœux pour ce département.' : 'Aucune campagne de vœux pour cette faculté.')}
            </Alert>
          ) : (
            <Stack spacing={2}>
              {campaigns.map((campaign) => (
                <Card key={campaign.id}>
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2} flexWrap="wrap">
                      <Box>
                        <Typography variant="h3">{campaign.moduleIntitule || campaign.moduleId}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {tr('Campagne ouverte le')} {new Date(campaign.createdAt).toLocaleDateString(locale)}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip label={tr(campaign.statut === 'ouverte' ? 'Ouverte' : 'Fermée')} color={campaign.statut === 'ouverte' ? 'success' : 'default'} size="small" />
                        <Button size="small" variant="outlined" onClick={() => void loadVoeuStats(campaign.id)}>{tr('Statistiques')}</Button>
                        {role === 'N1' && campaign.statut === 'ouverte' && (
                          <Button size="small" variant="contained" color="error" onClick={() => void closeVoeuCampaign(campaign.id)}>{tr('Fermer')}</Button>
                        )}
                      </Stack>
                    </Stack>
                    {stats?.campagneId === campaign.id && (
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={2.5}
                        alignItems="center"
                        sx={{ mt: 2, pt: 2, borderTop: '1px dashed', borderColor: 'divider' }}
                      >
                        <ProgressRing
                          value={Math.round(stats.taux * 100)}
                          size={104}
                          thickness={10}
                          color={stats.taux >= 0.75 ? brand.green : stats.taux >= 0.4 ? brand.azure : brand.amber}
                          caption={tr('vœux')}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="subtitle1">
                            {stats.submitted} / {stats.expectedTeachers} {tr('enseignant(s) ont répondu')}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {tr('Taux de participation à la campagne du module')} {stats.moduleId}.
                          </Typography>
                        </Box>
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </Box>
      )}

      {role === 'A2' && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h2">{tr('Campagne de vœux')}</Typography>
          {campaigns.length === 0 ? (
            <Alert severity="info">{tr('Aucune campagne de vœux ouverte pour vos modules.')}</Alert>
          ) : (
            <Card>
              <CardContent>
                <Stack component="form" spacing={2} onSubmit={submitVoeu}>
                  <Typography variant="subtitle1">{tr('Soumettre un vœu de charge de cours')}</Typography>
                  <TextField
                    select
                    required
                    label={tr('Module')}
                    value={voeuModuleId}
                    onChange={(event) => setVoeuModuleId(event.target.value)}
                  >
                    {campaigns.map((campaign) => (
                      <MenuItem key={campaign.id} value={campaign.moduleId}>
                        {campaign.moduleIntitule || campaign.moduleId}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField required label={tr('Niveau')} value={voeuNiveau} onChange={(event) => setVoeuNiveau(event.target.value)} />
                  <TextField
                    required
                    select
                    label={tr('Type de cours')}
                    value={voeuTypeCours}
                    onChange={(event) => setVoeuTypeCours(event.target.value as 'CM' | 'TD' | 'TP')}
                  >
                    <MenuItem value="CM">CM</MenuItem>
                    <MenuItem value="TD">TD</MenuItem>
                    <MenuItem value="TP">TP</MenuItem>
                  </TextField>
                  <Stack direction="row" spacing={2}>
                    <TextField required label={tr('Créneau début')} value={voeuCreneauDebut} onChange={(event) => setVoeuCreneauDebut(event.target.value)} />
                    <TextField required label={tr('Créneau fin')} value={voeuCreneauFin} onChange={(event) => setVoeuCreneauFin(event.target.value)} />
                  </Stack>
                  <TextField label={tr('Contraintes')} multiline minRows={2} value={voeuContraintes} onChange={(event) => setVoeuContraintes(event.target.value)} />
                  <Button type="submit" variant="contained" disabled={voeuSubmitting || !voeuModuleId}>
                    {voeuSubmitting ? tr('Soumission…') : tr('Soumettre mon vœu')}
                  </Button>
                  {voeuFeedback && <Alert severity={voeuFeedback.severity}>{voeuFeedback.message}</Alert>}
                </Stack>
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      {role === 'A2' && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h2">{tr('Mon CV académique')}</Typography>
          {cvFeedback && <Alert severity={cvFeedback.severity} sx={{ mb: 2 }}>{cvFeedback.message}</Alert>}
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="subtitle1">{tr('CV académique — export institutionnel (B-04)')}</Typography>
                <TextField label={tr('Grade / HDR')} value={cvGrade} onChange={(event) => setCvGrade(event.target.value)} />
                <TextField label={tr('Formation')} value={cvFormation} onChange={(event) => setCvFormation(event.target.value)} />
                <TextField label={tr('Enseignement')} multiline minRows={2} value={cvEnseignement} onChange={(event) => setCvEnseignement(event.target.value)} />
                <TextField label={tr('Recherche')} multiline minRows={2} value={cvRecherche} onChange={(event) => setCvRecherche(event.target.value)} />
                <TextField label={tr('Encadrements')} multiline minRows={2} value={cvEncadrements} onChange={(event) => setCvEncadrements(event.target.value)} />
                <Stack direction="row" spacing={2}>
                  <Button variant="contained" onClick={() => void saveCv()} disabled={cvSaving}>{tr('Enregistrer')}</Button>
                  <Button variant="outlined" onClick={() => window.print()}>{tr('Exporter PDF')}</Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      )}

      {role === 'N1' && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h2">{tr('Affectation des charges')}</Typography>
          <Card>
            <CardContent>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
                <TextField select label={tr('Module')} value={affectationModuleId} onChange={(event) => setAffectationModuleId(event.target.value)} sx={{ minWidth: 280 }}>
                  {modules.map((module) => (
                    <MenuItem key={module.id} value={module.id}>{module.intitule}</MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" onClick={() => void loadAffectation()} disabled={!affectationModuleId}>{tr("Calculer l'affectation")}</Button>
              </Stack>
              {affectationFeedback && <Alert severity={affectationFeedback.severity}>{affectationFeedback.message}</Alert>}
              {affectation && (
                <>
                  <Typography variant="subtitle1">{tr('Récapitulatif des charges (B-02)')}</Typography>
                  {affectation.recap.map((entry) => (
                    <Box key={`${entry.moduleId}-${entry.typeCours}`} sx={{ mb: 1 }}>
                      <Typography variant="body1">{entry.moduleIntitule} — {entry.typeCours} ({entry.niveau}) : {entry.heures} h</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {tr('Vœux')} : {entry.enseignants.length ? entry.enseignants.map((e) => `${e.enseignantNom} (${tr(e.statut)})`).join(', ') : tr('Aucun vœu')}
                      </Typography>
                    </Box>
                  ))}
                  <Typography variant="subtitle1">{tr('Heures complémentaires')}</Typography>
                  {affectation.heuresComplementaires.length === 0 ? (
                    <Alert severity="success">{tr('Aucune heure complémentaire : les charges planifiées sont couvertes.')}</Alert>
                  ) : (
                    <Stack spacing={0.5}>
                      {affectation.heuresComplementaires.map((item) => (
                        <Typography key={item.enseignantId} variant="body2">
                          {item.enseignantNom} : {item.heuresComplementaires} {tr('h complémentaires')}
                        </Typography>
                      ))}
                    </Stack>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {(role === 'A1' || role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h2">{tr('Publications')}</Typography>
          {role === 'A2' && pubFeedback && <Alert severity={pubFeedback.severity}>{pubFeedback.message}</Alert>}
          <Card>
            <CardContent>
              {role === 'A2' && (
                <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
                  <TextField label={tr('Identifiant ORCID (ex : 0000-0002-1825-0097)')} value={orcid} onChange={(event) => setOrcid(event.target.value)} />
                  <Button variant="contained" onClick={() => void importOrcid()} disabled={publishing || !orcid}>{tr('Importer via ORCID')}</Button>
                </Stack>
              )}
              {publications.length === 0 ? (
                <Alert severity="info">
                  {tr(role === 'A2' ? 'Aucune publication importée.' : 'Aucune publication disponible.')}
                </Alert>
              ) : (
                <Stack spacing={1}>
                  {publications.map((pub) => (
                    <Box key={pub.id} sx={{ borderBottom: '1px solid', borderColor: 'divider', pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                      <Box sx={{ flex: 1, minWidth: 200 }}>
                        <Typography variant="body1">{pub.titre}</Typography>
                        <Typography variant="body2" color="text.secondary">{pub.auteurs.join(', ')}{pub.doi ? ` — DOI : ${pub.doi}` : ''}</Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Chip label={tr(pub.statut === 'doublon' ? 'Doublon' : 'Importée')} size="small" color={pub.statut === 'doublon' ? 'default' : 'success'} />
                        {role === 'A2' && (
                          <Button size="small" variant="outlined" color="error" onClick={() => void deletePublication(pub.id)} startIcon={<DeleteIcon />}>
                            {tr('Supprimer')}
                          </Button>
                        )}
                      </Box>
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {role === 'A2' && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="h2">{tr('Suivi des mémoires')}</Typography>
          {memoireFeedback && <Alert severity={memoireFeedback.severity}>{memoireFeedback.message}</Alert>}
          {memoires.length === 0 ? (
            <Alert severity="info">{tr('Aucun mémoire encadré pour le moment.')}</Alert>
          ) : (
            <Stack spacing={2}>
              {memoires.map((memoire) => (
                <Card key={memoire.id}>
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2} flexWrap="wrap">
                      <Box>
                        <Typography variant="h3">{memoire.sujet || memoire.moduleId || memoire.id}</Typography>
                        <Typography variant="body2" color="text.secondary">{tr('Étudiant')} : {memoire.etudiantId}</Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip label={memoire.statut} color="primary" size="small" />
                        <Button size="small" variant="contained" onClick={() => void advanceMemoire(memoire)}>{tr('Avancer le jalon')}</Button>
                      </Stack>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </Box>
      )}

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="h2">{tr('Prochaines séances')}</Typography>
        <Button component={RouterLink} to="/emploi-du-temps" endIcon={<ArrowForwardIcon />}>
          {tr('Tout voir')}
        </Button>
      </Stack>
      {upcoming.length === 0 ? (
        <Alert severity="info">{tr('Aucune séance à venir dans votre périmètre.')}</Alert>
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
        {tr('Ce module ne permet aucune saisie de notes : les résultats restent exclusivement dans PROGRES.')}
      </Alert>
    </>
  );
}
