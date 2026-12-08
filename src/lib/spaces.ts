// The spaces shown on the home hub. Add a new space here, then give it a page.
export type SpaceDef = {
  key: string;
  name: string;
  href: string;
  blurb: string;
  tint: string;
  ink: string;
  icon: "check" | "heart" | "calendar" | "dollar" | "fork" | "cart";
};

export const SPACES: SpaceDef[] = [
  { key: "admin", name: "Life admin", href: "/admin", blurb: "To-dos and brain dump", tint: "#FFE8D6", ink: "#7A3E1D", icon: "check" },
  { key: "us", name: "Us", href: "/us", blurb: "Check-in and Sunday chat", tint: "#EFE8FA", ink: "#5B3A99", icon: "heart" },
  { key: "calendar", name: "Family calendar", href: "#", blurb: "Coming soon", tint: "#E3F0FB", ink: "#1D5A8C", icon: "calendar" },
  { key: "budget", name: "Budget and spending", href: "#", blurb: "Coming soon", tint: "#E8F5EC", ink: "#276140", icon: "dollar" },
  { key: "meals", name: "Meals and recipes", href: "#", blurb: "What's for dinner?", tint: "#FEF3E2", ink: "#8A4B08", icon: "fork" },
  { key: "shopping", name: "Shopping list", href: "#", blurb: "Coming soon", tint: "#FCE7F0", ink: "#9D2A5B", icon: "cart" },
];

export const TALK_PROMPTS = [
  "What do we want more of next week?",
  "What felt heavy this week?",
  "What's one thing we're proud of as a team?",
  "Where did we miss each other this week?",
  "What's coming up that we should plan for together?",
  "What would make next week feel lighter?",
];

export const NEEDS = ["Quiet time", "A hand with dinner", "A hug", "Just to vent", "Some fun"];

export const KID_QUESTIONS = [
  "What was the best bit of your day?",
  "What made you laugh today?",
  "Is anything worrying you?",
  "What are you looking forward to?",
  "Who were you kind to today?",
  "What would make tomorrow great?",
  "What's something new you learned?",
];

export const KID_NEEDS = ["A hug", "Help with something", "Some quiet time", "To talk", "Some fun"];
