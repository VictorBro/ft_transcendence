/**
 * The order the all lessons page shows a page of its default view in (no
 * group, lesson order): to do or to redo first, then passed, then coming
 * soon, each block in the API's order. Any other view keeps the API's order.
 */
export const inPathOrder = <T extends { ready: boolean; status: string }>(items: T[]): T[] => [
  ...items.filter((card) => card.ready && card.status !== 'done'),
  ...items.filter((card) => card.ready && card.status === 'done'),
  ...items.filter((card) => !card.ready),
];
