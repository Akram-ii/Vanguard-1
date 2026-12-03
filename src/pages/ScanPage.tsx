import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import SchoolIcon from '@mui/icons-material/School';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import type { Presence, Session } from '../../shared/types';
import { apiFetch } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { db } from '../firebase';
import { formatLongDate } from '../utils/date';
import { withId } from '../utils/firestore';

type ScanState = 'saisie' | 'envoi' | 'en_attente' | 'validee' | 'refusee' | 'erreur';

interface ScanResult {
  presence: Presence;
  session: Session;
  duplicate: boolean;
}

export function ScanPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { role, user, profile } = useAuth();
  const [state, setState] = useState<ScanState>('saisie');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!result) return;
    const unsubscribe = onSnapshot(
      doc(db, 'presences', result.presence.id),
      (snapshot) => {
        if (!snapshot.exists()) return;
        const presence = withId<Presence>(snapshot.id, snapshot.data());
        if (presence.validation === 'validee') setState('validee');
        if (presence.validation === 'refusee') setState('refusee');
        if (presence.validation === 'en_attente') setState('en_attente');
      },
      () => undefined,
    );
    return unsubscribe;
  }, [result]);

  async function submit() {
    setError(null);
    if (!token) {
      setError('Lien de scan incomplet. Scannez à nouveau le QR affiché par l’enseignant.');
      setState('erreur');
      return;
    }
    setState('envoi');
    try {
      const data = await apiFetch<ScanResult>('/qr/scan', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      setResult(data);
      setState(data.presence.validation === 'validee' ? 'validee' : 'en_attente');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan impossible.');
      setState('erreur');
    }
  }

  if (role && role !== 'A1') {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="warning">
          La page de scan est réservée aux étudiants. Votre profil connecté est {role}.
        </Alert>
      </Container>
    );
  }

  const session = result?.session;
  const pending = state === 'en_attente';
  const validated = state === 'validee';
  const refused = state === 'refusee';

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#eef3f9', py: { xs: 3, md: 7 } }}>
      <Container maxWidth="sm">
        <Stack spacing={2.5}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Box
              sx={{
                width: 46,
                height: 46,
                borderRadius: 2,
                bgcolor: 'primary.main',
                color: 'white',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <SchoolIcon />
            </Box>
            <Box>
              <Typography variant="h3">Appel QR</Typography>
              <Typography variant="body2" color="text.secondary">
                Portail Universitaire · R2 Pédagogie
              </Typography>
            </Box>
          </Stack>

          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <QrCodeScannerIcon color="primary" />
                  <Typography variant="h3">Demande de présence</Typography>
                </Stack>
                <Typography color="text.secondary">
                  {profile?.nom ? `Bonjour ${profile.nom}. ` : ''}
                  Votre identité est lue depuis votre compte Firebase. Aucun nom n’est saisi
                  dans cette page.
                </Typography>
                {session && (
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#f6f9fc' }}>
                    <Typography fontWeight={700}>{session.moduleIntitule}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {session.groupeLibelle} · {formatLongDate(session.jour)} ·{' '}
                      {session.creneau.debut}–{session.creneau.fin}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {session.enseignantNom} · {session.salleLibelle}
                    </Typography>
                    <Chip label="Validation par l’enseignant" size="small" sx={{ mt: 1 }} />
                  </Box>
                )}

                {state === 'saisie' && (
                  <>
                    <Alert severity="info">
                      Le QR est valable quelques instants et seulement autour du créneau de la
                      séance. Vous devez être connecté avec votre propre compte.
                    </Alert>
                    <Button
                      variant="contained"
                      size="large"
                      onClick={() => void submit()}
                      startIcon={<QrCodeScannerIcon />}
                    >
                      Envoyer ma présence
                    </Button>
                  </>
                )}

                {state === 'envoi' && (
                  <Stack direction="row" spacing={2} alignItems="center">
                    <CircularProgress size={24} />
                    <Typography>Envoi de la demande…</Typography>
                  </Stack>
                )}

                {pending && (
                  <Alert severity="warning" icon={<HourglassTopIcon />}>
                    Demande envoyée. Elle attend la validation de l’enseignant. Vous pouvez
                    fermer cette page : la validation apparaîtra aussi dans vos notifications.
                  </Alert>
                )}

                {validated && (
                  <Alert severity="success" icon={<CheckCircleIcon />}>
                    Présence validée par l’enseignant. Elle est maintenant enregistrée dans
                    votre suivi d’assiduité.
                  </Alert>
                )}

                {refused && (
                  <Alert severity="error" icon={<ErrorOutlineIcon />}>
                    L’enseignant n’a pas validé cette présence. Contactez votre département
                    si vous pensez qu’il s’agit d’une erreur.
                  </Alert>
                )}

                {state === 'erreur' && (
                  <>
                    <Alert severity="error">{error || 'Scan impossible.'}</Alert>
                    <Button variant="outlined" onClick={() => setState('saisie')}>
                      Réessayer
                    </Button>
                  </>
                )}

                <Divider />
                <Typography variant="caption" color="text.secondary">
                  Un QR partagé ne crée pas de présence pour un autre étudiant : le serveur
                  utilise uniquement le jeton Firebase du compte connecté et l’enseignant doit
                  valider chaque demande.
                </Typography>
              </Stack>
            </CardContent>
          </Card>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button component={RouterLink} to="/mes-absences" variant="text">
              Mes absences
            </Button>
            <Button component={RouterLink} to="/" variant="text">
              Tableau de bord
            </Button>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}
