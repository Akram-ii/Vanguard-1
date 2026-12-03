import { alpha, createTheme } from '@mui/material/styles';

const PRIMARY = '#123b6d';
const SURFACE_BORDER = '#e2e8f0';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: PRIMARY, light: '#2b5c96', dark: '#0c2b52', contrastText: '#ffffff' },
    secondary: { main: '#0f766e', light: '#2c9a90', dark: '#0b544e' },
    success: { main: '#16803c' },
    warning: { main: '#b45309' },
    error: { main: '#b42318' },
    info: { main: '#0369a1' },
    background: { default: '#f3f6fa', paper: '#ffffff' },
    text: { primary: '#0f1f33', secondary: '#52647a' },
    divider: SURFACE_BORDER,
  },
  typography: {
    fontFamily:
      '"Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
    h1: { fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.03em' },
    h2: { fontSize: '1.4rem', fontWeight: 750, letterSpacing: '-0.02em' },
    h3: { fontSize: '1.08rem', fontWeight: 700, letterSpacing: '-0.01em' },
    h4: { fontSize: '1rem', fontWeight: 700 },
    subtitle1: { fontWeight: 650 },
    body1: { lineHeight: 1.55 },
    body2: { lineHeight: 1.5 },
    button: { textTransform: 'none', fontWeight: 650, letterSpacing: 0 },
    overline: { fontWeight: 750, letterSpacing: '0.08em' },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: { WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale' },
        body: { backgroundColor: '#f3f6fa' },
        '::selection': { backgroundColor: alpha(PRIMARY, 0.16) },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(255, 255, 255, 0.88)',
          backdropFilter: 'blur(10px)',
          color: '#0f1f33',
          boxShadow: 'none',
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          border: `1px solid ${SURFACE_BORDER}`,
          borderRadius: 16,
          boxShadow: '0 1px 2px rgba(15, 31, 51, 0.04)',
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: 20,
          '&:last-child': { paddingBottom: 20 },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: 16 },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingInline: 16,
          '&.MuiButton-contained': {
            boxShadow: `0 1px 2px ${alpha(PRIMARY, 0.24)}`,
          },
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 650,
          paddingInline: 16,
          borderColor: SURFACE_BORDER,
          '&.Mui-selected': {
            backgroundColor: alpha(PRIMARY, 0.08),
            color: PRIMARY,
            borderColor: alpha(PRIMARY, 0.28),
            '&:hover': { backgroundColor: alpha(PRIMARY, 0.12) },
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 650, borderRadius: 8 },
        sizeSmall: { height: 24 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 20,
          border: `1px solid ${SURFACE_BORDER}`,
          boxShadow: '0 24px 60px rgba(15, 31, 51, 0.18)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontWeight: 750, paddingBottom: 12 } },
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
          backgroundColor: '#ffffff',
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha(PRIMARY, 0.45) },
        },
        notchedOutline: { borderColor: '#d8e1ec' },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: {
          backgroundColor: '#0f1f33',
          fontSize: 12,
          fontWeight: 550,
          padding: '7px 10px',
        },
        arrow: { color: '#0f1f33' },
      },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: SURFACE_BORDER } },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          '&.Mui-selected': {
            backgroundColor: alpha(PRIMARY, 0.08),
            color: PRIMARY,
            '& .MuiListItemIcon-root': { color: PRIMARY },
            '&:hover': { backgroundColor: alpha(PRIMARY, 0.12) },
          },
        },
      },
    },
  },
});
