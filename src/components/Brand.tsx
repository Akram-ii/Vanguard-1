import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { brand } from '../theme';

export function BrandBar({ height = 4 }: { height?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        height,
        width: '100%',
        background: `linear-gradient(90deg, ${brand.red} 0%, ${brand.red} 33%, ${brand.green} 33%, ${brand.green} 66%, ${brand.azure} 66%, ${brand.azure} 100%)`,
      }}
    />
  );
}

export function BrandLogo({
  size = 50,
  inverted = false,
  showText = true,
}: {
  size?: number;
  inverted?: boolean;
  showText?: boolean;
}) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      <Box
        sx={{
          width: size,
          height: size,
          borderRadius: 2.5,
          backgroundColor: '#ffffff',
          border: `1px solid ${inverted ? alpha('#ffffff', 0.14) : brand.border}`,
          boxShadow: inverted
            ? '0 8px 22px rgba(0, 0, 0, 0.28)'
            : `0 4px 14px ${alpha(brand.navy, 0.1)}`,
          display: 'grid',
          placeItems: 'center',
          p: 0.65,
          flexShrink: 0,
        }}
      >
        <Box
          component="img"
          src="/logo-emblem.png"
          alt="Logo UBMA · UNISOL"
          sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
        />
      </Box>
      {showText && (
        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{
              fontFamily: '"Sora", "Inter", sans-serif',
              fontWeight: 800,
              fontSize: '0.98rem',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              color: inverted ? '#ffffff' : brand.navy,
            }}
            noWrap
          >
            PUI · R2 Pédagogie
          </Typography>
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              fontWeight: 650,
              letterSpacing: '0.04em',
              color: inverted ? alpha('#ffffff', 0.68) : brand.textSecondary,
            }}
            noWrap
          >
            UBMA · UNISOL
          </Typography>
        </Box>
      )}
    </Stack>
  );
}
