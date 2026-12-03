import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#123b6d', contrastText: '#ffffff' },
    secondary: { main: '#0f766e' },
    success: { main: '#16803c' },
    warning: { main: '#b45309' },
    error: { main: '#b42318' },
    background: { default: '#f4f6f9', paper: '#ffffff' },
    text: { primary: '#132238', secondary: '#4b5f75' },
  },
  typography: {
    fontFamily:
      '"Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
    h1: { fontSize: '2rem', fontWeight: 700 },
    h2: { fontSize: '1.5rem', fontWeight: 700 },
    h3: { fontSize: '1.15rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          border: '1px solid #e3e8ef',
          boxShadow: '0 2px 10px rgba(18, 59, 109, 0.04)',
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 600 } },
    },
  },
});
