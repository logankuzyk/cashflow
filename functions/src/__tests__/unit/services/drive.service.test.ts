import { describe, expect, it } from 'vitest';

import { resolveDownloadedMimeType } from '@src/services/drive.service.js';

describe('resolveDownloadedMimeType', () => {
  it('prefers Drive metadata over octet-stream media response', () => {
    expect(
      resolveDownloadedMimeType({
        contentTypeHeader: 'application/octet-stream',
        driveMimeType: 'text/csv',
        fileName: 'statement.csv',
      }),
    ).toBe('text/csv');
  });

  it('strips charset from content-type', () => {
    expect(
      resolveDownloadedMimeType({
        contentTypeHeader: 'text/csv; charset=utf-8',
        driveMimeType: undefined,
        fileName: 'x.csv',
      }),
    ).toBe('text/csv');
  });

  it('infers csv from file name when both sources are octet-stream', () => {
    expect(
      resolveDownloadedMimeType({
        contentTypeHeader: 'application/octet-stream',
        driveMimeType: 'application/octet-stream',
        fileName: 'Wealthsimple Cash 1-2026.csv',
      }),
    ).toBe('text/csv');
  });

  it('falls back to octet-stream when nothing else matches', () => {
    expect(
      resolveDownloadedMimeType({
        contentTypeHeader: 'application/octet-stream',
        driveMimeType: 'application/octet-stream',
        fileName: 'unknown.bin',
      }),
    ).toBe('application/octet-stream');
  });
});
