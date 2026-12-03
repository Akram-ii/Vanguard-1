import { z } from 'zod';

export const sessionInputSchema = z.object({
  moduleId: z.string().min(1),
  type: z.enum(['CM', 'TD', 'TP']),
  groupeId: z.string().min(1),
  enseignantId: z.string().min(1),
  salleCode: z.string().min(1),
  jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format YYYY-MM-DD.'),
  creneau: z.object({
    debut: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de début invalide.'),
    fin: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de fin invalide.'),
  }),
  semestre: z.string().min(1),
});

export const attendanceSchema = z.object({
  records: z
    .array(
      z.object({
        etudiantId: z.string().min(1),
        statut: z.enum(['present', 'absent']),
      }),
    )
    .min(1),
});

export const justificationDecisionSchema = z.object({
  statut: z.enum(['accepte', 'refuse']),
  motif: z.string().max(1000).default(''),
});

export const resourceMetadataSchema = z.object({
  moduleId: z.string().min(1),
  type: z.enum(['cours', 'td', 'annales', 'bibliographie', 'video']),
  intitule: z.string().max(160).optional().default(''),
  audienceGroupeId: z.string().optional().or(z.literal('')),
  commentaire: z.string().max(500).optional(),
});

export const qrScanSchema = z.object({
  token: z.string().min(20),
});

export const qrValidationSchema = z.object({
  etudiantId: z.string().min(1),
  decision: z.enum(['validee', 'refusee']),
});
