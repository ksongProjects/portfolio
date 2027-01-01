import type { Profile, ReleasedProject, SocialLink } from "./types";

export const profile: Profile = {
  name: "Kyung Min Song",
  role: "software developer",
  intro: "Builds and experiments with new tech",
};

export const socialLinks: SocialLink[] = [
  {
    label: "GitHub",
    href: "https://github.com/ksongProjects",
    handle: "github.com/ksongProjects",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/kmsong/",
    handle: "linkedin.com/in/kmsong",
  },
];

// Only what everybody can open and use today, or at least try as a demo. Check each link before adding it.
export const releasedProjects: ReleasedProject[] = [
  {
    title: "The Gladiator",
    strapline: "Duel game for Windows, in early access",
    links: [
      {
        label: "Get it on itch.io",
        href: "https://ksongprojects.itch.io/the-gladiator",
      },
    ],
    repos: ["the_gladiator"],
  },
  {
    title: "Collapse",
    strapline: "Block puzzle with leaderboards for each difficulty",
    links: [{ label: "collapsegame.dev", href: "https://collapsegame.dev" }],
    repoHref: "https://github.com/ksongProjects/collapse",
    repos: ["collapse"],
  },
  {
    title: "FloorOS",
    strapline: "Shows what holds up a production floor",
    links: [
      { label: "flooros.dev", href: "https://flooros.dev" },
      {
        label: "Android app",
        href: "https://github.com/ksongProjects/floor_os_android/releases/latest",
      },
    ],
    repos: ["floor_os", "floor_os_android", "floor_os_landing"],
  },
  {
    title: "Puddle Kings",
    strapline: "Water fight for the App Store and Google Play",
    isComingSoon: true,
    links: [
      {
        label: "Play the demo",
        href: "https://puddlekings.ksongprojects.com",
      },
    ],
    repos: ["puddle-kings-mobile", "puddlekings-web"],
  },
];
