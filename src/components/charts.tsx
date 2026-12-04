import { type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { brand } from '../theme';

export const chartPalette = {
  navy: brand.navy,
  navyMid: brand.navyMid,
  azure: brand.azure,
  azureLight: '#3BA7DB',
  green: brand.green,
  greenLight: '#2DBE74',
  red: brand.red,
  redLight: '#F0523F',
  amber: brand.amber,
  amberLight: '#E0912A',
  muted: brand.muted,
};

/* ------------------------------------------------------------------ */
/* Shell helpers                                                       */
/* ------------------------------------------------------------------ */

export function ChartHeader({
  title,
  subtitle,
  eyebrow,
  action,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1}
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      justifyContent="space-between"
      sx={{ mb: 2 }}
    >
      <Box sx={{ minWidth: 0 }}>
        {eyebrow && (
          <Typography variant="overline" sx={{ color: 'secondary.main', display: 'block' }}>
            {eyebrow}
          </Typography>
        )}
        <Typography variant="h3">{title}</Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {action}
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Sparkline                                                           */
/* ------------------------------------------------------------------ */

export function Sparkline({
  data,
  color = chartPalette.azure,
  height = 44,
  ariaLabel = 'Tendance',
}: {
  data: number[];
  color?: string;
  height?: number;
  ariaLabel?: string;
}) {
  const safe = data.length > 1 ? data : [0, data[0] ?? 0];
  const max = Math.max(...safe);
  const min = Math.min(...safe);
  const span = max - min || 1;
  const points = safe.map((value, index) => {
    const x = (index / (safe.length - 1)) * 100;
    const y = 30 - ((value - min) / span) * 26;
    return [x, y] as const;
  });
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `0,32 ${line} 100,32`;
  const gradientId = `spark-${color.replace('#', '')}-${Math.round(height)}`;

  return (
    <Box sx={{ width: '100%', height, mt: 1 }} role="img" aria-label={ariaLabel}>
      <svg viewBox="0 0 100 34" preserveAspectRatio="none" width="100%" height="100%">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill={`url(#${gradientId})`} />
        <polyline
          points={line}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="2.4" fill={color} />
      </svg>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Stat card                                                           */
/* ------------------------------------------------------------------ */

export function StatCard({
  label,
  value,
  helper,
  icon,
  accent = brand.navy,
  spark,
  trend,
}: {
  label: string;
  value: ReactNode;
  helper?: ReactNode;
  icon?: ReactNode;
  accent?: string;
  spark?: number[];
  trend?: { value: number; label?: string };
}) {
  const valueText = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const longValue = valueText.length > 13;

  return (
    <Card
      className="hover-lift"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderColor: alpha(accent, 0.16),
        '&::before': {
          content: '""',
          position: 'absolute',
          inset: '0 0 auto 0',
          height: 4,
          background: `linear-gradient(90deg, ${accent} 0%, ${alpha(accent, 0.15)} 100%)`,
        },
      }}
    >
      <CardContent sx={{ pt: 2.25 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="overline"
              color="text.secondary"
              sx={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {label}
            </Typography>
            <Typography
              sx={{
                fontFamily: '"Sora", "Inter", sans-serif',
                fontSize: longValue ? { xs: '1.25rem', sm: '1.4rem' } : '1.95rem',
                lineHeight: longValue ? 1.3 : 1.15,
                fontWeight: 800,
                letterSpacing: longValue ? '-0.02em' : '-0.04em',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                mt: 0.25,
              }}
            >
              {value}
            </Typography>
            {helper && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {helper}
              </Typography>
            )}
            {trend && (
              <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.75 }}>
                {trend.value >= 0 ? (
                  <TrendingUpIcon sx={{ fontSize: 16, color: 'success.main' }} />
                ) : (
                  <TrendingDownIcon sx={{ fontSize: 16, color: 'error.main' }} />
                )}
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, color: trend.value >= 0 ? 'success.dark' : 'error.main' }}
                >
                  {trend.value > 0 ? '+' : ''}
                  {trend.value}% {trend.label}
                </Typography>
              </Stack>
            )}
          </Box>
          {icon && (
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2.5,
                display: 'grid',
                placeItems: 'center',
                color: accent,
                backgroundColor: alpha(accent, 0.1),
                flexShrink: 0,
              }}
            >
              {icon}
            </Box>
          )}
        </Stack>
        {spark && spark.length > 0 && <Sparkline data={spark} color={accent} height={38} />}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Vertical bar chart                                                  */
