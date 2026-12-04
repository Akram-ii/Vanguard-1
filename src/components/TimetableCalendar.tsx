import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import EditIcon from '@mui/icons-material/Edit';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import type { Role, Session, SessionStatus, TimeSlot } from '../../shared/types';
import { formatLongDate, parseIso, todayIso } from '../utils/date';
import {
  computeCalendarBounds,
  layoutDaySessions,
  minutesToTime,
  moveSessionSlot,
  timeToMinutes,
} from '../utils/calendar';
import { StatusChip } from './StatusChip';

const HOUR_HEIGHT = 64;
const TIME_GUTTER = 68;
const CALENDAR_MIN_WIDTH = 980;

interface DropPreview {
  day: string;
  topMinutes: number;
  heightMinutes: number;
  slot: TimeSlot;
}

export interface TimetableCalendarProps {
  days: string[];
  sessions: Session[];
  role: Role;
  canEdit: boolean;
  onEditDraft: (session: Session) => void;
  onProposeRattrapage: (session: Session) => void;
  onMoveSession: (session: Session, jour: string, creneau: TimeSlot) => Promise<void>;
}

function statusAccent(status: SessionStatus, fallback: string): string {
  if (status === 'brouillon') return '#b45309';
  if (status === 'rattrapage') return '#0f766e';
  if (status === 'annulee') return '#b42318';
  return fallback;
}

function buildSessionAriaLabel(session: Session): string {
  return `${session.moduleIntitule}, ${session.type}, groupe ${session.groupeLibelle}, ${session.creneau.debut} à ${session.creneau.fin}, ${session.salleLibelle}, ${session.enseignantNom}`;
}

