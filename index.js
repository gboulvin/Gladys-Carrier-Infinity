// -----------------------------------------------------------------------------
// Entry point of the Carrier Infinity integration for Gladys Assistant.
//
// This file only wires the SDK to the Carrier service (src/carrier/service.js):
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects, reads the Carrier account and publishes its devices.
//
// Environment variables provided by the Gladys supervisor to the container:
//   - GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { CarrierService, msg } from './src/carrier/service.js';
import { createActions } from './src/actions.js';
import { createSceneActions } from './src/scenes.js';
import { createWidgets, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new CarrierService({ gladys });
const actions = createActions(service);
const sceneActions = createSceneActions(service);
const widgets = createWidgets(service);

// Every refresh (and every command) may change what the widgets compute.
service.onRefreshed = () => refreshWidgets(gladys, widgets);

async function applyConfig(rawConfig) {
  service.configure(normalizeConfig(rawConfig));
  service.start();
  try {
    await service.refresh();
  } catch {
    // Logged, and shown in the Configuration screen through the connection
    // status: the timer retries at the next interval.
  }
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> reading the Carrier account');
  await service.refresh();
  await service.publishDevicesIfChanged(true);
});

// --- Command: the user acts on a controllable feature ------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  // Throwing sends a success:false acknowledgement: the UI shows the failure.
  await service.setValue(feature.external_id, value);
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(actions)) {
  gladys.onAction(actionKey, (fields) => handler({ fields }));
}

// --- Scene actions (Gladys 5.1+) ---------------------------------------------
// The scene TRIGGERS need no handler: the refresh fires them with
// publishSceneEvent (see src/carrier/service.js).
for (const [actionKey, handler] of Object.entries(sceneActions)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields }));
}

// --- Dashboard widgets (Gladys 5.1+) -----------------------------------------
for (const [widgetKey, widget] of Object.entries(widgets)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, request));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings }),
    );
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  await applyConfig(newConfig);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    await applyConfig(await gladys.getConfig());
    // Nudges sent while the socket was down were dropped: re-sync dashboards.
    refreshWidgets(gladys, widgets);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(
        false,
        msg(
          'Initialization failed, check the integration logs.',
          'L’initialisation a échoué, consultez les logs de l’intégration.',
          'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
          'La inicialización falló, consulte los registros de la integración.',
        ),
      )
      .catch(() => {});
  }
});

gladys.on('disconnected', () => {
  service.stop();
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  service.stop();
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Carrier Infinity integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