/* ------------------------------------------------------------------ */

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

export function BarChart({
  data,
  height = 190,
  unit = '',
  emptyLabel = 'Aucune donnée disponible',
}: {
  data: BarDatum[];
  height?: number;
  unit?: string;
  emptyLabel?: string;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  if (!data.length) {
    return (
      <Box sx={{ height, display: 'grid', placeItems: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          {emptyLabel}
        </Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ position: 'relative' }}>
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 18,
          bottom: 28,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {[0, 1, 2, 3].map((line) => (
          <Box key={line} sx={{ borderTop: '1px dashed', borderColor: 'divider' }} />
        ))}
      </Box>
      <Box
        role="img"
        aria-label={`Graphique en barres : ${data.map((item) => `${item.label} ${item.value}${unit}`).join(', ')}`}
        sx={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
          gap: { xs: 0.75, sm: 1.25 },
          height,
          alignItems: 'end',
        }}
      >
        {data.map((item) => {
          const color = item.color || chartPalette.navy;
          const ratio = item.value / max;
          return (
            <Box
              key={item.label}
              title={item.hint || `${item.label} : ${item.value}${unit}`}
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 0.5,
                minWidth: 0,
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary', fontSize: 11 }}>
                {item.value}
                {unit}
              </Typography>
              <Box sx={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                <Box
                  sx={{
                    width: '100%',
                    maxWidth: 46,
                    height: `${Math.max(ratio * 100, item.value > 0 ? 5 : 0)}%`,
                    minHeight: item.value > 0 ? 5 : 0,
                    borderRadius: '7px 7px 3px 3px',
                    background: `linear-gradient(180deg, ${color} 0%, ${alpha(color, 0.75)} 100%)`,
                    boxShadow: `0 6px 14px ${alpha(color, 0.18)}`,
                    transition: 'height 400ms ease',
                  }}
                />
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ fontSize: 11, maxWidth: '100%', fontWeight: 600 }}
              >
                {item.label}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Horizontal bars (with optional threshold marker)                    */
/* ------------------------------------------------------------------ */

export interface HorizontalBarDatum {
  label: string;
  value: number;
  color?: string;
  marker?: number;
  hint?: string;
}

export function HorizontalBarChart({
  data,
  unit = '',
  max,
  showValue = true,
}: {
  data: HorizontalBarDatum[];
  unit?: string;
  max?: number;
  showValue?: boolean;
}) {
  const upper = Math.max(
    1,
    ...data.map((item) => Math.max(item.value, item.marker ?? 0)),
    max ?? 0,
  );
  return (
    <Stack spacing={1.6}>
      {data.map((item) => {
        const color = item.color || chartPalette.navy;
        const pct = Math.min(100, (item.value / upper) * 100);
        return (
          <Box key={item.label}>
            <Stack direction="row" spacing={1} alignItems="baseline" justifyContent="space-between">
              <Typography variant="body2" fontWeight={650} sx={{ minWidth: 0 }} noWrap title={item.label}>
                {item.label}
              </Typography>
              {showValue && (
                <Typography variant="caption" fontWeight={800} sx={{ color, whiteSpace: 'nowrap' }}>
                  {item.value}
                  {unit}
                </Typography>
              )}
            </Stack>
            <Box
              sx={{
                position: 'relative',
                mt: 0.6,
                height: 10,
                borderRadius: 999,
                backgroundColor: alpha(color, 0.1),
                overflow: 'hidden',
              }}
              title={item.hint}
              role="img"
              aria-label={item.hint || `${item.label} : ${item.value}${unit}`}
            >
              <Box
                sx={{
                  height: '100%',
                  width: `${pct}%`,
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${color} 0%, ${alpha(color, 0.72)} 100%)`,
                  transition: 'width 450ms ease',
                }}
              />
              {item.marker != null && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: -2,
                    bottom: -2,
                    left: `calc(${Math.min(100, (item.marker / upper) * 100)}% - 1px)`,
                    width: 2,
                    borderRadius: 2,
                    backgroundColor: brand.navy,
                    boxShadow: '0 0 0 2px rgba(255,255,255,0.7)',
                  }}
                />
              )}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Donut chart                                                         */
/* ------------------------------------------------------------------ */

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  segments,
  size = 168,
  thickness = 18,
  centerValue,
  centerLabel,
  showLegend = true,
  stacked = false,
}: {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  centerValue?: ReactNode;
  centerLabel?: string;
  showLegend?: boolean;
  stacked?: boolean;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const radius = 50 - thickness / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const visible = segments.filter((segment) => segment.value > 0);

  return (
    <Stack
      direction={{ xs: 'column', sm: showLegend && !stacked ? 'row' : 'column' }}
      spacing={2}
      alignItems="center"
      justifyContent="center"
    >
      <Box
        role="img"
        aria-label={`Répartition : ${segments.map((segment) => `${segment.label} ${segment.value}`).join(', ')}`}
        sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}
      >
        <svg viewBox="0 0 120 120" width={size} height={size}>
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={alpha(brand.navy, 0.07)}
            strokeWidth={thickness}
          />
          <g transform="rotate(-90 60 60)">
            {visible.map((segment) => {
              const fraction = total > 0 ? segment.value / total : 0;
              const length = fraction * circumference;
              const circle = (
                <circle
                  key={segment.label}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${Math.max(length - 2, 0)} ${circumference - Math.max(length - 2, 0)}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="round"
                />
              );
              offset += length;
              return circle;
            })}
          </g>
        </svg>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            px: 2,
          }}
        >
          <Typography
            sx={{
              fontFamily: '"Sora", "Inter", sans-serif',
              fontSize: size > 150 ? '1.6rem' : '1.3rem',
              fontWeight: 800,
              letterSpacing: '-0.04em',
              lineHeight: 1,
            }}
          >
            {centerValue ?? total}
          </Typography>
          {centerLabel && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, fontWeight: 600 }}>
              {centerLabel}
            </Typography>
          )}
        </Box>
      </Box>
      {showLegend && (
        <Stack
          spacing={1}
          sx={{ minWidth: 0, width: { xs: '100%', sm: stacked ? '100%' : 'auto' } }}
        >
          {segments.map((segment) => (
            <Stack key={segment.label} direction="row" spacing={1} alignItems="center" justifyContent="space-between">
              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                <Box sx={{ width: 9, height: 9, borderRadius: '50%', backgroundColor: segment.color, flexShrink: 0 }} />
                <Typography variant="body2" color="text.secondary" noWrap>
                  {segment.label}
                </Typography>
              </Stack>
              <Typography variant="body2" fontWeight={750} sx={{ pl: 1 }}>
                {segment.value}
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* Progress ring                                                       */
/* ------------------------------------------------------------------ */

export function ProgressRing({
  value,
  size = 132,
  thickness = 12,
  color = brand.azure,
  label,
  caption,
}: {
  value: number;
  size?: number;
  thickness?: number;
  color?: string;
  label?: string;
  caption?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 50 - thickness / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  return (
    <Stack alignItems="center" spacing={1}>
      <Box sx={{ position: 'relative', width: size, height: size }}>
        <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={`${label || 'Progression'} : ${Math.round(clamped)} %`}>
          <circle cx="60" cy="60" r={radius} fill="none" stroke={alpha(color, 0.12)} strokeWidth={thickness} />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            transform="rotate(-90 60 60)"
            style={{ transition: 'stroke-dasharray 500ms ease' }}
          />
        </svg>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
          }}
        >
          <Box>
            <Typography
              sx={{
                fontFamily: '"Sora", "Inter", sans-serif',
                fontSize: '1.4rem',
                fontWeight: 800,
                letterSpacing: '-0.04em',
                lineHeight: 1,
              }}
            >
              {Math.round(clamped)}%
            </Typography>
            {caption && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {caption}
              </Typography>
            )}
          </Box>
        </Box>
      </Box>
      {label && (
        <Typography variant="body2" color="text.secondary" fontWeight={650} textAlign="center">
          {label}
        </Typography>
      )}
    </Stack>
  );
}
