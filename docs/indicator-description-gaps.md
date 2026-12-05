# Indicator description gaps

Checked on 24 November 2026. The CMS lookup uses `legacyUid ?? id`, but the indicator mappings still need to follow the current data names. Before the locale merge, the local table and current catalog could reach **28 of the 56 published Strapi descriptions in `en-EU`**. The local merge keeps three more entries from `en`, bringing the total to **59**, with **28 reachable** through the current mappings.

The comparison uses the [published CMS entries](https://cms.climate-risk-dashboard.org/api/indicators?locale=en-EU&pagination%5BpageSize%5D=100), `catalog.indicators` in the local database, and `/api/indicators` from the local API reading both configured data sources. Both sources returned successfully. These counts do not verify the production database or deployment.

The table contains links to 54 of the original 56 CMS IDs. Only 28 of those links are attached to names in the current catalog. The other 26 use names that differ from, or are absent from, the catalog. Two original CMS entries, `terclim-hot-season` and `terclim-cold-season`, have no table mapping. Neither do the three entries moved from `en`. From the other direction, 28 of the 71 current catalog entries match CMS text; 43 do not. Some of those 43 may still show a description supplied by the data source.

The dashboard reads **`en-EU` for all CMS content**, set in [cms-locale.js](../shared/cms-locale.js). It cannot switch to `en` through a build setting or a missing environment value. Content exports use the same default. The two English options held different versions of the content. The [locale migration](cms-english-locale-migration.md) keeps `en-EU`, moves entries found only in `en`, and removes `en`. It has been applied locally; production needs the updated CMS code. This fixes the language choice, but does not fix indicator-name gaps.

Several gaps fit the removal of **“per Year” or “a Year”** from names. For example, `Heatwave Days per Year` maps to `urbclim-heatwave-days`, but the data now uses `Heatwave Days`. Its unit is still `days/yr`. The three `Lost Working Hours per Year for …` names have shorter current names and still use `hours/yr`. Several day, hour, and night heat-stress names also omit `a Year`. This supports a change in naming; matching units alone do not prove that the underlying measures stayed the same.

Other changes need separate review. Some names now include a fixed temperature threshold or a 10-, 20-, or 50-year return period. Spelling also differs, including `Heat Stress` versus `Heatstress`, and `HWMId` versus `HMWId`. Both `Marine Heatwave Days per Year` and `Marine Heatwave Days` appear in the current catalog, so removing “per Year” everywhere would not give a safe mapping. The first already reaches CMS text; the second does not. Likewise, `Peatland CO2 Flux` reaches CMS text, while the separate current name `Peatland C02 Flux` uses a zero and does not.

`legacyUid` holds the old indicator ID used by the Avoiding Future Impacts API. Indicators shared with that system need this link to carry a selection between **Explore Future Impacts** and **Avoiding Future Impacts**, as well as to find CMS text stored under the old ID. **New indicators can have `legacyUid: null`.** For those indicators, the CMS `UID` must match the current indicator `id`. A null value is valid when there is no old counterpart; it should not be filled with a guessed match.

The cross-page links currently use a separate, explicit set of names in [translate.js](../src/lib/catalog/translate.js). Those names need the same review as the [table mappings](../api/db/import/indicators.yaml). Updating the CMS lookup alone does not update the Explore–Avoid links. A mapping also does not establish that the old API supports every new threshold or return-period choice.

For confirmed name changes, attach the old CMS ID to the exact current data name, including its case and spacing. Review thresholds and definitions before sharing a description across several current indicators. The [seed builder](../api/db/import/import-indicators.ts) rejects repeated `legacyUid` values, so cases where several current indicators share one old description need a deliberate change to that rule or separate CMS entries. Apply approved table changes through a database migration and keep the seed data in step.

The table below lists all **31 published entries in the merged local CMS that the current catalog cannot reach**: 28 from the original `en-EU` set and three kept from `en`. Candidate names are proposed matches, not approved changes. All current candidates listed here belong to `provide-internal`. “Absent” means the name was not returned by either configured source in this check.

| Strapi UID | Name holding the mapping | Current name or candidate | Gap and next step |
| --- | --- | --- | --- |
| `urbclim-heatwave-days` | Heatwave Days per Year | Heatwave Days | Likely name change; current unit is `days/yr`. Confirm the heatwave definition, then attach the mapping. |
| `urbclim-LWH-int` | Lost Working Hours per Year for Intense Activities | Lost Working Hours for Intense Activities | “per Year” removed; current unit is `hours/yr`. Confirm the working-hour limits. |
| `urbclim-LWH-light` | Lost Working Hours per Year for Light Activities | Lost Working Hours for Light Activities | “per Year” removed; current unit is `hours/yr`. Confirm the working-hour limits. |
| `urbclim-LWH-mod` | Lost Working Hours per Year for Moderate Activities | Lost Working Hours for Moderate Activities | “per Year” removed; current unit is `hours/yr`. Confirm the working-hour limits. |
| `urbclim-WBGT-dayover25` | Days a Year with Moderate Heat Stress | Days with Moderate Heat Stress | “a Year” removed. CMS text uses a WBGT threshold of 25°C; confirm the current threshold. |
| `urbclim-WBGT-dayover28` | Days a Year with High Heat Stress | Days with High Heat Stress | “a Year” removed. CMS text uses WBGT above 28°C; confirm the current threshold. |
| `urbclim-WBGT-dayover295` | Days a Year with Very High Heat Stress | Days with Very High Heat Stress | “a Year” removed. CMS text uses WBGT above 29.5°C; confirm the current threshold. |
| `urbclim-WBGT-dayover31` | Days a Year with Extreme Heat Stress | Days with Extreme High Heat Stress | Name also adds “High”. CMS text uses WBGT above 31°C; confirm the measure. |
| `urbclim-WBGT-hourover25` | Hours a Year with Moderate Heat Stress | Hours with Moderate Heat Stress | “a Year” removed. Confirm WBGT above 25°C. |
| `urbclim-WBGT-hourover28` | Hours a Year with High Heat Stress | Hours with High Heat Stress | “a Year” removed. Confirm WBGT above 28°C. |
| `urbclim-WBGT-hourover295` | Hours a Year with Very High Heat Stress | Hours with Very High Heat Stress | “a Year” removed. Confirm WBGT above 29.5°C. |
| `urbclim-WBGT-hourover31` | Hours a Year with Extreme Heat Stress | Hours with Extreme Heat Stress | “a Year” removed. Confirm WBGT above 31°C. |
| `urbclim-WBGT-nightover28` | Nights a Year with High Heat Stress | Nights with High Heat Stress | “a Year” removed. Confirm that WBGT stays above 28°C through the night. |
| `urbclim-heatstressimpact-wbgt-dayover28` | Population Exposed to High Heat Stress | Population Exposed to High Heatstress | Spacing and case differ. Confirm the 28°C threshold and population assumptions. |
| `urbclim-heatstressimpact-wbgt-dayover295` | Population Exposed to Very High Heat Stress | Population Exposed to Very High Heatstress | Spacing and case differ. Confirm the 29.5°C threshold and population assumptions. |
| `terclim-fwils` | Length of the Fire Season | Fire Season Length | Likely name change. Confirm the fire-season definition in the CMS text. |
| `terclim-fwisa` | Fire Weather Index During the Fire Season | Fire Weather Index (Fire Season) | Likely name change. CMS text describes the annual maximum of a 90-day running average. |
| `terclim-fwixx` | Annual Maximum of the Fire Weather Index | Annual Maximum Fire Weather Index | Likely name change; confirm the measure, then attach the mapping. |
| `urbclim-HWMI` | Heat-Wave Magnitude Index Daily (HWMId) | Heat-Wave Magnitude Index daily (HWMId); Heat-Wave Magnitude Index daily (HMWId) | Both current spellings exist. Confirm whether they are the same measure before linking either or both. |
| `urbclim-T2M-dayoverX` | Days a Year with Maximum Temperatures Above X°C | Days with Maximum Temperatures above 25 °C; … above 30 °C; … above 35 °C | One adjustable threshold became several named indicators. Confirm whether the shared text is suitable for each fixed threshold. |
| `urbclim-T2M-nightoverX` | Nights a Year with Minimum Temperatures Above X°C | Nights with Minimum Temperatures above 20 °C; … above 25 °C; … above 28 °C | Several fixed thresholds. The catalog also has “Maximum” versions; do not treat minimum and maximum as the same measure. |
| `terclim-hot-extreme` | Extremely Hot Year | Extremely Hot Year with a 10-Year Return Period; … 20-Year Return Period; … 50-Year Return Period | One CMS text covers selectable return periods. Confirm how to share or split that text across the three current indicators. |
| `terclim-cold-extreme` | Extremely Cold Year | Extremely Cold Year with a 10-Year Return Period; … 20-Year Return Period; … 50-Year Return Period | Same return-period split as the hot-year indicator. |
| `urbclim-WBGT-nightover25` | Nights a Year with Moderate Heat Stress | No clear current match | CMS text says air temperature above 25°C, then describes WBGT. Resolve that inconsistency before choosing a match. |
| `terclim-mrso-minmon` | Annual Minimum of Monthly Mean Soil Moisture Content | Absent | The seed also lists `Annual Minimum Monthly Mean Soil Moisture Content`, but the current API returns neither name. Check data availability. |
| `macroeconomy-bhm` | Climate Change Impact on GDP | Absent | No current counterpart in either configured source. Check whether the data should be available. |
| `terclim-hot-season` | No mapping | No clear current match | Seasonal mean temperature during an unusually hot year. Confirm the source variable and season; do not map it to annual mean temperature by name alone. |
| `terclim-cold-season` | No mapping | No clear current match | Seasonal mean temperature during an unusually cold year. Confirm the source variable and season; do not map it to annual mean temperature by name alone. |
| `cold-extreme` | No mapping | See `terclim-cold-extreme` above | Kept from `en`. Review against the newer description and return-period choices before assigning a mapping. |
| `hot-extreme` | No mapping | See `terclim-hot-extreme` above | Kept from `en`. Review against the newer description and return-period choices before assigning a mapping. |
| `mean-temperature` | No mapping | No confirmed match | Kept from `en`. Check its definition against the current temperature indicators before assigning a mapping. |
