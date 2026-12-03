import { useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import DashboardIcon from '@mui/icons-material/Dashboard';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import SchoolIcon from '@mui/icons-material/School';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import SecurityIcon from '@mui/icons-material/Security';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '../../shared/types';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Lang } from '../i18n';
import { NotificationBell } from './NotificationBell';

const DRAWER_WIDTH = 264;

export function AppShell() {
  const { profile, claims, role, signOut } = useAuth();
  const { lang, setLang, t } = useI18n();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState<HTMLElement | null>(null);
  const location = useLocation();
  const nav = [
    { to: '/', label: t.dashboard, icon: <DashboardIcon />, roles: ['A1', 'A2', 'A3', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/emploi-du-temps', label: t.timetable, icon: <CalendarMonthIcon />, roles: ['A1', 'A2', 'A3', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/mes-absences', label: t.myAbsences, icon: <FactCheckIcon />, roles: ['A1'] as Role[] },
    { to: '/justificatifs', label: t.justifications, icon: <FactCheckIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
    { to: '/ressources', label: t.resources, icon: <FolderOpenIcon />, roles: ['A1', 'A2', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/audit', label: t.audit, icon: <SecurityIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
  ].filter((item) => role && item.roles.includes(role));
  const displayName = profile?.nom || claims?.role || 'Utilisateur';

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ px: 2.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Avatar sx={{ bgcolor: 'primary.main' }}>
          <SchoolIcon />
        </Avatar>
        <Box>
          <Typography sx={{ fontWeight: 800, lineHeight: 1.1 }}>PUI</Typography>
          <Typography variant="caption" color="text.secondary">
            {t.moduleName}
          </Typography>
        </Box>
      </Box>
      <Divider />
      <List sx={{ px: 1, py: 1.5, flex: 1 }}>
        {nav.map((item) => (
          <ListItemButton
            key={item.to}
            component={RouterLink}
            to={item.to}
            selected={location.pathname === item.to}
            onClick={() => setMobileOpen(false)}
            sx={{ borderRadius: 2, mb: 0.5 }}
          >
            <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" color="text.secondary" display="block">
          {t.connectedAs}
        </Typography>
        <Typography fontWeight={700} noWrap>
          {displayName}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {role ? t.roles[role] : ''} {claims?.departement ? `· ${claims.departement}` : ''}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        color="inherit"
        className="no-print"
        sx={{ zIndex: theme.zIndex.drawer + 1, borderBottom: '1px solid #e3e8ef' }}
      >
        <Toolbar>
          {!desktop && (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu" sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <MenuBookIcon sx={{ color: 'primary.main', mr: 1 }} />
          <Typography sx={{ fontWeight: 800, flex: 1 }} noWrap>
            {t.appName}
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={lang}
            onChange={(_e, next: Lang | null) => next && setLang(next)}
            sx={{ mr: 1, display: { xs: 'none', sm: 'inline-flex' } }}
            aria-label="Langue"
          >
            <ToggleButton value="fr">FR</ToggleButton>
            <ToggleButton value="en">EN</ToggleButton>
            <ToggleButton value="ar">AR</ToggleButton>
          </ToggleButtonGroup>
          <NotificationBell />
          <IconButton onClick={(event) => setUserMenu(event.currentTarget)} aria-label="Compte">
            <Avatar sx={{ width: 34, height: 34, bgcolor: 'secondary.main', fontSize: 14 }}>
              {displayName
                .split(' ')
                .slice(0, 2)
                .map((part) => part[0])
                .join('')
                .toUpperCase()}
            </Avatar>
          </IconButton>
          <Menu anchorEl={userMenu} open={Boolean(userMenu)} onClose={() => setUserMenu(null)}>
            <MenuItem disabled>{displayName}</MenuItem>
            <Divider />
            <MenuItem
              onClick={() => {
                setUserMenu(null);
                void signOut();
              }}
            >
              <LogoutIcon fontSize="small" sx={{ mr: 1 }} />
              {t.signOut}
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" className="no-print" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        {desktop ? (
          <Drawer
            variant="permanent"
            open
            sx={{
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH,
                boxSizing: 'border-box',
                top: 64,
                height: 'calc(100% - 64px)',
              },
            }}
          >
            {drawer}
          </Drawer>
        ) : (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
          >
            {drawer}
          </Drawer>
        )}
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, sm: 3, md: 4 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          mt: 8,
          minWidth: 0,
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}
