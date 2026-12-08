import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrganizationIdentity, type OrganizationIdentityProps } from '../OrganizationIdentity';

const render = (props: OrganizationIdentityProps) =>
  renderToString(createElement(OrganizationIdentity, props));

describe('OrganizationIdentity', () => {
  it('shows the logo next to the name', () => {
    const html = render({ name: 'Hypernova Labs', logoUrl: 'http://r2/logo.png' });
    expect(html).toContain('src="http://r2/logo.png"');
    expect(html).toContain('>Hypernova Labs<');
  });

  it('shows the initial when there is no logo', () => {
    const html = render({ name: ' ñandú eventos', logoUrl: null });
    expect(html).not.toContain('<img');
    expect(html).toContain('>Ñ<');
  });

  it('keeps only the mark when collapsed', () => {
    const html = render({ name: 'Hypernova Labs', logoUrl: null, collapsed: true });
    expect(html).toContain('>H<');
    expect(html).not.toContain('>Hypernova Labs<');
  });
});
