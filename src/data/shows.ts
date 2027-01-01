export interface Show {
  /** YYYY-MM-DD. Shows disappear from the page the day after. */
  date: string;
  venue: string;
  city: string;
  time: string;
  ticketUrl?: string;
}

// PLACEHOLDERS: replace with real shows before launch. Any order is fine.
export const shows: Show[] = [
  { date: '2027-01-22', venue: 'Venue TBA', city: 'City TBA', time: '8 PM' },
  { date: '2027-02-13', venue: 'Venue TBA', city: 'City TBA', time: '7 PM' },
  { date: '2027-03-05', venue: 'Venue TBA', city: 'City TBA', time: '8 PM' },
];
