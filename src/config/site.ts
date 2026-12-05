/**
 * Central configuration for SMIU Notes.
 *
 * Navigation is defined here so that we can
 * reuse its links in multiple components.
 */

export const siteConfig = {
  name: "SMIU Notes",

  description: "Free educational notes for SMIU students.",

  affiliation: "independent",

  contactEmail: null as string | null,

  navigation: [
    { label: "Home", href: "/" },
    { label: "Announcements", href: "/updates" },
    { label: "Contributors", href: "/contributors" },
    { label: "Community", href: "/forum" },
    { label: "Mentorship", href: "/mentorship" },
    { label: "Support", href: "/support" },
    { label: "About", href: "/about" },
    { label: "Contact", href: "/contact" },
  ],

  browseLinks: [
    { label: "By Lecturer", href: "/browse/lecturer" },
    {
      label: "By Semester",
      href: "/browse/semester",
    },
    {
      label: "By Department",
      href: "/browse/department",
    },
    {
      label: "By Subject",
      href: "/browse/subject",
    },
  ],

  footerLinks: [
    { label: "University Announcements", href: "/updates" },
    { label: "Support SMIU Notes", href: "/support" },
    { label: "About", href: "/about" },
    { label: "Contact", href: "/contact" },
    { label: "Disclaimer", href: "/disclaimer" },
    { label: "Privacy", href: "/privacy" },
  ],
} as const;
