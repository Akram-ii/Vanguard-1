import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import type { AffectationOverview, Emd, Session, VoeuCampaignDept } from '../../shared/types';
import { sundayOfIso, addDaysIsoShared } from '../../shared/timetable';
import { apiFetch } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { SEMESTER, SEMESTER_LABEL } from '../constants';
import { PageHeader } from '../components/PageHeader';
import { useI18n } from '../i18n';
import { createOfficialPdf, drawTable } from '../utils/pdf';

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi'];

function localIso(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return `${DAYS[d.getDay()] || ''} ${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`;
}

function sortSessions(list: Session[]): Session[] {
  return [...list].sort((a, b) => (a.jour + a.creneau.debut).localeCompare(b.jour + b.creneau.debut));
}

export function EditionsPage() {
  const { tr } = useI18n();
  const { claims } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [emds, setEmds] = useState<Emd[]>([]);
  const [campaigns, setCampaigns] = useState<VoeuCampaignDept[]>([]);
  const [week, setWeek] = useState(sundayOfIso(localIso()));
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<Session[]>(`/sessions?semestre=${encodeURIComponent(SEMESTER)}`),
      apiFetch<Emd[]>(`/emds?semestre=${encodeURIComponent(SEMESTER)}`).catch(() => []),
      apiFetch<VoeuCampaignDept[]>('/voeux-dept').catch(() => []),
    ])
      .then(([s, e, c]) => {
        setSessions(s.filter((x) => x.statut !== 'brouillon' && x.statut !== 'annulee'));
        setEmds(e.filter((x) => x.statut === 'publiee'));
        const validated = c.filter((x) => x.affectationStatut === 'validee');
        setCampaigns(validated);
        setCampaignId(validated[0]?.id || '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : tr('Données indisponibles.')));
  }, [tr]);

  const weekEnd = addDaysIsoShared(week, 4);
  const weekSessions = useMemo(() => sessions.filter((s) => s.jour >= week && s.jour <= weekEnd), [sessions, week, weekEnd]);
  const groups = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) if (s.type !== 'CM') map.set(s.groupeId, s.groupeLibelle);
    return [...map].sort((a, b) => a[1].localeCompare(b[1]));
  }, [sessions]);
  const teachers = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) map.set(s.enseignantId, s.enseignantNom);
    return [...map].sort((a, b) => a[1].localeCompare(b[1]));
  }, [sessions]);

  const weekLabel = `${tr('Semaine du')} ${dayLabel(week)} ${tr('au')} ${dayLabel(weekEnd)} — ${SEMESTER_LABEL}`;

  async function run(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Édition impossible.'));
    }
  }

  // D-01 : emploi du temps d'un groupe (ses TD/TP + les CM de sa section)
  const editGroup = () =>
    run(async () => {
      const label = groups.find(([id]) => id === groupId)?.[1] || groupId;
      const sectionKey = sessions.find((s) => s.groupeId === groupId)?.sectionKey;
      const list = sortSessions(
        weekSessions.filter((s) => s.groupeId === groupId || (s.type === 'CM' && sectionKey && s.sectionKey === sectionKey)),
      );
      const { pdf, y, margin } = await createOfficialPdf({ code: 'D-01', title: `Emploi du temps — ${label}`, subtitle: weekLabel });
      drawTable(pdf, {
        x: margin,
        y,
        widths: [30, 24, 60, 14, 26, 28],
        header: ['Jour', 'Horaire', 'Module', 'Type', 'Salle', 'Enseignant'],
        rows: list.map((s) => [dayLabel(s.jour), `${s.creneau.debut}-${s.creneau.fin}`, s.moduleIntitule, s.type, s.salleCode, s.enseignantNom]),
      });
      pdf.save(`D-01_EDT_${groupId}_${week}.pdf`);
    });

  // D-02 : emploi du temps d'un enseignant
  const editTeacher = () =>
    run(async () => {
      const nom = teachers.find(([id]) => id === teacherId)?.[1] || teacherId;
      const list = sortSessions(weekSessions.filter((s) => s.enseignantId === teacherId));
      const hours = list.reduce((sum, s) => {
        const [h1, m1] = s.creneau.debut.split(':').map(Number);
        const [h2, m2] = s.creneau.fin.split(':').map(Number);
        return sum + (h2 * 60 + m2 - h1 * 60 - m1) / 60;
      }, 0);
      const { pdf, y, margin } = await createOfficialPdf({ code: 'D-02', title: `Emploi du temps — ${nom}`, subtitle: `${weekLabel} — ${hours.toFixed(1)} h` });
      drawTable(pdf, {
        x: margin,
        y,
        widths: [28, 22, 52, 12, 46, 22],
        header: ['Jour', 'Horaire', 'Module', 'Type', 'Groupe / section', 'Salle'],
        rows: list.map((s) => [dayLabel(s.jour), `${s.creneau.debut}-${s.creneau.fin}`, s.moduleIntitule, s.type, s.sectionLabel || s.groupeLibelle, s.salleCode]),
      });
      pdf.save(`D-02_EDT_enseignant_${week}.pdf`);
    });

  // D-03 : occupation des salles
  const editRooms = () =>
    run(async () => {
      const list = [...weekSessions].sort((a, b) => (a.salleCode + a.jour + a.creneau.debut).localeCompare(b.salleCode + b.jour + b.creneau.debut));
      const { pdf, y, margin } = await createOfficialPdf({ code: 'D-03', title: `Occupation des salles${claims?.departement ? ` — ${claims.departement}` : ''}`, subtitle: weekLabel, orientation: 'landscape' });
      drawTable(pdf, {
        x: margin,
        y,
        widths: [24, 34, 26, 80, 14, 60, 30],
        header: ['Salle', 'Jour', 'Horaire', 'Module', 'Type', 'Groupe / section', 'Enseignant'],
        rows: list.map((s) => [s.salleCode, dayLabel(s.jour), `${s.creneau.debut}-${s.creneau.fin}`, s.moduleIntitule, s.type, s.sectionLabel || s.groupeLibelle, s.enseignantNom]),
      });
      pdf.save(`D-03_occupation_salles_${week}.pdf`);
    });

  // D-04 : planning des EMD et convocations des surveillants
  const editEmds = () =>
    run(async () => {
      const { pdf, y, margin } = await createOfficialPdf({ code: 'D-04', title: 'Planning des examens (EMD)', subtitle: `${SEMESTER_LABEL} — ${emds.length} épreuve(s)`, orientation: 'landscape' });
      let next = drawTable(pdf, {
        x: margin,
        y,
        widths: [36, 24, 66, 62, 34, 46],
        header: ['Date', 'Horaire', 'Module', 'Section', 'Salles', 'Surveillants'],
        rows: emds.map((e) => [dayLabel(e.jour), `${e.creneau.debut}-${e.creneau.fin}`, e.moduleIntitule, e.sectionLabel, `${e.salles.join(', ')} (${e.capacite} pl.)`, e.surveillantsNoms.join(', ')]),
      });
      const byTeacher = new Map<string, Emd[]>();
      for (const e of emds) e.surveillantsNoms.forEach((n) => byTeacher.set(n, [...(byTeacher.get(n) || []), e]));
      next += 8;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.text('Convocations des surveillants', margin, next);
      drawTable(pdf, {
        x: margin,
        y: next + 4,
        widths: [60, 208],
        header: ['Surveillant', 'Surveillances'],
        rows: [...byTeacher].map(([nom, list]) => [nom, list.map((e) => `${dayLabel(e.jour)} ${e.creneau.debut} - ${e.moduleIntitule} (${e.salles.join(', ')})`).join(' ; ')]),
      });
      pdf.save(`D-04_planning_EMD_${SEMESTER}.pdf`);
    });

  // D-05 : état des charges et heures complémentaires
  const editCharges = () =>
    run(async () => {
      const overview = await apiFetch<AffectationOverview>(`/voeux-dept/${campaignId}/affectations`);
      const { pdf, y, margin } = await createOfficialPdf({
        code: 'D-05',
        title: `État des charges — ${overview.campagne.departement}`,
        subtitle: `${overview.campagne.titre} — validée le ${overview.campagne.validatedAt ? new Date(overview.campagne.validatedAt).toLocaleDateString('fr-FR') : '-'}`,
      });
      let next = drawTable(pdf, {
        x: margin,
        y,
        widths: [56, 26, 24, 26, 24, 26],
        header: ['Enseignant', 'Grade', 'h / sem.', 'Heures base', 'Référence', 'H. compl.'],
        rows: overview.charges.map((c) => [c.enseignantNom, c.grade || '-', String(c.heuresHebdo), String(c.heuresBase), c.vacataire ? '-' : String(c.chargeReference), c.heuresComplementaires ? String(c.heuresComplementaires) : '-']),
      });
      next += 8;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.text('Détail des affectations', margin, next);
      drawTable(pdf, {
        x: margin,
        y: next + 4,
        widths: [52, 14, 56, 18, 42],
        header: ['Module', 'Type', 'Section / groupe', 'h / sem.', 'Enseignant'],
        rows: overview.affectations.map((a) => [a.moduleIntitule, a.type, a.cibleLibelle, String(a.heuresHebdo), `${a.enseignantNom || '-'}${a.vacataire ? ' (vacataire)' : ''}`]),
      });
      pdf.save(`D-05_charges_${overview.campagne.departement}.pdf`);
    });

  const docs = [
    {
      code: 'D-01',
      title: 'Emploi du temps d’un groupe',
      body: 'Séances de la semaine du groupe, y compris les cours de sa section.',
      control: (
        <TextField select size="small" label={tr('Groupe')} value={groupId} onChange={(e) => setGroupId(e.target.value)} fullWidth>
          {groups.map(([id, label]) => (
            <MenuItem key={id} value={id}>{label}</MenuItem>
          ))}
        </TextField>
      ),
      disabled: !groupId,
      onClick: editGroup,
    },
    {
      code: 'D-02',
      title: 'Emploi du temps d’un enseignant',
      body: 'Séances de la semaine et volume horaire correspondant.',
      control: (
        <TextField select size="small" label={tr('Enseignant')} value={teacherId} onChange={(e) => setTeacherId(e.target.value)} fullWidth>
          {teachers.map(([id, nom]) => (
            <MenuItem key={id} value={id}>{nom}</MenuItem>
          ))}
        </TextField>
      ),
      disabled: !teacherId,
      onClick: editTeacher,
    },
    { code: 'D-03', title: 'Occupation des salles', body: 'Toutes les séances de la semaine, classées par salle.', control: null, disabled: !weekSessions.length, onClick: editRooms },
    { code: 'D-04', title: 'Planning des EMD', body: 'Épreuves publiées et convocations des surveillants.', control: null, disabled: !emds.length, onClick: editEmds },
    {
      code: 'D-05',
      title: 'État des charges et heures complémentaires',
      body: 'Charge de chaque enseignant après validation de l’affectation.',
      control: campaigns.length ? (
        <TextField select size="small" label={tr('Campagne validée')} value={campaignId} onChange={(e) => setCampaignId(e.target.value)} fullWidth>
          {campaigns.map((c) => (
            <MenuItem key={c.id} value={c.id}>{c.titre} · {c.departement}</MenuItem>
          ))}
        </TextField>
      ) : (
        <Typography color="text.secondary" sx={{ fontSize: '0.85rem' }}>{tr('Aucune affectation validée.')}</Typography>
      ),
      disabled: !campaignId,
      onClick: editCharges,
    },
  ];

  return (
    <>
      <PageHeader
        title="Éditions"
        subtitle="Documents officiels au format PDF, générés à partir des données publiées."
        actions={
          <TextField
            size="small"
            type="date"
            label={tr('Semaine du')}
            InputLabelProps={{ shrink: true }}
            value={week}
            onChange={(e) => e.target.value && setWeek(sundayOfIso(e.target.value))}
          />
        }
      />
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', xl: 'repeat(3, 1fr)' }, gap: 2 }}>
        {docs.map((doc) => (
          <Card key={doc.code} variant="outlined">
            <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box>
                <Typography color="text.secondary" sx={{ fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>{doc.code}</Typography>
                <Typography variant="h3">{tr(doc.title)}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{tr(doc.body)}</Typography>
              </Box>
              {doc.control}
              <Stack direction="row" sx={{ mt: 'auto' }}>
                <Button variant="contained" startIcon={<PictureAsPdfIcon />} disabled={doc.disabled} onClick={() => void doc.onClick()}>
                  {tr('Générer le PDF')}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Box>
    </>
  );
}
