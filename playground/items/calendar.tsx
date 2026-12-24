import type { Demo } from "../demos";
import { Calendar, type CalendarEvent } from "../../src/components/calendar";

const meet = { label: "Join Google Meet", href: "https://meet.google.com/" };
const team = ["Lena Brooks", "Noah Kim", "Maya Chen", "Jonas Weber", "Ines Costa"].map((name) => ({ name }));
const make = (day: string, from: string, to: string, title: string, tone: CalendarEvent["tone"], people = 0, link = false): CalendarEvent => ({ id: `${day}${from}${title}`, title, start: `2026-02-${day}T${from}`, end: `2026-02-${day}T${to}`, tone, people: team.slice(0, people), link: link ? meet : undefined });
export default {
  component: Calendar,
  skip: ["onEventClick"],
  props: {
    today: "2026-02-04T11:20",
    events: [
      ...["02", "03", "04", "05", "06"].map((d) => make(d, "09:00", "09:15", "Standup", "blue", 4)),
      make("02", "10:00", "11:30", "Sprint planning", "violet", 5, true), make("02", "14:00", "14:45", "1:1 with Noah", "teal", 2),
      make("03", "11:00", "12:00", "Pricing research review", "orange", 3, true), make("03", "11:30", "12:30", "Vendor call", "gray", 2),
      make("04", "10:00", "11:30", "Customer interview", "teal", 2, true), make("04", "14:00", "15:30", "Design critique", "violet", 4, true), make("04", "14:30", "16:00", "Launch plan", "red", 3, true), make("04", "15:00", "16:30", "Eval results", "blue", 5, true),
      make("05", "13:00", "15:00", "Agent roadmap workshop", "orange", 5, true), make("06", "16:00", "19:00", "Release window", "red", 2),
      make("11", "10:00", "11:00", "Board prep", "red", 3), make("17", "09:30", "10:30", "Onboarding", "teal", 2, true), make("25", "15:00", "16:00", "Retro", "violet", 5),
    ],
  },
} satisfies Demo;
