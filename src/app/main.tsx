import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Me } from "../shared.ts";
import { call, go, useRoute } from "./lib.ts";
import { Arrow } from "./ui.tsx";
import { Landing, SignIn } from "./landing.tsx";
import { Setup } from "./setup.tsx";
import { Matches } from "./matches.tsx";
import { Applications } from "./tracker.tsx";
import { KitPage } from "./kit.tsx";
import { Profile } from "./profile.tsx";

export const Mark = () => <a class="mark" href="#/"><span><Arrow /></span>Applywell</a>;

function App() {
  const route = useRoute();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [fail, setFail] = useState("");
  const load = () => call<Me | null>("GET", "/me").then((m) => { setFail(""); setMe(m); }, (e) => setFail(e.message));
  useEffect(() => { load(); }, []);
  if (fail) return <main class="solo"><Mark /><h1>We couldn’t open Applywell</h1><p>{fail}</p><button class="btn" onClick={load}>Try again</button></main>;
  if (me === undefined) return <main class="solo" aria-busy="true"><Mark /></main>;
  if (route === "/signin") return <SignIn done={() => load().then(() => go("/"))} />;
  const ready = me?.cv && me.prefs?.country && me.prefs.titles.length;
  if (!ready) return route.startsWith("/start") ? <Setup me={me} setMe={setMe} /> : <Landing signedIn={!!me} />;
  const tabs = [["/", "Jobs"], ["/applications", "Applications"], ["/profile", "Profile"]];
  const on = route.startsWith("/application") ? "/applications" : route === "/profile" ? "/profile" : "/";
  return <div class="shell">
    <header class="bar"><Mark /><nav aria-label="Main">{tabs.map(([to, l]) => <a href={"#" + to} aria-current={on === to ? "page" : undefined}>{l}</a>)}</nav></header>
    <main>{on === "/profile" ? <Profile me={me!} setMe={setMe} /> : route.startsWith("/application/") ? <KitPage id={route.slice(13)} me={me!} /> : on === "/applications" ? <Applications /> : <Matches me={me!} />}</main>
  </div>;
}
render(<App />, document.getElementById("app")!);
