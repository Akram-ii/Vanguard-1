import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import type { Justification } from '../../shared/types';
import { apiFetch, downloadWithAuth } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { formatLongDate } from '../utils/date';

export function JustificationsPage() {
  const { role } = useAuth();
  const [items, setItems] = useState<Justification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Justification | null>(null);
  const [decision, setDecision] = useState<'accepte' | 'refuse'>('accepte');
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await apiFetch<Justification[]>('/justifications'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les justificatifs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = items.filter((item) => item.statut === 'en_attente');
  const processed = items.filter((item) => item.statut !== 'en_attente');
  const canDecide = role === 'N1';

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
      setSnackbar(decision === 'accepte' ? 'Justificatif accepté et étudiant notifié.' : 'Justificatif refusé et étudiant notifié.');
      await load();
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
        title="Justificatifs"
        subtitle="File de validation du département. Une décision notifie l’étudiant et recalcule le taux d’absence."
      />
      {!canDecide && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Consultation en lecture seule pour votre profil. Seul le chef de département valide.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Typography variant="h2" sx={{ mb: 2 }}>
        En attente ({pending.length})
      </Typography>
      <Stack spacing={1.5} sx={{ mb: 4 }}>
        {pending.map((item) => (
          <Card key={item.id}>
            <CardContent>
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
            </CardContent>
          </Card>
        ))}
        {processed.length === 0 && <Alert severity="info">Aucun justificatif traité.</Alert>}
      </Stack>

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
            <Typography variant="caption" color="text.secondary">
              L’étudiant reçoit une notification dans le portail. La décision est journalisée.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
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

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={5000}
        onClose={() => setSnackbar(null)}
        message={snackbar || ''}
      />
    </>
  );
}
