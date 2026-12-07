import { describe, expect, it } from 'vitest';
import { retireChoices } from '../helpers';

describe('retireChoices', () => {
  it('offers both on an active item with both permissions', () => {
    expect(retireChoices({ isActive: true, canDisable: true, canDelete: true })).toEqual([
      'disable',
      'delete',
    ]);
  });

  it('offers only delete on an inactive item', () => {
    expect(retireChoices({ isActive: false, canDisable: true, canDelete: true })).toEqual([
      'delete',
    ]);
  });

  it('offers only what the user may do', () => {
    expect(retireChoices({ isActive: true, canDisable: true, canDelete: false })).toEqual([
      'disable',
    ]);
    expect(retireChoices({ isActive: true, canDisable: false, canDelete: true })).toEqual([
      'delete',
    ]);
  });

  it('offers nothing without a possible action', () => {
    expect(retireChoices({ isActive: true, canDisable: false, canDelete: false })).toEqual([]);
    expect(retireChoices({ isActive: false, canDisable: true, canDelete: false })).toEqual([]);
  });
});
