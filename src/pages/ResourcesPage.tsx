import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/Download';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HistoryIcon from '@mui/icons-material/History';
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
import { formatLongDate } from '../utils/date';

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
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [moduleId, setModuleId] = useState('');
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

  useEffect(() => {
    apiFetch<Catalog>('/catalog')
      .then((data) => {
        setCatalog(data);
        if (data.modules.length) setModuleId((current) => current || data.modules[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Catalogue indisponible.'));
  }, []);

  const loadResources = useCallback(async () => {
    if (!moduleId) return;
    setLoading(true);
    setError(null);
    try {
      setResources(await apiFetch<Resource[]>(`/resources?moduleId=${encodeURIComponent(moduleId)}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les ressources.');
      setResources([]);
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  async function refreshCatalogAndResources() {
    await loadResources();
  }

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
      setSnackbar('Ressource déposée. Les étudiants autorisés la voient immédiatement.');
      await refreshCatalogAndResources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dépôt impossible.');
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
      setSnackbar('Nouvelle version publiée.');
      await refreshCatalogAndResources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Versionnement impossible.');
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
      setError(err instanceof Error ? err.message : 'Détail indisponible.');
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
      await loadResources();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Téléchargement impossible.';
      setDirectError(message);
      setError(message);
    }
  }

  async function testDirectAccess() {
    setDirectError(null);
    try {
      await downloadWithAuth(`/resources/${directId}/download`, 'acces-direct');
      setSnackbar('Accès autorisé : le fichier a été téléchargé.');
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : 'Accès refusé.');
    }
  }

  const selectedModule = catalog?.modules.find((module) => module.id === moduleId);

  return (
    <>
      <PageHeader
        title="Ressources pédagogiques"
        subtitle="Fichiers stockés sur le serveur Express, hors racine web, et servis uniquement après contrôle RBAC."
        actions={
          canUpload ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setUploadOpen(true)}>
              Déposer une ressource
            </Button>
          ) : undefined
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '300px minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
        <Card>
          <CardContent>
            <Typography variant="h3" gutterBottom>
              Modules
            </Typography>
            <TextField
              select
              fullWidth
              size="small"
              label="Choisir un module"
              value={moduleId}
              onChange={(event) => setModuleId(event.target.value)}
              sx={{ mb: 2 }}
            >
              {(catalog?.modules || []).map((module) => (
                <MenuItem key={module.id} value={module.id}>
                  {module.id} — {module.intitule}
                </MenuItem>
              ))}
            </TextField>
            {selectedModule && (
              <Stack spacing={1}>
                <Typography variant="body2" color="text.secondary">
                  {selectedModule.specialite} · {selectedModule.niveau}
                </Typography>
                <Chip label={selectedModule.departement} size="small" variant="outlined" />
                <Typography variant="caption" color="text.secondary">
                  Seuil d’absence : {Math.round(selectedModule.seuilAbsence * 100)} %
                </Typography>
              </Stack>
            )}
          </CardContent>
        </Card>

        <Box>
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
                      <Chip label={TYPE_LABELS[resource.type]} size="small" color="secondary" variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                      {resource.auteurNom} · {new Date(resource.date).toLocaleDateString('fr-FR')}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                      {resource.audienceGroupeId ? (
                        <Chip label={`Groupe ${resource.audienceGroupeId}`} size="small" variant="outlined" />
                      ) : (
                        <Chip label="Tous les groupes du module" size="small" variant="outlined" />
                      )}
                      <Chip label={`${resource.telechargements || 0} téléchargement(s)`} size="small" variant="outlined" />
                    </Stack>
                    <Divider sx={{ my: 2 }} />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button size="small" variant="contained" startIcon={<DownloadIcon />} onClick={() => void download(resource)}>
                        Télécharger
                      </Button>
                      <Button size="small" startIcon={<HistoryIcon />} onClick={() => void openDetail(resource)}>
                        Versions
                      </Button>
                      {role === 'A2' && (claims?.moduleIds || []).includes(resource.moduleId) && (
                        <Button size="small" startIcon={<UploadFileIcon />} onClick={() => setVersionTarget(resource)}>
                          Nouvelle version
                        </Button>
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
              {resources.length === 0 && (
                <Alert severity="info">
                  Aucune ressource visible pour ce module. Les ressources peuvent être limitées à
                  un groupe.
                </Alert>
              )}
            </Box>
          )}

          <Accordion sx={{ mt: 3 }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography fontWeight={700}>Contrôle d’accès direct (démonstration)</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Testez l’accès à une ressource par son identifiant, comme le ferait un autre profil.
                Le serveur vérifie les claims Firebase, pas seulement l’interface.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  label="Identifiant de ressource"
                  value={directId}
                  onChange={(event) => setDirectId(event.target.value)}
                  fullWidth
                />
                <Button variant="outlined" onClick={() => void testDirectAccess()}>
                  Tester
                </Button>
              </Stack>
              {directError && <Alert severity="error" sx={{ mt: 2 }}>{directError}</Alert>}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Exemples : RESS-M1-BIB-1 (M1) · RESS-M2-TD-G1 (M2, groupe G1).
              </Typography>
            </AccordionDetails>
          </Accordion>
        </Box>
      </Box>

      <Dialog open={uploadOpen} onClose={() => setUploadOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Déposer une ressource — {selectedModule?.intitule}</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={submitUpload} sx={{ mt: 1 }}>
            <TextField
              select
              label="Type"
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
              label="Intitulé"
              value={uploadTitle}
              onChange={(event) => setUploadTitle(event.target.value)}
              placeholder="Ex. Chapitre 3 — complexité"
              fullWidth
            />
            <TextField
              select
              label="Audience"
              value={audienceGroupeId}
              onChange={(event) => setAudienceGroupeId(event.target.value)}
              fullWidth
            >
              <MenuItem value="">Tous les groupes du module</MenuItem>
              {(catalog?.groups || []).map((group) => (
                <MenuItem key={group.id} value={group.id}>
                  {group.libelle}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="outlined" component="label" startIcon={<UploadFileIcon />}>
              {file ? file.name : 'Choisir un fichier (PDF, PPT, MP4, DOC, TXT — 25 Mo max.)'}
              <input
                hidden
                type="file"
                accept=".pdf,.ppt,.pptx,.mp4,.doc,.docx,.txt"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </Button>
            <Typography variant="caption" color="text.secondary">
              Le fichier est renommé avec un UUID et écrit dans server/uploads, hors du dossier
              public.
            </Typography>
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setUploadOpen(false)} disabled={submitting}>
                Annuler
              </Button>
              <Button type="submit" variant="contained" disabled={!file || submitting}>
                {submitting ? 'Dépôt…' : 'Déposer'}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(versionTarget)} onClose={() => setVersionTarget(null)} fullWidth maxWidth="sm">
        <DialogTitle>Nouvelle version — {versionTarget?.intitule}</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} onSubmit={submitVersion} sx={{ mt: 1 }}>
            <Alert severity="info">
              La version actuelle reste accessible dans l’historique. Les liens de téléchargement
              pointent vers la version courante.
            </Alert>
            <Button variant="outlined" component="label" startIcon={<UploadFileIcon />}>
              {versionFile ? versionFile.name : 'Choisir le nouveau fichier'}
              <input
                hidden
                type="file"
                accept=".pdf,.ppt,.pptx,.mp4,.doc,.docx,.txt"
                onChange={(event) => setVersionFile(event.target.files?.[0] || null)}
              />
            </Button>
            <TextField
              label="Commentaire de version"
              value={versionComment}
              onChange={(event) => setVersionComment(event.target.value)}
              fullWidth
            />
            <DialogActions sx={{ px: 0 }}>
              <Button onClick={() => setVersionTarget(null)} disabled={submitting}>
                Annuler
              </Button>
              <Button type="submit" variant="contained" disabled={!versionFile || submitting}>
                {submitting ? 'Envoi…' : 'Publier la version'}
              </Button>
            </DialogActions>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail) || detailLoading} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>Historique des versions</DialogTitle>
        <DialogContent>
          {detailLoading ? (
            <CircularProgress />
          ) : (
            <Stack spacing={2} sx={{ mt: 1 }}>
              {detail?.resource && (
                <Box>
                  <Typography variant="h3">{detail.resource.intitule}</Typography>
                  <Typography color="text.secondary">
                    {detail.resource.moduleIntitule} · version courante v{detail.resource.currentVersion}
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
                          {version.auteurNom} · {new Date(version.date).toLocaleDateString('fr-FR')} ·{' '}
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
                        Télécharger
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetail(null)}>Fermer</Button>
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
