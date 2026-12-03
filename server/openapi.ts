const errorResponse = {
  description: 'Erreur',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Erreur' },
    },
  },
};

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'API R2 Pédagogie — PUI',
    version: '0.1.0',
    description:
      'API du module R2 Pédagogie : emploi du temps, présences et ressources. Les notes restent exclusivement sur PROGRES : aucune route de notes n’est exposée.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'Supabase JWT' },
    },
    schemas: {
      Erreur: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          details: { type: 'object' },
        },
      },
      Conflit: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['enseignant', 'salle', 'groupe'] },
          message: { type: 'string' },
          seanceId: { type: 'string' },
        },
      },
      SeanceInput: {
        type: 'object',
        required: ['moduleId', 'type', 'groupeId', 'enseignantId', 'salleCode', 'jour', 'creneau', 'semestre'],
        properties: {
          moduleId: { type: 'string', example: 'M1' },
          type: { type: 'string', enum: ['CM', 'TD', 'TP'] },
          groupeId: { type: 'string', example: 'G1' },
          enseignantId: { type: 'string' },
          salleCode: { type: 'string', example: 'A101' },
          jour: { type: 'string', example: '2026-12-03' },
          creneau: {
            type: 'object',
            properties: { debut: { type: 'string', example: '08:00' }, fin: { type: 'string', example: '09:30' } },
          },
          semestre: { type: 'string', example: '2026-S1' },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        summary: 'État du service',
        security: [],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/me': {
      get: { summary: 'Profil et claims de l’utilisateur connecté', responses: { '200': { description: 'OK' } } },
    },
    '/catalog': {
      get: { summary: 'Modules, groupes, enseignants et salles visibles', responses: { '200': { description: 'OK' } } },
    },
    '/sessions': {
      get: { summary: 'Séances visibles par l’utilisateur', responses: { '200': { description: 'OK' } } },
      post: {
        summary: 'Créer une séance (N1)',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/SeanceInput' } } },
        },
        responses: {
          '201': { description: 'Séance créée' },
          '409': { ...errorResponse, description: 'Conflit enseignant, salle ou groupe' },
        },
      },
    },
    '/timetable/publish': {
      post: { summary: 'Publier et verrouiller les brouillons (N1)', responses: { '200': { description: 'Publié' }, '409': errorResponse } },
    },
    '/sessions/{id}/roster': {
      get: {
        summary: 'Liste d’appel pré-remplie',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '403': errorResponse },
      },
    },
    '/sessions/{id}/attendance': {
      post: {
        summary: 'Enregistrer l’appel web (A2)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '403': errorResponse },
      },
    },
    '/sessions/{id}/close': {
      post: {
        summary: 'Clôturer l’appel et marquer les non pointés absents',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/sessions/{id}/qr/token': {
      get: {
        summary: 'Générer le QR tournant d’une séance (A2 titulaire)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Jeton QR, URL de scan et image data-URL' },
          '409': { ...errorResponse, description: 'Hors fenêtre de scan ou séance non publiée' },
        },
      },
    },
    '/qr/scan': {
      post: {
        summary: 'Scanner un QR et créer une demande de présence (A1)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token'],
                properties: { token: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Demande de présence créée' },
          '200': { description: 'Rescan idempotent' },
          '409': { ...errorResponse, description: 'Jeton expiré, séance clôturée ou hors groupe' },
        },
      },
    },
    '/sessions/{id}/qr/validate': {
      post: {
        summary: 'Valider ou refuser une demande QR (A2 titulaire)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['etudiantId', 'decision'],
                properties: {
                  etudiantId: { type: 'string' },
                  decision: { type: 'string', enum: ['validee', 'refusee'] },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Décision enregistrée' }, '409': errorResponse },
      },
    },
    '/me/absences': {
      get: { summary: 'Absences, justificatifs et taux de l’étudiant', responses: { '200': { description: 'OK' } } },
    },
    '/justifications': {
      get: { summary: 'File des justificatifs (N1/N2/N3)', responses: { '200': { description: 'OK' } } },
    },
    '/justifications/{id}': {
      patch: {
        summary: 'Accepter ou refuser un justificatif (N1)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '403': errorResponse },
      },
    },
    '/resources': {
      get: {
        summary: 'Ressources d’un module',
        parameters: [{ name: 'moduleId', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '403': errorResponse },
      },
    },
    '/resources/{id}/download': {
      get: {
        summary: 'Téléchargement protégé d’une ressource',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Fichier' }, '403': errorResponse },
      },
    },
    '/mock/r13/availability': {
      get: {
        summary: 'Mock R13 — disponibilité d’une salle',
        security: [],
        parameters: [{ name: 'room', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/mock/progres/groupes/{id}/etudiants': {
      get: {
        summary: 'Mock PROGRES — étudiants d’un groupe',
        security: [],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/mock/progres/absences': {
      post: {
        summary: 'Mock PROGRES — transmission idempotente des absences finalisées (P-08)',
        security: [],
        responses: { '201': { description: 'Transmis' }, '200': { description: 'Déjà transmis (idempotent)' }, '503': errorResponse },
      },
    },
    '/modules/{id}/threshold': {
      patch: {
        summary: 'Configurer le seuil d’absentéisme d’un module (N1, P-05)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Module mis à jour' }, '403': errorResponse },
      },
    },
    '/sessions/{id}/rattrapage': {
      post: {
        summary: 'Signaler absence / proposer un rattrapage (A2/N1, W4)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '201': { description: 'Proposition enregistrée' }, '409': errorResponse },
      },
    },
    '/rattrapages': {
      get: {
        summary: 'Lister les demandes de rattrapage / remplacement (W4)',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/rattrapages/{id}/decision': {
      post: {
        summary: 'Confirmer ou refuser un rattrapage (N1, W4)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Décision appliquée' }, '409': errorResponse },
      },
    },
    '/groups/{id}/attendance-report': {
      get: {
        summary: 'Rapport d’assiduité par groupe (JSON ou CSV, P-06)',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'moduleId', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'format', in: 'query', required: false, schema: { type: 'string', enum: ['json', 'csv'] } },
        ],
        responses: { '200': { description: 'Rapport' }, '403': errorResponse },
      },
    },
    '/exclusions': {
      get: { summary: 'Candidats et dossiers d’exclusion (N1/N2/N3, W3)', responses: { '200': { description: 'OK' } } },
      post: { summary: 'Instruire une proposition d’exclusion (N1, W3)', responses: { '201': { description: 'Proposée' }, '409': errorResponse } },
    },
    '/exclusions/{id}': {
      patch: {
        summary: 'Confirmer ou rejeter une exclusion avec QR et transmission PROGRES (N2, W3)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Décision enregistrée' }, '403': errorResponse },
      },
    },
    '/progres/transmit-absences': {
      post: {
        summary: 'Transmission idempotente des absences finalisées vers PROGRES (N1/N2, P-08)',
        responses: { '200': { description: 'Résultat de transmission' } },
      },
    },
    '/audit-logs': {
      get: { summary: 'Journal d’audit horodaté (N1/N2/N3)', responses: { '200': { description: 'OK' } } },
    },
    '/mock/resilience': {
      get: { summary: 'État des modes dégradés R13/PROGRES', security: [], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Basculer le mode dégradé R13/PROGRES (N1/N2/N3)', responses: { '200': { description: 'OK' } } },
    },
  },
};
