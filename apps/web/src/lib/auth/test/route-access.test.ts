import { describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { resolveRouteAccess, resolveRouteFeature } from '../route-access';

describe('resolveRouteAccess', () => {
  it('requires EVENT:RESCHEDULE on the reschedule screen', () => {
    expect(resolveRouteAccess('/admin/events/abc-123/reschedule')).toEqual({
      [RESOURCES.EVENT]: [ACTIONS.RESCHEDULE],
    });
  });

  it('keeps EVENT:READ for the event detail', () => {
    expect(resolveRouteAccess('/admin/events/abc-123')).toEqual({
      [RESOURCES.EVENT]: [ACTIONS.READ],
    });
  });

  it('requires PRODUCT:CREATE on the new product page', () => {
    expect(resolveRouteAccess('/admin/products/new')).toEqual({
      [RESOURCES.PRODUCT]: [ACTIONS.CREATE],
    });
  });

  it('requires PRODUCT:UPDATE on the edit product page', () => {
    expect(resolveRouteAccess('/admin/products/abc-123/edit')).toEqual({
      [RESOURCES.PRODUCT]: [ACTIONS.UPDATE],
    });
  });

  it('keeps PRODUCT:READ for the product detail', () => {
    expect(resolveRouteAccess('/admin/products/abc-123')).toEqual({
      [RESOURCES.PRODUCT]: [ACTIONS.READ],
    });
  });

  it('requires CLIENT:CREATE on the new client page', () => {
    expect(resolveRouteAccess('/admin/clients/new')).toEqual({
      [RESOURCES.CLIENT]: [ACTIONS.CREATE],
    });
  });

  it('requires CLIENT:UPDATE on the edit client page', () => {
    expect(resolveRouteAccess('/admin/clients/abc-123/edit')).toEqual({
      [RESOURCES.CLIENT]: [ACTIONS.UPDATE],
    });
  });

  it('requires PAYMENT_METHOD:CREATE on the new payment method page', () => {
    expect(resolveRouteAccess('/admin/payment-methods/new')).toEqual({
      [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE],
    });
  });

  it('requires PAYMENT_METHOD:UPDATE on the edit payment method page', () => {
    expect(resolveRouteAccess('/admin/payment-methods/abc-123/edit')).toEqual({
      [RESOURCES.PAYMENT_METHOD]: [ACTIONS.UPDATE],
    });
  });

  it('requires RESCHEDULE_REASON:VIEW on the reasons catalog', () => {
    expect(resolveRouteAccess('/admin/reschedule-reasons')).toEqual({
      [RESOURCES.RESCHEDULE_REASON]: [ACTIONS.VIEW],
    });
  });

  it('requires UNIT_OF_MEASURE:READ on the units catalog', () => {
    expect(resolveRouteAccess('/admin/units-of-measure')).toEqual({
      [RESOURCES.UNIT_OF_MEASURE]: [ACTIONS.READ],
    });
  });

  it('requires CHARGE_TYPE:READ on the extra charges catalog', () => {
    expect(resolveRouteAccess('/admin/charge-types')).toEqual({
      [RESOURCES.CHARGE_TYPE]: [ACTIONS.READ],
    });
  });

  it('requires PAYMENT_METHOD:READ on the payment methods catalog, which is core', () => {
    expect(resolveRouteAccess('/admin/payment-methods')).toEqual({
      [RESOURCES.PAYMENT_METHOD]: [ACTIONS.READ],
    });
    expect(resolveRouteFeature('/admin/payment-methods')).toBeUndefined();
  });

  it('requires PRODUCT_CATEGORY:READ on the categories catalog', () => {
    expect(resolveRouteAccess('/admin/product-categories')).toEqual({
      [RESOURCES.PRODUCT_CATEGORY]: [ACTIONS.READ],
    });
  });

  it('requires INVOICE:READ on the invoices screens', () => {
    expect(resolveRouteAccess('/admin/invoices')).toEqual({ [RESOURCES.INVOICE]: [ACTIONS.READ] });
    expect(resolveRouteAccess('/admin/invoices/abc-123')).toEqual({
      [RESOURCES.INVOICE]: [ACTIONS.READ],
    });
  });

  it('requires user:list on the users screen under settings', () => {
    expect(resolveRouteAccess('/admin/settings/access/users')).toEqual({ user: ['list'] });
  });

  it('requires ROLE:READ on the roles editor', () => {
    expect(resolveRouteAccess('/admin/settings/access/roles')).toEqual({
      [RESOURCES.ROLE]: [ACTIONS.READ],
    });
  });
});

describe('resolveRouteFeature', () => {
  it('maps quote routes to the quotes feature', () => {
    expect(resolveRouteFeature('/admin/quotes')).toBe('quotes');
    expect(resolveRouteFeature('/admin/quotes/new')).toBe('quotes');
    expect(resolveRouteFeature('/admin/pipeline')).toBe('quotes');
    expect(resolveRouteFeature('/admin/payments')).toBe('quotes');
  });

  it('maps invoice routes to the invoicing feature', () => {
    expect(resolveRouteFeature('/admin/invoices')).toBe('invoicing');
    expect(resolveRouteFeature('/admin/invoices/abc-123')).toBe('invoicing');
  });

  it('maps event-related routes to the events feature', () => {
    for (const path of [
      '/admin/calendar',
      '/admin/events',
      '/admin/events/abc-123',
      '/admin/staff',
      '/admin/event-types',
      '/admin/reschedule-reasons',
    ]) {
      expect(resolveRouteFeature(path)).toBe('events');
    }
  });

  it('inherits the events feature on the reschedule route pattern', () => {
    expect(resolveRouteFeature('/admin/events/123/reschedule')).toBe('events');
  });

  it('maps the notifications center to the notifications feature', () => {
    expect(resolveRouteFeature('/admin/notifications')).toBe('notifications');
    expect(resolveRouteFeature('/admin/notifications/')).toBe('notifications');
  });

  it('requires the unitsOfMeasure add-on for the units page', () => {
    expect(resolveRouteFeature('/admin/units-of-measure')).toBe('unitsOfMeasure');
  });

  it('requires the extraCharges add-on for the extra charges page', () => {
    expect(resolveRouteFeature('/admin/charge-types')).toBe('extraCharges');
  });

  it('has no feature on core routes or unknown paths', () => {
    for (const path of [
      '/admin',
      '/admin/clients',
      '/admin/settings/access/users',
      '/admin/settings',
      '/admin/product-categories',
      '/nowhere',
    ]) {
      expect(resolveRouteFeature(path)).toBeUndefined();
    }
  });
});

describe('resolveRouteAccess for feature-only patterns', () => {
  it('keeps the dashboard guard inherited from the /admin prefix for the notifications center', () => {
    expect(resolveRouteAccess('/admin/notifications')).toEqual(resolveRouteAccess('/admin'));
  });
});
