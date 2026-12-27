// A made-up remodeling contractor's shared folder. The last value stands in for a fingerprint of the file's contents.
const CUSTOMERS = ['Moyer', 'Castillo', 'Huber', 'Keller', 'Weaver'];
const FILES = [
  ['moyer contract FINAL.pdf', 212, '2026-03-02', 'a1'], ['moyer contract FINAL v2.pdf', 214, '2026-03-09', 'a2'], ['moyer contract FINAL v2 (signed).pdf', 260, '2026-03-11', 'a3'], ['Copy of moyer contract FINAL v2 (signed).pdf', 260, '2026-03-14', 'a3'],
  ['inv1042 moyer.pdf', 88, '2026-05-18', 'b1'], ['Invoice_1042_Moyer.pdf', 88, '2026-05-20', 'b1'], ['moyer kitchen before 2026-03-15.jpg', 3120, '2026-03-15', 'b3'], ['moyer kitchen after.jpg', 2980, '2026-05-16', 'b4'],
  ['est castillo bath.xlsx', 41, '2026-01-22', 'c1'], ['Castillo quote 1-28-26.pdf', 96, '2026-01-28', 'c2'], ['Castilo_permit_20260212.pdf', 540, '2026-02-12', 'c3'], ['castillo inv 1051.pdf', 84, '2026-06-30', 'c4'], ['castillo inv 1058.pdf', 86, '2026-07-31', 'c5'],
  ['Agreement - Huber deck.docx', 52, '2026-04-03', 'd1'], ['huber deck plan.pdf', 1210, '2026-04-01', 'd2'], ['huber_deck_plan_NEW.pdf', 1244, '2026-04-08', 'd3'], ['receipt lumber huber 4.21.26.jpg', 610, '2026-04-21', 'd4'], ['Huber invoice June 5 2026.pdf', 83, '2026-06-05', 'd5'],
  ['Keller estimate.pdf', 90, '2026-07-06', 'e1'], ['Keller estimate revised.pdf', 93, '2026-07-10', 'e2'], ['keller estimate revised (1).pdf', 93, '2026-07-10', 'e2'], ['KELLER SIGNED.pdf', 233, '2026-07-15', 'e4'], ['keller permit.pdf', 498, '2026-07-29', 'e5'],
  ['weaver-contract-2026-08-04.pdf', 219, '2026-08-04', 'f1'], ['weaver roof photo.jpg', 2710, '2026-08-02', 'f2'], ['weaver roof photo 2.jpg', 2695, '2026-08-02', 'f3'], ['Weaver bill 1066.pdf', 81, '2026-09-12', 'f4'],
  ['IMG_4471.jpg', 3301, '2026-05-16', 'g1'], ['scan0007.pdf', 744, '2026-06-02', 'g2'], ['Invoice 1049.pdf', 85, '2026-06-19', 'g3'], ['New Document (3).docx', 18, '2026-08-20', 'g4'], ['weaver stuff.pdf', 402, '2026-08-25', 'g5']
].map(([name, kb, modified, hash]) => ({ name, size: kb * 1024, modified, hash }));
if (typeof module !== 'undefined') module.exports = { CUSTOMERS, FILES };
