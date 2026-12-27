// Made-up calls. The 555-01xx phone numbers are reserved for examples and can't ring anyone.
const CALLS = [
  { label: 'Water heater leak', text: "Hi, this is Karen Moyer. My water heater is leaking all over the basement floor. I'm at 142 Maple Street in Camp Hill. You can reach me at 717 555 0142. Could somebody come out today or tomorrow morning? Thanks." },
  { label: 'Wants a price', text: "Hey, my name is Luis Castillo, I'm looking to get a quote on a new electrical panel, the old one trips a breaker every time we run the dryer. No rush. The house is 2210 North Third Street, Harrisburg. My number is seven one seven, five five five, oh one eight seven. Weekday evenings after 5 work best." },
  { label: 'Gas smell', text: "Yeah hi, we've got a really strong gas smell near the furnace and I don't know what to do. This is Dan Weaver at 18 Cedar Lane in Hummelstown, 717-555-0119." },
  { label: 'Follow-up', text: "Hello, this is Priya Nair, following up on the thermostat you put in. You came out last Tuesday and the upstairs is still cold. 717 555 0163. Any time Thursday is fine." },
  { label: 'Hard to follow', text: "Um, hi, yeah, it's me again, the thing in the bathroom is doing it again, the same as before. Can somebody just call me back? Okay, bye." } ];
// About a month of earlier requests, worked out from a fixed pattern so every visit looks the same.
function pastRequests(now) {
  const names = 'Ames Barlow Dunn Eckert Fields Garza Huber Ito Jarvis Keller Lentz Nolan Ortiz Pruitt Quinn Rusk Sauer Tran Ulrich Voss Yoder Zook Bishop Cole Drake Engle Frey Graham Hoyt Irwin Jonas Kline'.split(' ');
  const first = 'Anna Ben Carla Dave Elena Frank Grace Hank Iris Joe Kim Leo Maria Nate Olga Paul Rosa Sam Tina Vic'.split(' ');
  const kinds = [['Plumbing', 'Repair', 'Soon'], ['Heating and cooling', 'Repair', 'Emergency'], ['Plumbing', 'Quote', 'Routine'], ['Electrical', 'Repair', 'Routine'], ['Heating and cooling', 'Repair', 'Soon'], ['Heating and cooling', 'Follow-up', 'Routine'], ['Electrical', 'Quote', 'Routine'], ['Plumbing', 'Repair', 'Emergency'], ['Heating and cooling', 'Quote', 'Routine'], ['Plumbing', 'Follow-up', 'Soon'], ['', 'Repair', 'Routine']];
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0); const out = [];
  for (let i = 0; i < 44; i++) {
    const daysAgo = i < 17 ? i * 6 / 17 + 1 : 7 + (i - 17) * .75, at = new Date(midnight); at.setDate(at.getDate() - Math.floor(daysAgo)); at.setHours([9, 18, 11, 7, 14, 20, 16, 10, 12, 21][i * 7 % 10], i * 13 % 60);
    const [service, type, urgency] = kinds[i * 5 % 11];
    out.push({ received: at.toISOString(), name: `${first[i * 3 % 20]} ${names[i * 5 % 32]}`, phone: `717-555-01${String(i + 20).padStart(2, '0')}`, address: '', service, type, urgency, when: '', text: '', seconds: 35 + i * 17 % 70, status: i < 4 ? 'New' : 'Done' });
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { CALLS, pastRequests };
