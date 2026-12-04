import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { brand } from '../theme';

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={2}
      alignItems={{ xs: 'flex-start', md: 'center' }}
      justifyContent="space-between"
      sx={{ mb: { xs: 2.5, md: 3.5 }, gap: 2 }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box
            aria-hidden
            sx={{
              width: 4,
              height: 42,
              borderRadius: 2,
              background: `linear-gradient(180deg, ${brand.red} 0%, ${brand.green} 55%, ${brand.azure} 100%)`,
              flexShrink: 0,
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            {eyebrow && (
              <Typography variant="overline" sx={{ color: 'text.secondary', display: 'block', mb: 0.25 }}>
                {eyebrow}
              </Typography>
            )}
            <Typography variant="h1">{title}</Typography>
          </Box>
        </Stack>
        {subtitle && (
          <Typography
            color="text.secondary"
            sx={{ mt: 1, ml: { xs: 0, sm: 3.5 }, maxWidth: 840, fontSize: '0.95rem' }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ width: { xs: '100%', md: 'auto' }, justifyContent: { xs: 'flex-start', md: 'flex-end' } }}
        >
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
