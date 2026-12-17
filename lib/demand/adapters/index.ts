import { meta as mnreMeta, fetchMnre } from "./mnre";
import { meta as ceaMeta, fetchCea } from "./cea";
import { meta as nldcMeta, fetchNldc } from "./nldc";
import { meta as vidyutMeta, fetchVidyutPravah } from "./vidyut-pravah";
import { meta as dataGovMeta, fetchDataGov } from "./data-gov";
import { meta as posocoMeta, fetchPosoco } from "./posoco";
import { meta as osmMeta, fetchOsmSubstations } from "./osm-substations";
import type { AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const ADAPTERS: Record<
  string,
  { meta: AdapterMeta; run: () => Promise<AdapterResult> }
> = {
  mnre: { meta: mnreMeta, run: fetchMnre },
  cea: { meta: ceaMeta, run: fetchCea },
  nldc: { meta: nldcMeta, run: fetchNldc },
  vidyut_pravah: { meta: vidyutMeta, run: fetchVidyutPravah },
  data_gov_in: { meta: dataGovMeta, run: () => fetchDataGov() },
  posoco: { meta: posocoMeta, run: fetchPosoco },
  osm: { meta: osmMeta, run: () => fetchOsmSubstations() },
};

export {
  fetchMnre,
  fetchCea,
  fetchNldc,
  fetchVidyutPravah,
  fetchDataGov,
  fetchPosoco,
  fetchOsmSubstations,
};
