import { z } from 'zod';

export const sessionInputSchema = z
  .object({
    moduleId: z.string().min(1),
    type: z.enum(['CM', 'TD', 'TP']),
    groupeId: z.string().optional().default(''),
    sectionKey: z.string().optional(),
    enseignantId: z.string().min(1),
    salleCode: z.string().min(1),
    jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format YYYY-MM-DD.'),
    creneau: z.object({
      debut: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de début invalide.'),
      fin: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de fin invalide.'),
    }),
    semestre: z.string().min(1),
    recurrence: z.enum(['hebdomadaire', 'ponctuelle']).optional().default('ponctuelle'),
    weeks: z.number().int().min(1).max(24).optional().default(14),
    scope: z.enum(['single', 'series']).optional().default('single'),
  })
  .refine((data) => Boolean(data.groupeId || (data.type === 'CM' && data.sectionKey)), {
    message: 'Groupe ou section obligatoire.',
    path: ['groupeId'],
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

export const moduleThresholdSchema = z.object({
  seuilAbsence: z.number().min(0.05).max(0.8),
});

export const rattrapageProposalSchema = z.object({
  jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format YYYY-MM-DD.'),
  creneau: z.object({
    debut: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de début invalide.'),
    fin: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de fin invalide.'),
  }),
  salleCode: z.string().min(1),
  motif: z.string().trim().min(3, 'Motif obligatoire (3 caractères min.).').max(500),
});

export const rattrapageDecisionSchema = z.object({
  decision: z.enum(['confirmee', 'refusee']),
  motif: z.string().max(500).optional().default(''),
});

export const exclusionProposalSchema = z.object({
  etudiantId: z.string().min(1),
  moduleId: z.string().min(1),
  groupeId: z.string().min(1),
  avis: z.string().trim().min(3, 'Avis motivé obligatoire.').max(1000),
});

export const exclusionDecisionSchema = z.object({
  decision: z.enum(['confirmee', 'rejetee']),
  motif: z.string().trim().min(3, 'Motif obligatoire.').max(1000),
});

export const resilienceUpdateSchema = z.object({
  r13Degraded: z.boolean().optional(),
  progresDegraded: z.boolean().optional(),
});

export const voeuCampaignSchema = z.object({
  moduleId: z.string().min(1),
});

export const voeuSubmissionSchema = z.object({
  campagneId: z.string().min(1),
  enseignantId: z.string().min(1),
  moduleId: z.string().min(1),
  niveau: z.string().min(1, 'Niveau obligatoire.'),
  typeCours: z.enum(['CM', 'TD', 'TP']),
  creneaux: z
    .array(
      z.object({
        debut: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de début invalide.'),
        fin: z.string().regex(/^\d{2}:\d{2}$/, 'Heure de fin invalide.'),
      }),
    )
    .max(7)
    .default([]),
  contraintes: z.string().max(1000).default(''),
});

export const cvUpsertSchema = z.object({
  grade: z.string().max(255).default(''),
  formation: z.string().max(1000).default(''),
  enseignement: z.string().max(4000).default(''),
  recherche: z.string().max(4000).default(''),
  encadrements: z.string().max(4000).default(''),
});

export const memoireCreateSchema = z.object({
  encadrantId: z.string().min(1),
  etudiantId: z.string().min(1),
  moduleId: z.string().optional(),
  sujet: z.string().max(2000).default(''),
});

export const memoireTransitionSchema = z.object({
  statut: z.enum(['sujet_propense', 'sujet_valide', 'redaction', 'presoutenance', 'depot']),
});

export const orcidImportSchema = z.object({
  orcid: z.string().regex(/^(\d{4}-){3}\d{3}[\dX]$/, 'Identifiant ORCID invalide (format 0000-0000-0000-0000).'),
});
