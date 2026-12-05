/**
 * Traductions anglaises et arabes du cockpit « Aujourd'hui », du hub de ressources, de la revue
 * rapide des justificatifs et du copilote. Clé = texte français exact. Fusionné dans i18n.tsx.
 */
export const EXTRA_COPY_3: Record<'en' | 'ar', Record<string, string>> = {
  en: {
    // Aperçu de fichiers
    'Vous n’êtes pas autorisé à consulter ce fichier.': 'You are not allowed to view this file.',
    'Aperçu indisponible.': 'Preview unavailable.',
    'Ouvrir dans un onglet': 'Open in a tab',
    'Aperçu non disponible': 'Preview not available',
    'Ce format s’ouvre après téléchargement.': 'This format opens after download.',
    'Chargement de l’aperçu': 'Loading preview',
    'Aperçu': 'Preview',
  },
  ar: {
    'Vous n’êtes pas autorisé à consulter ce fichier.': 'غير مسموح لك بالاطلاع على هذا الملف.',
    'Aperçu indisponible.': 'المعاينة غير متاحة.',
    'Ouvrir dans un onglet': 'فتح في علامة تبويب',
    'Aperçu non disponible': 'المعاينة غير متاحة',
    'Ce format s’ouvre après téléchargement.': 'يُفتح هذا التنسيق بعد التنزيل.',
    'Chargement de l’aperçu': 'جارٍ تحميل المعاينة',
    'Aperçu': 'معاينة',
  },
};
