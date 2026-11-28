import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildDaySchedule } from '../domain/schedule';
import {
  addDaysToDateKey,
  isValidTimeZone,
  localDateKey,
  localTimeOf,
  zonedTimeToUtc,
} from '../domain/time';
import type { Medicine } from '../core/agent.types';

describe('time helpers', () => {
  it('converts Asia/Kolkata wall-clock times to UTC', () => {
    assert.equal(
      zonedTimeToUtc('2026-11-28', '08:00', 'Asia/Kolkata').toISOString(),
      '2026-11-28T02:30:00.000Z',
    );
    assert.equal(
      zonedTimeToUtc('2026-11-28', '00:00', 'Asia/Kolkata').toISOString(),
      '2026-11-27T18:30:00.000Z',
    );
  });

  it('handles DST zones', () => {
    // 2026-03-08 is the US spring-forward day; 09:00 is EDT (UTC-4).
    assert.equal(
      zonedTimeToUtc('2026-03-08', '09:00', 'America/New_York').toISOString(),
      '2026-03-08T13:00:00.000Z',
    );
  });

  it('local date/time and day arithmetic', () => {
    const d = new Date('2026-11-27T19:00:00.000Z'); // 00:30 on the 28th in India
    assert.equal(localDateKey(d, 'Asia/Kolkata'), '2026-11-28');
    assert.equal(localTimeOf(d, 'Asia/Kolkata'), '00:30');
    assert.equal(addDaysToDateKey('2026-03-01', -1), '2026-02-28');
    assert.ok(isValidTimeZone('Asia/Kolkata'));
    assert.ok(!isValidTimeZone('Mars/Olympus'));
  });
});

describe('schedule building', () => {
  const med: Medicine = {
    id: 'm',
    userId: 'p',
    name: 'Test',
    dosage: '1 tablet',
    frequency: 'x',
    prescribedTimes: ['08:00', 'bad', '08:00', '20:00'],
    active: true,
  };

  it('ignores invalid/duplicate times and treats a past dose without a log as UNCONFIRMED', () => {
    const entries = buildDaySchedule({
      medicines: [med],
      doseLogs: [],
      dateKey: '2026-11-28',
      timeZone: 'Asia/Kolkata',
      now: new Date('2026-11-28T08:30:00.000Z'),
    });
    assert.deepEqual(
      entries.map((e) => [e.localTime, e.status]),
      [
        ['08:00', 'UNCONFIRMED'],
        ['20:00', 'UPCOMING'],
      ],
    );
  });
});