export function TimetableCalendar({
  days,
  sessions,
  role,
  canEdit,
  onEditDraft,
  onProposeRattrapage,
  onMoveSession,
}: TimetableCalendarProps) {
  const theme = useTheme();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<Session | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [selected, setSelected] = useState<Session | null>(null);

  const bounds = useMemo(() => computeCalendarBounds(sessions), [sessions]);
  const bodyHeight = Math.max(420, ((bounds.end - bounds.start) / 60) * HOUR_HEIGHT);
  const hours = useMemo(() => {
    const result: number[] = [];
    for (let minute = bounds.start; minute <= bounds.end; minute += 60) result.push(minute);
    return result;
  }, [bounds.start, bounds.end]);

  const today = todayIso();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((nowMinutes - bounds.start) / 60) * HOUR_HEIGHT;
  const showNowLine = days.includes(today) && nowMinutes >= bounds.start && nowMinutes <= bounds.end;
  const todayIsoValue = todayIso();

  const grouped = useMemo(() => {
    const map = new Map<string, ReturnType<typeof layoutDaySessions>>();
    for (const day of days) {
      map.set(
        day,
        layoutDaySessions(sessions.filter((session) => session.jour === day)),
      );
    }
    return map;
  }, [days, sessions]);

  const dayMeta = useMemo(
    () =>
      days.map((day) => {
        const date = parseIso(day);
        return {
          iso: day,
          weekday: new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
            .format(date)
            .replace('.', ''),
          dayNumber: new Intl.DateTimeFormat('fr-FR', { day: '2-digit' }).format(date),
          month: new Intl.DateTimeFormat('fr-FR', { month: 'short' })
            .format(date)
            .replace('.', ''),
          isToday: day === todayIsoValue,
          count: grouped.get(day)?.length || 0,
        };
      }),
    [days, grouped, todayIsoValue],
  );

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (!days.includes(todayIsoValue)) return;
    const top = ((nowMinutes - bounds.start) / 60) * HOUR_HEIGHT - 96;
    scroller.scrollTop = Math.max(0, top);
    // Only reposition when the displayed week changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]]);

  function slotFromPointer(event: DragEvent<HTMLDivElement>, session: Session): TimeSlot | null {
    const rect = event.currentTarget.getBoundingClientRect();
    const offsetY = Math.min(Math.max(0, event.clientY - rect.top), rect.height);
    const pointerMinutes = bounds.start + (offsetY / HOUR_HEIGHT) * 60;
    return moveSessionSlot(session, pointerMinutes, bounds, 15);
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, session: Session) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', session.id);
    setSelected(null);
    setDragging(session);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, day: string) {
    if (!dragging) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const slot = slotFromPointer(event, dragging);
    if (!slot) {
      setDropPreview(null);
      return;
    }
    const start = timeToMinutes(slot.debut);
    setDropPreview({
      day,
      topMinutes: start,
      heightMinutes: Math.max(15, timeToMinutes(slot.fin) - start),
      slot,
    });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, day: string) {
    event.preventDefault();
    const session = dragging;
    const slot = session ? slotFromPointer(event, session) : null;
    setDragging(null);
    setDropPreview(null);
    if (session && slot) {
      void onMoveSession(session, day, slot);
    }
  }

  function clearDrag() {
    setDragging(null);
    setDropPreview(null);
  }

  function openSession(session: Session) {
    setSelected(session);
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLDivElement>, session: Session) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openSession(session);
    }
  }

  const canCall = role === 'A2' && selected?.statut !== 'annulee';
  const canProposeRattrapage = role === 'A2' && selected?.statut === 'publiee';
  const canEditDraft = role === 'N1' && selected?.statut === 'brouillon';
  const canInspectRoster =
    (role === 'N1' || role === 'N2' || role === 'N3') &&
    (selected?.statut === 'publiee' || selected?.statut === 'rattrapage');
  const canInspectAttendance =
    (role === 'A2' || role === 'N1' || role === 'N2' || role === 'N3') &&
    selected?.statut === 'annulee';

  return (
    <>
      <Box
        className="timetable-calendar"
        sx={{
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 3,
          bgcolor: 'background.paper',
          overflow: 'hidden',
          boxShadow: '0 1px 2px rgba(15, 31, 51, 0.04)',
        }}
      >
        <Box ref={scrollRef} className="timetable-calendar-scroll" sx={{ overflow: 'auto', maxHeight: 'min(72vh, 760px)' }}>
          <Box className="timetable-calendar-inner" sx={{ minWidth: CALENDAR_MIN_WIDTH }}>
            <Box
              className="timetable-calendar-header"
              sx={{
                display: 'grid',
                gridTemplateColumns: `${TIME_GUTTER}px repeat(${days.length}, minmax(0, 1fr))`,
                position: 'sticky',
                top: 0,
                zIndex: 8,
                bgcolor: 'rgba(255, 255, 255, 0.96)',
                backdropFilter: 'blur(8px)',
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box
                sx={{
                  p: 1.25,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  borderRight: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  GMT+1
                </Typography>
              </Box>
              {dayMeta.map((day) => (
                <Box
                  key={day.iso}
                  sx={{
                    px: 1.25,
                    py: 1,
                    borderRight: '1px solid',
                    borderColor: 'divider',
                    bgcolor: day.isToday ? alpha(theme.palette.primary.main, 0.055) : 'transparent',
                  }}
                >
                  <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.75}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        variant="caption"
                        color={day.isToday ? 'primary.main' : 'text.secondary'}
                        sx={{
                          display: 'block',
                          textTransform: 'uppercase',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          lineHeight: 1.2,
                        }}
                      >
                        {day.weekday}
                      </Typography>
                      <Stack direction="row" alignItems="baseline" spacing={0.5}>
                        <Typography
                          sx={{
                            fontSize: 22,
                            lineHeight: 1.2,
                            fontWeight: 800,
                            letterSpacing: '-0.03em',
                            color: day.isToday ? 'primary.main' : 'text.primary',
                          }}
                        >
                          {day.dayNumber}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {day.month}
                        </Typography>
                      </Stack>
                    </Box>
                    <Chip
                      label={day.count}
                      size="small"
                      variant={day.isToday ? 'filled' : 'outlined'}
                      color={day.isToday ? 'primary' : 'default'}
                      sx={{ minWidth: 26 }}
                    />
                  </Stack>
                </Box>
              ))}
            </Box>

            <Box
              className="timetable-calendar-body"
              sx={{
                display: 'grid',
                gridTemplateColumns: `${TIME_GUTTER}px repeat(${days.length}, minmax(0, 1fr))`,
                position: 'relative',
              }}
            >
              <Box
                sx={{
                  position: 'relative',
                  height: bodyHeight,
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  bgcolor: '#fbfcfe',
                }}
              >
                {hours.map((minute, index) => (
                  <Typography
                    key={minute}
                    component="span"
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      position: 'absolute',
                      top: (index * HOUR_HEIGHT) - 7,
                      right: 10,
                      fontSize: 11,
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {minutesToTime(minute)}
                  </Typography>
                ))}
              </Box>

              {days.map((day) => {
                const positioned = grouped.get(day) || [];
                const isToday = day === todayIsoValue;
                const showPreview = dropPreview?.day === day;
                return (
                  <Box
                    key={day}
                    onDragOver={(event) => handleDragOver(event, day)}
                    onDrop={(event) => handleDrop(event, day)}
                    sx={{
                      position: 'relative',
                      height: bodyHeight,
                      borderRight: '1px solid',
                      borderColor: 'divider',
                      bgcolor: isToday ? alpha(theme.palette.primary.main, 0.018) : 'transparent',
                      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, ${theme.palette.divider} ${HOUR_HEIGHT - 1}px, ${theme.palette.divider} ${HOUR_HEIGHT}px)`,
                      transition: 'background-color 160ms ease',
                      ...(dragging && {
                        bgcolor: alpha(theme.palette.primary.main, 0.035),
                        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, ${alpha(theme.palette.primary.main, 0.16)} ${HOUR_HEIGHT - 1}px, ${alpha(theme.palette.primary.main, 0.16)} ${HOUR_HEIGHT}px)`,
                      }),
                    }}
                  >
                    {isToday && showNowLine && (
                      <Box
                        aria-hidden
                        sx={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          top: nowTop,
                          zIndex: 4,
                          pointerEvents: 'none',
                          '&::before': {
                            content: '""',
                            position: 'absolute',
                            left: 0,
                            top: -3,
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            bgcolor: 'error.main',
                          },
                          '&::after': {
                            content: '""',
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: 0,
                            borderTop: `2px solid ${theme.palette.error.main}`,
                          },
                        }}
                      />
                    )}

                    {showPreview && (
                      <Box
                        sx={{
                          position: 'absolute',
                          left: 6,
                          right: 6,
                          top: ((dropPreview.topMinutes - bounds.start) / 60) * HOUR_HEIGHT + 2,
                          height: Math.max(28, (dropPreview.heightMinutes / 60) * HOUR_HEIGHT - 4),
                          borderRadius: 2,
                          border: '2px dashed',
                          borderColor: 'primary.main',
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color: 'primary.dark',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          px: 1,
                          zIndex: 3,
                          pointerEvents: 'none',
                        }}
                      >
                        <Typography variant="caption" fontWeight={800} noWrap>
                          {dropPreview.slot.debut} – {dropPreview.slot.fin}
                        </Typography>
                      </Box>
                    )}

                    {positioned.map(({ session, topMinutes, heightMinutes, lane, laneCount }) => {
                      const active = dragging?.id === session.id;
                      const draggable = canEdit && session.statut === 'brouillon';
                      const accent = statusAccent(session.statut, theme.palette.primary.main);
                      const background =
                        session.statut === 'brouillon'
                          ? alpha(theme.palette.warning.main, 0.09)
                          : session.statut === 'rattrapage'
                            ? alpha(theme.palette.secondary.main, 0.09)
                            : session.statut === 'annulee'
                              ? alpha(theme.palette.error.main, 0.08)
                              : alpha(theme.palette.primary.main, 0.075);
                      const laneWidth = 100 / laneCount;
                      const top = ((topMinutes - bounds.start) / 60) * HOUR_HEIGHT + 2;
                      const height = Math.max(30, (heightMinutes / 60) * HOUR_HEIGHT - 4);
                      const compact = height < 68;

                      return (
                        <Box
                          key={session.id}
                          role="button"
                          tabIndex={0}
                          aria-label={buildSessionAriaLabel(session)}
                          title={`${session.moduleIntitule} · ${session.creneau.debut}–${session.creneau.fin}`}
                          draggable={draggable}
                          onDragStart={(event) => draggable && handleDragStart(event, session)}
                          onDragEnd={clearDrag}
                          onClick={() => openSession(session)}
                          onKeyDown={(event) => handleCardKeyDown(event, session)}
                          sx={{
                            position: 'absolute',
                            top,
                            left: `calc(${lane * laneWidth}% + 4px)`,
                            width: `calc(${laneWidth}% - 8px)`,
                            height,
                            zIndex: active ? 2 : 1,
                            p: compact ? 0.55 : 0.8,
                            border: '1px solid',
                            borderColor:
                              session.statut === 'brouillon'
                                ? alpha(theme.palette.warning.main, 0.34)
                                : alpha(accent, 0.26),
                            borderLeft: `4px solid ${accent}`,
                            borderRadius: 1.75,
                            bgcolor: background,
                            overflow: 'hidden',
                            cursor: draggable ? 'grab' : 'pointer',
                            opacity: active ? 0.35 : session.statut === 'annulee' ? 0.72 : 1,
                            transition:
                              'box-shadow 180ms ease, transform 180ms ease, border-color 180ms ease, opacity 180ms ease',
                            '&:hover': {
                              boxShadow: `0 10px 24px ${alpha(accent, 0.16)}`,
                              transform: 'translateY(-1px)',
                              borderColor: alpha(accent, 0.44),
                            },
                            '&:focus-visible': {
                              outline: `2px solid ${accent}`,
                              outlineOffset: 2,
                            },
                            '&:active': draggable ? { cursor: 'grabbing' } : undefined,
                          }}
                        >
                          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
                            <Typography
                              component="span"
                              variant="caption"
                              sx={{
                                fontWeight: 850,
                                color: accent,
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                                fontSize: 11,
                              }}
                            >
                              {session.creneau.debut}
                            </Typography>
                            <Box sx={{ flex: 1, minWidth: 0 }} />
                            {draggable && (
                              <Tooltip title="Glisser pour déplacer ce brouillon" enterDelay={600}>
                                <DragIndicatorIcon
                                  sx={{ fontSize: 15, color: alpha(accent, 0.7), flexShrink: 0 }}
                                />
                              </Tooltip>
                            )}
                          </Stack>
                          <Typography
                            sx={{
                              mt: compact ? 0 : 0.15,
                              fontWeight: 800,
                              fontSize: compact ? 11.5 : 12.5,
                              lineHeight: 1.25,
                              color: 'text.primary',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {session.moduleIntitule}
                          </Typography>
                          {!compact && (
                            <>
                              <Typography
                                variant="caption"
                                sx={{
                                  display: 'block',
                                  mt: 0.2,
                                  color: 'text.secondary',
                                  fontSize: 11,
                                  lineHeight: 1.3,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {session.type} · {session.groupeLibelle} · {session.salleCode}
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  display: 'block',
                                  color: alpha(theme.palette.text.secondary, 0.85),
                                  fontSize: 10.5,
                                  lineHeight: 1.3,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {session.enseignantNom}
                              </Typography>
                            </>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Box>
      </Box>

      {canEdit && (
        <Alert severity="info" icon={false} sx={{ mt: 1.5 }} className="no-print">
          <Typography variant="body2">
            <strong>Glissez-déposez</strong> un brouillon pour le déplacer dans la semaine. Les
            séances publiées sont verrouillées ; utilisez le rattrapage ou le remplacement.
          </Typography>
        </Alert>
      )}

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="sm">
        {selected && (
          <>
            <DialogTitle>
              <Stack direction="row" spacing={1} alignItems="flex-start" justifyContent="space-between">
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="h3" sx={{ lineHeight: 1.25 }}>
                    {selected.moduleIntitule}
                  </Typography>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                    <Chip label={selected.type} size="small" color="secondary" variant="outlined" />
                    <Chip label={selected.groupeLibelle} size="small" variant="outlined" />
                    <StatusChip value={selected.statut} />
                  </Stack>
                </Box>
              </Stack>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <CalendarMonthIcon fontSize="small" color="primary" />
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Date
                    </Typography>
                    <Typography fontWeight={650} sx={{ textTransform: 'capitalize' }}>
                      {formatLongDate(selected.jour)}
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <AccessTimeIcon fontSize="small" color="primary" />
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Créneau
                    </Typography>
                    <Typography fontWeight={650}>
                      {selected.creneau.debut} – {selected.creneau.fin}
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <PersonOutlineIcon fontSize="small" color="primary" />
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Enseignant
                    </Typography>
                    <Typography fontWeight={650}>{selected.enseignantNom}</Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <PlaceOutlinedIcon fontSize="small" color="primary" />
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Salle
                    </Typography>
                    <Typography fontWeight={650}>{selected.salleLibelle}</Typography>
                  </Box>
                </Stack>
                <Divider />
                <Typography variant="caption" color="text.secondary">
                  Département {selected.departement} · {selected.faculte} · Semestre{' '}
                  {selected.semestre}
                </Typography>
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={() => setSelected(null)}>Fermer</Button>
              {canEditDraft && (
                <Button
                  variant="contained"
                  startIcon={<EditIcon />}
                  onClick={() => {
                    const session = selected;
                    setSelected(null);
                    onEditDraft(session);
                  }}
                >
                  Modifier le brouillon
                </Button>
              )}
              {canProposeRattrapage && (
                <Button
                  variant="outlined"
                  color="warning"
                  startIcon={<EventRepeatIcon />}
                  onClick={() => {
                    const session = selected;
                    setSelected(null);
                    onProposeRattrapage(session);
                  }}
                >
                  Proposer un rattrapage
                </Button>
              )}
              {canCall && (
                <Button
                  component={RouterLink}
                  to={`/seances/${selected.id}/appel`}
                  variant="contained"
                  onClick={() => setSelected(null)}
                >
                  Faire l’appel
                </Button>
              )}
              {(canInspectRoster || canInspectAttendance) && (
                <Button
                  component={RouterLink}
                  to={`/seances/${selected.id}/appel`}
                  variant="outlined"
                  startIcon={<VisibilityIcon />}
                  onClick={() => setSelected(null)}
                >
                  Consulter
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );
}
