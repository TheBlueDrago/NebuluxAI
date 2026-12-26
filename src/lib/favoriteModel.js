// The AI someone uses most, for the numbers on the new-chat screen (components/code/CodeStats.jsx). The one used on
// the most days, then the one with the most messages, then the latest one, so a few quick tries of another AI don't
// change it. "" until there are enough messages to say.
export const ENOUGH_MESSAGES = 5;

// msgs: [[when (ms), AI, characters], ...] in the order they were sent
export function favoriteModel(msgs) {
  if ((msgs || []).length < ENOUGH_MESSAGES) return "";
  const by = new Map();
  for (const [t, model] of msgs) {
    const m = by.get(model) || { days: new Set(), count: 0, last: 0 };
    m.days.add(new Date(t).toDateString());
    m.count++;
    m.last = Math.max(m.last, t);
    by.set(model, m);
  }
  return [...by].sort(([, a], [, b]) => b.days.size - a.days.size || b.count - a.count || b.last - a.last)[0][0];
}
