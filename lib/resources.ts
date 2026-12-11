export const resourceCategories = [
  { id: "visas", label: "Visas & Immigration", description: "Government and education agencies for entry, student passes and qualification checks." },
  { id: "housing", label: "Housing & Rentals", description: "Browse Malaysian listings for rooms and places to live near campus." },
  { id: "transport", label: "Car Rentals & Transport", description: "Compare current ways to get around and find support for earlier bookings." },
] as const;
export type ResourceCategory = typeof resourceCategories[number]["id"];

export type OfficialResource = {
  slug: string; provider: string; name: string; description: string; url: string; category: ResourceCategory; checked_on: string | null;
};

export const extraResources: OfficialResource[] = [
  {
    "slug": "propertyguru",
    "provider": "PropertyGuru Malaysia",
    "name": "PropertyGuru Malaysia",
    "description": "Browse whole-unit rentals and compare neighbourhoods, commute distance, and asking prices.",
    "url": "https://www.propertyguru.com.my/property-for-rent",
    "category": "housing",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "iproperty",
    "provider": "iProperty Malaysia",
    "name": "iProperty",
    "description": "Search by location and property type, with separate room-only and whole-unit listings.",
    "url": "https://www.iproperty.com.my/property-for-rent",
    "category": "housing",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "speedhome",
    "provider": "SPEEDHOME",
    "name": "SPEEDHOME",
    "description": "Compare rooms and homes. Check eligibility, fees and tenancy terms before choosing a deposit option.",
    "url": "https://speedhome.com/en",
    "category": "housing",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "ibilik",
    "provider": "iBilik",
    "name": "iBilik",
    "description": "Find rooms, shared accommodation and short stays. Check house rules and what is included before booking.",
    "url": "https://www.ibilik.com/",
    "category": "housing",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "mudah-rent",
    "provider": "Mudah.my",
    "name": "Mudah.my",
    "description": "Browse rental classifieds across Malaysia and confirm the listing, landlord and viewing arrangements directly.",
    "url": "https://www.mudah.my/malaysia/properties-for-rent",
    "category": "housing",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "gocar",
    "provider": "GoCar Malaysia",
    "name": "GoCar Malaysia",
    "description": "Explore hourly or daily car sharing and check licence, pickup and return requirements before booking.",
    "url": "https://www.gocar.my/en",
    "category": "transport",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "klook-car-rentals",
    "provider": "Klook",
    "name": "Klook Car Rentals",
    "description": "Compare rental providers in Kuala Lumpur. Read the supplier’s deposit, insurance and licence conditions.",
    "url": "https://www.klook.com/en-MY/car-rentals/city/49-kuala-lumpur-car-rentals/",
    "category": "transport",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "grab-transport",
    "provider": "Grab Malaysia",
    "name": "Grab Malaysia",
    "description": "Check available ride options and estimate an airport-to-campus trip before you arrive.",
    "url": "https://www.grab.com/my/transport/",
    "category": "transport",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "socar",
    "provider": "SOCAR Malaysia",
    "name": "SOCAR Malaysia",
    "description": "Malaysian car sharing has ended. Use the provider site for account and refund support.",
    "url": "https://www.socar.my/",
    "category": "transport",
    "checked_on": "2026-12-12"
  },
  {
    "slug": "trevo",
    "provider": "TREVO Malaysia",
    "name": "TREVO",
    "description": "New Malaysian bookings have stopped. Use the provider site for existing trips and refund support.",
    "url": "https://trevo.my/",
    "category": "transport",
    "checked_on": "2026-12-12"
  }
];
