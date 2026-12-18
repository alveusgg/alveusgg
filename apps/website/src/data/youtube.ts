interface Channel {
  id: string;
  name: string;
  uri: string;
}

export const channels = {
  alveus: {
    id: "UCbJ-1yM55NHrR1GS9hhPuvg",
    name: "Alveus",
    uri: "https://www.youtube.com/@Alveus",
  },
  highlights: {
    id: "UCfisf6HxiQr8_4mctNBm9cQ",
    name: "Alveus Highlights",
    uri: "https://www.youtube.com/@AlveusHighlights",
  },
} as const satisfies Record<string, Channel>;
