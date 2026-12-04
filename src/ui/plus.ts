/**
 * L'écran « Plus » (D-035) : la barre du bas ne garde que quatre écrans ; les autres sont
 * listés ici en grandes cartes. Pas dans `./screens/` : il est construit par la coque, qui
 * seule connaît la liste des écrans.
 */
import { h, type UiScreen } from './screen';

export const PLUS_ID = 'plus';
export const PLUS_LABEL = 'Plus';

export function plusScreen(others: readonly UiScreen[]): UiScreen {
  return {
    id: PLUS_ID,
    label: PLUS_LABEL,
    order: Number.MAX_SAFE_INTEGER,
    mount(root) {
      root.append(
        h(
          'ul',
          { class: 'plus', role: 'list' },
          ...others.map((screen) =>
            h('li', {}, h('a', { class: 'card plus__link', href: `#${screen.id}` }, screen.label)),
          ),
        ),
      );
      return () => undefined;
    },
  };
}
