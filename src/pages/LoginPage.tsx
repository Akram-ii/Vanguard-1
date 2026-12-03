import { useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import SchoolIcon from '@mui/icons-material/School';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import type { DemoAccount } from '../../shared/types';
import { DEMO_ACCOUNTS } from '../constants';
import { useAuth } from '../auth/AuthProvider';
import { USING_EMULATORS } from '../firebase';

const ROLE_LABEL: Record<string, string> = {
  A1: 'Étudiant',
  A2: 'Enseignant',
  A3: 'ATS',
  N1: 'Chef de département',
  N2: 'Doyen',
  N3: 'Rectorat',
};

export function LoginPage() {
  const { signIn, error: authError } = useAuth();
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState(DEMO_ACCOUNTS[0].password);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function login(account: Pick<DemoAccount, 'email' | 'password'>) {
    setError(null);
    setSubmitting(account.email);
    try {
      await signIn(account.email, account.password);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Connexion impossible. Vérifiez que les émulateurs et le seed sont lancés.',
      );
    } finally {
      setSubmitting(null);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await login({ email, password });
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#eef3f9' }}>
      <Container maxWidth="xl" sx={{ py: { xs: 4, md: 8 } }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '5fr 7fr' }, gap: { xs: 4, md: 8 }, alignItems: 'center' }}>
          <Box>
            <Stack spacing={3}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar sx={{ bgcolor: 'primary.main', width: 56, height: 56 }}>
                  <SchoolIcon fontSize="large" />
                </Avatar>
                <Box>
                  <Typography variant="h2" sx={{ lineHeight: 1.1 }}>
                    Portail Universitaire
                  </Typography>
                  <Typography color="text.secondary" fontWeight={600}>
                    R2 Pédagogie · prototype hackathon
                  </Typography>
                </Box>
              </Stack>
              <Typography variant="h1" sx={{ fontSize: { xs: '2rem', md: '2.6rem' } }}>
                L’emploi du temps, les présences et les ressources, au même endroit.
              </Typography>
              <Typography color="text.secondary" sx={{ fontSize: '1.05rem', maxWidth: 620 }}>
                Emploi du temps avec détection de conflits, appel web, justificatifs,
                alertes d’absentéisme et ressources versionnées. Les notes restent
                exclusivement sur PROGRES.
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Chip label="M1 · Emploi du temps" color="primary" variant="outlined" />
                <Chip label="M2 · Présences" color="primary" variant="outlined" />
                <Chip label="M3 · Ressources" color="primary" variant="outlined" />
                <Chip label="RBAC serveur" color="secondary" variant="outlined" />
              </Stack>
              <Card sx={{ maxWidth: 520 }}>
                <CardContent>
                  <Typography variant="h3" gutterBottom>
                    Connexion de démonstration
                  </Typography>
                  <Stack component="form" spacing={2} onSubmit={onSubmit}>
                    <TextField
                      label="Adresse e-mail"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      fullWidth
                      autoComplete="username"
                    />
                    <TextField
                      label="Mot de passe"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      fullWidth
                      autoComplete="current-password"
                    />
                    {(error || authError) && <Alert severity="error">{error || authError}</Alert>}
                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      endIcon={<ArrowForwardIcon />}
                      disabled={Boolean(submitting)}
                    >
                      {submitting ? 'Connexion…' : 'Se connecter'}
                    </Button>
                    <Typography variant="caption" color="text.secondary">
                      {USING_EMULATORS
                        ? 'Mode local : Firebase Auth et Firestore sont connectés aux émulateurs. Lancez « npm run demo » puis « npm run seed ».'
                        : 'Environnement Firebase configuré.'}
                    </Typography>
                  </Stack>
                </CardContent>
              </Card>
            </Stack>
          </Box>

          <Box>
            <Typography variant="h3" sx={{ mb: 2 }}>
              Comptes de démonstration
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>
              Mot de passe commun : <strong>Demo123!</strong>. Cliquez sur un profil pour
              entrer directement.
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
              {DEMO_ACCOUNTS.map((account) => (
                <Box key={account.email}>
                  <Card
                    sx={{
                      height: '100%',
                      borderColor: submitting === account.email ? 'primary.main' : undefined,
                    }}
                  >
                    <CardActionArea
                      onClick={() => void login(account)}
                      disabled={Boolean(submitting)}
                      sx={{ height: '100%' }}
                    >
                      <CardContent>
                        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
                          <Box>
                            <Typography variant="h3">{account.label}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {account.email}
                            </Typography>
                          </Box>
                          <Chip label={ROLE_LABEL[account.role]} size="small" color="primary" />
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                          {account.description}
                        </Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Box>
              ))}
            </Box>
            <Divider sx={{ my: 4 }} />
            <Alert severity="info">
              Le prototype ne propose aucune saisie de notes. Les résultats restent sur
              le système national PROGRES.
            </Alert>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
