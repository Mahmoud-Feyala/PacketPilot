import path from "node:path";
import { ARTIFACTS_DIR } from "../env";
import type { RunMode } from "../lab/schema";

export function buildRunPrompt(input: {
  labId: string;
  mode: RunMode;
  request: string;
}): string {
  const modeLine =
    input.mode === "deploy"
      ? "MODE: deploy (design, validate, deploy to Packet Tracer, then verify)"
      : "MODE: plan-only (design and validate; do not deploy)";
  const projectSaveStep =
    input.mode === "deploy"
      ? `12. After deployment, connectivity, and health are all confirmed
    successful, call packet-tracer_pt_save_project with filename
    "${input.labId}.pkt", directory "${path.join(ARTIFACTS_DIR, "labs", input.labId)}",
    and overwrite = false. Do not save if any verification failed.`
      : "";
  const finalStep = input.mode === "deploy" ? "13" : "12";

  return `${modeLine}
LAB: ${input.labId}

REQUEST:
${input.request.trim()}

Follow these steps in order. Call one tool at a time. Do not skip a step.

1. Call packet-tracer_pt_bridge_status.
   - In deploy mode, if the answer does not explicitly report "CONNECTED" or
     reports "NOT CONNECTED"/"DISCONNECTED", reply exactly DEPLOY_UNAVAILABLE
     and stop.
   - In plan-only mode, continue even if it is not connected.

2. Call packet-tracer_pt_list_devices. Use only models and ports listed there.

3. Call packet-tracer_pt_plan_topology with these keys only:
   routers, pcs_per_lan, laptops_per_lan, switches_per_router, servers,
   access_points, has_wan, dhcp, routing, router_model, switch_model.
   Counts come from the REQUEST. Defaults: routers 1, pcs_per_lan 2,
   switches_per_router 1, servers 0, access_points 0, has_wan false,
   dhcp true, routing "static", router_model "2911",
   switch_model "2960-24TT".
   Do not pass any other key. Unknown keys are ignored silently.
   Check the returned device counts against the REQUEST before continuing.

4. If the REQUEST names a subnet (for example 192.168.50.0/24), the planner
   still returns its own 192.168.0.0/24 addresses because pt_plan_topology has
   no subnet argument. Rewrite the plan's interface addresses, gateways and
   DHCP pool network/mask/gateway to the requested subnet, keeping the same
   host numbers. Do not add or remove devices. Then call
   packet-tracer_pt_validate_plan with the plan object under the key plan_json.
   If it is invalid, fix only the reported errors and validate again, at most
   twice.

5. After a successful validation, call packet-tracer_pt_generate_configs with
   the validated plan under plan_json. This produces reference CLI configs; it
   does not apply them.

6. Plan-only mode: stop here. Do not deploy.

7. Deploy mode: call packet-tracer_pt_live_deploy with the same plan under
   plan_json.

8. Deploy mode: call packet-tracer_pt_verify_connectivity with
   from_device = the first PC name and to_ip = the second PC address without
   the /prefix. Then call packet-tracer_pt_health_check.

9. After a verified deployment, for every router and switch in the plan, call
   packet-tracer_pt_cli with device set to that exact device name and
   commands = ["show running-config"], capture = true, and output_dir =
   "labs/${input.labId}". These read-only results are the applied device
   configurations; do not describe generated configs as applied.

10. If connectivity verification passed, call packet-tracer_pt_host_command
    on the first PC with command = "ping <the same destination IP>",
    capture = true, and output_dir = "labs/${input.labId}". Use the exact
    destination verified in step 8.

11. Call packet-tracer_pt_screenshot with filename "${input.labId}-topology"
   and output_dir "labs/${input.labId}".

${projectSaveStep}

${finalStep}. Reply with a short summary. Quote only text returned by tools. Never claim
   success without the tool result that proves it.`;
}

export function buildStatusPrompt(): string {
  return `Call packet-tracer_pt_bridge_status exactly once. Then reply with the raw result text and nothing else. Do not call any other tool.`;
}
