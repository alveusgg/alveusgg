export function getCountry(location: string) {
  const country = location
    .substring(location.lastIndexOf(",") + 1)
    .trim()
    .toUpperCase();

  return country === "" || country === "OTHER" ? undefined : country;
}

export function extractInfoFromMapFeatures(
  mapFeatures: { id: string; location: string }[],
) {
  const locations = new Set<string>();
  const countries = new Set<string>();
  const postsFromANewLocation = new Set<string>();
  for (let i = 0; i < mapFeatures.length; i++) {
    const { id, location } = mapFeatures[i]!;

    locations.add(location);

    const country = getCountry(location);

    if (country && !countries.has(country)) {
      countries.add(country);
      postsFromANewLocation.add(id);
    }
  }

  return { locations, countries, postsFromANewLocation };
}
