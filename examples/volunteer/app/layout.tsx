import type { ReactNode } from "react";
import "./styles.css";

export const metadata = { title: "Repair table · Volunteer practice" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
