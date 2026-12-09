/**
 * Single source of truth for the product identity.
 *
 * Every page title, header, footer, sidebar, report, export and meta tag reads
 * from here. Change the name or tagline in one place.
 */
export const PRODUCT_NAME = "PacketPilot";

export const PRODUCT_TAGLINE = "From network brief to Packet Tracer lab.";

/** Small-print descriptor under the name (brand sheet). */
export const PRODUCT_DESCRIPTOR = "A local workspace for Cisco Packet Tracer labs.";

export const PRODUCT_DESCRIPTION =
  "Describe a network, review a structured Packet Tracer plan, and deploy it through your local OpenCode connection.";

/** Non-affiliation statement required in the footer and in export metadata. */
export const PRODUCT_NON_AFFILIATION =
  "PacketPilot is not affiliated with Cisco. Cisco and Packet Tracer are trademarks of Cisco Systems, Inc.";

/**
 * Optional credit line (author, course, or team). Empty by default so the
 * footer stays clean unless someone configures it.
 */
export const PRODUCT_CREDIT = (process.env.NEXT_PUBLIC_PRODUCT_CREDIT ?? "").trim();

/** Title for a page: "Page — PacketPilot" or just "PacketPilot". */
export function pageTitle(page?: string): string {
  const name = page?.trim();
  return name ? `${name} — ${PRODUCT_NAME}` : PRODUCT_NAME;
}
