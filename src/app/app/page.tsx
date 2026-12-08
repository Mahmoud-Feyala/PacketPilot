import { TopBar } from "@/components/app-shell/TopBar";
import { NewLabScreen } from "@/components/lab/NewLabScreen";

export default function AppPage() {
  return (
    <>
      <TopBar />
      <div className="ws-content">
        <NewLabScreen />
      </div>
    </>
  );
}
