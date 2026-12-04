import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/Download';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderIcon from '@mui/icons-material/Folder';
import HistoryIcon from '@mui/icons-material/History';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SchoolIcon from '@mui/icons-material/School';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import type {
  Group,
  Module,
  Resource,
  ResourceType,
  ResourceVersion,
  Room,
  UserProfile,
} from '../../shared/types';
import { apiFetch, downloadWithAuth } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { ChartHeader, DonutChart, HorizontalBarChart, chartPalette } from '../components/charts';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { useI18n } from '../i18n';

interface Catalog {
  modules: (Module & { id: string })[];
  groups: (Group & { id: string })[];
  teachers: (UserProfile & { id: string })[];
  rooms: (Room & { id: string })[];
}

const TYPE_LABELS: Record<ResourceType, string> = {
  cours: 'Cours',
  td: 'TD',
  annales: 'Annales',
  bibliographie: 'Bibliographie',
  video: 'Vidéo',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function ResourcesPage() {
  const { role, claims } = useAuth();
  const { lang, tr } = useI18n();
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [moduleId, setModuleId] = useState('');
  const [openSpecialities, setOpenSpecialities] = useState<Record<string, boolean>>({});
  const [openLevels, setOpenLevels] = useState<Record<string, boolean>>({});
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadType, setUploadType] = useState<ResourceType>('cours');
  const [uploadTitle, setUploadTitle] = useState('');
  const [audienceGroupeId, setAudienceGroupeId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<{ resource: Resource; versions: ResourceVersion[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [versionTarget, setVersionTarget] = useState<Resource | null>(null);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionComment, setVersionComment] = useState('');
  const [directId, setDirectId] = useState('RESS-M2-TD-G1');
  const [directError, setDirectError] = useState<string | null>(null);

  const canUpload = role === 'A2' && (claims?.moduleIds || []).includes(moduleId);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apiFetch<Catalog>('/catalog');
      setCatalog(data);
      if (data.modules.length) {
        setModuleId((current) => current || data.modules[0].id);
        setOpenSpecialities((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const next: Record<string, boolean> = {};
          for (const mod of data.modules) next[mod.specialite] = true;
          return next;
        });
        setOpenLevels((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const next: Record<string, boolean> = {};
          for (const mod of data.modules) next[`${mod.specialite}::${mod.niveau}`] = true;
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Catalogue indisponible.'));
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadResources = useCallback(async (silent = false) => {
    if (!moduleId) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const items = await apiFetch<Resource[]>(`/resources?moduleId=${encodeURIComponent(moduleId)}`);
      setResources(items);
      if (items.length) {
        setDirectId((current) =>
          current === 'RESS-M2-TD-G1' && !items.some((r) => r.id === current)
            ? items[0].id
            : current,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Impossible de charger les ressources.'));
      setResources([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => {
    void loadResources(false);
  }, [loadResources]);

  useRealtimeTableSync(
    ['ressources', 'ressource_versions', 'modules', 'groupes'],
    () => {
      void loadCatalog();
      void loadResources(true);
      if (detail?.resource.id) {
        apiFetch<{ resource: Resource; versions: ResourceVersion[] }>(`/resources/${detail.resource.id}`)
          .then(setDetail)
          .catch(() => undefined);
      }
    },
  );

  // Tree hierarchy: Spécialité -> Niveau -> Module (R-02)
  const moduleTree = useMemo(() => {
    const tree = new Map<string, Map<string, (Module & { id: string })[]>>();
    for (const mod of catalog?.modules || []) {
      const levels = tree.get(mod.specialite) || new Map<string, (Module & { id: string })[]>();
      const list = levels.get(mod.niveau) || [];
      list.push(mod);
      levels.set(mod.niveau, list);
      tree.set(mod.specialite, levels);
    }
    return tree;
  }, [catalog?.modules]);

  const selectedModule = catalog?.modules.find((module) => module.id === moduleId);
  const eligibleGroups = useMemo(
    () =>
      (catalog?.groups || []).filter(
        (group) => !selectedModule || group.departement === selectedModule.departement,
      ),
    [catalog?.groups, selectedModule],
  );
  const totalDownloads = useMemo(
    () => resources.reduce((sum, r) => sum + (r.telechargements || 0), 0),
    [resources],
  );

  const typeSegments = (Object.keys(TYPE_LABELS) as ResourceType[]).map((type, index) => ({
    label: TYPE_LABELS[type],
    value: resources.filter((resource) => resource.type === type).length,
    color: [chartPalette.navy, chartPalette.azure, chartPalette.green, chartPalette.amber, chartPalette.red][
      index % 5
    ],
  }));

  const downloadBars = [...resources]
    .sort((a, b) => (b.telechargements || 0) - (a.telechargements || 0))
    .slice(0, 6)
    .map((resource, index) => ({
      label: resource.intitule,
      value: resource.telechargements || 0,
      color: [chartPalette.azure, chartPalette.navy, chartPalette.green, chartPalette.amber, chartPalette.red, chartPalette.muted][
        index % 6
      ],
    }));

  async function submitUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('fichier', file);
      form.append('moduleId', moduleId);
      form.append('type', uploadType);
      form.append('intitule', uploadTitle);
      if (audienceGroupeId) form.append('audienceGroupeId', audienceGroupeId);
      await apiFetch('/resources', { method: 'POST', body: form });
      setUploadOpen(false);
      setFile(null);
      setUploadTitle('');
      setAudienceGroupeId('');
      setSnackbar(tr('Ressource déposée. Elle est visible immédiatement pour vous et les étudiants autorisés.'));
      await loadResources(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Dépôt impossible.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitVersion(event: FormEvent) {
    event.preventDefault();
    if (!versionTarget || !versionFile) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('fichier', versionFile);
      form.append('commentaire', versionComment);
      await apiFetch(`/resources/${versionTarget.id}/versions`, { method: 'POST', body: form });
      setVersionTarget(null);
      setVersionFile(null);
      setVersionComment('');
      setSnackbar(tr('Nouvelle version publiée.'));
      await loadResources(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Versionnement impossible.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function openDetail(resource: Resource) {
    setDetailLoading(true);
    setError(null);
    try {
      setDetail(await apiFetch<{ resource: Resource; versions: ResourceVersion[] }>(`/resources/${resource.id}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Détail indisponible.'));
    } finally {
      setDetailLoading(false);
    }
  }

  async function download(resource: Resource, versionId?: string) {
    setDirectError(null);
    try {
      await downloadWithAuth(
        `/resources/${resource.id}/download${versionId ? `?version=${versionId}` : ''}`,
        `${resource.intitule}.${resource.fichierNom.split('.').pop() || 'bin'}`,
      );
      await loadResources(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : tr('Téléchargement impossible.');
      setDirectError(message);
      setError(message);
    }
  }

  async function testDirectAccess() {
    setDirectError(null);
    try {
      await downloadWithAuth(`/resources/${directId}/download`, 'acces-direct');
      setSnackbar(tr('Accès autorisé : le fichier a été téléchargé.'));
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : tr('Accès refusé.'));
    }
  }

  return (
    <>
      <PageHeader
        title="Ressources pédagogiques"
        subtitle="Arborescence spécialité → niveau → module · contrôle d’accès serveur (RBAC) et versionnement des fichiers."
        actions={
          canUpload ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setUploadOpen(true)}>
              {tr('Déposer une ressource')}
            </Button>
          ) : undefined
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '330px minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
        <Stack spacing={2}>
          <Card>
            <CardContent>
              <Typography variant="h3" gutterBottom>
                {tr('Arborescence des modules')}
              </Typography>
              <List dense disablePadding>
                {[...moduleTree.entries()].map(([specialite, levels]) => {
                  const specOpen = Boolean(openSpecialities[specialite]);
                  return (
                    <Box key={specialite}>
                      <ListItemButton
                        onClick={() =>
                          setOpenSpecialities((prev) => ({ ...prev, [specialite]: !specOpen }))
                        }
                        sx={{ borderRadius: 1.5 }}
                      >
                        <ListItemIcon sx={{ minWidth: 32 }}>
                          <FolderIcon fontSize="small" color="primary" />
                        </ListItemIcon>
                        <ListItemText
                          primary={specialite}
                          primaryTypographyProps={{ fontWeight: 700, variant: 'body2' }}
                        />
                        {specOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                      </ListItemButton>
                      <Collapse in={specOpen} timeout="auto" unmountOnExit>
                        <List dense disablePadding sx={{ pl: 2 }}>
                          {[...levels.entries()].map(([niveau, mods]) => {
                            const levelKey = `${specialite}::${niveau}`;
                            const levelOpen = Boolean(openLevels[levelKey]);
                            return (
                              <Box key={levelKey}>
                                <ListItemButton
                                  onClick={() =>
                                    setOpenLevels((prev) => ({ ...prev, [levelKey]: !levelOpen }))
                                  }
                                  sx={{ borderRadius: 1.5 }}
                                >
                                  <ListItemIcon sx={{ minWidth: 30 }}>
                                    <SchoolIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                                  </ListItemIcon>
                                  <ListItemText
                                    primary={niveau}
                                    primaryTypographyProps={{ fontWeight: 600, variant: 'body2' }}
                                  />
                                  {levelOpen ? (
                                    <ExpandLessIcon fontSize="small" />
                                  ) : (
                                    <ExpandMoreIcon fontSize="small" />
                                  )}
                                </ListItemButton>
                                <Collapse in={levelOpen} timeout="auto" unmountOnExit>
                                  <List dense disablePadding sx={{ pl: 2 }}>
                                    {mods.map((mod) => (
                                      <ListItemButton
                                        key={mod.id}
                                        selected={moduleId === mod.id}
                                        onClick={() => setModuleId(mod.id)}
                                        sx={{ borderRadius: 1.5, mb: 0.25 }}
                                      >
                                        <ListItemIcon sx={{ minWidth: 28 }}>
                                          <MenuBookIcon fontSize="small" />
                                        </ListItemIcon>
                                        <ListItemText
                                          primary={`${mod.id} — ${mod.intitule}`}
                                          primaryTypographyProps={{ variant: 'body2' }}
                                        />
                                      </ListItemButton>
                                    ))}
                                  </List>
                                </Collapse>
                              </Box>
                            );
                          })}
                        </List>
                      </Collapse>
                    </Box>
                  );
                })}
              </List>

              {selectedModule && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Stack spacing={1}>
                    <Typography variant="body2" color="text.secondary">
                      {selectedModule.specialite} · {selectedModule.niveau}
                    </Typography>
                    <Chip label={selectedModule.departement} size="small" variant="outlined" />
                    <Typography variant="caption" color="text.secondary">
                      {tr('Seuil d’absence')} : {selectedModule.seuilAbsences} {tr('absences injustifiées')}
                    </Typography>
                  </Stack>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h3" gutterBottom>
                {tr('CEIL — Langues (Bonus)')}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {tr('Accès aux ressources linguistiques du Centre d’Enseignement Intensif des Langues.')}
              </Typography>
              <Button
                size="small"
                variant="outlined"
                endIcon={<OpenInNewIcon />}
                component="a"
                href="https://www.univ-alger.dz/"
                target="_blank"
                rel="noopener noreferrer"
                fullWidth
              >
                {tr('Ouvrir les ressources CEIL')}
              </Button>
            </CardContent>
          </Card>
        </Stack>

        <Box>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={{ xs: 0.25, sm: 2.5 }}
            sx={{
              mb: 2,
              px: 2,
              py: 1.25,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '6px',
              bgcolor: 'background.paper',
            }}
            aria-label={tr('Résumé des ressources du module')}
          >
            <Typography variant="body2">
              <Box component="span" sx={{ fontWeight: 600 }}>
                {loading ? '…' : resources.length}
              </Box>{' '}
              {tr('ressource(s)')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
                {loading ? '…' : totalDownloads}
              </Box>{' '}
              {tr('téléchargement(s) cumulés')}
            </Typography>
            {selectedModule && (
              <Typography
                variant="body2"
                color="text.secondary"
                noWrap
                sx={{ ml: { sm: 'auto' }, display: { xs: 'none', sm: 'block' } }}
              >
                {selectedModule.intitule}
              </Typography>
            )}
          </Stack>

          {(role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') && (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.45fr) minmax(0, 1fr)' },
                gap: 2,
                mb: 2,
              }}
            >
              <Card>
                <CardContent>
                  <ChartHeader
                    title={tr('Téléchargements par ressource')}
                    subtitle={tr('Ressources du module, classées par téléchargements.')}
                  />
                  {downloadBars.length > 0 ? (
                    <HorizontalBarChart data={downloadBars} />
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                      {tr('Aucune ressource pour ce module.')}
                    </Typography>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <ChartHeader title={tr('Types de ressources')} subtitle={tr('Répartition du module sélectionné.')} />
                  <DonutChart
                    segments={typeSegments}
                    size={138}
                    thickness={15}
                    stacked
                    centerValue={resources.length}
                    centerLabel={tr('ressources')}
                  />
                </CardContent>
              </Card>
            </Box>
          )}

          {loading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                gap: 2,
              }}
            >
              {resources.map((resource) => (
                <Card key={resource.id}>
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" spacing={1} alignItems="flex-start">
                      <Box>
                        <Typography variant="h3">{resource.intitule}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {resource.moduleId} · v{resource.currentVersion} · {formatSize(resource.taille)}
                        </Typography>
                      </Box>
                      <Chip label={tr(TYPE_LABELS[resource.type])} size="small" variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                      {resource.auteurNom} · {new Date(resource.date).toLocaleDateString('fr-FR')}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                      {resource.audienceGroupeId ? (
                        <Chip label={`${tr('Groupe')} ${resource.audienceGroupeId}`} size="small" variant="outlined" />
                      ) : (
                        <Chip label={tr('Tous les groupes du module')} size="small" variant="outlined" />
                      )}
                      <Chip label={`${resource.telechargements || 0} ${tr('téléchargement(s)')}`} size="small" variant="outlined" />
                    </Stack>
                    <Divider sx={{ my: 2 }} />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button size="small" variant="contained" startIcon={<DownloadIcon />} onClick={() => void download(resource)}>
                        {tr('Télécharger')}
                      </Button>
                      <Button size="small" startIcon={<HistoryIcon />} onClick={() => void openDetail(resource)}>
                        {tr('Versions')}
                      </Button>
                      {role === 'A2' && (claims?.moduleIds || []).includes(resource.moduleId) && (
                        <Button size="small" startIcon={<UploadFileIcon />} onClick={() => setVersionTarget(resource)}>
                          {tr('Nouvelle version')}
                        </Button>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
              {resources.length === 0 && (
                <Alert severity="info">
                  {tr('Aucune ressource visible pour ce module. Les ressources peuvent être limitées à un groupe.')}
                </Alert>
              )}
            </Box>
          )}

          <Accordion sx={{ mt: 3 }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography fontWeight={700}>{tr('Contrôle d’accès direct (démonstration)')}</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {tr('Testez l’accès à une ressource par son identifiant, comme le ferait un autre profil. Le serveur vérifie les claims Supabase, pas seulement l’interface.')}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  label={tr('Identifiant de ressource')}
                  value={directId}
                  onChange={(event) => setDirectId(event.target.value)}
                  fullWidth
                />
                <Button variant="outlined" onClick={() => void testDirectAccess()}>
                  {tr('Tester')}
                </Button>
              </Stack>
              {directError && <Alert severity="error" sx={{ mt: 2 }}>{directError}</Alert>}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {tr('Exemples')} : RESS-M1-BIB-1 (M1) · RESS-M2-TD-G1 (M2, {tr('groupe')} G1).
              </Typography>
            </AccordionDetails>
          </Accordion>
        </Box>
      </Box>

      <Dialog open={uploadOpen} onClose={() => setUploadOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('Déposer une ressource')} — {selectedModule?.intitule}</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={submitUpload} sx={{ mt: 1 }}>
            <TextField
              select
              label={tr('Type')}
              value={uploadType}
              onChange={(event) => setUploadType(event.target.value as ResourceType)}
              fullWidth
            >
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label={tr('Intitulé')}
              value={uploadTitle}
              onChange={(event) => setUploadTitle(event.target.value)}
              placeholder={tr('Ex. Chapitre 3 — complexité')}
              fullWidth
            />
            <TextField
              select
              label={tr('Audience')}
              value={audienceGroupeId}
              onChange={(event) => setAudienceGroupeId(event.target.value)}
              fullWidth
            >
              <MenuItem value="">{tr('Tous les groupes du module')}</MenuItem>
              {eligibleGroups.map((group) => (
                <MenuItem key={group.id} value={group.id}>
                  {group.libelle}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="outlined" component="label" startIcon={<UploadFileIcon />}>
              {file ? file.name : tr('Choisir un fichier (PDF, PPT, MP4, DOC, TXT — 25 Mo max.)')}
              <input
                hidden
                type="file"
                accept=".pdf,.ppt,.pptx,.mp4,.doc,.docx,.txt"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </Button>
            <Typography variant="caption" color="text.secondary">
              {tr('Le fichier est renommé avec un UUID et stocké dans un bucket Supabase Storage privé.')}
            </Typography>
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setUploadOpen(false)} disabled={submitting}>
                {tr('Annuler')}
              </Button>
              <Button type="submit" variant="contained" disabled={!file || submitting}>
                {submitting ? tr('Dépôt…') : tr('Déposer')}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(versionTarget)} onClose={() => setVersionTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('Nouvelle version')} — {versionTarget?.intitule}</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={submitVersion} sx={{ mt: 1 }}>
            <Alert severity="info">
              {tr('La version actuelle reste accessible dans l’historique. Les liens de téléchargement pointent vers la version courante.')}
            </Alert>
            <Button variant="outlined" component="label" startIcon={<UploadFileIcon />}>
              {versionFile ? versionFile.name : tr('Choisir le nouveau fichier')}
              <input
                hidden
                type="file"
                accept=".pdf,.ppt,.pptx,.mp4,.doc,.docx,.txt"
                onChange={(event) => setVersionFile(event.target.files?.[0] || null)}
              />
            </Button>
            <TextField
              label={tr('Commentaire de version')}
              value={versionComment}
              onChange={(event) => setVersionComment(event.target.value)}
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setVersionTarget(null)} disabled={submitting}>
                {tr('Annuler')}
              </Button>
              <Button type="submit" variant="contained" disabled={!versionFile || submitting}>
                {submitting ? tr('Envoi…') : tr('Publier la version')}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail) || detailLoading} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('Historique des versions')}</DialogTitle>
        <DialogContent>
          {detailLoading ? (
            <CircularProgress />
          ) : (
            <Stack spacing={2} sx={{ mt: 1 }}>
              {detail?.resource && (
                <Box>
                  <Typography variant="h3">{detail.resource.intitule}</Typography>
                  <Typography color="text.secondary">
                    {detail.resource.moduleIntitule} · {tr('version courante')} v{detail.resource.currentVersion}
                  </Typography>
                </Box>
              )}
              {detail?.versions.map((version) => (
                <Card key={version.id} variant="outlined">
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Box>
                        <Typography fontWeight={700}>v{version.version} · {version.fichierNom}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {version.auteurNom} · {new Date(version.date).toLocaleDateString(locale)} ·{' '}
                          {formatSize(version.taille)}
                        </Typography>
                        {version.commentaire && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {version.commentaire}
                          </Typography>
                        )}
                      </Box>
                      <Button
                        size="small"
                        startIcon={<DownloadIcon />}
                        onClick={() => detail && void download(detail.resource, version.id)}
                      >
                        {tr('Télécharger')}
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetail(null)}>{tr('Fermer')}</Button>
        </DialogActions>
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
