import { z } from "zod";
import { PlanSchema } from "../plan/schema";

export const LAB_ID = /^lab_[a-f0-9]{8}$/;

export const RunModeSchema = z.enum(["plan", "deploy"]);
export type RunMode = z.infer<typeof RunModeSchema>;

export const LabStatusSchema = z.enum([
  "draft",
  "running",
  "planned",
  "deployed",
  "failed",
  "cancelled",
]);
export type LabStatus = z.infer<typeof LabStatusSchema>;

export const CheckSchema = z.object({
  ok: z.boolean(),
  text: z.string(),
  at: z.number(),
});
export type Check = z.infer<typeof CheckSchema>;

export const ArtifactSchema = z.object({
  name: z.string(),
  file: z.string(),
  bytes: z.number().nonnegative(),
  at: z.number(),
  purpose: z.enum(["topology", "connectivity", "configuration", "other"]).optional(),
  device: z.string().optional(),
});
export type Artifact = z.infer<typeof ArtifactSchema>;

export const DeviceConfigurationSchema = z.object({
  device: z.string().min(1),
  source: z.enum(["generated", "running"]),
  status: z.string(),
  text: z.string(),
  at: z.number(),
});
export type DeviceConfiguration = z.infer<typeof DeviceConfigurationSchema>;

export const LabSchema = z.object({
  id: z.string().regex(LAB_ID),
  title: z.string().min(1),
  prompt: z.string(),
  mode: RunModeSchema,
  status: LabStatusSchema,
  demo: z.boolean().default(false),
  sessionID: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  plan: PlanSchema.nullable().default(null),
  checks: z
    .object({
      bridge: CheckSchema.optional(),
      validation: CheckSchema.optional(),
      deploy: CheckSchema.optional(),
      connectivity: CheckSchema.optional(),
      /** Every executed pt_verify_connectivity ping, in run order. */
      pings: z.array(CheckSchema).optional(),
      health: CheckSchema.optional(),
    })
    .default({}),
  artifacts: z.array(ArtifactSchema).default([]),
  configurations: z.array(DeviceConfigurationSchema).default([]),
  notes: z.array(z.string()).default([]),
  error: z.string().optional(),
  summary: z.string().optional(),
  cancelRequested: z.boolean().default(false),
});
export type Lab = z.infer<typeof LabSchema>;

export const UiEventSchema = z.object({
  seq: z.number().int().nonnegative(),
  at: z.number(),
  type: z.enum([
    "run.start",
    "run.ok",
    "run.error",
    "run.cancelled",
    "text",
    "tool.start",
    "tool.input",
    "tool.progress",
    "tool.ok",
    "tool.error",
    "lab.update",
    "log",
  ]),
  tool: z.string().optional(),
  text: z.string().optional(),
  detail: z.string().optional(),
});
export type UiEvent = z.infer<typeof UiEventSchema>;
