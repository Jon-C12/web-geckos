export interface Show {
  /** YYYY-MM-DD. Shows disappear from the page the day after. */
  date: string;
  venue: string;
  city: string;
  time: string;
  ticketUrl?: string;
}

// While this list is empty, the page says "Coming soon". Add shows like this:
// { date: '2027-03-05', venue: 'Venue name', city: 'Athens, GA', time: '8 PM', ticketUrl: 'https://...' },
export const shows: Show[] = [];
