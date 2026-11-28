import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CarrierApiError,
  CarrierAuthError,
  CarrierClient,
  GRAPHQL_NO_AUTH_URL,
  GRAPHQL_URL,
} from '../src/carrier/client.js';

const token = (access, refresh = 'refresh-1') => ({
  token_type: 'Bearer',
  expires_in: 3600,
  access_token: access,
  refresh_token: refresh,
});

/** A fake fetch answering each GraphQL operation with `routes[operationName]`. */
function fakeFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, headers: init.headers });
    const route = routes[body.operationName];
    const answer = typeof route === 'function' ? route(body, calls) : route;
    if (answer?.status) {
      return { ok: false, status: answer.status, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => answer };
  };
  return { fetchImpl, calls };
}

const loginOk = { data: { assistedLogin: { success: true, data: token('access-1') } } };
const systemsOk = { data: { infinitySystems: [{ profile: { serial: 'SN' } }] } };

test('login then query: the access token is sent with its type', async () => {
  const { fetchImpl, calls } = fakeFetch({ assistedLogin: loginOk, getInfinitySystems: systemsOk });
  const client = new CarrierClient({ username: 'me@example.com', password: 'pw', fetchImpl });
  const systems = await client.getSystems();
  assert.equal(systems.length, 1);
  assert.equal(calls[0].url, GRAPHQL_NO_AUTH_URL);
  assert.deepEqual(calls[0].body.variables.input, { username: 'me@example.com', password: 'pw' });
  assert.equal(calls[1].url, GRAPHQL_URL);
  assert.equal(calls[1].headers.authorization, 'Bearer access-1');
  assert.deepEqual(calls[1].body.variables, { userName: 'me@example.com' });
});

test('a refused login is an auth error, with the Carrier reason', async () => {
  const { fetchImpl } = fakeFetch({
    assistedLogin: { data: { assistedLogin: { success: false, errorMessage: 'bad password' } } },
  });
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl });
  await assert.rejects(client.getSystems(), (err) => {
    assert.ok(err instanceof CarrierAuthError);
    assert.match(err.message, /bad password/);
    return true;
  });
});

test('missing credentials never reach the network', async () => {
  const { fetchImpl, calls } = fakeFetch({});
  const client = new CarrierClient({ username: '', password: '', fetchImpl });
  await assert.rejects(client.getSystems(), CarrierAuthError);
  assert.equal(calls.length, 0);
});

test('an expired token is refreshed before the query', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { fetchImpl, calls } = fakeFetch({
    assistedLogin: loginOk,
    fetchAccessToken: {
      data: { fetchAccessToken: { success: true, data: token('access-2', null) } },
    },
    getInfinitySystems: systemsOk,
  });
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl });
  await client.getSystems();
  t.mock.timers.tick(3600 * 1000);
  await client.getSystems();
  const operations = calls.map((call) => call.body.operationName);
  assert.deepEqual(operations, [
    'assistedLogin',
    'getInfinitySystems',
    'fetchAccessToken',
    'getInfinitySystems',
  ]);
  assert.equal(calls[2].body.variables.input.refreshToken, 'refresh-1');
  assert.equal(calls[3].headers.authorization, 'Bearer access-2');
  assert.equal(client.refreshToken, 'refresh-1', 'a refresh without new token keeps the old one');
});

test('a refused refresh token falls back to one login', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  let logins = 0;
  const { fetchImpl, calls } = fakeFetch({
    assistedLogin: () => {
      logins += 1;
      return { data: { assistedLogin: { success: true, data: token(`access-${logins}`) } } };
    },
    fetchAccessToken: { data: { fetchAccessToken: { success: false } } },
    getInfinitySystems: systemsOk,
  });
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl });
  await client.getSystems();
  t.mock.timers.tick(3600 * 1000);
  await client.getSystems();
  assert.equal(logins, 2);
  assert.equal(calls.at(-1).headers.authorization, 'Bearer access-2');
});

test('a 401 on a query refreshes the token and retries once', async () => {
  let queries = 0;
  const { fetchImpl, calls } = fakeFetch({
    assistedLogin: loginOk,
    fetchAccessToken: {
      data: { fetchAccessToken: { success: true, data: token('access-2') } },
    },
    getInfinitySystems: () => {
      queries += 1;
      return queries === 1 ? { status: 401 } : systemsOk;
    },
  });
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl });
  assert.equal((await client.getSystems()).length, 1);
  assert.equal(calls.at(-1).headers.authorization, 'Bearer access-2');
});

test('GraphQL errors and HTTP errors are API errors', async () => {
  const graphqlError = fakeFetch({
    assistedLogin: loginOk,
    getInfinitySystems: { errors: [{ message: 'boom' }] },
  });
  const client = new CarrierClient({
    username: 'me',
    password: 'pw',
    fetchImpl: graphqlError.fetchImpl,
  });
  await assert.rejects(client.getSystems(), (err) => err instanceof CarrierApiError);

  const httpError = fakeFetch({ assistedLogin: { status: 503 } });
  const other = new CarrierClient({
    username: 'me',
    password: 'pw',
    fetchImpl: httpError.fetchImpl,
  });
  await assert.rejects(other.getSystems(), /HTTP 503/);
});

test('the mutations send the inputs Carrier expects', async () => {
  const { fetchImpl, calls } = fakeFetch({
    assistedLogin: loginOk,
    updateInfinityConfig: { data: { updateInfinityConfig: { etag: 'x' } } },
    updateInfinityZoneActivity: { data: { updateInfinityZoneActivity: { etag: 'x' } } },
    updateInfinityZoneConfig: { data: { updateInfinityZoneConfig: { etag: 'x' } } },
  });
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl });
  await client.setSystemMode('SN', 'cool');
  await client.setVacation('SN', true);
  await client.setActivity('SN', '1', 'manual', { heatSetpoint: 68, coolSetpoint: 75, fan: 'low' });
  await client.holdActivity('SN', '1', 'away', '17:00');
  await client.resumeSchedule('SN', '1');
  const inputs = calls.slice(1).map((call) => call.body.variables.input);
  assert.deepEqual(inputs, [
    { serial: 'SN', mode: 'cool' },
    { serial: 'SN', vacat: 'on' },
    { serial: 'SN', zoneId: '1', activityType: 'manual', htsp: '68', clsp: '75', fan: 'low' },
    { serial: 'SN', zoneId: '1', hold: 'on', holdActivity: 'away', otmr: '17:00' },
    { serial: 'SN', zoneId: '1', hold: 'off', holdActivity: null, otmr: null },
  ]);
});

test('invalid command values are refused before any request', () => {
  const client = new CarrierClient({ username: 'me', password: 'pw', fetchImpl: async () => {} });
  assert.throws(() => client.setSystemMode('SN', 'turbo'), /Unknown system mode/);
  assert.throws(() => client.holdActivity('SN', '1', 'party'), /Unknown activity/);
  assert.throws(() => client.setActivity('SN', '1', 'home', { fan: 'max' }), /Unknown fan/);
});
