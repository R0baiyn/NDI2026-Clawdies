// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { tabIcon } from './tab-icons';

describe('icônes des onglets', () => {
  it.each(['verdict', 'porte', 'qg', 'carte', 'plus'])('%s a une icône décorative tracée', (id) => {
    const icon = tabIcon(id);

    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon?.querySelector('path')?.getAttribute('d')).not.toBe('');
  });

  it('un écran sans icône connue n’en a pas', () => {
    expect(tabIcon('casino')).toBeNull();
  });
});
