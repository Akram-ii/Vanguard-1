import { useState, type ReactNode } from 'react';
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
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { alpha, useTheme } from '@mui/material/styles';
import DashboardIcon from '@mui/icons-material/Dashboard';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import SecurityIcon from '@mui/icons-material/Security';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '../../shared/types';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Lang } from '../i18n';
import { brand } from '../theme';
import { BrandBar, BrandLogo } from './Brand';
import { NotificationBell } from './NotificationBell';

const DRAWER_WIDTH = 272;
const APPBAR_HEIGHT = 70;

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
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  const drawer = (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        background: `linear-gradient(180deg, ${brand.navyDeep} 0%, ${brand.navy} 52%, #143451 100%)`,
      }}
    >
      <Box sx={{ px: 2.25, py: 2.25 }}>
        <BrandLogo inverted />
      </Box>
      <Box sx={{ px: 2.5, pb: 1 }}>
        <Typography
          variant="overline"
          sx={{ color: alpha('#fff', 0.45), fontSize: '0.62rem' }}
        >
          Navigation
        </Typography>
      </Box>
      <List sx={{ px: 1.25, pb: 1.5, flex: 1 }}>
        {nav.map((item) => {
          const active = location.pathname === item.to;
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={active}
              onClick={() => setMobileOpen(false)}
              sx={{
                position: 'relative',
                mb: 0.5,
                pl: 1.75,
                py: 1.1,
                color: alpha('#fff', active ? 1 : 0.72),
                '& .MuiListItemIcon-root': { color: alpha('#fff', active ? 1 : 0.6), minWidth: 38 },
                '& .MuiListItemText-primary': { fontWeight: active ? 700 : 550, fontSize: '0.9rem' },
                '&:hover': { backgroundColor: alpha('#fff', 0.07), color: '#fff' },
                '&:hover .MuiListItemIcon-root': { color: '#fff' },
                ...(active && {
                  backgroundColor: alpha(brand.red, 0.18),
                  color: '#fff',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    left: 0,
                    top: '22%',
                    bottom: '22%',
                    width: 3,
                    borderRadius: 3,
                    backgroundColor: brand.red,
                  },
                }),
                '&.Mui-selected:hover': { backgroundColor: alpha(brand.red, 0.24) },
              }}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
              {active && <KeyboardArrowRightIcon sx={{ fontSize: 18, color: alpha('#fff', 0.55) }} />}
            </ListItemButton>
          );
        })}
      </List>
      <Box sx={{ px: 2, pb: 1.5 }}>
        <Box
          sx={{
            borderRadius: 2.5,
            p: 1.5,
            backgroundColor: alpha('#fff', 0.05),
            border: `1px solid ${alpha('#fff', 0.09)}`,
          }}
        >
          <StackRow>
            <Avatar
              sx={{
                width: 38,
                height: 38,
                fontSize: 13,
                bgcolor: alpha('#fff', 0.14),
                color: '#fff',
                border: `1px solid ${alpha('#fff', 0.18)}`,
              }}
            >
              {initials}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.2 }} noWrap>
                {displayName}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: alpha('#fff', 0.6), display: 'block', lineHeight: 1.3 }}
                noWrap
              >
                {role ? t.roles[role] : ''}
                {claims?.departement ? ` · ${claims.departement}` : ''}
              </Typography>
            </Box>
            <Tooltip title={t.signOut}>
              <IconButton
                size="small"
                onClick={() => void signOut()}
                sx={{ color: alpha('#fff', 0.7), '&:hover': { color: '#fff', backgroundColor: alpha('#fff', 0.08) } }}
              >
                <LogoutIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </StackRow>
        </Box>
        <Typography
          variant="caption"
          sx={{ display: 'block', mt: 1.25, textAlign: 'center', color: alpha('#fff', 0.35), fontSize: '0.65rem' }}
        >
          UBMA · UNISOL — R2 Pédagogie
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', backgroundColor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        className="no-print"
        sx={{ zIndex: theme.zIndex.drawer + 1, borderBottom: `1px solid ${brand.border}` }}
      >
        <BrandBar height={3} />
        <Toolbar sx={{ gap: 1 }}>
          {!desktop && (
            <IconButton
              edge="start"
              onClick={() => setMobileOpen(true)}
              aria-label="Ouvrir le menu"
              sx={{ mr: 0.5, color: 'text.primary' }}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            {!desktop && (
              <Box
                component="img"
                src="/logo-emblem.png"
                alt="Logo UBMA · UNISOL"
                sx={{ height: 30, width: 'auto', display: 'block' }}
              />
            )}
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontFamily: '"Sora", "Inter", sans-serif',
                  fontWeight: 750,
                  fontSize: { xs: '0.9rem', sm: '1rem' },
                  letterSpacing: '-0.02em',
                  lineHeight: 1.2,
                }}
                noWrap
              >
                {desktop ? t.appName : 'PUI · R2 Pédagogie'}
              </Typography>
              {desktop && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }} noWrap>
                  Module R2 · Emploi du temps, présences &amp; ressources
                </Typography>
              )}
            </Box>
          </Box>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={lang}
            onChange={(_e, next: Lang | null) => next && setLang(next)}
            sx={{
              mr: 0.5,
              display: { xs: 'none', sm: 'inline-flex' },
              '& .MuiToggleButton-root': { minHeight: 32, px: 1.25, fontSize: '0.75rem' },
            }}
            aria-label="Langue"
          >
            <ToggleButton value="fr">FR</ToggleButton>
            <ToggleButton value="en">EN</ToggleButton>
            <ToggleButton value="ar">AR</ToggleButton>
          </ToggleButtonGroup>
          <NotificationBell />
          <IconButton
            onClick={(event) => setUserMenu(event.currentTarget)}
            aria-label="Compte"
            sx={{ p: 0.5 }}
          >
            <Avatar
              sx={{
                width: 36,
                height: 36,
                fontSize: 13,
                bgcolor: brand.navy,
                color: '#fff',
                boxShadow: `0 0 0 2px #fff, 0 0 0 3px ${alpha(brand.navy, 0.18)}`,
              }}
            >
              {initials}
            </Avatar>
          </IconButton>
          <Menu anchorEl={userMenu} open={Boolean(userMenu)} onClose={() => setUserMenu(null)}>
            <MenuItem disabled sx={{ opacity: 1 }}>
              <Box>
                <Typography fontWeight={700}>{displayName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {role ? t.roles[role] : ''}
                </Typography>
              </Box>
            </MenuItem>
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
                top: APPBAR_HEIGHT,
                height: `calc(100% - ${APPBAR_HEIGHT}px)`,
                border: 'none',
                boxShadow: `8px 0 30px ${alpha(brand.navy, 0.06)}`,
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
            sx={{
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH,
                border: 'none',
                background: brand.navyDeep,
              },
            }}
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
          mt: `${APPBAR_HEIGHT}px`,
          minWidth: 0,
        }}
      >
        <Box sx={{ maxWidth: 1560, mx: 'auto', width: '100%' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

function StackRow({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>{children}</Box>;
}
