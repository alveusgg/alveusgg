export type SocialLink = {
  link: string;
  title: string;
  handle: string;
  live: boolean;
};

export type SocialKey = keyof typeof socials;

const socials = {
  twitch: {
    link: "https://twitch.tv/alveus",
    title: "Twitch.tv",
    handle: "Alveus",
    live: true,
  },
  instagram: {
    link: "https://www.instagram.com/alveus",
    title: "Instagram",
    handle: "alveus",
    live: false,
  },
  twitter: {
    link: "https://x.com/AlveusSanctuary",
    title: "X (Twitter)",
    handle: "AlveusSanctuary",
    live: false,
  },
  bluesky: {
    link: "https://bsky.app/profile/alveussanctuary.org",
    title: "Bluesky",
    handle: "alveussanctuary.org",
    live: false,
  },
  facebook: {
    link: "https://www.facebook.com/AlveusSanctuary",
    title: "Facebook",
    handle: "AlveusSanctuary",
    live: false,
  },
  tiktok: {
    link: "https://www.tiktok.com/@alveussanctuary",
    title: "TikTok",
    handle: "alveussanctuary",
    live: false,
  },
  snapchat: {
    link: "https://www.snapchat.com/@alveussanctuary",
    title: "Snapchat",
    handle: "alveussanctuary",
    live: false,
  },
  youtube: {
    link: "https://www.youtube.com/@Alveus",
    title: "YouTube",
    handle: "Alveus",
    live: true,
  },
} as const satisfies Record<string, SocialLink>;

export default socials;
