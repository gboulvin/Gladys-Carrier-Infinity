// -----------------------------------------------------------------------------
// Carrier Infinity cloud client.
//
// Carrier Infinity, Bryant Evolution and the other thermostats of the Carrier
// "Infinity / Côr" cloud account (the account of the Carrier mobile app) are
// reached through Carrier's GraphQL service. The protocol follows the
// reference Python library `carrier_api` (https://github.com/dahlb/carrier_api)
// behind the Home Assistant integration `ha_carrier`:
//
//   - `assistedLogin` (no-auth endpoint) trades the account username and
//     password for an access token + a refresh token;
//   - `fetchAccessToken` (no-auth endpoint) refreshes the access token a
//     minute before it expires; a rejected refresh falls back to one login;
//   - authenticated queries and mutations go to the `/graphql` endpoint with
//     `Authorization: <token_type> <access_token>`. An HTTP 401/403 expires
//     the token, refreshes it, and retries the operation once.
//
// Node 22 provides `fetch` natively: no dependency. The password and the tokens
// stay in memory and are never logged.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'carrier-api' });

export const GRAPHQL_URL = 'https://dataservice.infinity.iot.carrier.com/graphql';
export const GRAPHQL_NO_AUTH_URL = 'https://dataservice.infinity.iot.carrier.com/graphql-no-auth';

const REQUEST_TIMEOUT_MS = 30_000;
// Refresh the token this long before Carrier's stated expiry, so a request in
// flight never carries a token that expires mid-request.
const TOKEN_REFRESH_MARGIN_MS = 60_000;

const TOKEN_FIELDS = 'token_type expires_in access_token scope refresh_token';

const ASSISTED_LOGIN = `mutation assistedLogin($input: AssistedLoginInput!) {
  assistedLogin(input: $input) { success status errorMessage data { ${TOKEN_FIELDS} } }
}`;

const FETCH_ACCESS_TOKEN = `mutation fetchAccessToken($input: FetchAccessTokenInput!) {
  fetchAccessToken(input: $input) { success errorMessage data { ${TOKEN_FIELDS} } }
}`;

const GET_INFINITY_SYSTEMS = `query getInfinitySystems($userName: String!) {
  infinitySystems(userName: $userName) {
    profile { serial name firmware model brand indoorModel outdoorModel }
    status {
      localTime utcTime isDisconnected cfgem mode oat filtrlvl humid humlvl uvlvl
      idu { opstat cfm } odu { opstat }
      zones { id rt rh fan htsp clsp hold enabled currentActivity zoneconditioning }
    }
    config {
      etag mode cfgem vacat vacmint vacmaxt vacfan cfghumid cfguv heatsource
      zones {
        id name enabled hold holdActivity otmr
        program { day { id period { id activity time enabled } } }
        activities { id type fan htsp clsp }
      }
    }
  }
}`;

const UPDATE_INFINITY_CONFIG = `mutation updateInfinityConfig($input: InfinityConfigInput!) {
  updateInfinityConfig(input: $input) { etag }
}`;

const UPDATE_INFINITY_ZONE_ACTIVITY = `mutation updateInfinityZoneActivity($input: InfinityZoneActivityInput!) {
  updateInfinityZoneActivity(input: $input) { etag }
}`;

const UPDATE_INFINITY_ZONE_CONFIG = `mutation updateInfinityZoneConfig($input: InfinityZoneConfigInput!) {
  updateInfinityZoneConfig(input: $input) { etag }
}`;

export const SYSTEM_MODES = ['off', 'cool', 'heat', 'auto', 'fanonly'];
export const ACTIVITY_TYPES = ['home', 'away', 'sleep', 'wake', 'manual'];
export const FAN_MODES = ['off', 'low', 'med', 'high'];

/** The account credentials were refused: retrying will not help. */
export class CarrierAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CarrierAuthError';
  }
}

/** Carrier answered, but with an error (GraphQL errors, HTTP 5xx...). */
export class CarrierApiError extends Error {
  constructor(message, { status } = {}) {
    super(message);
    this.name = 'CarrierApiError';
    this.status = status;
  }
}

/** HTTP status codes meaning "this token is not accepted". */
const AUTH_STATUSES = new Set([401, 403]);

export class CarrierClient {
  /**
   * @param {{ username: string, password: string, fetchImpl?: typeof fetch }} options
   */
  constructor({ username, password, fetchImpl } = {}) {
    this.username = username;
    this.password = password;
    this.fetch = fetchImpl ?? ((...args) => globalThis.fetch(...args));
    this.accessToken = null;
    this.refreshToken = null;
    this.tokenType = 'Bearer';
    this.expiresAt = 0;
    // Serializes the token checks: concurrent callers never send the same
    // refresh token twice.
    this.authQueue = Promise.resolve();
  }

  hasCredentials() {
    return Boolean(this.username && this.password);
  }

  async post(url, operationName, query, variables, headers = {}) {
    let response;
    try {
      response = await this.fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
        body: JSON.stringify({ operationName, query, variables }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new CarrierApiError(`Carrier ${operationName}: network error (${err.message})`);
    }
    if (AUTH_STATUSES.has(response.status)) {
      throw new CarrierAuthError(`Carrier ${operationName}: HTTP ${response.status}`);
    }
    if (!response.ok) {
      throw new CarrierApiError(`Carrier ${operationName}: HTTP ${response.status}`, {
        status: response.status,
      });
    }
    const body = await response.json();
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      const message = body.errors.map((error) => error.message).join('; ');
      throw new CarrierApiError(`Carrier ${operationName}: ${message}`);
    }
    return body.data ?? {};
  }

