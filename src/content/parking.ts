/**
 * /contact-us/parking-and-directions: car parks and ways to reach the studio.
 * The words, prices and Google Maps links are the studio's own (Ray's page,
 * 1 January 2027), copied as written. Prices are weekday drive-up rates.
 */

type Place = { name: string; id: string };

const MAPS = "https://www.google.com/maps/dir/?api=1";

const STUDIO: Place = { name: "StretchFLEX, 111 Trinity Arcade, 72 St Georges Terrace, Perth WA", id: "ChIJeVqjE9GlMioRGoEGr-Y4_WI" };

const to = (place: Place) => `destination=${encodeURIComponent(place.name)}&destination_place_id=${place.id}`;
const from = (place: Place) => `origin=${encodeURIComponent(place.name)}&origin_place_id=${place.id}`;

/** Google Maps, driving to a car park. */
export const driveTo = (place: Place) => `${MAPS}&${to(place)}&travelmode=driving`;
/** Google Maps, walking from a car park or station to the studio's door. */
export const walkFrom = (place: Place) => `${MAPS}&${from(place)}&${to(STUDIO)}&travelmode=walking`;
/** Google Maps, to the studio's door from wherever the visitor is. */
export const TO_STUDIO = `${MAPS}&${to(STUDIO)}`;
/** Google Maps, to the studio by public transport. */
export const TRANSIT = `${TO_STUDIO}&travelmode=transit`;

export const STATIONS = {
  underground: { name: "Perth Underground Station, Perth WA", id: "ChIJvUBDoda6MioR0KHcQ7bwBB0" },
  quay: { name: "Elizabeth Quay Station, Perth WA", id: "ChIJEbPTfiq7MioRWFXTKgg31Sw" },
};

export const CAT_TIMETABLES = "https://www.transperth.wa.gov.au/Timetables/CAT-Timetables";

export type Park = {
  id: string;
  tag: string;
  name: string;
  /** Prices as shown, and the walk in minutes. */
  hour: string;
  two: string;
  minutes: number;
  /** For sorting: the 2-hour price in dollars and the walk in metres. */
  price: number;
  walk: number;
  where: string;
  rates: string;
  know: string;
  place: Place;
  /** On the map: the price pill's corner and the middle of the name under or over it. */
  pin: { at: [number, number]; label: [number, number]; best?: boolean };
};

/** The studio's order: its picks first. */
export const PARKS: Park[] = [
  {
    id: "atrium",
    tag: "Best value",
    name: "The Atrium",
    hour: "$7",
    two: "$11",
    minutes: 7,
    price: 11,
    walk: 450,
    where: "168 St Georges Terrace. Enter from King Street.",
    rates: "$15 up to 3 hours. $6 flat if you arrive after 5pm, Monday to Friday.",
    know: "Credit card only. Height limit 1.95 m. Closed on public holidays.",
    place: { name: "The Atrium, 168 St Georges Terrace, Perth WA", id: "ChIJMyim_tS6MioRAfFuNS5rp2Y" },
    pin: { at: [461, 330], label: [490, 316], best: true },
  },
  {
    id: "council-house",
    tag: "Pay by cash or card",
    name: "Council House",
    hour: "$7",
    two: "$14",
    minutes: 7,
    price: 14,
    walk: 500,
    where: "27 St Georges Terrace.",
    rates: "$7 per hour.",
    know: "Height limit 2.10 m. Street access is by stairs only.",
    place: { name: "Council House Car Park, 27 St Georges Terrace, Perth WA", id: "ChIJtx3spSm7MioRG3rBGlYjw74" },
    pin: { at: [1030, 664], label: [1067, 730] },
  },
  {
    id: "esplanade",
    tag: "Shorter walk",
    name: "40 The Esplanade",
    hour: "$12",
    two: "$21",
    minutes: 5,
    price: 21,
    walk: 300,
    where: "40 The Esplanade.",
    rates: "$26 up to 3 hours.",
    know: "Height limit 1.95 m. Closes at 7pm. Closed on weekends and public holidays.",
    place: { name: "Wilson Parking, 40 The Esplanade, Perth WA", id: "ChIJHw6OjNW6MioRUMidUpi3YKc" },
    pin: { at: [613, 572], label: [558, 632] },
  },
  {
    id: "quay",
    tag: "Open 24 hours",
    name: "The Quay",
    hour: "$15",
    two: "$25",
    minutes: 5,
    price: 25,
    walk: 300,
    where: "18 The Esplanade. Enter from the eastbound lanes.",
    rates: "$31 up to 3 hours.",
    know: "Height limit 2.00 m. Bays are compact, so it suits smaller cars.",
    place: { name: "Wilson Parking, The Quay, 18 The Esplanade, Perth WA", id: "ChIJ1frsBiq7MioRPVa-SvvRKNU" },
    pin: { at: [723, 622], label: [760, 688] },
  },
  {
    id: "pier",
    tag: "Staying all day",
    name: "Pier Street",
    hour: "$6",
    two: "$12",
    minutes: 9,
    price: 12,
    walk: 650,
    where: "87-89 Pier Street.",
    rates: "$6 per hour, or $20 for the day, Monday to Friday.",
    know: "8 disability bays. Height limit 2.00 m. Lifts are being upgraded until June 2027, so some may be out of service.",
    place: { name: "Pier Street Car Park, 87-89 Pier Street, Perth WA", id: "ChIJpYHY69e6MioR8QXV8BJBElA" },
    pin: { at: [1198, 328], label: [1235, 314] },
  },
  {
    id: "central-park",
    tag: "Backup option",
    name: "Central Park",
    hour: "$22",
    two: "$32",
    minutes: 8,
    price: 32,
    walk: 550,
    where: "152-158 St Georges Terrace. Enter from the eastbound lanes, just before William Street.",
    rates: "Then $5 per extra hour, up to $57.",
    know: "Height limit 1.95 m. Open 5.30am to midnight.",
    place: { name: "Wilson Parking, Central Park, 152-158 St Georges Terrace, Perth WA", id: "ChIJb7mWrNW6MioRS0BrPg96vbI" },
    pin: { at: [555, 364], label: [610, 350] },
  },
];

export const park = (id: string) => PARKS.find((p) => p.id === id)!;

export const PARKING_PATH = "/contact-us/parking-and-directions";
