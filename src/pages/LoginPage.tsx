import { useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import type { DemoAccount, Role } from '../../shared/types';
import { DEMO_ACCOUNTS } from '../constants';
import { useAuth } from '../auth/AuthProvider';
import { brand } from '../theme';
import { BrandLogo } from '../components/Brand';

const ROLE_LABEL: Record<string, string> = {
  A1: 'Étudiant',
  A2: 'Enseignant',
  A3: 'ATS',
  N1: 'Chef de département',
  N2: 'Doyen',
  N3: 'Rectorat',
};

const ROLE_ACCENT: Record<Role, string> = {
  A1: brand.azure,
  A2: brand.navy,
  A3: brand.muted,
  N1: brand.red,
  N2: brand.green,
  N3: brand.navyMid,
};

const FEATURES = [
  {
    icon: <CalendarMonthIcon fontSize="small" />,
    title: 'Emploi du temps intelligent',
    text: 'Détection des conflits enseignant, salle et groupe, publication et export iCal.',
  },
  {
    icon: <FactCheckIcon fontSize="small" />,
    title: 'Présences & assiduité',
    text: 'Appel web ou QR tournant, justificatifs et alertes de seuil en temps réel.',
  },
  {
    icon: <FolderOpenIcon fontSize="small" />,
    title: 'Ressources pédagogiques',
    text: 'Dépôt versionné, arborescence par spécialité et contrôle d’accès RBAC.',
  },
];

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
          : 'Connexion impossible. Vérifiez que Supabase et le seed sont configurés.',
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
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.04fr) minmax(0, 0.96fr)' },
        backgroundColor: '#F4F6FA',
      }}
    >
      {/* Brand / hero panel */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          color: '#fff',
          background: `linear-gradient(155deg, ${brand.navyDeep} 0%, ${brand.navy} 52%, #123A5A 100%)`,
          px: { xs: 3, sm: 5, lg: 7 },
          py: { xs: 4, sm: 5, lg: 6 },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: { xs: 4, lg: 6 },
          minHeight: { xs: 'auto', lg: '100vh' },
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            inset: 0,
            background: `
              radial-gradient(560px 420px at 88% 8%, rgba(0, 136, 204, 0.34), transparent 70%),
              radial-gradient(500px 380px at 6% 92%, rgba(227, 38, 25, 0.24), transparent 70%),
              radial-gradient(420px 300px at 12% 12%, rgba(0, 166, 81, 0.16), transparent 70%)
            `,
            pointerEvents: 'none',
          }}
        />
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            right: -140,
            top: -120,
            width: 420,
            height: 420,
            borderRadius: '50%',
            border: `1px solid ${alpha('#fff', 0.08)}`,
            pointerEvents: 'none',
          }}
        />
        <Box
          aria-hidden
          sx={{
            position: 'absolute',
            right: -60,
            top: -40,
            width: 250,
            height: 250,
            borderRadius: '50%',
            border: `1px solid ${alpha('#fff', 0.06)}`,
            pointerEvents: 'none',
          }}
        />

        <Box sx={{ position: 'relative', zIndex: 1 }}>
          <BrandLogo inverted size={56} />
        </Box>

        <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 620 }}>
          <Chip
            label="Portail Universitaire Interactif · UBMA"
            size="small"
            sx={{
              mb: 2.5,
              color: alpha('#fff', 0.9),
              backgroundColor: alpha('#fff', 0.1),
              border: `1px solid ${alpha('#fff', 0.16)}`,
              fontWeight: 650,
            }}
          />
          <Typography
            sx={{
              fontFamily: '"Sora", "Inter", sans-serif',
              fontWeight: 800,
              letterSpacing: '-0.045em',
              lineHeight: 1.08,
              fontSize: { xs: '1.9rem', sm: '2.5rem', lg: '2.9rem' },
            }}
          >
            Le pilotage pédagogique,{' '}
            <Box component="span" sx={{ color: alpha('#fff', 0.62) }}>
              enfin réuni.
            </Box>
          </Typography>
          <Typography
            sx={{
              mt: 2,
              color: alpha('#fff', 0.68),
              fontSize: { xs: '0.95rem', lg: '1.02rem' },
              maxWidth: 540,
              lineHeight: 1.7,
            }}
          >
            Emploi du temps, présences, justificatifs et ressources versionnées — un seul portail
            pour l’université, avec la rigueur institutionnelle UBMA et la technologie UNISOL.
          </Typography>

          <Stack spacing={2} sx={{ mt: 3.5, display: { xs: 'none', sm: 'flex' } }}>
            {FEATURES.map((feature) => (
              <Stack key={feature.title} direction="row" spacing={1.5} alignItems="flex-start">
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: 2,
                    display: 'grid',
                    placeItems: 'center',
                    backgroundColor: alpha('#fff', 0.09),
                    border: `1px solid ${alpha('#fff', 0.12)}`,
                    color: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {feature.icon}
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', lineHeight: 1.3 }}>
                    {feature.title}
                  </Typography>
                  <Typography variant="body2" sx={{ color: alpha('#fff', 0.58), mt: 0.25 }}>
                    {feature.text}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </Box>

        <Box sx={{ position: 'relative', zIndex: 1 }}>
          <Box
            sx={{
              display: { xs: 'none', sm: 'grid' },
              gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' },
              gap: 1.5,
              maxWidth: 560,
            }}
          >
            {[
              { value: '3', label: 'Modules intégrés' },
              { value: '10+', label: 'Rôles & périmètres' },
              { value: '100%', label: 'Traçabilité auditée' },
            ].map((stat) => (
              <Box
                key={stat.label}
                sx={{
                  p: 1.5,
                  borderRadius: 2.5,
                  backgroundColor: alpha('#fff', 0.06),
                  border: `1px solid ${alpha('#fff', 0.1)}`,
                }}
              >
                <Typography
                  sx={{
                    fontFamily: '"Sora", "Inter", sans-serif',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    letterSpacing: '-0.04em',
                    lineHeight: 1.1,
                  }}
                >
                  {stat.value}
                </Typography>
                <Typography variant="caption" sx={{ color: alpha('#fff', 0.56), fontWeight: 600 }}>
                  {stat.label}
                </Typography>
              </Box>
            ))}
          </Box>
          <Typography variant="caption" sx={{ display: 'block', mt: 2.5, color: alpha('#fff', 0.34) }}>
            © 2026 UBMA · UNISOL — R2 Pédagogie. Les notes restent exclusivement dans PROGRES.
          </Typography>
        </Box>
      </Box>

      {/* Access panel */}
      <Box
        sx={{
          px: { xs: 2.5, sm: 4, lg: 5 },
          py: { xs: 4, sm: 5, lg: 6 },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          overflowY: 'auto',
        }}
      >
        <Box sx={{ maxWidth: 560, mx: 'auto', width: '100%' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <Box sx={{ color: brand.green }}>
              <ShieldOutlinedIcon fontSize="small" />
            </Box>
            <Typography variant="overline" color="text.secondary">
              Connexion sécurisée · Supabase Auth
            </Typography>
          </Stack>
          <Typography variant="h1" sx={{ fontSize: { xs: '1.6rem', sm: '1.9rem' } }}>
            Bienvenue sur votre portail
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Identifiez-vous pour retrouver votre emploi du temps, vos séances et vos ressources.
          </Typography>

          <Card sx={{ mt: 3, borderColor: alpha(brand.navy, 0.1) }}>
            <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
              <Stack component="form" spacing={2} onSubmit={onSubmit}>
                <TextField
                  label="Adresse e-mail"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  fullWidth
                  autoComplete="username"
                  InputProps={{
                    startAdornment: (
                      <Box sx={{ color: 'text.disabled', mr: 1, display: 'flex' }}>
                        <LockOutlinedIcon fontSize="small" />
                      </Box>
                    ),
                  }}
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
                  color="secondary"
                  size="large"
                  endIcon={<ArrowForwardIcon />}
                  disabled={Boolean(submitting)}
                  sx={{ py: 1.25 }}
                >
                  {submitting ? 'Connexion…' : 'Se connecter'}
                </Button>
                <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center">
                  <CheckCircleOutlineIcon sx={{ fontSize: 15, color: 'success.main' }} />
                  <Typography variant="caption" color="text.secondary">
                    Authentification et temps réel propulsés par Supabase.
                  </Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>

          <Divider sx={{ my: 3 }}>
            <Typography variant="caption" color="text.secondary" sx={{ px: 1, fontWeight: 650 }}>
              ACCÈS RAPIDE DÉMO
            </Typography>
          </Divider>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
              gap: 1.5,
            }}
          >
            {DEMO_ACCOUNTS.map((account) => {
              const accent = ROLE_ACCENT[account.role];
              const active = submitting === account.email;
              return (
                <Card
                  key={account.email}
                  className="hover-lift"
                  sx={{
                    height: '100%',
                    borderColor: active ? accent : undefined,
                    boxShadow: active ? `0 12px 30px ${alpha(accent, 0.22)}` : undefined,
                  }}
                >
                  <CardActionArea
                    onClick={() => void login(account)}
                    disabled={Boolean(submitting)}
                    sx={{ height: '100%', alignItems: 'stretch' }}
                  >
                    <CardContent sx={{ p: 1.75 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 750, fontSize: '0.88rem', lineHeight: 1.25 }}>
                            {account.label}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', lineHeight: 1.3 }}
                            noWrap
                          >
                            {account.email}
                          </Typography>
                        </Box>
                        <Chip
                          label={ROLE_LABEL[account.role]}
                          size="small"
                          sx={{
                            height: 22,
                            fontSize: '0.68rem',
                            color: accent,
                            backgroundColor: alpha(accent, 0.1),
                            border: `1px solid ${alpha(accent, 0.2)}`,
                            flexShrink: 0,
                          }}
                        />
                      </Stack>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 1, fontSize: '0.78rem', lineHeight: 1.45 }}
                      >
                        {account.description}
                      </Typography>
                    </CardContent>
                  </CardActionArea>
                </Card>
              );
            })}
          </Box>

          <Alert severity="info" sx={{ mt: 3 }}>
            Mot de passe des comptes de démonstration : <strong>Demo123!</strong> — ce prototype ne
            permet aucune saisie de notes, les résultats restent sur PROGRES.
          </Alert>
        </Box>
      </Box>
    </Box>
  );
}
