/**
 * Alerte plein écran dans l'emplacement `alert` de la coque : l'alerte la plus urgente
 * (choisie par `topAlert`) remplace tout l'écran avec sa seule action. Le reste de la coque
 * devient inerte tant qu'elle est là ; l'acquittement passe par le store.
 */
import { acknowledgeRequest, topAlert } from '../domain/alerts';
import type { Alert } from '../domain/mission';
import { intervalTicker, type Ticker } from '../store/http-store';
import { h, type ScreenContext } from './screen';
import './styles/alerte.css';

/** Les alertes dépendent de l'heure : on les réévalue à ce rythme. */
export const ALERT_TICK_MS = 30_000;

/** Frères de l'emplacement (barre d'état, écran, onglets…) rendus inertes sous l'alerte. */
function setSiblingsInert(slot: HTMLElement, inert: boolean): void {
  for (const sibling of slot.parentElement?.children ?? []) {
    if (sibling === slot) continue;
    if (inert) sibling.setAttribute('inert', '');
    else sibling.removeAttribute('inert');
  }
}

function alertDialog(alert: Alert, onAction: () => void): { dialog: HTMLElement; button: HTMLButtonElement } {
  const button = h('button', { type: 'button', class: 'alert__action', 'data-testid': 'alert-action' }, alert.action);
  button.addEventListener('click', onAction);
  const dialog = h(
    'div',
    {
      class: `alert alert--${alert.id}`,
      role: 'alertdialog',
      'aria-modal': 'true',
      'aria-labelledby': 'alert-title',
      'aria-describedby': 'alert-source',
      'data-alert': alert.id,
    },
    h('p', { class: 'alert__sign', 'aria-hidden': 'true' }, '!'),
    h('h2', { class: 'alert__title', id: 'alert-title' }, alert.title),
    h('p', { class: 'alert__source label', id: 'alert-source' }, `Détecté par ${alert.source}`),
    button,
  );
  // Une seule action : Tab et Maj+Tab restent sur elle.
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    button.focus();
  });
  return { dialog, button };
}

export function mountAlertOverlay(
  slot: HTMLElement,
  { store, now }: ScreenContext,
  ticker: Ticker = intervalTicker,
): () => void {
  let shownId: string | null = null;
  let previousFocus: Element | null = null;

  const render = (): void => {
    const alert = topAlert(store.getState(), now());
    if ((alert?.id ?? null) === shownId) return;
    shownId = alert?.id ?? null;
    if (!alert) {
      slot.replaceChildren();
      setSiblingsInert(slot, false);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
      previousFocus = null;
      return;
    }
    previousFocus ??= document.activeElement;
    const { dialog, button } = alertDialog(alert, () => {
      void store.send(acknowledgeRequest(alert.id));
    });
    slot.replaceChildren(dialog);
    setSiblingsInert(slot, true);
    button.focus();
  };

  render();
  const unsubscribe = store.subscribe((event) => {
    if (event.kind === 'state') render();
  });
  const stopTicker = ticker(render, ALERT_TICK_MS);
  return () => {
    unsubscribe();
    stopTicker();
    slot.replaceChildren();
    setSiblingsInert(slot, false);
  };
}
