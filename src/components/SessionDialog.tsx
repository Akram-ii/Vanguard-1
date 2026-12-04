import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { Group, Module, Room, Session, UserProfile } from '../../shared/types';
import { apiFetch, ApiError } from '../api';
import { SEMESTER } from '../constants';
import { useRealtimeTableSync } from '../hooks/useRealtimeTableSync';
import { formatLongDate, todayIso } from '../utils/date';

interface Catalog {
  modules: (Module & { id: string })[];
  groups: (Group & { id: string })[];
  teachers: (UserProfile & { id: string })[];
  rooms: (Room & { id: string })[];
}

interface Conflict {
  type: string;
  message: string;
  seanceId: string;
}

interface SlotSuggestion {
  jour: string;
  creneau: { debut: string; fin: string };
}

export function SessionDialog({
  open,
  onClose,
  onCreated,
  editingSession,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (mode: 'create' | 'edit') => void;
  editingSession?: Session | null;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [suggestions, setSuggestions] = useState<SlotSuggestion[]>([]);
  const [moduleId, setModuleId] = useState('M1');
  const [type, setType] = useState('TD');
  const [groupeId, setGroupeId] = useState('G1');
  const [enseignantId, setEnseignantId] = useState('');
  const [salleCode, setSalleCode] = useState('A101');
  const [jour, setJour] = useState(todayIso());
  const [debut, setDebut] = useState('08:00');
  const [fin, setFin] = useState('09:30');

  const loadOptions = useCallback((silent = false) => {
    if (!open) return;
    if (!silent) {
      setError(null);
      setConflicts([]);
      setSuggestions([]);
      setLoading(true);
    }
    Promise.all([apiFetch<Catalog>('/catalog'), apiFetch<Session[]>('/sessions')])
      .then(([data, sessions]) => {
        setCatalog(data);
        if (silent) return;
        if (editingSession) {
          setModuleId(editingSession.moduleId);
          setType(editingSession.type);
          setGroupeId(editingSession.groupeId);
          setEnseignantId(editingSession.enseignantId);
          setSalleCode(editingSession.salleCode);
          setJour(editingSession.jour);
          setDebut(editingSession.creneau.debut);
          setFin(editingSession.creneau.fin);
          return;
        }
        const today = todayIso();
        const reference =
          sessions.find(
            (session) =>
              session.jour === today &&
              session.moduleId === 'M1' &&
              session.groupeId === 'G1' &&
              session.statut === 'publiee',
          ) || sessions.find((session) => session.jour === today);
        const defaultModule =
          data.modules.find((module) => module.id === reference?.moduleId) ||
          data.modules.find((module) => module.id === 'M1') ||
          data.modules[0];
        const defaultGroup =
          data.groups.find((group) => group.id === reference?.groupeId) ||
          data.groups.find((group) => group.id === 'G1') ||
          data.groups[0];
        const defaultTeacher =
          data.teachers.find((teacher) => teacher.id === reference?.enseignantId) ||
          data.teachers.find((teacher) => teacher.nom.includes('Haddad')) ||
          data.teachers[0];
        const defaultRoom =
          data.rooms.find((room) => room.code === reference?.salleCode) ||
          data.rooms.find((room) => room.code === 'A101') ||
          data.rooms[0];
        setModuleId(defaultModule?.id || '');
        setType(reference?.type || 'TD');
        setGroupeId(defaultGroup?.id || '');
        setEnseignantId(defaultTeacher?.id || '');
        setSalleCode(defaultRoom?.code || '');
        setJour(reference?.jour || today);
        setDebut(reference?.creneau.debut || '08:00');
        setFin(reference?.creneau.fin || '09:30');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Catalogue indisponible.'))
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [open, editingSession]);

  useEffect(() => {
    loadOptions(false);
  }, [loadOptions]);

  useRealtimeTableSync(
    ['modules', 'groupes', 'users', 'salles', 'seances'],
    () => loadOptions(true),
    open,
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setConflicts([]);
    setSuggestions([]);
    setSaving(true);
    try {
      const payload = {
        moduleId,
        type,
        groupeId,
        enseignantId,
        salleCode,
        jour,
        creneau: { debut, fin },
        semestre: SEMESTER,
      };
      if (editingSession) {
        await apiFetch(`/sessions/${editingSession.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onCreated('edit');
      } else {
        await apiFetch('/sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onCreated('create');
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        const details = err.details as
          | { conflicts?: Conflict[]; suggestions?: SlotSuggestion[] }
          | undefined;
        setConflicts(details?.conflicts || []);
        setSuggestions(details?.suggestions || []);
      } else {
        setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
      }
    } finally {
      setSaving(false);
    }
  }

  function applySuggestion(suggestion: SlotSuggestion) {
    setJour(suggestion.jour);
    setDebut(suggestion.creneau.debut);
    setFin(suggestion.creneau.fin);
    setConflicts([]);
    setSuggestions([]);
    setError(null);
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={false}>
      <DialogTitle>
        {editingSession ? 'Modifier la séance — brouillon' : 'Nouvelle séance — brouillon'}
      </DialogTitle>
      <DialogContent>
        <Stack component="form" spacing={2} onSubmit={submit} sx={{ mt: 1 }}>
          <Alert severity="info">
            La séance est créée en brouillon. Elle ne devient visible qu’après publication et
            verrouillage par le chef de département.
          </Alert>
          {error && <Alert severity="error">{error}</Alert>}
          {conflicts.length > 0 && (
            <Alert severity="warning">
              <Typography fontWeight={700} sx={{ mb: 1 }}>
                {conflicts.length} conflit(s) détecté(s) côté serveur :
              </Typography>
              <Stack component="ul" spacing={0.5} sx={{ pl: 2, m: 0 }}>
                {conflicts.map((conflict, index) => (
                  <li key={`${conflict.seanceId}-${conflict.type}-${index}`}>
                    <Typography variant="body2">{conflict.message}</Typography>
                  </li>
                ))}
              </Stack>
            </Alert>
          )}
          {suggestions.length > 0 && (
            <Alert severity="info">
              <Typography fontWeight={700} sx={{ mb: 0.5 }}>
                Créneaux libres proposés
              </Typography>
              <Typography variant="body2" sx={{ mb: 1.25 }}>
                Ces créneaux conservent le module, l’enseignant, le groupe et la salle, et ne
                présentent aucun conflit.
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                {suggestions.map((suggestion) => (
                  <Button
                    key={`${suggestion.jour}-${suggestion.creneau.debut}`}
                    size="small"
                    variant="outlined"
                    onClick={() => applySuggestion(suggestion)}
                    sx={{ textTransform: 'none' }}
                  >
                    {formatLongDate(suggestion.jour)} · {suggestion.creneau.debut}–
                    {suggestion.creneau.fin}
                  </Button>
                ))}
              </Stack>
            </Alert>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
            <TextField select label="Module" value={moduleId} onChange={(event) => setModuleId(event.target.value)} required>
              {(catalog?.modules || []).map((module) => (
                <MenuItem key={module.id} value={module.id}>
                  {module.id} — {module.intitule}
                </MenuItem>
              ))}
            </TextField>
            <TextField select label="Type" value={type} onChange={(event) => setType(event.target.value)} required>
              <MenuItem value="CM">CM</MenuItem>
              <MenuItem value="TD">TD</MenuItem>
              <MenuItem value="TP">TP</MenuItem>
            </TextField>
            <TextField select label="Groupe" value={groupeId} onChange={(event) => setGroupeId(event.target.value)} required>
              {(catalog?.groups || []).map((group) => (
                <MenuItem key={group.id} value={group.id}>
                  {group.libelle}
                </MenuItem>
              ))}
            </TextField>
            <TextField select label="Enseignant" value={enseignantId} onChange={(event) => setEnseignantId(event.target.value)} required>
              {(catalog?.teachers || []).map((teacher) => (
                <MenuItem key={teacher.id} value={teacher.id}>
                  {teacher.nom}
                </MenuItem>
              ))}
            </TextField>
            <TextField select label="Salle" value={salleCode} onChange={(event) => setSalleCode(event.target.value)} required>
              {(catalog?.rooms || []).map((room) => (
                <MenuItem key={room.code} value={room.code}>
                  {room.code} — {room.batiment}
                  {room.statut === 'maintenance' ? ' (maintenance)' : ''}
                </MenuItem>
              ))}
            </TextField>
            <TextField label="Date" type="date" value={jour} onChange={(event) => setJour(event.target.value)} InputLabelProps={{ shrink: true }} required />
            <TextField label="Début" type="time" value={debut} onChange={(event) => setDebut(event.target.value)} InputLabelProps={{ shrink: true }} required />
            <TextField label="Fin" type="time" value={fin} onChange={(event) => setFin(event.target.value)} InputLabelProps={{ shrink: true }} required />
          </Box>
          <Typography variant="caption" color="text.secondary">
            R13 est simulé : les salles en maintenance et les conflits enseignant / salle / groupe
            sont refusés côté API.
          </Typography>
          <DialogActions sx={{ px: 0 }}>
            <Button onClick={onClose} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" variant="contained" disabled={saving || loading}>
              {saving ? 'Enregistrement…' : editingSession ? 'Enregistrer' : 'Créer le brouillon'}
            </Button>
          </DialogActions>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
