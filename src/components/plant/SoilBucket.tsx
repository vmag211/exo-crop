import { Placeholder } from "@/components/shared/Placeholder";
import type { Glossary, Planting } from "@/lib/types";

/**
 * Soil water bucket: vertical gauge of root-zone water with the "enough to plant" line, the
 * forecast-rain segment and a plain verdict.
 * `forecastMm` overrides bucket.forecastMm when the live forecast is in (null/undefined = saved value).
 * `forecastSource` says which: shown in the caption.
 */
export type SoilBucketProps = {
  bucket: Planting["bucket"];
  crop: string;
  bestDate: string;
  forecastMm?: number | null;
  forecastSource?: "live" | "saved";
  glossary: Glossary;
};

export function SoilBucket({ crop }: SoilBucketProps) {
  return <Placeholder name={`Soil water bucket: ${crop}`} />;
}
