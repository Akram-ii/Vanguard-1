export type Role = 'A1' | 'A2' | 'A3' | 'N1' | 'N2' | 'N3';

export type SessionStatus = 'brouillon' | 'publiee' | 'rattrapage' | 'annulee';
export type SessionType = 'CM' | 'TD' | 'TP';
export type PresenceStatus = 'present' | 'absent';
export type PresenceMode = 'web' | 'qr';
export type PresenceValidation = 'en_attente' | 'validee' | 'refusee';
export type JustificationStatus = 'en_attente' | 'accepte' | 'refuse';
export type ResourceType = 'cours' | 'td' | 'annales' | 'bibliographie' | 'video';

export interface UserProfile {
  id: string;
  nom: string;
  profil: Role;
  departement: string;
  faculte: string;
}

export interface StudentRef {
  id: string;
  nom: string;
}

export interface Group {
  id: string;
  libelle: string;
  specialite: string;
  niveau: string;
  section: string;
  etudiants: StudentRef[];
  departement: string;
  faculte: string;
}

export interface Module {
  id: string;
  intitule: string;
  niveau: string;
  volumes: { cm: number; td: number; tp: number };
  seuilAbsence: number;
  departement: string;
  faculte: string;
  specialite: string;
}

export interface Room {
  code: string;
  batiment: string;
  capacite: number;
  equipements: string[];
  statut: 'disponible' | 'maintenance';
}

export interface TimeSlot {
  debut: string;
  fin: string;
}

export interface Session {
  id: string;
  moduleId: string;
  type: SessionType;
  groupeId: string;
  enseignantId: string;
  salleCode: string;
  jour: string;
  creneau: TimeSlot;
  semestre: string;
  statut: SessionStatus;
  departement: string;
  faculte: string;
  moduleIntitule: string;
  groupeLibelle: string;
  enseignantNom: string;
  salleLibelle: string;
  createdAt?: string;
  publishedAt?: string;
  replacesSeanceId?: string;
  appelClosAt?: string;
}

export interface Presence {
  id: string;
  seanceId: string;
  etudiantId: string;
  etudiantNom: string;
  statut: PresenceStatus;
  mode: PresenceMode;
  validation?: PresenceValidation;
  horodatage: string;
  moduleId: string;
  groupeId: string;
  enseignantId: string;
  departement: string;
  faculte: string;
}

export interface Justification {
  id: string;
  presenceId: string;
  seanceId: string;
  etudiantId: string;
  etudiantNom: string;
  moduleId: string;
  moduleIntitule: string;
  fichier: string;
  fichierNom: string;
  statut: JustificationStatus;
  motif: string;
  validateurId: string | null;
  submittedAt: string;
  decidedAt: string | null;
  departement: string;
  faculte: string;
  enseignantId: string;
  seanceDate: string;
}

export interface Resource {
  id: string;
  moduleId: string;
  intitule: string;
  type: ResourceType;
  version: number;
  fichier: string;
  fichierNom: string;
  mime: string;
  taille: number;
  auteurId: string;
  auteurNom: string;
  date: string;
  audienceGroupeId: string | null;
  departement: string;
  faculte: string;
  moduleIntitule: string;
  currentVersion: number;
  telechargements: number;
}

export interface ResourceVersion {
  id: string;
  version: number;
  fichier: string;
  fichierNom: string;
  mime: string;
  taille: number;
  auteurId: string;
  auteurNom: string;
  date: string;
  commentaire?: string;
}

export interface Notification {
  id: string;
  type: 'edt_publie' | 'justificatif' | 'seuil' | 'systeme';
  titre: string;
  message: string;
  lien?: string;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  acteurId: string;
  acteurNom: string;
  action: string;
  entite: string;
  entiteId: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface RateSummary {
  moduleId: string;
  moduleIntitule: string;
  seuil: number;
  seancesTenues: number;
  absences: number;
  absencesJustifiees: number;
  absencesInjustifiees: number;
  taux: number;
  tauxInjustifie: number;
  alerte: boolean;
}

export interface StudentAbsenceView {
  presence: Presence;
  session: Session | null;
  justification: Justification | null;
}

export interface AbsenceDashboard {
  summaries: RateSummary[];
  absences: StudentAbsenceView[];
}

export interface AuthClaims {
  role: Role;
  departement?: string;
  faculte?: string;
  groupeIds?: string[];
  moduleIds?: string[];
}

export interface DemoAccount {
  email: string;
  password: string;
  label: string;
  role: Role;
  description: string;
}
