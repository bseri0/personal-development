// A made-up landscaping company's invoice list, with mistakes planted in it.
function sampleCSV() {
  const people = [['Ames', 'Mowing'], ['Barlow', 'Mulch'], ['Castillo', 'Mowing'], ['Dunn', 'Tree work'], ['Eckert', 'Mowing'], ['Fields', 'Cleanup'], ['Garza', 'Mowing'], ['Huber', 'Mulch'], ['Ito', 'Cleanup'], ['Jarvis', 'Mowing'], ['Keller', 'Tree work'], ['Lentz', 'Mowing']], price = { Mowing: 65, Mulch: 310, 'Tree work': 480, Cleanup: 190 };
  const rows = Array.from({ length: 36 }, (_, i) => { const [n, s] = people[i % 12]; return [String(2001 + i), n, `${n.toLowerCase()}@example.com`, s, new Date(Date.UTC(2026, 8, 1 + i * 2)).toISOString().slice(0, 10), String(price[s] + i % 5 * 10), i % 6 === 5 ? 'No' : 'Yes']; });
  const set = (r, c, v) => { rows[r][c] = v; };
  set(4, 5, 'see note'); set(9, 5, ''); set(14, 5, '85O'); set(20, 5, '6500'); set(6, 3, 'mowing'); set(11, 3, 'Mowing '); set(16, 3, 'Mowng'); set(19, 3, 'mulch'); set(8, 4, '9/17/2026'); set(21, 4, '10/13/2026'); set(25, 4, '2026-02-30'); set(13, 2, 'barlow@example'); set(27, 2, ''); set(30, 2, ''); set(18, 0, '2018');
  rows.splice(24, 0, [...rows[22]]); return [['Invoice', 'Customer', 'Email', 'Service', 'Date', 'Amount', 'Paid'], ...rows].map(r => r.join(',')).join('\n');
}
if (typeof module !== 'undefined') module.exports = { sampleCSV };
