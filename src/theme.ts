import { alpha, createTheme } from '@mui/material/styles';

/**
 * Charte PUI · UBMA / UNISOL
 * UBMA Red      #E32619 — accent identitaire, héritage
 * UBMA Green    #00A651 — identité, réussite
 * UNISOL Blue   #102A43 — socle de confiance, texte, technologie
 * Tech Azure    #0088CC — connectivité, innovation
 */
export const brand = {
  red: '#E32619',
  redDark: '#B71C10',
  redSoft: '#FDECEA',
  green: '#00A651',
  greenDark: '#007C3C',
  greenSoft: '#E7F7EE',
  navy: '#102A43',
  navyDeep: '#0A1C2E',
  navyMid: '#1B3A57',
  azure: '#0088CC',
  azureDark: '#006DA3',
  azureSoft: '#E6F4FB',
  amber: '#B45309',
  amberSoft: '#FDF3E3',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  ink: '#102A43',
  textSecondary: '#52647A',
  border: '#E3E9F0',
  borderStrong: '#D4DEE9',
  canvas: '#F4F6FA',
  paper: '#FFFFFF',
  muted: '#8294A8',
};

const DISPLAY = '"Sora", "Inter", "Segoe UI", system-ui, sans-serif';
const BODY = '"Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

const SHADOW_SOFT = '0 1px 2px rgba(16, 42, 67, 0.04), 0 8px 24px rgba(16, 42, 67, 0.04)';
const SHADOW_HOVER = '0 18px 40px rgba(16, 42, 67, 0.12)';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: brand.navy,
      light: brand.navyMid,
      dark: brand.navyDeep,
      contrastText: '#ffffff',
    },
    secondary: {
      main: brand.red,
      light: '#F0523F',
      dark: brand.redDark,
      contrastText: '#ffffff',
    },
    success: { main: brand.green, dark: brand.greenDark, light: '#33B974' },
    warning: { main: brand.amber, light: '#D97706', dark: '#8A3F07' },
    error: { main: brand.danger, dark: '#8F1D14', light: '#D65449' },
    info: { main: brand.azure, dark: brand.azureDark, light: '#43A9DA' },
    background: { default: brand.canvas, paper: brand.paper },
    text: { primary: brand.ink, secondary: brand.textSecondary, disabled: brand.muted },
    divider: brand.border,
  },
  typography: {
    fontFamily: BODY,
    h1: {
      fontFamily: DISPLAY,
      fontSize: 'clamp(1.7rem, 1.35rem + 1vw, 2.15rem)',
      fontWeight: 800,
      letterSpacing: '-0.035em',
      lineHeight: 1.12,
    },
    h2: {
      fontFamily: DISPLAY,
      fontSize: '1.32rem',
      fontWeight: 750,
      letterSpacing: '-0.025em',
      lineHeight: 1.2,
    },
    h3: {
      fontFamily: DISPLAY,
      fontSize: '1.04rem',
      fontWeight: 750,
      letterSpacing: '-0.01em',
      lineHeight: 1.3,
    },
    h4: { fontFamily: DISPLAY, fontSize: '0.98rem', fontWeight: 750 },
    subtitle1: { fontWeight: 650, letterSpacing: '-0.01em' },
    body1: { lineHeight: 1.6 },
    body2: { lineHeight: 1.55 },
    button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0 },
    overline: {
      fontWeight: 800,
      letterSpacing: '0.13em',
      fontSize: '0.68rem',
      lineHeight: 1.4,
    },
    caption: { letterSpacing: '0.005em' },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: {
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
          scrollBehavior: 'smooth',
        },
        body: {
          backgroundColor: brand.canvas,
          color: brand.ink,
          backgroundImage:
            'radial-gradient(1200px 600px at 100% -10%, rgba(0, 136, 204, 0.05), transparent 60%)',
        },
        '::selection': { backgroundColor: alpha(brand.red, 0.16) },
        '::-webkit-scrollbar': { width: 10, height: 10 },
        '::-webkit-scrollbar-track': { background: 'transparent' },
        '::-webkit-scrollbar-thumb': {
          backgroundColor: '#C5D1DF',
          borderRadius: 8,
          border: '2px solid transparent',
          backgroundClip: 'content-box',
        },
        '::-webkit-scrollbar-thumb:hover': { backgroundColor: '#A9BACD' },
        '.hover-lift': {
          transition: 'transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease',
          '&:hover': { transform: 'translateY(-2px)', boxShadow: SHADOW_HOVER },
        },
        '.brand-gradient-text': {
          background: `linear-gradient(120deg, ${brand.navy} 0%, ${brand.azure} 55%, ${brand.green} 100%)`,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        },
        '.no-scrollbar': {
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            animationIterationCount: '1 !important',
            transitionDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(14px)',
          color: brand.ink,
          boxShadow: 'none',
        },
      },
    },
    MuiToolbar: {
      styleOverrides: {
        root: {
          minHeight: 66,
          '@media (min-width: 0px)': { minHeight: 66 },
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: `1px solid ${brand.border}`,
          borderRadius: 18,
          boxShadow: SHADOW_SOFT,
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: { padding: 20, '&:last-child': { paddingBottom: 20 } },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: 18 },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingInline: 18,
          minHeight: 40,
          fontWeight: 700,
          transition: 'background-color 180ms ease, box-shadow 180ms ease, border-color 180ms ease',
          '&:focus-visible': {
            outline: `2px solid ${alpha(brand.azure, 0.7)}`,
            outlineOffset: 2,
          },
          '&.Mui-disabled': {
            color: alpha(brand.navy, 0.38),
            borderColor: alpha(brand.navy, 0.14),
            boxShadow: 'none',
          },
          '&.Mui-disabled.MuiButton-contained': {
            background: alpha(brand.navy, 0.08),
          },
        },
        sizeSmall: { minHeight: 34, paddingInline: 14 },
        containedPrimary: {
          background: `linear-gradient(135deg, ${brand.navy} 0%, ${brand.navyDeep} 100%)`,
          boxShadow: `0 8px 18px ${alpha(brand.navy, 0.2)}`,
          '&:hover': {
            background: `linear-gradient(135deg, ${brand.navyMid} 0%, ${brand.navy} 100%)`,
            boxShadow: `0 10px 24px ${alpha(brand.navy, 0.26)}`,
          },
        },
        containedSecondary: {
          background: `linear-gradient(135deg, ${brand.red} 0%, ${brand.redDark} 100%)`,
          boxShadow: `0 8px 18px ${alpha(brand.red, 0.24)}`,
          '&:hover': {
            background: `linear-gradient(135deg, #EF4634 0%, ${brand.red} 100%)`,
            boxShadow: `0 10px 24px ${alpha(brand.red, 0.3)}`,
          },
        },
        outlinedPrimary: {
          borderColor: alpha(brand.navy, 0.22),
          '&:hover': {
            borderColor: brand.navy,
            backgroundColor: alpha(brand.navy, 0.04),
          },
        },
        outlinedSecondary: {
          borderColor: alpha(brand.red, 0.35),
          color: brand.redDark,
          '&:hover': {
            borderColor: brand.red,
            backgroundColor: alpha(brand.red, 0.05),
          },
        },
        text: { paddingInline: 10 },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          paddingInline: 16,
          borderColor: brand.borderStrong,
          color: brand.textSecondary,
          '&.Mui-selected': {
            backgroundColor: alpha(brand.navy, 0.08),
            color: brand.navy,
            borderColor: alpha(brand.navy, 0.3),
            '&:hover': { backgroundColor: alpha(brand.navy, 0.12) },
          },
        },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: { backgroundColor: '#fff' },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 700, borderRadius: 8 },
        sizeSmall: { height: 26 },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: { height: 3, borderRadius: 3, backgroundColor: brand.red },
        root: { minHeight: 46 },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          fontSize: '0.9rem',
          minHeight: 46,
          '&.Mui-selected': { color: brand.navy },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 20,
          border: `1px solid ${brand.border}`,
          boxShadow: '0 30px 80px rgba(10, 28, 46, 0.26)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontFamily: DISPLAY,
          fontWeight: 750,
          paddingBottom: 12,
          paddingInline: 24,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 12, alignItems: 'center' },
        message: { fontWeight: 500 },
      },
    },
    MuiTextField: {
      defaultProps: { variant: 'outlined' },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#fff',
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha(brand.navy, 0.45) },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderWidth: 2 },
        },
        notchedOutline: { borderColor: brand.borderStrong },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: {
          backgroundColor: brand.navyDeep,
          fontSize: 12,
          fontWeight: 550,
          padding: '8px 11px',
          borderRadius: 8,
        },
        arrow: { color: brand.navyDeep },
      },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: brand.border } },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          '&.Mui-selected': {
            backgroundColor: alpha(brand.red, 0.08),
            color: brand.redDark,
            '& .MuiListItemIcon-root': { color: brand.redDark },
            '&:hover': { backgroundColor: alpha(brand.red, 0.12) },
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          backgroundColor: '#F7F9FC',
          color: brand.navy,
          fontWeight: 750,
          fontSize: '0.74rem',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          borderBottom: `1px solid ${brand.borderStrong}`,
          whiteSpace: 'nowrap',
        },
        root: { borderColor: brand.border },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 14,
          border: `1px solid ${brand.border}`,
          boxShadow: '0 18px 44px rgba(10, 28, 46, 0.16)',
          marginTop: 6,
        },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          border: `1px solid ${brand.border}`,
          borderRadius: '14px !important',
          boxShadow: 'none',
          '&::before': { display: 'none' },
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: { root: { minHeight: 54 } },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 999, backgroundColor: alpha(brand.navy, 0.08) },
        bar: { borderRadius: 999 },
      },
    },
    MuiAvatar: {
      styleOverrides: { root: { fontWeight: 750 } },
    },
    MuiBadge: {
      styleOverrides: {
        badge: { fontWeight: 750, border: '2px solid #fff' },
      },
    },
  },
});
