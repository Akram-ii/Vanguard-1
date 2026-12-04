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
import TuneIcon from '@mui/icons-material/Tune';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import EventNoteIcon from '@mui/icons-material/EventNote';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import SchoolIcon from '@mui/icons-material/School';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '../../shared/types';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Lang } from '../i18n';
import { brand, fonts } from '../theme';
import { BrandLogo } from './Brand';
import { NotificationBell } from './NotificationBell';

const DRAWER_WIDTH = 264;
const DRAWER_COLLAPSED_WIDTH = 80;
const APPBAR_HEIGHT = 64;

export function AppShell() {
  const { profile, claims, role, signOut } = useAuth();
  const { lang, setLang, t, tr } = useI18n();
  const theme = useTheme();
  const isRtl = lang === 'ar';
  // Keep the persistent sidebar on tablets and split-screen windows too. Below
  // `sm`, it becomes the slide-over drawer opened from the hamburger button.
  const desktop = useMediaQuery(theme.breakpoints.up('sm'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState<HTMLElement | null>(null);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const location = useLocation();
  // On persistent layouts the navigation is always a compact icon rail. It
  // expands over the content while the pointer is inside, then collapses again.
  const sidebarExpanded = !desktop || sidebarHovered;
  const nav = [
    { to: '/', label: t.dashboard, icon: <DashboardIcon />, roles: ['A1', 'A2', 'A3', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/emploi-du-temps', label: t.timetable, icon: <CalendarMonthIcon />, roles: ['A1', 'A2', 'A3', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/mes-absences', label: t.myAbsences, icon: <FactCheckIcon />, roles: ['A1'] as Role[] },
    { to: '/justificatifs', label: t.justifications, icon: <FactCheckIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
    { to: '/ressources', label: t.resources, icon: <FolderOpenIcon />, roles: ['A1', 'A2', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/emd', label: tr('Examens (EMD)'), icon: <EventNoteIcon />, roles: ['A1', 'A2', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/absences-enseignants', label: tr('Absences enseignants'), icon: <PersonOffIcon />, roles: ['A2', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/voeux', label: tr('Vœux & affectation'), icon: <AssignmentIndIcon />, roles: ['A2', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/dettes', label: role === 'A1' ? tr('Mes dettes') : tr('Étudiants endettés'), icon: <SchoolIcon />, roles: ['A1', 'N1', 'N2', 'N3'] as Role[] },
    { to: '/editions', label: tr('Éditions'), icon: <PictureAsPdfIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
    { to: '/parametres', label: tr('Paramètres'), icon: <TuneIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
    { to: '/audit', label: t.audit, icon: <SecurityIcon />, roles: ['N1', 'N2', 'N3'] as Role[] },
  ].filter((item) => role && item.roles.includes(role));
  const displayName = profile?.nom || claims?.role || 'Utilisateur';
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  const accountLabel = [
    displayName,
    role ? t.roles[role] : '',
    claims?.departement || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const drawer = (
    <Box
      onMouseEnter={() => {
        if (desktop) setSidebarHovered(true);
      }}
      onMouseLeave={() => {
        if (desktop) setSidebarHovered(false);
      }}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        backgroundColor: brand.navyDeep,
      }}
    >
      <Box
        sx={{
          px: sidebarExpanded ? 2.5 : 1.25,
          py: 2.25,
          minHeight: 86,
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarExpanded ? 'flex-start' : 'center',
        }}
      >
        <BrandLogo
          inverted
          showText={sidebarExpanded}
          size={sidebarExpanded ? 50 : 38}
        />
      </Box>
      <List sx={{ px: sidebarExpanded ? 1.25 : 1, py: 1.5, flex: 1 }}>
        {nav.map((item) => {
          const active = location.pathname === item.to;
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={active}
              onClick={() => setMobileOpen(false)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              sx={{
                position: 'relative',
                mb: 0.25,
                px: sidebarExpanded ? 1.75 : 0,
                py: 1,
                borderRadius: '6px',
                justifyContent: sidebarExpanded ? 'flex-start' : 'center',
                color: alpha('#fff', active ? 1 : 0.7),
                '& .MuiListItemIcon-root': {
                  color: alpha('#fff', active ? 0.95 : 0.55),
                  minWidth: sidebarExpanded ? 36 : 0,
                  justifyContent: 'center',
                },
                '& .MuiListItemText-primary': { fontWeight: active ? 600 : 500, fontSize: '0.88rem' },
                '&:hover': { backgroundColor: alpha('#fff', 0.06), color: '#fff' },
                '&:hover .MuiListItemIcon-root': { color: '#fff' },
                ...(active && {
                  backgroundColor: alpha('#fff', 0.08),
                  color: '#fff',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    insetInlineStart: 0,
                    top: '20%',
                    bottom: '20%',
                    width: 2,
                    backgroundColor: brand.red,
                  },
                }),
                '&.Mui-selected:hover': { backgroundColor: alpha('#fff', 0.1) },
              }}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              {sidebarExpanded && <ListItemText primary={item.label} />}
            </ListItemButton>
          );
        })}
      </List>
      <Box
        sx={{
          borderTop: `1px solid ${alpha('#fff', 0.08)}`,
          px: sidebarExpanded ? 2.25 : 1,
          py: 1.75,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: sidebarExpanded ? 'row' : 'column',
            alignItems: 'center',
            gap: sidebarExpanded ? 1.25 : 0.75,
            minWidth: 0,
          }}
        >
          <Tooltip
            title={sidebarExpanded ? '' : accountLabel}
            placement={isRtl ? 'left' : 'right'}
            arrow
            disableHoverListener={sidebarExpanded}
          >
            <Avatar
              sx={{
                width: 34,
                height: 34,
                fontSize: 12,
                bgcolor: alpha('#fff', 0.12),
                color: '#fff',
              }}
            >
              {initials}
            </Avatar>
          </Tooltip>
          {sidebarExpanded && (
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography sx={{ fontWeight: 600, fontSize: '0.84rem', lineHeight: 1.25 }} noWrap>
                {displayName}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: alpha('#fff', 0.55), display: 'block', lineHeight: 1.3 }}
                noWrap
              >
                {role ? t.roles[role] : ''}
                {claims?.departement ? ` · ${claims.departement}` : ''}
              </Typography>
            </Box>
          )}
          <Tooltip title={t.signOut} placement={sidebarExpanded ? 'top' : isRtl ? 'left' : 'right'}>
            <IconButton
              size="small"
              onClick={() => void signOut()}
              aria-label={t.signOut}
              sx={{ color: alpha('#fff', 0.65), '&:hover': { color: '#fff', backgroundColor: alpha('#fff', 0.08) } }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
        {sidebarExpanded && (
          <Typography
            variant="caption"
            sx={{ display: 'block', mt: 1.25, color: alpha('#fff', 0.3), fontSize: '0.65rem' }}
          >
            UBMA · UNISOL — R2 Pédagogie
          </Typography>
        )}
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
        <Toolbar sx={{ gap: 1 }}>
          {!desktop && (
            <IconButton
              edge="start"
              onClick={() => setMobileOpen(true)}
              aria-label={tr('Ouvrir le menu')}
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
                sx={{ height: 28, width: 'auto', display: 'block' }}
              />
            )}
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontFamily: fonts.display,
                  fontWeight: 600,
                  fontSize: { xs: '0.95rem', sm: '1.02rem' },
                  letterSpacing: '-0.01em',
                  lineHeight: 1.25,
                }}
                noWrap
              >
                PUI · R2 Pédagogie
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }} noWrap>
                UBMA · UNISOL
              </Typography>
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
            aria-label={tr('Langue')}
          >
            <ToggleButton value="fr">FR</ToggleButton>
            <ToggleButton value="en">EN</ToggleButton>
            <ToggleButton value="ar">AR</ToggleButton>
          </ToggleButtonGroup>
          <NotificationBell />
          <IconButton
            onClick={(event) => setUserMenu(event.currentTarget)}
            aria-label={tr('Compte')}
            sx={{ p: 0.5 }}
          >
            <Avatar
              sx={{
                width: 34,
                height: 34,
                fontSize: 12,
                bgcolor: brand.navy,
                color: '#fff',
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

      <Box
        component="nav"
        id="app-sidebar"
        className="no-print"
        sx={{
          width: { sm: DRAWER_COLLAPSED_WIDTH },
          flexShrink: { sm: 0 },
        }}
      >
        {desktop ? (
          <Drawer
            variant="permanent"
            open
            anchor={isRtl ? 'right' : 'left'}
            sx={{
              '& .MuiDrawer-paper': {
                width: sidebarExpanded ? DRAWER_WIDTH : DRAWER_COLLAPSED_WIDTH,
                transition: theme.transitions.create('width', {
                  duration: theme.transitions.duration.shorter,
                }),
                overflowX: 'hidden',
                boxSizing: 'border-box',
                top: APPBAR_HEIGHT,
                height: `calc(100% - ${APPBAR_HEIGHT}px)`,
                border: 'none',
                borderInlineStart: `1px solid ${alpha('#fff', 0.06)}`,
                boxShadow: 'none',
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
            anchor={isRtl ? 'right' : 'left'}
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
          width: { sm: `calc(100% - ${DRAWER_COLLAPSED_WIDTH}px)` },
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
