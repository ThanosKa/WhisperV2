import { describe, expect, it } from "vitest";
import { initialsOf, userName } from "@/lib/user-name";

describe("initialsOf", () => {
  it.each([
    { name: "John Doe", initials: "JD" },
    { name: "John", initials: "J" },
    { name: "Aleksandra Maria Wiśniewska-Kowalczyk", initials: "AW" },
    { name: "Bartholomew Fitzgerald Montgomery III", initials: "BM" },
    { name: "Ann Lee, Jr.", initials: "AL" },
    { name: "🦊 Fox", initials: "F" },
    { name: "👩‍👩‍👧 🦊", initials: "👩‍👩‍👧" },
    { name: "(Sam) Reed", initials: "SR" },
    { name: "Élodie Ólafsdóttir", initials: "ÉÓ" },
    { name: "王小明", initials: "王" },
    { name: "ann@example.com", initials: "A" },
    { name: "III", initials: "I" },
    { name: "", initials: "" },
  ])("$name is $initials", ({ name, initials }) => {
    expect(initialsOf(name).join("")).toBe(initials);
  });
});

describe("userName", () => {
  it.each([
    { display_name: " Ann Lee ", email: "ann@example.com", shown: "Ann Lee" },
    { display_name: "  ", email: "ann@example.com", shown: "ann@example.com" },
    { display_name: "  ", email: " ", shown: "Guest" },
  ])("$display_name with $email is $shown", ({ shown, ...user }) => {
    expect(userName(user)).toBe(shown);
  });
});
