import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role } from '../shared/types';

export type Lang = 'fr' | 'en' | 'ar';

const DICT = {
  fr: {
    appName: 'Portail Universitaire Interactif',
    moduleName: 'R2 Pédagogie',
    dashboard: 'Tableau de bord',
    timetable: 'Emploi du temps',
    myAbsences: 'Mes absences',
    justifications: 'Justificatifs & Assiduité',
    resources: 'Ressources',
    audit: 'Traçabilité & Résilience',
    connectedAs: 'Connecté comme',
    signOut: 'Se déconnecter',
    noGradesNotice:
      'Ce module ne permet aucune saisie de notes : les résultats restent exclusivement dans PROGRES.',
    roles: {
      A1: 'Étudiant',
      A2: 'Enseignant',
      A3: 'Personnel ATS',
      N1: 'Chef de département',
      N2: 'Doyen',
      N3: 'Rectorat',
    } as Record<Role, string>,
  },
  en: {
    appName: 'Interactive University Portal',
    moduleName: 'R2 Pedagogy',
    dashboard: 'Dashboard',
    timetable: 'Timetable',
    myAbsences: 'My Absences',
    justifications: 'Justifications & Attendance',
    resources: 'Resources',
    audit: 'Audit & Resilience',
    connectedAs: 'Signed in as',
    signOut: 'Sign out',
    noGradesNotice:
      'Grade entry is strictly disabled in this module: results remain exclusively in PROGRES.',
    roles: {
      A1: 'Student',
      A2: 'Teacher',
      A3: 'ATS Staff',
      N1: 'Department Head',
      N2: 'Dean',
      N3: 'Rectorate',
    } as Record<Role, string>,
  },
  ar: {
    appName: 'البوابة الجامعية التفاعلية',
    moduleName: 'R2 البيداغوجيا',
    dashboard: 'لوحة القيادة',
    timetable: 'الجدول الزمني',
    myAbsences: 'غياباتي',
    justifications: 'المبررات والمواظبة',
    resources: 'الموارد البيداغوجية',
    audit: 'سجل التتبع والمرونة',
    connectedAs: 'متصل بصفة',
    signOut: 'تسجيل الخروج',
    noGradesNotice:
      'لا يسمح هذا القسم بإدخال أو تعديل النقاط: تبقى النتائج حصرياً في نظام PROGRES.',
    roles: {
      A1: 'طالب',
      A2: 'أستاذ',
      A3: 'موظف إداري وتقني',
      N1: 'رئيس القسم',
      N2: 'العميد',
      N3: 'رئاسة الجامعة',
    } as Record<Role, string>,
  },
};

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (typeof DICT)['fr'];
  isRtl: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>('fr');
  const isRtl = lang === 'ar';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
  }, [lang, isRtl]);

  const value = useMemo<I18nContextValue>(
    () => ({ lang, setLang, t: DICT[lang], isRtl }),
    [lang, isRtl],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
