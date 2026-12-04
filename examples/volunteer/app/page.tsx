import Volunteer from "./volunteer";

// Keep the surrounding content server-rendered; only the flow needs client state.
export const dynamic = "force-dynamic";
export default function Page() {
  return (
    <>
      <header>
        <p>Repair table / Volunteer practice</p>
      </header>
      <Volunteer />
      <footer>
        Practice only. No application is sent. Unsaved answers clear on reload.
        Saved drafts require explicit restoration.
      </footer>
    </>
  );
}