  storeTokens(data) {
    if (!data?.access_token || !Number.isFinite(Number(data.expires_in))) {
      throw new CarrierApiError('Carrier returned a malformed token');
    }
    this.accessToken = data.access_token;
    this.tokenType = data.token_type || 'Bearer';
    this.expiresAt = Date.now() + Number(data.expires_in) * 1000;
    // Okta keeps the refresh token, Microsoft Entra rotates it.
    this.refreshToken = data.refresh_token || this.refreshToken;
  }

  /** Trade the username and password for tokens. */
  async login() {
    if (!this.hasCredentials()) {
      throw new CarrierAuthError('Carrier username and password are required');
    }
    const data = await this.post(GRAPHQL_NO_AUTH_URL, 'assistedLogin', ASSISTED_LOGIN, {
      input: { username: this.username, password: this.password },
    });
    const result = data.assistedLogin;
    if (!result?.success) {
      const reason = result?.errorMessage ? `: ${result.errorMessage}` : '';
      throw new CarrierAuthError(`Carrier login refused${reason}`);
    }
    this.storeTokens(result.data);
    logger.debug('Carrier login succeeded');
  }

  async refresh() {
    const data = await this.post(GRAPHQL_NO_AUTH_URL, 'fetchAccessToken', FETCH_ACCESS_TOKEN, {
      input: { username: this.username, refreshToken: this.refreshToken },
    });
    const result = data.fetchAccessToken;
    if (!result?.success) {
      throw new CarrierAuthError('Carrier refresh token refused');
    }
    this.storeTokens(result.data);
    logger.debug('Carrier token refreshed');
  }

  /** Make sure a valid access token is available (login or refresh). */
  ensureToken() {
    const run = async () => {
      if (!this.refreshToken) {
        await this.login();
        return;
      }
      if (Date.now() < this.expiresAt - TOKEN_REFRESH_MARGIN_MS) {
        return;
      }
      try {
        await this.refresh();
      } catch (err) {
        if (!(err instanceof CarrierAuthError)) {
          throw err;
        }
        logger.info('Carrier refresh token refused, logging in again');
        this.refreshToken = null;
        await this.login();
      }
    };
    const next = this.authQueue.then(run, run);
    // A failure must not poison the queue for the next caller.
    this.authQueue = next.catch(() => {});
    return next;
  }

  /** Forget the tokens (new credentials, or a rejected token). */
  reset() {
    this.accessToken = null;
    this.refreshToken = null;
    this.expiresAt = 0;
  }

  async authedQuery(operationName, query, variables) {
    await this.ensureToken();
    const run = () =>
      this.post(GRAPHQL_URL, operationName, query, variables, {
        authorization: `${this.tokenType} ${this.accessToken}`,
      });
    try {
      return await run();
    } catch (err) {
      if (!(err instanceof CarrierAuthError)) {
        throw err;
      }
      // The token was revoked before its stated expiry: refresh, retry once.
      logger.info(`Carrier rejected the token during ${operationName}, retrying once`);
      this.expiresAt = 0;
      await this.ensureToken();
      return run();
    }
  }

  /** Every Infinity system of the account: profile, status and config. */
  async getSystems() {
    const data = await this.authedQuery('getInfinitySystems', GET_INFINITY_SYSTEMS, {
      userName: this.username,
    });
    return Array.isArray(data.infinitySystems) ? data.infinitySystems : [];
  }

  updateConfig(input) {
    return this.authedQuery('updateInfinityConfig', UPDATE_INFINITY_CONFIG, { input });
  }

  updateZoneActivity(input) {
    return this.authedQuery('updateInfinityZoneActivity', UPDATE_INFINITY_ZONE_ACTIVITY, {
      input,
    });
  }

  updateZoneConfig(input) {
    return this.authedQuery('updateInfinityZoneConfig', UPDATE_INFINITY_ZONE_CONFIG, { input });
  }

  /** System operating mode: off, cool, heat, auto or fanonly. */
  setSystemMode(serial, mode) {
    if (!SYSTEM_MODES.includes(mode)) {
      throw new Error(`Unknown system mode: ${mode}`);
    }
    return this.updateConfig({ serial, mode });
  }

  /** System-wide Vacation flag (dates and set points are left alone). */
  setVacation(serial, enabled) {
    return this.updateConfig({ serial, vacat: enabled ? 'on' : 'off' });
  }

  /** Set points (and optionally the fan) of one activity of a zone. */
  setActivity(serial, zoneId, activityType, { heatSetpoint, coolSetpoint, fan } = {}) {
    if (!ACTIVITY_TYPES.includes(activityType)) {
      throw new Error(`Unknown activity: ${activityType}`);
    }
    const input = { serial, zoneId, activityType };
    // Carrier expects the set points as strings, in the system's unit.
    if (heatSetpoint !== undefined) input.htsp = String(heatSetpoint);
    if (coolSetpoint !== undefined) input.clsp = String(coolSetpoint);
    if (fan !== undefined) {
      if (!FAN_MODES.includes(fan)) {
        throw new Error(`Unknown fan mode: ${fan}`);
      }
      input.fan = fan;
    }
    return this.updateZoneActivity(input);
  }

  /**
   * Hold a zone on an activity, until `holdUntil` ("HH:MM", the next
   * schedule transition) or indefinitely (null).
   */
  holdActivity(serial, zoneId, activityType, holdUntil = null) {
    if (!ACTIVITY_TYPES.includes(activityType)) {
      throw new Error(`Unknown activity: ${activityType}`);
    }
    return this.updateZoneConfig({
      serial,
      zoneId,
      hold: 'on',
      holdActivity: activityType,
      otmr: holdUntil,
    });
  }

  /** Clear the hold of a zone: it follows its program again. */
  resumeSchedule(serial, zoneId) {
    return this.updateZoneConfig({ serial, zoneId, hold: 'off', holdActivity: null, otmr: null });
  }
}
