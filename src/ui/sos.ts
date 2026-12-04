/**
 * Bouton SOS dans l'emplacement `sos` de la coque, présent sur tous les écrans.
 * Un premier appui demande confirmation (contre l'appui accidentel), le second envoie
 * l'action `/sos`. Quand le domaine le décide (`needsReturnProposal`), QrX16 propose le retour.
 */
import type { ActionRequest } from '../domain/actions';
import { needsReturnProposal, RETURN_DESTINATIONS } from '../domain/vigilance';
import { intervalTicker, type Ticker } from '../store/http-store';
import { h, type ScreenContext } from './screen';
import './styles/alerte.css';

/** La proposition de retour dépend du temps écoulé : on la réévalue à ce rythme. */
export const SOS_TICK_MS = 30_000;

export const SOS_REQUEST: ActionRequest = { method: 'POST', path: '/sos', body: {} };
export const SOS_CANCEL_REQUEST: ActionRequest = { method: 'POST', path: '/sos/annuler', body: {} };

export const DESTINATION_LABELS: Readonly<Record<(typeof RETURN_DESTINATIONS)[number], string>> = {
  camp: 'au camp',
  helisurface: 'à l’hélisurface',
};

export const SOS_SENT_TEXT = 'SOS envoyé au QG.';
export const RETURN_TEXT = `QrX16 propose le retour ${RETURN_DESTINATIONS.map((id) => DESTINATION_LABELS[id]).join(' ou ')}.`;

function button(text: string, testId: string, className: string, onClick: () => void, extra: Readonly<Record<string, string>> = {}): HTMLButtonElement {
  const element = h('button', { type: 'button', class: className, 'data-testid': testId, ...extra }, text);
  element.addEventListener('click', onClick);
  return element;
}

export function mountSos(slot: HTMLElement, { store, now }: ScreenContext, ticker: Ticker = intervalTicker): () => void {
  let confirming = false;
  const send = (request: ActionRequest): void => {
    confirming = false;
    void store.send(request);
    render();
  };

  const controls = (sosActive: boolean): HTMLElement[] => {
    if (sosActive) {
      return [
        h('p', { class: 'sos__status', role: 'status', 'data-testid': 'sos-status' }, SOS_SENT_TEXT),
        button('Annuler le SOS', 'sos-cancel', 'sos__secondary', () => send(SOS_CANCEL_REQUEST)),
      ];
    }
    if (confirming) {
      return [
        button('Confirmer le SOS', 'sos-confirm', 'sos__button', () => send(SOS_REQUEST)),
        button('Annuler', 'sos-abort', 'sos__secondary', () => {
          confirming = false;
          render();
        }),
      ];
    }
    return [
      button('SOS', 'sos-open', 'sos__button', () => {
        confirming = true;
        render();
      }, { 'data-breakable': '', 'data-break-id': 'bouton-sos' }),
    ];
  };

  const render = (): void => {
    const state = store.getState();
    const hadFocus = slot.contains(document.activeElement);
    const children = controls(state.sos.active);
    if (needsReturnProposal(state, now())) {
      children.push(h('p', { class: 'sos__return', role: 'status', 'data-testid': 'sos-return' }, RETURN_TEXT));
    }
    slot.replaceChildren(h('div', { class: 'sos', 'aria-label': 'Appel au QG', role: 'group' }, ...children));
    if (hadFocus) slot.querySelector('button')?.focus();
  };

  render();
  const unsubscribe = store.subscribe((event) => {
    if (event.kind === 'state') render();
  });
  const stopTicker = ticker(render, SOS_TICK_MS);
  return () => {
    unsubscribe();
    stopTicker();
    slot.replaceChildren();
  };
}
