/** Open-court mode (?look=open): free horizontal movement with 3-lane falling food. */
export const OPEN_COURT_ZOOM = 1 / 1.4;

export function isOpenCourtLook(): boolean {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('look') === 'open';
}
