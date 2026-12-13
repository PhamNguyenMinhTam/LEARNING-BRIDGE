import { Ajv } from "ajv";
import {
  matchingConfigurationSchema,
  validMatchingReferences,
  type MatchingConfiguration,
} from "@mindora/shared";

const matchesSchema = new Ajv({
  ownProperties: true,
}).compile<MatchingConfiguration>(matchingConfigurationSchema);

export function isMatchingConfiguration(
  value: unknown,
): value is MatchingConfiguration {
  return matchesSchema(value) && validMatchingReferences(value);
}
