import { useState } from 'react';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import Typography from '@mui/material/Typography';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { useNavigate } from 'react-router-dom';
import type { Notification } from '../../shared/types';
import { useNotifications } from '../hooks/useNotifications';
import { apiFetch } from '../api';

function timeAgo(value: string): string {
  const date = new Date(value);
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `il y a ${days} j`;
}

export function NotificationBell() {
  const { notifications, unread } = useNotifications();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();

  async function openNotification(notification: Notification) {
    setAnchorEl(null);
    if (!notification.readAt) {
      try {
        await apiFetch(`/notifications/${notification.id}/read`, { method: 'POST' });
      } catch {
        // The notification remains readable even if marking it read fails.
      }
    }
    if (notification.lien) navigate(notification.lien);
  }

  return (
    <>
      <IconButton
        color="inherit"
        aria-label={`Notifications${unread ? `, ${unread} non lues` : ''}`}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        <Badge badgeContent={unread} color="error">
          <NotificationsNoneIcon />
        </Badge>
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        PaperProps={{ sx: { width: 360, maxWidth: 'calc(100vw - 32px)' } }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography variant="h3">Notifications</Typography>
        </Box>
        <Divider />
        {notifications.length === 0 ? (
          <Box sx={{ p: 2 }}>
            <Typography color="text.secondary" variant="body2">
              Aucune notification.
            </Typography>
          </Box>
        ) : (
          <List dense disablePadding>
            {notifications.map((notification) => (
              <ListItemButton
                key={notification.id}
                onClick={() => openNotification(notification)}
                sx={{ alignItems: 'flex-start', bgcolor: notification.readAt ? 'transparent' : 'action.hover' }}
              >
                <ListItemText
                  primary={notification.titre}
                  secondary={`${notification.message} · ${timeAgo(notification.createdAt)}`}
                  primaryTypographyProps={{ fontWeight: notification.readAt ? 500 : 700 }}
                  secondaryTypographyProps={{ sx: { mt: 0.5 } }}
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </Menu>
    </>
  );
}
