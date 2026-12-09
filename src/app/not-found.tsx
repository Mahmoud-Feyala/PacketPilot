import Link from "next/link";
import { en } from "@/lib/i18n/en";

export default function NotFound() {
  return (
    <main className="simple-route">
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
      <img src="/brand/lockup-stacked-on-dark.svg" alt="" className="route-lockup route-lockup-on-dark" width={148} height={106} />
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local logo */}
      <img src="/brand/lockup-stacked-on-light.svg" alt="" className="route-lockup route-lockup-on-light" width={148} height={106} />
      <h1>{en.errors.pageNotFoundTitle}</h1>
      <p>{en.errors.pageNotFoundBody}</p>
      <p>
        <Link className="primary-btn" href="/">
          {en.marketing.home}
        </Link>{" "}
        <Link className="secondary-btn" href="/app">
          {en.marketing.openWorkspace}
        </Link>
      </p>
    </main>
  );
}
