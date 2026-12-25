import { describe, expect, it } from 'vitest';
import { emptyResult, type SpeedResult } from '../speed/runState';
import { delayGap, downloadShare, gradeOf, type LineFigures, usesOf } from './verdict';

function result(fields: Partial<SpeedResult>): SpeedResult {
  return { ...emptyResult('finished'), ...fields };
}

function line(fields: Partial<LineFigures>): LineFigures {
  return { downloadMbps: 100, uploadMbps: 50, delayMs: 20, lossPercent: 0, ...fields };
}

describe('downloadShare and gradeOf', () => {
  it('is abroad download as a percent of nearby download', () => {
    expect(downloadShare(result({ downloadMbps: 200 }), result({ downloadMbps: 50 }))).toBe(25);
  });

  it('is null when either download is missing or nearby is zero', () => {
    expect(downloadShare(result({ downloadMbps: null }), result({ downloadMbps: 50 }))).toBeNull();
    expect(downloadShare(result({ downloadMbps: 100 }), result({ downloadMbps: null }))).toBeNull();
    expect(downloadShare(result({ downloadMbps: 0 }), result({ downloadMbps: 50 }))).toBeNull();
  });

  it('calls exactly 70% good and just under it fair', () => {
    expect(gradeOf(downloadShare(result({ downloadMbps: 100 }), result({ downloadMbps: 70 })) ?? 0)).toBe('good');
    expect(gradeOf(69.9)).toBe('fair');
  });

  it('calls exactly 40% fair and just under it poor', () => {
    expect(gradeOf(downloadShare(result({ downloadMbps: 100 }), result({ downloadMbps: 40 })) ?? 0)).toBe('fair');
    expect(gradeOf(39.9)).toBe('poor');
  });
});

describe('delayGap', () => {
  it('is the abroad delay minus the nearby delay in whole ms', () => {
    expect(delayGap(result({ delayMs: 20.4 }), result({ delayMs: 95.6 }))).toBe(76);
  });

  it('is null when either delay is missing', () => {
    expect(delayGap(result({ delayMs: null }), result({ delayMs: 95 }))).toBeNull();
  });
});

describe('usesOf video call', () => {
  const call = (fields: Partial<LineFigures>) => usesOf(line(fields))['video-call'];

  it('is fine at exactly 3 down, 3 up and a delay just under 150', () => {
    expect(call({ downloadMbps: 3, uploadMbps: 3, delayMs: 149 })).toBe('fine');
  });

  it('is not fine below 3 down, below 3 up or at a delay of 150', () => {
    expect(call({ downloadMbps: 2.9, uploadMbps: 3, delayMs: 100 })).toBe('struggle');
    expect(call({ downloadMbps: 3, uploadMbps: 2.9, delayMs: 100 })).toBe('struggle');
    expect(call({ downloadMbps: 3, uploadMbps: 3, delayMs: 150 })).toBe('struggle');
  });

  it('may struggle at exactly 1.5 down, 1.5 up and a delay just under 300', () => {
    expect(call({ downloadMbps: 1.5, uploadMbps: 1.5, delayMs: 299 })).toBe('struggle');
  });

  it('is not enough below 1.5 down, below 1.5 up or at a delay of 300', () => {
    expect(call({ downloadMbps: 1.4, uploadMbps: 5, delayMs: 100 })).toBe('not-enough');
    expect(call({ downloadMbps: 5, uploadMbps: 1.4, delayMs: 100 })).toBe('not-enough');
    expect(call({ downloadMbps: 5, uploadMbps: 5, delayMs: 300 })).toBe('not-enough');
  });
});

describe('usesOf HD video', () => {
  const hd = (downloadMbps: number | null) => usesOf(line({ downloadMbps }))['hd-video'];

  it('is fine from exactly 8, may struggle from exactly 5, else not enough', () => {
    expect(hd(8)).toBe('fine');
    expect(hd(7.9)).toBe('struggle');
    expect(hd(5)).toBe('struggle');
    expect(hd(4.9)).toBe('not-enough');
  });
});

describe('usesOf 4K video', () => {
  const ultra = (downloadMbps: number | null) => usesOf(line({ downloadMbps }))['ultra-video'];

  it('is fine from exactly 25, may struggle from exactly 15, else not enough', () => {
    expect(ultra(25)).toBe('fine');
    expect(ultra(24.9)).toBe('struggle');
    expect(ultra(15)).toBe('struggle');
    expect(ultra(14.9)).toBe('not-enough');
  });
});

describe('usesOf online games', () => {
  const games = (fields: Partial<LineFigures>) => usesOf(line(fields)).games;

  it('is fine with a delay under 80 and data sent again under 1', () => {
    expect(games({ delayMs: 79, lossPercent: 0.9 })).toBe('fine');
  });

  it('may struggle at a delay of exactly 80 or data sent again of exactly 1', () => {
    expect(games({ delayMs: 80, lossPercent: 0 })).toBe('struggle');
    expect(games({ delayMs: 20, lossPercent: 1 })).toBe('struggle');
  });

  it('may struggle up to a delay under 150 and data sent again under 3', () => {
    expect(games({ delayMs: 149, lossPercent: 2.9 })).toBe('struggle');
  });

  it('is not enough at a delay of exactly 150 or data sent again of exactly 3', () => {
    expect(games({ delayMs: 150, lossPercent: 0 })).toBe('not-enough');
    expect(games({ delayMs: 20, lossPercent: 3 })).toBe('not-enough');
  });
});

describe('usesOf online games on a line with no data-sent-again figure', () => {
  const games = (delayMs: number | null) => {
    const { lossPercent: _left, ...rest } = line({ delayMs });
    return usesOf(rest).games;
  };

  it('is fine under 80 ms, may struggle under 150 ms, else not enough', () => {
    expect(games(79)).toBe('fine');
    expect(games(80)).toBe('struggle');
    expect(games(149)).toBe('struggle');
    expect(games(150)).toBe('not-enough');
  });

  it('is unknown without a delay', () => {
    expect(games(null)).toBe('unknown');
  });
});

describe('usesOf with a figure that was not measured', () => {
  it('is unknown for a video call without a delay when the rest would pass', () => {
    expect(usesOf(line({ delayMs: null }))['video-call']).toBe('unknown');
  });

  it('is still not enough when a measured figure already fails', () => {
    expect(usesOf(line({ downloadMbps: 1, delayMs: null }))['video-call']).toBe('not-enough');
    expect(usesOf(line({ delayMs: 200, lossPercent: null })).games).toBe('not-enough');
  });

  it('is unknown for games without a loss figure when the delay is good', () => {
    expect(usesOf(line({ delayMs: 20, lossPercent: null })).games).toBe('unknown');
  });

  it('is unknown for video without a download', () => {
    expect(usesOf(line({ downloadMbps: null }))['hd-video']).toBe('unknown');
  });
});
