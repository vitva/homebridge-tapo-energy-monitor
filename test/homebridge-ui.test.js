'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('Homebridge UI inline JavaScript parses successfully', () => {
  const html = fs.readFileSync(require.resolve('../homebridge-ui/public/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, 'expected at least one inline script');
  for (const [index, script] of scripts.entries()) {
    assert.doesNotThrow(() => new vm.Script(script[1], { filename: 'homebridge-ui/public/index.html#script-' + index }));
  }
});

test('Homebridge UI displays the persistent cloud cumulative counter', () => {
  const html = fs.readFileSync(require.resolve('../homebridge-ui/public/index.html'), 'utf8');
  assert.match(html, /id="cumulative"/);
  assert.match(html, /device\.cloudCumulativeEnergyWh/);
  assert.match(html, /Cumulative cloud energy/);
  assert.match(html, /const allCloudDevices = devices\.filter/);
  assert.match(html, /const cumulativeWh = allCloudDevices\.length/);
});

test('Homebridge dashboard renders cumulative energy from active and archived cloud plugs', async () => {
  class ElementMock {
    constructor(tag = 'div') {
      this.tagName = tag;
      this.childNodes = [];
      this.className = '';
      this.textContent = '';
      this.value = '';
      this.hidden = false;
      this.disabled = false;
      this.files = [];
    }
    get children() { return this.childNodes; }
    append(...items) { this.childNodes.push(...items); }
    replaceChildren(...items) { this.childNodes = [...items]; }
    addEventListener() {}
    focus() {}
  }

  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new ElementMock());
      return elements.get(id);
    },
    createElement(tag) { return new ElementMock(tag); }
  };
  const handlers = {};
  const date = '2026-12-01';
  const month = '2026-12';
  const year = '2026';
  const data = {
    devices: {
      active: {
        id: 'active', name: 'Active plug', model: 'P110M', source: 'tapo_cloud', active: true,
        cloudCumulativeEnergyWh: 125000, latestDate: date, powerW: null,
        totals: { daily: { [date]: 25000 }, monthly: { [month]: 25000 }, yearly: { [year]: 25000 } }
      },
      archived: {
        id: 'archived', name: 'Archived plug', model: 'P110M', source: 'tapo_cloud', active: false,
        cloudCumulativeEnergyWh: 875000, latestDate: date, powerW: null,
        totals: { daily: { [date]: 5000 }, monthly: { [month]: 5000 }, yearly: { [year]: 5000 } }
      }
    },
    totals: {
      daily: { [date]: 25000 },
      monthly: { [month]: 25000 },
      yearly: { [year]: 25000 }
    }
  };
  const homebridge = {
    getPluginConfig: async () => [{ platform: 'TapoEnergyMonitor' }],
    showSchemaForm() {},
    addEventListener(name, callback) { handlers[name] = callback; },
    request: async path => path === '/summary'
      ? { available: true, data, updatedAt: '2026-12-01T12:00:00.000Z' }
      : {}
  };
  const window = { setInterval() { return 1; } };
  const html = fs.readFileSync(require.resolve('../homebridge-ui/public/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  vm.runInNewContext(scripts[0][1], { document, homebridge, window });
  await handlers.ready();

  const expectedTotal = (1000).toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' kWh';
  assert.equal(elements.get('cumulative').textContent, expectedTotal);
  const archivedRow = elements.get('devices').childNodes.find(row => row.childNodes[0]?.textContent === 'Archived plug');
  assert.ok(archivedRow, 'expected archived plug row in dashboard');
  assert.equal(archivedRow.childNodes[2].textContent, 'Archived · history retained');
  assert.equal(archivedRow.childNodes[4].textContent,
    (875).toLocaleString(undefined, { maximumFractionDigits: 3 }) + ' kWh');
  assert.equal(elements.get('power').textContent, '—');
});
