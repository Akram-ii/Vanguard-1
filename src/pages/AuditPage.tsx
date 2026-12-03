import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { AuditLog, SystemResilienceStatus } from '../../shared/types';
import { apiFetch } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../components/PageHeader';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';

export function AuditPage() {
  const { role } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [resilience, setResilience] = useState<SystemResilienceStatus>({
    r13Degraded: false,
    progresDegraded: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [auditData, resStatus] = await Promise.all([
        apiFetch<AuditLog[]>('/audit-logs?limit=100'),
        apiFetch<SystemResilienceStatus>('/mock/resilience'),
      ]);
      setLogs(auditData);
      setResilience(resStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Journal indisponible.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useRealtimeTableSync(['audit_logs'], () => {
    void load(true);
  });

  async function toggleResilience(patch: Partial<SystemResilienceStatus>) {
    setError(null);
    try {
      const next = await apiFetch<SystemResilienceStatus>('/mock/resilience', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      setResilience(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mise à jour impossible.');
    }
  }

  return (
    <>
      <PageHeader
        title="Traçabilité & Résilience"
        subtitle="Journal horodaté des actions de validation et simulation du mode dégradé des API externes."
        actions={
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void load(false)}>
            Actualiser
          </Button>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h3" gutterBottom>
            Résilience des intégrations externes (R13 &amp; PROGRES)
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Activez une panne simulée pour vérifier que R2 Pédagogie reste utilisable en mode
            dégradé avec un message clair et sans perte ni doublon.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
            <FormControlLabel
              control={
                <Switch
                  checked={resilience.r13Degraded}
                  onChange={(_e, checked) => void toggleResilience({ r13Degraded: checked })}
                  disabled={!['N1', 'N2', 'N3'].includes(role || '')}
                />
              }
              label="Simuler panne API R13 Salles (mode dégradé)"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={resilience.progresDegraded}
                  onChange={(_e, checked) => void toggleResilience({ progresDegraded: checked })}
                  disabled={!['N1', 'N2', 'N3'].includes(role || '')}
                />
              }
              label="Simuler panne API PROGRES (mode dégradé)"
            />
          </Stack>
          {(resilience.r13Degraded || resilience.progresDegraded) && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Mode dégradé actif :{' '}
              {[
                resilience.r13Degraded ? 'R13 (vérification locale)' : '',
                resilience.progresDegraded ? 'PROGRES (file idempotente)' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h3" sx={{ mb: 2 }}>
            Journal d’audit horodaté ({logs.length})
          </Typography>
          {loading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : logs.length === 0 ? (
            <Alert severity="info">Aucune entrée d’audit dans votre périmètre.</Alert>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Horodatage</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Acteur</TableCell>
                    <TableCell>Entité</TableCell>
                    <TableCell>Détails</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {new Date(log.createdAt).toLocaleString('fr-FR')}
                      </TableCell>
                      <TableCell>
                        <Chip label={log.action} size="small" variant="outlined" color="primary" />
                      </TableCell>
                      <TableCell>{log.acteurNom}</TableCell>
                      <TableCell>
                        {log.entite} · {log.entiteId}
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {JSON.stringify(log.metadata || {})}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </CardContent>
      </Card>
    </>
  );
}
