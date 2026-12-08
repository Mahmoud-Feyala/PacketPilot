import { notFound, redirect } from "next/navigation";
import { LAB_ID } from "@/lib/lab/schema";
import { isTab, labHref } from "@/lib/workspace/routes";
import { OverviewTab } from "@/components/lab/overview/OverviewTab";
import { TopologyTab } from "@/components/lab/topology/TopologyTab";
import { ConfigurationTab } from "@/components/lab/configuration/ConfigurationTab";
import { TestsTab } from "@/components/lab/tests/TestsTab";
import { ReportTab } from "@/components/lab/report/ReportTab";

/* Keep the five tab routes explicit so an unknown tab can never render an
 * empty screen. */
export default async function LabTabPage({
  params,
}: {
  params: Promise<{ id: string; tab: string }>;
}) {
  const { id, tab } = await params;
  if (!LAB_ID.test(id)) notFound();
  if (!isTab(tab)) redirect(labHref(id));

  switch (tab) {
    case "topology":
      return <TopologyTab />;
    case "configuration":
      return <ConfigurationTab />;
    case "tests":
      return <TestsTab />;
    case "report":
      return <ReportTab />;
    default:
      return <OverviewTab />;
  }
}
