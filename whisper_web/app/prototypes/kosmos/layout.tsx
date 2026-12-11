import { Geist_Mono, Inter } from "next/font/google";
import "./kosmos.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata = { title: "Whisper on Kosmos (prototype)" };

/** The prototype's frame. The harness copies these font classes onto <html>, where portals can read them. */
export default function KosmosPrototypeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      data-font-classes={`${inter.variable} ${mono.variable}`}
      className={`${inter.variable} ${mono.variable} contents`}
    >
      {children}
    </div>
  );
}
