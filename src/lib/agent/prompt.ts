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

  return `${modeLine}
LAB: ${input.labId}

REQUEST:
${input.request.trim()}

Follow these steps in order. Call one tool at a time. Do not skip a step.

1. Call packet-tracer_pt_bridge_status.
   - In deploy mode, if the answer does not contain "CONNECTED", reply exactly
     DEPLOY_UNAVAILABLE and stop.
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

4. Call packet-tracer_pt_validate_plan with the plan object under the key
   plan_json. If it is invalid, fix only the reported errors and validate
   again, at most twice.

5. Plan-only mode: stop here. Do not deploy.

6. Deploy mode: call packet-tracer_pt_live_deploy with the same plan under
   plan_json.

7. Deploy mode: call packet-tracer_pt_verify_connectivity with
   from_device = the first PC name and to_ip = the second PC address without
   the /prefix. Then call packet-tracer_pt_health_check.

8. Call packet-tracer_pt_screenshot with filename "${input.labId}-topology"
   and output_dir "labs/${input.labId}".

9. Reply with a short summary. Quote only text returned by tools. Never claim
   success without the tool result that proves it.`;
}

export function buildStatusPrompt(): string {
  return `Call packet-tracer_pt_bridge_status exactly once. Then reply with the raw result text and nothing else. Do not call any other tool.`;
}
