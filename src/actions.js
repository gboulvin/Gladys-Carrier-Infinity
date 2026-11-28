// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions` field). Each handler resolves the multi-language message displayed
// under the button; a thrown error is displayed too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { connectionErrorMessage, msg } from './carrier/service.js';

const logger = createLogger({ name: 'actions' });

export function createActions(service) {
  return {
    async test_connection() {
      logger.info('Action test_connection -> live request to the Carrier cloud');
      try {
        await service.refresh();
      } catch (err) {
        return connectionErrorMessage(err);
      }
      if (!service.hasCredentials()) {
        return msg(
          'Enter the email and password of your Carrier account first.',
          'Saisissez d’abord l’e-mail et le mot de passe de votre compte Carrier.',
          'Geben Sie zuerst E-Mail und Passwort Ihres Carrier-Kontos ein.',
          'Introduzca primero el correo y la contraseña de su cuenta Carrier.',
        );
      }
      const { systems, zones } = service.summary();
      return msg(
        `Connected: ${systems} system(s), ${zones} zone(s) found.`,
        `Connecté : ${systems} système(s), ${zones} zone(s) trouvée(s).`,
        `Verbunden: ${systems} System(e), ${zones} Zone(n) gefunden.`,
        `Conectado: ${systems} sistema(s), ${zones} zona(s) encontrada(s).`,
      );
    },

    async resume_all_schedules() {
      logger.info('Action resume_all_schedules');
      const count = await service.resumeAll();
      return msg(
        `${count} zone(s) back on their program.`,
        `${count} zone(s) de retour sur leur programme.`,
        `${count} Zone(n) folgen wieder ihrem Zeitplan.`,
        `${count} zona(s) de nuevo en su programa.`,
      );
    },
  };
}
