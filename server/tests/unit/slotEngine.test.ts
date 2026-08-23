import { describe, it, expect } from 'vitest';
import { SlotEngine } from '../../src/services/slots/slotEngine.js';

describe('SlotEngine Unit Tests', () => {
  it('should convert time string to minutes and back accurately', () => {
    expect(SlotEngine.timeToMinutes('09:00')).toBe(540);
    expect(SlotEngine.timeToMinutes('17:30')).toBe(1050);
    expect(SlotEngine.minutesToTime(540)).toBe('09:00');
    expect(SlotEngine.minutesToTime(1050)).toBe('17:30');
  });

  it('should generate exact 30-minute intervals for standard working hours', () => {
    const windows = SlotEngine.generateTimeWindows('09:00', '12:00', 30);
    expect(windows).toHaveLength(6);
    expect(windows[0]).toEqual({ startTime: '09:00', endTime: '09:30' });
    expect(windows[1]).toEqual({ startTime: '09:30', endTime: '10:00' });
    expect(windows[2]).toEqual({ startTime: '10:00', endTime: '10:30' });
    expect(windows[3]).toEqual({ startTime: '10:30', endTime: '11:00' });
    expect(windows[4]).toEqual({ startTime: '11:00', endTime: '11:30' });
    expect(windows[5]).toEqual({ startTime: '11:30', endTime: '12:00' });
  });

  it('should generate 15-minute intervals when configured', () => {
    const windows = SlotEngine.generateTimeWindows('09:00', '10:00', 15);
    expect(windows).toHaveLength(4);
    expect(windows[0]).toEqual({ startTime: '09:00', endTime: '09:15' });
    expect(windows[3]).toEqual({ startTime: '09:45', endTime: '10:00' });
  });

  it('should return empty windows if duration exceeds window', () => {
    const windows = SlotEngine.generateTimeWindows('09:00', '09:20', 30);
    expect(windows).toHaveLength(0);
  });
});
