// Ranks assets for repair. The points and intervals are examples; a real client sets their own. Test with: node test_rules.js
const EVERY = { Hydrant: 12, 'Stop sign': 24, 'Utility pole': 60 };           // months between inspections
const POINTS = { Good: 0, Fair: 10, Poor: 40, Failed: 80 };
function score(a) {
  const late = Math.max(0, a.monthsAgo - EVERY[a.kind]), points = POINTS[a.condition] + Math.min(20, late);
  return { points, late, why: [a.condition !== 'Good' && `${a.condition}${a.issue ? `: ${a.issue.toLowerCase()}` : ''}`, late && `inspection ${late} month${late === 1 ? '' : 's'} late`].filter(Boolean).join(', ') || 'Nothing due' };
}
const ranked = list => list.map(a => ({ ...a, ...score(a) })).sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1));
const geojson = list => ({ type: 'FeatureCollection', features: list.map(a => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [a.at[1], a.at[0]] }, properties: { id: a.id, kind: a.kind, condition: a.condition, issue: a.issue, months_since_inspection: a.monthsAgo, priority: score(a).points } })) });
if (typeof module !== 'undefined') module.exports = { score, ranked, geojson };
