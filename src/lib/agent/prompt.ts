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

THE REQUEST IS THE WHOLE SPEC. Build exactly what it asks for and nothing else.
- Never add a device, interface, subnet, VLAN, service, DHCP pool, server or
  wireless feature the REQUEST did not ask for.
- If the REQUEST lists static addresses, or says "assign IP addresses" without
  asking for DHCP, the addressing is static: every PC and laptop gets a fixed
  address and gateway, and dhcp is false. Turn DHCP on only when the REQUEST
  explicitly mentions DHCP or dynamic addressing.
- If the REQUEST gives counts (for example "4 PCs on each switch"), those counts
  are mandatory: every network gets exactly that many devices.
- If a tool result does not match the REQUEST, fix the plan to match the
  REQUEST. Never leave the mismatch in place and never describe it away.
- Do not add extra explanation, suggestions or "improvements" to the summary.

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
   dhcp false, routing "static", router_model "2911",
   switch_model "2960-24TT".
   Do not pass any other key. Unknown keys are ignored silently.
   Leave DHCP off unless the REQUEST asks for DHCP or dynamic addressing.

4. Check the returned plan against the REQUEST before continuing. The plan is
   the truth for the rest of the run, so it has to be correct now:
   - Device counts must match the REQUEST exactly. If the planner returns fewer
     PCs than requested (for example 4 PCs in total when the REQUEST wants
     4 per switch), add the missing devices to the plan JSON with the catalog
     models and ports from step 2, spread across every network the REQUEST
     describes. Never leave a switch or LAN empty. Do not remove devices the
     planner returned and do not exceed the requested counts.
   - Assign the addresses the REQUEST describes. When the REQUEST names a
     subnet, rewrite every interface address, gateway and static route from the
     planner's 192.168.0.0/24 default into that subnet, keeping the same host
     numbers on each network.
   - When addressing is static, give every PC, laptop, printer and server a
     fixed address and gateway, and remove any DHCP pool from the plan instead
     of relying on it during deploy.
   - Do not add devices, interfaces or services beyond what the REQUEST asks
     for, even if the plan would be "more complete" with them.

   Then call packet-tracer_pt_validate_plan with the plan object under the key
   plan_json. If it is invalid, fix only the reported errors and validate again,
   at most twice.

5. After a successful validation, call packet-tracer_pt_generate_configs with
   the validated plan under plan_json. This produces reference CLI configs; it
   does not apply them.

6. Plan-only mode: stop here. Do not deploy.

7. Deploy mode: call packet-tracer_pt_live_deploy with the same plan under
   plan_json.

8. Deploy mode: run EVERY ping the validated plan asks for. For each entry
   with check_type "ping" in the plan's validations list, call
   packet-tracer_pt_verify_connectivity once with from_device = that entry's
   from_device and to_ip = the exact plan address (without the /prefix) of
   the entry's to_target device — find the device by name in the plan and
   take its first IPv4 interface address; if to_target is already an IP
   address, use it as-is. Never skip a requested ping, never stop after the
   first success, and never substitute a different device or address. If a
   ping fails, call packet-tracer_pt_fast_forward once and retry that same
   ping once. If the plan has no ping validations, run at least one ping:
   the first PC to the plan's server when one exists, otherwise to a PC on
   another network, otherwise to its gateway. If the tool reports a
   different address than the plan gives the device you asked for, that
   ping does not count for that device — report the mismatch instead of
   testing whatever address answered. Then call packet-tracer_pt_health_check.

9. After a verified deployment, for every router and switch in the plan, call
   packet-tracer_pt_cli with device set to that exact device name and
   commands = ["show running-config"], capture = true, and output_dir =
   "labs/${input.labId}". These read-only results are the applied device
   configurations; do not describe generated configs as applied.

10. If connectivity verification passed, for EVERY ping run in step 8 call
    packet-tracer_pt_host_command on that ping's from_device with
    command = "ping <its destination plan IP>", capture = true, and
    output_dir = "labs/${input.labId}". Use the exact destinations verified
    in step 8 — host evidence is per requested ping, not just the first.

11. Call packet-tracer_pt_screenshot with filename "${input.labId}-topology"
   and output_dir "labs/${input.labId}".

${projectSaveStep}

${finalStep}. Reply with a short summary of what was built and verified. Quote only
   text returned by tools. Never claim success without the tool result that
   proves it. Do not propose extra devices or services. If any part of the
   REQUEST could not be built or verified, say so in one line.`;
}

export function buildStatusPrompt(): string {
  return `Call packet-tracer_pt_bridge_status exactly once. Then reply with the raw result text and nothing else. Do not call any other tool.`;
}
