export interface Flight {
  id: string;
  airline?: string;
  flightNumber?: string;
  fromAirport?: string;
  toAirport?: string;
  /** Local wall-clock time at departure, `YYYY-MM-DDTHH:mm`. */
  departsAt: string;
  arrivesAt?: string;
  confirmation?: string;
}

export interface Hotel {
  id: string;
  name: string;
  address?: string;
  checkIn: string;
  checkOut: string;
  confirmation?: string;
}

export interface Trip {
  id: string;
  name: string;
  city?: string;
  startsOn: string;
  endsOn: string;
  flights: Flight[];
  hotels: Hotel[];
}
