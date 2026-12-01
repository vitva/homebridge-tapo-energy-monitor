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
