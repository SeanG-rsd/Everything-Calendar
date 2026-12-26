import { parseQuickAdd } from '../quickAdd';

// Wednesday, 2pm.
const NOW = new Date(2027, 0, 6, 14, 0);
const parse = (text: string, sections = [{ id: 7, name: 'Homework' }]) => parseQuickAdd(text, sections, NOW);

describe('parseQuickAdd', () => {
  it('reads date, time and priority out of the title', () => {
    expect(parse('call mom tomorrow 5pm p1')).toEqual({
      title: 'call mom', dueDate: '2027-01-07', dueTime: '17:00', priority: 'high', repeat: null, sectionId: null,
    });
  });

  it.each([
    ['pay rent friday', 'pay rent', '2027-01-08', null],
    ['gym wednesday', 'gym', '2027-01-13', null],
    ['trip in 2 weeks', 'trip', '2027-01-20', null],
    ['dentist mar 5 at 9:30am', 'dentist', '2027-03-05', '09:30'],
    ['party jan 2', 'party', '2028-01-02', null],
    ['stretch 8am', 'stretch', '2027-01-07', '08:00'],
    ['read 20:15', 'read', '2027-01-06', '20:15'],
    ['midnight snack 12am', 'midnight snack', '2027-01-07', '00:00'],
    ['nap 12pm tomorrow', 'nap', '2027-01-07', '12:00'],
  ])('%s', (text, title, dueDate, dueTime) => {
    expect(parse(text)).toMatchObject({ title, dueDate, dueTime });
  });

  it.each([
    ['trash every monday', 'week', '2027-01-11'],
    ['review every wednesday', 'week', '2027-01-06'],
    ['vitamins every day', 'day', '2027-01-06'],
    ['standup every weekday 9am', 'weekday', '2027-01-07'],
  ])('%s', (text, repeat, dueDate) => {
    expect(parse(text)).toMatchObject({ repeat, dueDate });
  });

  it('matches a column by name', () => {
    expect(parse('essay #homework')).toMatchObject({ title: 'essay', sectionId: 7 });
    expect(parse('essay #unknown')).toMatchObject({ title: 'essay #unknown', sectionId: null });
  });

  it('leaves ordinary words alone', () => {
    for (const text of ['buy sun cream', 'maybe call bob', 'email p10 report', 'may flowers', 'feb 31 joke', 'read 5 pages']) {
      expect(parse(text)).toMatchObject({ title: text, dueDate: null, dueTime: null, priority: null });
    }
  });
});
