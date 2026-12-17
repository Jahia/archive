import type { ComponentType } from "react";

export interface ActionProps {
  path?: string;
  paths?: string[];
  render?: ComponentType<Record<string, unknown>>;
  loading?: ComponentType<Record<string, unknown>>;
  [prop: string]: unknown;
}
