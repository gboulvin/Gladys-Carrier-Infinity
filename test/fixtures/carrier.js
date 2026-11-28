// -----------------------------------------------------------------------------
// Test fixtures: a Carrier account shaped like the real `infinitySystems`
// answer (values as strings, "None" for missing ones, `{ "_": v }` wrappers
// tolerated), and a fake Carrier client recording the calls.
// -----------------------------------------------------------------------------

const day = (id, periods) => ({
  id: String(id),
  period: periods.map(([activity, time, enabled = 'on'], index) => ({
    id: String(index + 1),
    activity,
    time,
    enabled,
  })),
});

// Same program every day: wake 06:30, away 08:00, home 17:00, sleep 22:00.
const program = {
  day: [0, 1, 2, 3, 4, 5, 6].map((id) =>
    day(id, [
      ['home', '00:00', 'off'],
      ['wake', '06:30'],
      ['away', '08:00'],
      ['home', '17:00'],
      ['sleep', '22:00'],
    ]),
  ),
};

const activities = (zoneId) => [
  { id: '1', zoneId, type: 'home', fan: 'med', htsp: '70', clsp: '76' },
  { id: '2', zoneId, type: 'away', fan: 'off', htsp: '62', clsp: '85' },
  { id: '3', zoneId, type: 'sleep', fan: 'low', htsp: '66', clsp: '78' },
  { id: '4', zoneId, type: 'wake', fan: 'med', htsp: '70', clsp: '76' },
  { id: '5', zoneId, type: 'manual', fan: 'low', htsp: '71', clsp: '77' },
];

/**
 * One raw system. `overrides` patches the status / config / profile.
 */
export function rawSystem({ serial = 'SN1234', status = {}, config = {}, profile = {} } = {}) {
  return {
    profile: {
      serial,
      name: 'Home',
      firmware: 'CESR131626-04.70',
      model: 'SYSTXCCWIC01-B',
      brand: 'Carrier',
      indoorModel: '59TN6A100V211122',
      outdoorModel: '24ANB736A00310',
      ...profile,
    },
    status: {
      localTime: '2025-03-03T09:15:30.556',
      utcTime: '2025-03-03T14:15:30.556Z',
      isDisconnected: false,
      cfgem: 'F',
      mode: 'gasheat',
      oat: '30',
      filtrlvl: '25',
      humid: 'on',
      humlvl: '19',
      uvlvl: '100',
      idu: { opstat: 'low', cfm: '1239' },
      odu: { opstat: 'off' },
      zones: [
        {
          id: '1',
          rt: '69',
          rh: '32',
          fan: 'off',
          htsp: '62',
          clsp: '85',
          hold: 'off',
          enabled: 'on',
          currentActivity: 'away',
          zoneconditioning: 'active_heat',
        },
        {
          id: '2',
          rt: { _: '71.5' },
          rh: '35',
          fan: 'low',
          htsp: '71',
          clsp: '77',
          hold: 'on',
          enabled: 'on',
          currentActivity: 'manual',
          zoneconditioning: 'idle',
        },
        { id: '3', rt: 'None', rh: 'None', enabled: 'off', currentActivity: 'home', fan: 'off' },
      ],
      ...status,
    },
    config: {
      etag: 'abc',
      mode: 'heat',
      cfgem: 'F',
      vacat: 'off',
      vacmint: '60',
      vacmaxt: '85',
      vacfan: 'off',
      cfghumid: 'on',
      cfguv: 'off',
      heatsource: 'system',
      zones: [
        {
          id: '1',
          name: 'Living room',
          enabled: 'on',
          hold: 'off',
          holdActivity: 'None',
          otmr: 'None',
          program,
          activities: activities('1'),
        },
        {
          id: '2',
          name: 'Bedrooms',
          enabled: 'on',
          hold: 'on',
          holdActivity: 'manual',
          otmr: 'None',
          program,
          activities: activities('2'),
        },
        {
          id: '3',
          name: 'Zone 3',
          enabled: 'off',
          hold: 'off',
          holdActivity: 'None',
          otmr: 'None',
          program,
          activities: activities('3'),
        },
      ],
      ...config,
    },
  };
}

/** A fake Carrier client: serves `systems`, records every command. */
export function createFakeClient(systems = [rawSystem()]) {
  const client = {
    systems,
    calls: [],
    failWith: null,
    async getSystems() {
      if (client.failWith) throw client.failWith;
      return structuredClone(client.systems);
    },
  };
  for (const method of [
    'setSystemMode',
    'setVacation',
    'setActivity',
    'holdActivity',
    'resumeSchedule',
  ]) {
    client[method] = async (...args) => {
      client.calls.push([method, ...args]);
      return {};
    };
  }
  return client;
}
